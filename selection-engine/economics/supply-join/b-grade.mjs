// economics/supply-join/b-grade.mjs — 没有详情价时按过筛同类挂牌价中位数生成 B 级报价（含规格/材质/引流价护栏）
import {num} from '../../platforms/core/schema.mjs';
import {currentFx, cnyPerCurrency} from '../fx-live.mjs';
import {quoteFit, materialFit, isKitProduct, inferQuoteBasis} from '../quote-fit.mjs';
import {recordManualLeadCandidate} from './manual-leads.mjs';

export function applyBGradeQuote(ctx, initialQuote) {
  const {
    screenState,
    detailRejected,
    productForEcon,
    econPriceUsd,
    product,
    marketRec,
    itemsPerPackageEarly,
    effectivePackCount = itemsPerPackageEarly,
    log,
    logFn,
  } = ctx;
  let quote = initialQuote;
  let bGrade = null;
  let bGradeSkipReason = null;
  // 2026-12-18 用户定调：1688 报价等级 B（相似商品参考价，未验证同款）直接当采购报价；C（可疑单件/配件价）和 D（没价）不行。
  // 2026-12-30 加固：中位数前先做件数/材质核验、分离整套价与单件价、拦截多件装 <¥1 单颗引流价与 >15 倍离群价差。
  if (!quote && screenState.screened && screenState.matchedOffers.size > 0) {
    const productTitle = product?.title ?? marketRec?.title ?? '';
    const isKit = isKitProduct(productTitle, effectivePackCount);
    const candidates = [...screenState.matchedOffers.values()].filter((o) => {
      const p = num(o.listedPrice);
      return p !== null && p > 0 && !detailRejected.has(String(o.productId));
    });
    const priced = [];
    for (const o of candidates) {
      const ot = String(o.title ?? '');
      const qf = quoteFit(ot, productTitle);
      const mf = materialFit(ot, productTitle);
      if (qf.fit === 'mismatch' || mf.fit === 'mismatch') {
        const why =
          qf.fit === 'mismatch' ? `件数/规格不符：${qf.reasons.join('；')}` : `材质不符：${mf.reasons.join('；')}`;
        recordManualLeadCandidate(screenState, {
          productId: o.productId,
          title: ot,
          url: o.url,
          listedPriceCny: num(o.listedPrice),
          moq: num(o.moq),
          reason: why,
          priority: 1,
        });
        continue;
      }
      priced.push({...o, basis: inferQuoteBasis(ot, productTitle, effectivePackCount)});
    }
    if (priced.length) {
      const fx = currentFx();
      const retailPrice = num(productForEcon?.price);
      const retailCurrency = econPriceUsd !== null ? 'USD' : (product?.currency ?? marketRec?.currency ?? 'USD');
      const retailCnyRate = cnyPerCurrency(fx, retailCurrency);
      const retailCny = retailPrice !== null && retailPrice > 0 && retailCnyRate ? retailPrice * retailCnyRate : null;
      if (!retailCny) {
        // 没有有效零售价或可用汇率就没法剔 C 级：宁可不生成 B 级报价，也不拿无法校验的低价当采购报价
        bGradeSkipReason = '缺有效零售价或可用汇率，无法按 2% 剔除 C 级低价';
        log.push({step: 'ali1688.b_grade_quote', ok: false, error: `${bGradeSkipReason}，不生成 B 级采购报价`});
        logFn?.(`1688 过筛同类有挂牌价，但${bGradeSkipReason}，不生成 B 级采购报价`);
      } else {
        const pkgOffers = priced.filter((o) => o.basis === 'package');
        const chosenBasis = isKit && pkgOffers.length > 0 ? 'package' : 'mixed';
        const pool = chosenBasis === 'package' ? pkgOffers : priced;
        // 2% 口径与 account.mjs 的 implausibleGoods 一致：整包货款 < 整包售价×2% 视为疑似单件/配件 C 级
        const retailUnitCny = retailCny / Math.max(1, itemsPerPackageEarly);
        const plausible = pool.filter((o) => {
          const p = num(o.listedPrice);
          const floor = o.basis === 'package' ? retailCny * 0.02 : retailUnitCny * 0.02;
          if (p < floor) return false;
          if (isKit && effectivePackCount >= 10 && o.basis !== 'package' && p < 1 && retailCny >= 50) return false;
          return true;
        });
        const cDropped = pool.length - plausible.length;
        if (plausible.length) {
          const xs = plausible.map((o) => num(o.listedPrice)).sort((a, b) => a - b);
          const dispersionRatio = xs[0] > 0 ? xs[xs.length - 1] / xs[0] : 0;
          if (isKit && chosenBasis !== 'package' && xs.length >= 3 && dispersionRatio >= 15) {
            bGradeSkipReason = '1688 过筛列表价差超过 15 倍（疑似多规格单颗引流价混杂），不作 B 级采购报价';
            for (const o of plausible.slice(0, 3)) {
              recordManualLeadCandidate(screenState, {
                productId: o.productId,
                title: o.title,
                url: o.url,
                listedPriceCny: num(o.listedPrice),
                moq: num(o.moq),
                reason: `多规格挂牌价差 ${dispersionRatio.toFixed(1)} 倍，需人工核整套实价`,
                priority: 1,
              });
            }
            log.push({
              step: 'ali1688.b_grade_quote',
              ok: false,
              samples: xs.length,
              minCny: xs[0],
              maxCny: xs[xs.length - 1],
              dispersionRatio,
              error: bGradeSkipReason,
            });
            logFn?.(`${bGradeSkipReason}（¥${xs[0]}–¥${xs[xs.length - 1]}）`);
            return {quote, bGrade, bGradeSkipReason};
          }
          const mid = xs[Math.floor(xs.length / 2)]; // 偶数样本取上中位
          const low = xs[Math.floor(xs.length * 0.25)];
          const high = xs[Math.floor(xs.length * 0.75)];
          // 2026-12-23 用户定调：参考价要给区间（最低/中位/最高），算账仍用中位——同一品两轮抽到的同类不同，中位数会漂
          const minCny = xs[0];
          const maxCny = xs[xs.length - 1];
          const rep = plausible.find((o) => num(o.listedPrice) === mid) ?? plausible[0];
          bGrade = {
            samples: xs.length,
            midCny: mid,
            minCny,
            maxCny,
            rangeCny: [low, high],
            cDropped,
            representProductId: rep.productId ?? null,
          };
          quote = {
            productId: rep.productId ?? null,
            title: rep.title ?? '',
            url: rep.url ?? null,
            photo: rep.photo ?? null,
            storeName: rep.storeName ?? null,
            unitPriceCny: mid,
            moq: num(rep.moq),
            quantity: null,
            stockCount: null,
            sales30d: num(rep.monthlySales),
            listedPriceCny: num(rep.listedPrice),
            detailPriceCny: null,
            tierCount: 0,
            quantityBasis: 'listing',
            tiers: [],
            packMultiplier: null,
            inferredQuoteBasis: chosenBasis === 'package' ? 'package' : null,
            note: `B 级：${xs.length} 条过筛同类挂牌价中位数（偶数样本取上中位）；最低 ¥${minCny} / 中位 ¥${mid} / 最高 ¥${maxCny}`,
            source: rep.sourceKind === 'image' ? 'image' : 'keyword',
            matchReason: `B 级相似商品挂牌价：${xs.length} 条过筛同类中位 ¥${mid}（未验证同款）；最低 ¥${minCny} / 最高 ¥${maxCny}`,
            verifiedBy: 'local:supply-screen',
            priceBasis: 'similar-listing',
            priceRangeCny: {min: minCny, mid, max: maxCny, samples: xs.length},
            placeholder: false,
          };
          log.push({
            step: 'ali1688.b_grade_quote',
            ok: true,
            samples: xs.length,
            midCny: mid,
            minCny,
            maxCny,
            rangeCny: [low, high],
            cDropped,
            chosenBasis,
          });
          logFn?.(
            `1688 没拿到详情价，按 B 级相似商品挂牌价中位数 ¥${mid} 当采购报价（${xs.length} 条过筛同类，最低 ¥${minCny} / 最高 ¥${maxCny}${cDropped ? `，踢掉 ${cDropped} 条疑似单件/配件的 C 级低价` : ''}）`,
          );
        } else if (cDropped > 0) {
          bGradeSkipReason = '价格全低于售价 2%（疑似 C 级单件/配件价）';
          log.push({
            step: 'ali1688.b_grade_quote',
            ok: false,
            cDropped,
            error: '过筛同类的挂牌价全低于售价 2%，按 C 级剔除，不当采购报价',
          });
          logFn?.('1688 过筛同类的挂牌价全低于售价 2%，按 C 级剔除，不拿来当采购报价');
        }
      }
    } else if (candidates.length > 0) {
      bGradeSkipReason = '过筛同类挂牌价件数/材质核验均不符，已转人工核价线索';
      log.push({step: 'ali1688.b_grade_quote', ok: false, error: bGradeSkipReason});
      logFn?.(`1688 ${bGradeSkipReason}`);
    }
  }
  return {quote, bGrade, bGradeSkipReason};
}
