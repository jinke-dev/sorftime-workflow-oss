// @ts-check
// web/dossier-builders.mjs — 专利附图与 FTO 证据包、动态回款现金流模型构建器（严格脱敏、零破图、0 积分）
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {settlementDaysFromPolicy} from '../economics/capital-cycle.mjs';
import {LOGISTICS_DAYS, RESTOCK_DEFAULTS} from '../economics/restock-plan.mjs';

const ASIN_RE = /^[A-Z0-9]{10}$/;
const PATENT_NO_RE = /^[A-Z0-9-]+$/;
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const WIN_PATH_RE = /[A-Za-z]:(?:\\|\/)[^\s"'`<>()（）[\]{}]+/g;
const SIGNED_HINT_RE = /(?:zhihuiya\.com|[?&](?:sign|q-sign-time|q-ak)=|AKID[A-Za-z0-9]+)/i;

export const PATENT_DISCLAIMER =
  '以上检索与视觉复核仅为采购前初筛底稿，不保证没有漏检，不构成正式法律意见；采购/开模前请按需委托律所做正式 FTO。';

/** 站点元数据单源表：[代码, 中文名, 币种, 符号, Amazon域名] */
const SITE_META = [
  ['US', '美国站', 'USD', '$', 'amazon.com'],
  ['GB', '英国站', 'GBP', '£', 'amazon.co.uk'],
  ['DE', '德国站', 'EUR', '€', 'amazon.de'],
  ['JP', '日本站', 'JPY', '¥', 'amazon.co.jp'],
  ['CA', '加拿大站', 'CAD', 'C$', 'amazon.ca'],
  ['FR', '法国站', 'EUR', '€', 'amazon.fr'],
  ['IT', '意大利站', 'EUR', '€', 'amazon.it'],
  ['ES', '西班牙站', 'EUR', '€', 'amazon.es'],
  ['MX', '墨西哥站', 'MXN', 'MX$', 'amazon.com.mx'],
  ['AU', '澳洲站', 'AUD', 'A$', 'amazon.com.au'],
  ['IN', '印度站', 'INR', '₹', 'amazon.in'],
  ['BR', '巴西站', 'BRL', 'R$', 'amazon.com.br'],
  ['AE', '阿联酋站', 'AED', 'AED ', 'amazon.ae'],
  ['SA', '沙特站', 'SAR', 'SAR ', 'amazon.sa'],
  ['SG', '新加坡站', 'SGD', 'S$', null],
  ['MY', '马来站', 'MYR', 'RM', null],
  ['TH', '泰国站', 'THB', '฿', null],
  ['VN', '越南站', 'VND', '₫', null],
  ['PH', '菲律宾站', 'PHP', '₱', null],
  ['ID', '印尼站', 'IDR', 'Rp', null],
  ['TW', '台湾站', 'TWD', 'NT$', null],
  ['EU', '欧洲站', 'EUR', '€', null],
];

export const SITE_LABELS = Object.freeze(Object.fromEntries(SITE_META.map(([k, lbl]) => [k, lbl])));
export const SITE_TO_CURRENCY = Object.freeze(Object.fromEntries(SITE_META.map(([k, , cur]) => [k, cur])));
export const CURRENCY_SYMBOLS = Object.freeze(Object.fromEntries(SITE_META.map(([, , cur, sym]) => [cur, sym])));
export const AMAZON_DOMAINS = Object.freeze({
  UK: 'amazon.co.uk',
  ...Object.fromEntries(SITE_META.filter(([, , , , dom]) => dom).map(([k, , , , dom]) => [k, dom])),
});

export const finiteOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const round2 = (v) => (v === null ? null : Math.round(v * 100) / 100);

/** 仅允许 http/https 图片或商品链接，防止 javascript: 等协议注入 */
export const safeHttpUrl = (raw) => {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : null;
};

const safeHttp = safeHttpUrl;

/** 生成亚马逊或原平台商品详情页外链（仅允许 http/https；亚马逊默认拼 /dp/{ASIN}） */
export function buildListingUrl({platform = 'amazon', site = 'US', asin = '', url = null} = {}) {
  const direct = safeHttpUrl(url);
  if (direct) return direct;
  const plat = String(platform || 'amazon').toLowerCase();
  const code = String(asin || '').trim();
  if ((plat === 'amazon' || !plat) && /^[A-Z0-9]{10}$/i.test(code)) {
    const domain = AMAZON_DOMAINS[String(site || 'US').toUpperCase()] ?? 'amazon.com';
    return `https://www.${domain}/dp/${code.toUpperCase()}`;
  }
  return null;
}

/** 清洗字符串中的 Windows 本地绝对路径及种子模式下的签名链接残留 */
export function sanitizeText(raw, {sanitizeForSeed = false} = {}) {
  if (raw === null || raw === undefined) return null;
  let text = String(raw).replace(WIN_PATH_RE, '[local-path]').trim();
  if (sanitizeForSeed) {
    text = text.replace(/https?:\/\/[^\s"'<>]*zhihuiya\.com[^\s"'<>]*/gi, '[redacted-url]');
    text = text.replace(/AKID[A-Za-z0-9]{8,}/g, '[redacted-key]');
    text = text.replace(/q-sign(?:-[a-z]+)?=[^&\s"']+/gi, '[redacted-sign]');
  }
  return text || null;
}

function sanitizeStringList(arr, opts, limit = 16) {
  return (Array.isArray(arr) ? arr : [])
    .map((x) => sanitizeText(typeof x === 'string' ? x : (x?.text ?? x?.reason ?? ''), opts))
    .filter(Boolean)
    .slice(0, limit);
}

/** 解析智慧芽 / COS 签名链接过期时间（毫秒时间戳）；无过期字段返回 null，格式非法返回 NaN */
export function parseSignedUrlExpiryMs(rawUrl) {
  const urlStr = safeHttp(rawUrl);
  if (!urlStr) return Number.NaN;
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return Number.NaN;
  }
  let earliestMs = null;
  const record = (ms) => {
    if (!Number.isFinite(ms)) return false;
    earliestMs = earliestMs === null ? ms : Math.min(earliestMs, ms);
    return true;
  };

  const respExpires = parsed.searchParams.get('response-expires');
  if (respExpires !== null) {
    const ms = Date.parse(respExpires);
    if (!record(ms)) return Number.NaN;
  }

  const checkSignTime = (val) => {
    if (!val) return true;
    const parts = String(val).split(';');
    const endSec = Number(parts.length >= 2 ? parts[1] : parts[0]);
    if (!Number.isFinite(endSec) || endSec <= 0) return false;
    return record(endSec * 1000);
  };

  const directSignTime = parsed.searchParams.get('q-sign-time');
  if (directSignTime !== null && !checkSignTime(directSignTime)) return Number.NaN;

  const signBlob = parsed.searchParams.get('sign');
  if (signBlob) {
    const inner = new URLSearchParams(signBlob);
    const innerTime = inner.get('q-sign-time') ?? inner.get('q-key-time');
    if (innerTime !== null && !checkSignTime(innerTime)) return Number.NaN;
  }

  return earliestMs;
}

/** 判断专利附图签名 URL 是否仍在有效期内（解析 response-expires 与 q-sign-time；已过期或坏签名一律 false） */
export function isSignedUrlFresh(url, nowMs = Date.now()) {
  const clean = safeHttp(url);
  if (!clean) return false;
  const expMs = parseSignedUrlExpiryMs(clean);
  if (Number.isNaN(expMs)) return false;
  if (expMs !== null) return expMs > nowMs;
  if (SIGNED_HINT_RE.test(clean)) return false;
  return true;
}

function readFtoJson(runDirAbs, asin) {
  if (!runDirAbs || !asin) return null;
  const file = join(runDirAbs, 'fto-triage', `${asin}.json`);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function resolveDesignPhoto(hit, {asin, no, outRoot, sanitizeForSeed, nowMs}) {
  if (sanitizeForSeed) return {photoUrl: null, photoSource: 'none', photoExpiresAt: null};
  if (outRoot && ASIN_RE.test(asin) && PATENT_NO_RE.test(no)) {
    for (const ext of IMAGE_EXTS) {
      const candidate = join(outRoot, 'audit', 'patent-audit', 'img', asin, `${no}${ext}`);
      if (existsSync(candidate)) {
        return {
          photoUrl: `/api/reports/patent-image?asin=${encodeURIComponent(asin)}&no=${encodeURIComponent(no)}`,
          photoSource: 'local',
          photoExpiresAt: null,
        };
      }
    }
  }
  const rawPhoto = safeHttp(hit?.photo);
  if (rawPhoto && isSignedUrlFresh(rawPhoto, nowMs)) {
    const expMs = parseSignedUrlExpiryMs(rawPhoto);
    return {
      photoUrl: rawPhoto,
      photoSource: 'signed',
      photoExpiresAt: expMs !== null && Number.isFinite(expMs) ? new Date(expMs).toISOString() : null,
    };
  }
  return {photoUrl: null, photoSource: 'none', photoExpiresAt: null};
}

function buildDesignItems(pick, fto, {asin, outRoot, sanitizeForSeed, nowMs}) {
  const rawHits = [
    ...(Array.isArray(pick?.patentImage?.allBlocking) ? pick.patentImage.allBlocking : []),
    ...(Array.isArray(pick?.patentImage?.blockingHits) ? pick.patentImage.blockingHits : []),
    ...(Array.isArray(fto?.design?.blockingRows) ? fto.design.blockingRows : []),
  ];
  const visionMap = new Map();
  const rawVision = [
    ...(Array.isArray(pick?.patentImage?.visionReview) ? pick.patentImage.visionReview : []),
    ...(Array.isArray(fto?.design?.visionRows) ? fto.design.visionRows : []),
  ];
  for (const v of rawVision) {
    const key = String(v?.no ?? '')
      .trim()
      .toUpperCase();
    if (key && !visionMap.has(key)) visionMap.set(key, v);
  }
  const seen = new Set();
  const items = [];
  const cleanOpts = {sanitizeForSeed};
  for (const hit of rawHits) {
    const no = String(hit?.no ?? '')
      .trim()
      .toUpperCase();
    if (!no || seen.has(no)) continue;
    seen.add(no);
    const vis = visionMap.get(no) ?? null;
    const photo = resolveDesignPhoto(hit, {asin, no, outRoot, sanitizeForSeed, nowMs});
    items.push({
      no,
      title: sanitizeText(hit?.title, cleanOpts),
      applicant: sanitizeText(hit?.applicant, cleanOpts),
      date: sanitizeText(hit?.date, cleanOpts),
      similarity: finiteOrNull(hit?.similarity),
      status: sanitizeText(hit?.status ?? 'blocking', cleanOpts),
      photoUrl: photo.photoUrl,
      photoSource: photo.photoSource,
      photoExpiresAt: photo.photoExpiresAt,
      googlePatentsUrl: `https://patents.google.com/patent/${encodeURIComponent(no)}/en`,
      visionVerdict: vis?.verdict ? String(vis.verdict).trim().toUpperCase() : null,
      visionReason: sanitizeText(vis?.reason, cleanOpts),
      figuresReviewed: finiteOrNull(vis?.figuresReviewed),
      figuresTotal: finiteOrNull(vis?.figuresTotal),
    });
  }
  return items;
}

function buildKeywordSummary(util, pick, relatedCount, blockingCount) {
  const checked = finiteOrNull(util?.judged ?? util?.hitsTotal ?? pick?.patentHits);
  if (checked === null && blockingCount === null) return '关键词专利检索结果待核';
  const relText = relevantCountText(relatedCount);
  const blkText = blockingCount != null ? `，在权阻断 ${blockingCount} 件` : '';
  return `关键词共核查 ${checked ?? 0} 条${relText}${blkText}`;
}

function relevantCountText(rel) {
  return rel != null ? `（相关 ${rel} 条）` : '';
}

/** 构建单品专利附图与 FTO 证据包（遵循 #13/#16 扁平契约；非美站永不给 cleared；种子态 0 签名 URL / 0 本地路径） */
export function buildPatentDossier(
  pick,
  {
    site = 'US',
    platform = 'amazon',
    outRoot = null,
    runDirAbs = null,
    sanitizeForSeed = false,
    forceUsPatentUnavailable = false,
    nowMs = Date.now(),
  } = {},
) {
  const p = pick && typeof pick === 'object' ? pick : {};
  const normPlat = String(platform || 'amazon').toLowerCase();
  const normSite = String(site || 'US').toUpperCase();
  const usPatentAvailable = !forceUsPatentUnavailable && normPlat === 'amazon' && normSite === 'US';
  const asin = String(p.asin ?? p.id ?? '')
    .trim()
    .toUpperCase();
  const productImage = safeHttp(p.image ?? p.mainImage ?? p.photo);
  const supplierPhoto = safeHttp(p.account?.quote?.photo ?? p.supplierPhoto ?? p.quote?.photo);
  const supplierUrl = safeHttp(p.account?.quote?.url ?? p.supplierUrl ?? p.quote?.url);

  if (!usPatentAvailable) {
    return {
      usPatentAvailable: false,
      status: 'not_applicable',
      ftoLevel: null,
      ftoReason: '当前站点或平台未调用美国专利初筛接口，需按目标市场单独核查知识产权。',
      conclusionLabel: '未调用美国专利接口 · 待核',
      conclusionReason: '仅 Amazon 美国站自动执行美国专利检索与外观视觉复核，非美站不默认判定已清。',
      flipAction: '上架前请按目标站点官方专利库独立完成关键词与外观检索。',
      notLegalOpinion: true,
      disclaimer: PATENT_DISCLAIMER,
      productImage,
      supplierPhoto,
      supplierUrl,
      keyword: {
        term: null,
        checkedCount: null,
        relevantCount: null,
        blockingCount: null,
        summary: '未调用美国专利接口 · 待核',
        relatedRows: [],
      },
      design: {totalHits: null, verifiedCount: null, blockingCount: null, items: []},
      gaps: [],
      openQuestions: [],
      nextSteps: ['按目标销售国专利局规则补做外观与实用新型检索后再下单。'],
      troEvidence: [],
    };
  }

  const fto = readFtoJson(runDirAbs, asin);
  const cleanOpts = {sanitizeForSeed};
  const rawLevel = fto?.result?.level ?? (typeof fto?.result === 'string' ? fto.result : null) ?? p.ftoTriage?.result;
  const ftoLevel = rawLevel ? String(rawLevel).trim().toUpperCase() : null;
  const ftoReason = sanitizeText(fto?.result?.reason ?? p.ftoTriage?.reason, cleanOpts);

  const util = fto?.utility ?? {};
  const checkedCount = finiteOrNull(util.judged ?? util.hitsTotal ?? p.patentHits);
  const relevantCount = finiteOrNull(util.related ?? p.patentRelevant);
  const kwBlockingCount = Array.isArray(util.activeRelated)
    ? util.activeRelated.length
    : finiteOrNull(p.patentConfirmedBlocking ?? (p.patentKeywordBlocked ? 1 : 0));
  const relatedRows = (Array.isArray(util.relatedRows) ? util.relatedRows : []).slice(0, 20).map((row) => {
    const no = String(row?.no ?? '')
      .trim()
      .toUpperCase();
    return {
      no,
      title: sanitizeText(row?.title, cleanOpts),
      verdict: sanitizeText(row?.verdict, cleanOpts),
      status: sanitizeText(row?.status, cleanOpts),
      reason: sanitizeText(row?.reason, cleanOpts),
      googlePatentsUrl: no ? `https://patents.google.com/patent/${encodeURIComponent(no)}/en` : null,
    };
  });

  const designItems = buildDesignItems(p, fto, {asin, outRoot, sanitizeForSeed, nowMs});
  const totalHits = finiteOrNull(fto?.design?.hits ?? p.patentImage?.hits);
  const verifiedCount = finiteOrNull(fto?.design?.statusLookedUp ?? p.patentImage?.verified);
  const designBlockingCount = finiteOrNull(fto?.design?.blocking ?? p.patentImage?.blocking) ?? designItems.length;

  const deep = p.patentDeepReview?.conclusion ?? null;
  const status = p.patentStatus
    ? String(p.patentStatus)
    : ftoLevel === 'RED'
      ? 'blocked'
      : ftoLevel === 'YELLOW'
        ? 'cleared_with_notes'
        : 'pending';
  const conclusionLabel =
    sanitizeText(deep?.label, cleanOpts) ??
    (ftoLevel === 'RED'
      ? '高风险红牌预警（存在相关在权命中或高相似风险）'
      : ftoLevel === 'YELLOW'
        ? '初筛存在待核缺口（请复核附图与实物结构）'
        : '未见明确阻断信号（仍需人工核验）');
  const conclusionReason = sanitizeText(deep?.reason, cleanOpts) ?? ftoReason;
  const flipAction =
    sanitizeText(deep?.flipAction, cleanOpts) ??
    (ftoLevel === 'RED'
      ? '建议先由执业专利律师评估权利要求与规避设计，未排除前不要下单备货。'
      : '打样确认实物结构与自有品牌商标后再下单；高货值款建议补做正式 FTO。');

  const troEvidence = (Array.isArray(fto?.troEvidence) ? fto.troEvidence : []).slice(0, 12).map((row) => ({
    item: sanitizeText(row?.item, cleanOpts),
    date: sanitizeText(row?.date, cleanOpts),
    fact: sanitizeText(row?.fact, cleanOpts),
    source: sanitizeText(row?.source, cleanOpts),
    meaning: sanitizeText(row?.meaning, cleanOpts),
  }));

  return {
    usPatentAvailable: true,
    status,
    ftoLevel,
    ftoReason,
    conclusionLabel,
    conclusionReason,
    flipAction,
    notLegalOpinion: true,
    disclaimer: PATENT_DISCLAIMER,
    productImage,
    supplierPhoto,
    supplierUrl,
    keyword: {
      term: sanitizeText(util.keyword ?? p.patentKeyword, cleanOpts),
      checkedCount,
      relevantCount,
      blockingCount: kwBlockingCount,
      summary: buildKeywordSummary(util, p, relevantCount, kwBlockingCount),
      relatedRows,
    },
    design: {
      totalHits,
      verifiedCount,
      blockingCount: designBlockingCount,
      items: designItems,
    },
    gaps: sanitizeStringList(fto?.gaps ?? p.ftoTriage?.gaps, cleanOpts, 16),
    openQuestions: sanitizeStringList(fto?.openQuestions, cleanOpts, 12),
    nextSteps: sanitizeStringList(fto?.nextSteps, cleanOpts, 10),
    troEvidence,
  };
}

const LOGISTICS_PRESETS = Object.freeze(
  [
    ['air', '空派专线'],
    ['fast_sea', '海运快船'],
    ['slow_sea', '海运普船'],
  ].map(([key, label]) => {
    const row = LOGISTICS_DAYS[label];
    return Object.freeze({
      key,
      label,
      days: Math.round((row.low + row.high) / 2),
      low: row.low,
      high: row.high,
      note: row.note,
    });
  }),
);

const VELOCITY_SCENARIOS = Object.freeze(
  RESTOCK_DEFAULTS.scenarios.map((s) =>
    Object.freeze({
      key: s.multiplier < 1 ? 'conservative' : s.multiplier > 1 ? 'optimistic' : 'base',
      label: s.name,
      multiplier: s.multiplier,
    }),
  ),
);

/** 构建单品动态回款周期与现金流预测模型（严格区分实测与假设；缺广告费绝不补 0；多件装用整包采购价） */
export function buildCashflowModel(pick, {site = 'US', currencySymbol = '$', fxRateFallback = 7.0} = {}) {
  const p = pick && typeof pick === 'object' ? pick : {};
  const acc = p.account ?? {};
  const cb = p.commercialBudget ?? {};
  const fo = p.firstOrder ?? {};
  const cap = p.capital ?? null;
  const capComp = cap?.components ?? {};
  const breakdown = p.costBreakdown ?? {};

  const rawFx = finiteOrNull(fo.fx?.rate);
  const fxRate = rawFx && rawFx > 0 ? Number(rawFx.toFixed(4)) : fxRateFallback;
  const priceUsd = finiteOrNull(p.price);
  const unitGoodsUsd = finiteOrNull(acc.goods?.usd ?? breakdown.goods);
  const unitGoodsCny = unitGoodsUsd !== null ? round2(unitGoodsUsd * fxRate) : null;
  const quoteCny = finiteOrNull(acc.quote?.cny ?? acc.quote?.listedPriceCny ?? p.quote?.cny);
  const isMultiPackHint = Boolean(quoteCny && unitGoodsCny && unitGoodsCny / quoteCny >= 3);

  const dutyUsd = finiteOrNull(acc.duty?.usd ?? breakdown.duty);
  const freightUsd = finiteOrNull(acc.freight?.usd ?? breakdown.freight);
  const referralUsd = finiteOrNull(acc.referral?.usd ?? breakdown.referral);
  const fulfillmentUsd = finiteOrNull(acc.fulfillment?.usd ?? breakdown.fulfillment);
  const returnsUsd = finiteOrNull(acc.returns?.usd ?? breakdown.returns);
  const adCostPerOrderUsd = finiteOrNull(acc.adCostPerOrder ?? p.adCostPerOrder ?? breakdown.ad);
  const unitLandedCostUsd =
    finiteOrNull(capComp.unitCost ?? fo.landedUnitCost) ??
    (unitGoodsUsd !== null ? round2(unitGoodsUsd + (dutyUsd ?? 0) + (freightUsd ?? 0)) : null);

  const rawNet = p.account !== undefined ? acc.netAfterAd : (breakdown.net ?? p.netAfterAd);
  const netProfitPerUnitUsd = finiteOrNull(rawNet);
  const hasMeasuredNet = netProfitPerUnitUsd !== null;
  const breakEvenAcosPct = finiteOrNull(
    acc.breakEvenAcosPct ?? acc.grossMarginPct ?? p.adSummary?.breakEvenAcosPct ?? p.grossMarginPct,
  );

  const firstOrderQty = finiteOrNull(capComp.firstOrderQty ?? fo.units ?? p.capitalPlan?.testUnits);
  const firstOrderCny = finiteOrNull(cb.firstOrderCny ?? fo.cashCny ?? p.capitalPlan?.firstOrderCny);
  const adTestBudgetCny = finiteOrNull(cb.adTestBudgetCny ?? p.capitalPlan?.adTestBudgetCny);
  const adTestBudgetUsd =
    finiteOrNull(capComp.adTestBudgetUsd) ?? (adTestBudgetCny !== null ? round2(adTestBudgetCny / fxRate) : null);
  const cashRequiredCny =
    finiteOrNull(cb.cashRequiredCny ?? fo.cashRequiredCny ?? p.capitalPlan?.cashRequiredCny) ??
    (firstOrderCny !== null ? Math.round(firstOrderCny + (adTestBudgetCny ?? 0)) : null);
  const cashRequiredUsd =
    finiteOrNull(cap?.cashRequiredUsd) ?? (cashRequiredCny !== null ? round2(cashRequiredCny / fxRate) : null);

  const listingMonthlySales = finiteOrNull(p.sales ?? p.salesMonthly);
  const testDays = finiteOrNull(fo.days ?? p.capitalPlan?.testDays);
  const testPaceMonthlyUnits =
    finiteOrNull(capComp.monthlyUnits ?? cap?.planMonthlyUnits) ??
    (firstOrderQty !== null && testDays && testDays > 0 ? Number(((firstOrderQty / testDays) * 30).toFixed(1)) : null);

  const paybackMonthsStatic = hasMeasuredNet ? finiteOrNull(cap?.paybackMonths) : null;
  const settlementDays = settlementDaysFromPolicy({conservative: false}).value;
  const settlementConservativeDays = settlementDaysFromPolicy({conservative: true}).value;

  return {
    site: String(site || 'US').toUpperCase(),
    currencySymbol,
    fxRate,
    fxDate: fo.fx?.date ? String(fo.fx.date) : null,
    fxSource: fo.fx?.source ? String(fo.fx.source) : null,
    priceUsd,
    unitGoodsUsd,
    unitGoodsCny,
    quoteCny,
    isMultiPackHint,
    unitLandedCostUsd,
    dutyUsd,
    freightUsd,
    referralUsd,
    fulfillmentUsd,
    returnsUsd,
    adCostPerOrderUsd,
    netProfitPerUnitUsd,
    breakEvenAcosPct,
    firstOrderQty,
    firstOrderCny,
    adTestBudgetUsd,
    adTestBudgetCny,
    cashRequiredUsd,
    cashRequiredCny,
    listingMonthlySales,
    testDays,
    testPaceMonthlyUnits,
    hasMeasuredNet,
    paybackMonthsStatic,
    settlementDays,
    settlementConservativeDays,
    rawLeadTimes: {
      productionDays: finiteOrNull(capComp.productionDays),
      transitDays: finiteOrNull(capComp.transitDays),
      stockDays: finiteOrNull(capComp.stockDays),
      settlementDays: finiteOrNull(capComp.settlementDays) ?? settlementDays,
    },
    defaultAssumptions: {
      productionDays: 15,
      logisticsChannel: '海运快船',
      transitDays: 19,
      inboundDays: 7,
      rampUpDays: 14,
      velocityMultiplier: 1.0,
      settlementMode: 'typical',
    },
    logisticsPresets: LOGISTICS_PRESETS,
    scenarios: VELOCITY_SCENARIOS,
  };
}

/** 提取供 /api/products 列表页零延迟渲染使用的 8 项轻量标量 */
export function extractDossierScalars(patentDossier, cashflowModel) {
  const pd = patentDossier && typeof patentDossier === 'object' ? patentDossier : null;
  const cf = cashflowModel && typeof cashflowModel === 'object' ? cashflowModel : null;
  return {
    ftoLevel: pd?.ftoLevel ?? null,
    ftoGapCount: pd?.usPatentAvailable && Array.isArray(pd.gaps) ? pd.gaps.length : null,
    designBlockingCount: pd?.usPatentAvailable ? finiteOrNull(pd.design?.blockingCount) : null,
    paybackMonthsStatic: cf?.hasMeasuredNet ? finiteOrNull(cf.paybackMonthsStatic) : null,
    cashRequiredCny: finiteOrNull(cf?.cashRequiredCny),
    firstOrderQty: finiteOrNull(cf?.firstOrderQty),
    settlementDays: finiteOrNull(cf?.settlementDays),
    hasMeasuredNet: Boolean(cf?.hasMeasuredNet),
  };
}

/** 轻量从原始 pick 提取 8 项标量（优先读行内 ftoTriage，仅缺失时才回读磁盘 fto-triage） */
export function extractPickScalars(
  pick,
  {site = 'US', platform = 'amazon', currencySymbol = '$', runDirAbs = null} = {},
) {
  const p = pick && typeof pick === 'object' ? pick : {};
  const normPlat = String(platform || 'amazon').toLowerCase();
  const normSite = String(site || 'US').toUpperCase();
  const usAvail = normPlat === 'amazon' && normSite === 'US';
  const cf = buildCashflowModel(p, {site: normSite, currencySymbol});
  if (!usAvail) {
    return {
      ftoLevel: null,
      ftoGapCount: null,
      designBlockingCount: null,
      paybackMonthsStatic: cf.hasMeasuredNet ? cf.paybackMonthsStatic : null,
      cashRequiredCny: cf.cashRequiredCny,
      firstOrderQty: cf.firstOrderQty,
      settlementDays: normPlat === 'amazon' ? cf.settlementDays : null,
      hasMeasuredNet: cf.hasMeasuredNet,
    };
  }
  const asin = String(p.asin ?? p.id ?? '')
    .trim()
    .toUpperCase();
  const fto = p.ftoTriage?.result ? null : readFtoJson(runDirAbs, asin);
  const rawLevel = p.ftoTriage?.result ?? fto?.result?.level ?? (typeof fto?.result === 'string' ? fto.result : null);
  const ftoLevel = rawLevel ? String(rawLevel).trim().toUpperCase() : null;
  const ftoGapCount =
    finiteOrNull(p.ftoTriage?.gapCount) ??
    (Array.isArray(p.ftoTriage?.gaps) ? p.ftoTriage.gaps.length : Array.isArray(fto?.gaps) ? fto.gaps.length : null);
  const designBlockingCount =
    finiteOrNull(p.patentImage?.blocking ?? fto?.design?.blocking) ??
    (Array.isArray(p.patentImage?.allBlocking)
      ? p.patentImage.allBlocking.length
      : Array.isArray(p.patentImage?.blockingHits)
        ? p.patentImage.blockingHits.length
        : null);
  return {
    ftoLevel,
    ftoGapCount,
    designBlockingCount,
    paybackMonthsStatic: cf.hasMeasuredNet ? cf.paybackMonthsStatic : null,
    cashRequiredCny: cf.cashRequiredCny,
    firstOrderQty: cf.firstOrderQty,
    settlementDays: cf.settlementDays,
    hasMeasuredNet: cf.hasMeasuredNet,
  };
}

const textList = (arr) =>
  (Array.isArray(arr) ? arr : [])
    .map((x) => (typeof x === 'string' ? x : String(x?.text ?? '')))
    .filter((s) => s.trim().length > 0);

/** 从 blueocean.json passedMarkets 提取细分市场结构与 24 月销量序列 */
export function extractMarketMetrics(json, marketName) {
  const m = (Array.isArray(json?.passedMarkets) ? json.passedMarkets : []).find((x) => x?.name === marketName);
  if (!m) return null;
  const sig = m.marketSignals ?? {};
  const tr = m.trend ?? {};
  const sea = m.seasonal ?? {};
  const trendSeries = Array.isArray(tr.seriesPoints)
    ? tr.seriesPoints
        .map((pt) => ({period: String(pt?.period ?? ''), value: finiteOrNull(pt?.value)}))
        .filter((pt) => pt.period && pt.value !== null)
    : [];
  return {
    name: String(m.name),
    monthlySales: finiteOrNull(m.monthlySales),
    monthlyAmount: finiteOrNull(m.monthlyAmount),
    avgPrice: finiteOrNull(m.avgPrice),
    top3BrandShare: finiteOrNull(sig.top3BrandShare ?? m.top3ProductShare),
    top3SellerShare: finiteOrNull(sig.top3SellerShare),
    headroomPct: finiteOrNull(m.headroomPct),
    returnRate: finiteOrNull(m.returnRate ?? sig.returnRate),
    amazonOwnedShare: finiteOrNull(sig.amazonOwnedShare),
    newProduct3mShare: finiteOrNull(sig.newProduct3mShare),
    chinaSellerShare: finiteOrNull(sig.chinaSellerShare),
    avgReviewCount: finiteOrNull(sig.avgReviewCount),
    yoy: finiteOrNull(tr.yoy),
    qoq: finiteOrNull(tr.qoq),
    seasonal:
      sea && sea.ok !== false
        ? {
            peak: finiteOrNull(sea.peak),
            offSeasonMedian: finiteOrNull(sea.offSeasonMedian),
            ratio: finiteOrNull(sea.ratio),
            strong: Boolean(sea.strong),
            dormantMonths: finiteOrNull(sea.dormantMonths),
          }
        : null,
    trendSeries,
    marketRisks: textList(m.marketRisks).slice(0, 3),
  };
}

/** 生成报告封面一句话总评（仅基于已核算实测数据，不承诺盈利） */
export function buildExecutiveSummary(card) {
  const sym = card.currencySymbol || '$';
  const mm = card.marketMetrics;
  const bits = [];
  if (mm?.monthlyAmount) {
    bits.push(
      `${mm.name} 月销额约 ${sym}${Math.round(mm.monthlyAmount).toLocaleString('en-US')}${mm.yoy != null ? `（同比 ${mm.yoy >= 0 ? '+' : ''}${Number(mm.yoy).toFixed(1)}%）` : ''}`,
    );
  }
  if (card.grossMarginPct != null || card.netAfterAd != null) {
    bits.push(
      `参考毛利率 ${card.grossMarginPct != null ? `${card.grossMarginPct}%` : '待核'}，扣广单件预估净利 ${card.netAfterAd != null ? `${sym}${Number(card.netAfterAd).toFixed(2)}` : '待核'}`,
    );
  }
  if (card.capitalPlan?.cashRequiredCny != null) {
    bits.push(`首批测款预估需准备 ¥${Math.round(card.capitalPlan.cashRequiredCny).toLocaleString('en-US')}`);
  }
  const ip =
    card.patentStatus === 'cleared'
      ? '关键词与外观初筛未见高风险阻断'
      : card.patentStatus === 'cleared_with_notes'
        ? '专利初筛存在需复核提醒项'
        : '部分专利证据待进一步核实';
  return `${bits.length ? `${bits.join('，')}。` : ''}${ip}；采购报价与正式 FTO 仍需下单前人工复核。`.trim();
}

/** 提取前 6 个核心流量词广告明细 */
export function extractAdKeywords(ab) {
  return (Array.isArray(ab?.words) ? ab.words : [])
    .slice()
    .sort((a, b) => (finiteOrNull(b?.monthlySearchVolume) ?? -1) - (finiteOrNull(a?.monthlySearchVolume) ?? -1))
    .slice(0, 6)
    .map((w) => ({
      keyword: String(w?.keyword ?? ''),
      monthlySearchVolume: finiteOrNull(w?.monthlySearchVolume),
      organicRatioPct: finiteOrNull(w?.organicRatioPct),
      adRatioPct: finiteOrNull(w?.adRatioPct),
      cpc: finiteOrNull(w?.cpc),
      cvrPct: finiteOrNull(w?.cvrPct),
      costPerOrder: finiteOrNull(w?.costPerOrder),
      acosDerived: finiteOrNull(w?.acosDerived),
      clickSharePct: finiteOrNull(w?.clickSharePct),
    }))
    .filter((w) => w.keyword);
}
