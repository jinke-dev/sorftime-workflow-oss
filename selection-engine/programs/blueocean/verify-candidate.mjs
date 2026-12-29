// verify-candidate.mjs — 单候选从算账到专利的全链路（2026-12-21 从 blueocean.mjs 拆出，行为不变，新增接续计划读取）
import {analyzeDemand} from './demand-analysis.mjs';
import {addSoftGap} from './grade-gaps.mjs';
import {salesBandReason} from './rules.mjs';
import {ageMonthsOf} from './rules.mjs';
import {buildPatentDeepReview} from './auto-patent-deep.mjs';
import {runAutoPatentUtilityDeep} from './auto-patent-deep-run.mjs';
import {ELIMINATED_REASON, gradeCandidate as computePreImageGrade} from './grade.mjs';

/**
 * 2026-12-24 花钱顺序：进价格最贵的专利核查之前，用便宜字段再核一次用户硬门（月销带 / 上架月数）。
 * 主链本来就是 1688 算账→广告账→最终账→预算→关键词专利→外观专利；这里补的是最后一道廉价复核，
 * 防止入口后字段被改/漏检的品仍去烧 450 图搜 + 150/件法律状态。只核原先的线，不放宽也不新增线。
 */
export function cheapGateBeforePatent(p, runtime) {
  const modes = runtime?.POLICY?.entryGateModes ?? {};
  if (modes.salesBand !== 'soft') {
    const why = salesBandReason(p?.sales, {
      salesMin: runtime?.P_SALES_MIN ?? null,
      salesMax: runtime?.P_SALES_MAX ?? null,
    });
    if (why) return `专利前便宜硬门复核：${why}`;
  }
  if (modes.ageMaxMonths !== 'soft') {
    const max = runtime?.P_AGE_MAX_MONTHS;
    if (max !== null && max !== undefined) {
      const rawAge = p?.ageMonths;
      const age =
        rawAge === null || rawAge === undefined || rawAge === ''
          ? ageMonthsOf(p?.onlineDate, {now: new Date()})
          : Number(rawAge);
      if (age === null || !Number.isFinite(age) || age > Number(max))
        return `专利前便宜硬门复核：上架 ${age ?? '缺'} 个月 > ${max} 个月`;
    }
  }
  return null;
}

/**
 * 完整广告账 unknown 时的主词估算。
 * 只有 account.adCostPerOrder 是有限正数，才算“有估算”；没有就不能把 0 或 null 写成估算值，
 * 文案要说“主词也估不出”，而不是“按主词广告估算”（2026-12-21 B0HP1 用户指出）。
 */
export function adEstimateForUnknownBill({account = {}, adBill = {}} = {}) {
  const raw = account?.adCostPerOrder;
  const value = raw === null || raw === undefined || raw === '' ? null : Number(raw);
  const estimated = Number.isFinite(value) && value > 0;
  return {
    estimated,
    source: estimated ? 'keyword' : null,
    adCostPerOrderUsd: estimated ? value : null,
    reason: (adBill.reasons ?? []).join('；') || '广告账没查成',
    note: estimated
      ? '广告账不完整，按主词广告估算继续；只能评为 B/C 级（累计 3 项以上或红牌即淘汰品），不能写成已验证'
      : '完整广告账缺数据，主词也估不出；按缺口继续，不能写成已验证',
  };
}

export function createVerifyPhases(runtime) {
  const {
    beginSpan,
    endSpan,
    hasEntryGate,
    refreshBalanceIfSpent,
    accountScreen,
    adsScreen,
    finalizeAccountAfterAds,
    capitalSnapshotFor,
    budgetScreen,
    keywordPatentScreen,
    imagePatentScreen,
    gradeCandidate,
  } = runtime;

  const getPlan = (p) =>
    runtime.RESUME_PLAN?.get(String(p.asin ?? '')) ??
    runtime.INHERIT_PLAN?.get(String(p.asin ?? '')) ??
    runtime.REUSE_PLAN?.get(String(p.asin ?? '')) ??
    null;

  async function verifyCheapPhase(p, state) {
    const plan = getPlan(p);
    if (plan?.result) return {done: true, result: plan.result};
    p.gradingGaps = Array.isArray(plan?.gaps) ? plan.gaps.map((g) => ({...g})) : [];
    // 存入卖家能力快照，保证 qualificationOf 重算等级时与 verifyCandidate 完全一致
    if (runtime.PROFILE?.capabilities && !p.sellerCapabilities) {
      p.sellerCapabilities = {...runtime.PROFILE.capabilities};
    }
    if (!hasEntryGate(p)) {
      return {
        done: true,
        result: {
          status: 'manual',
          stage: 'entry',
          reason: '入口准入凭证缺失，拒绝付费核查',
          reasonCodes: ['ENTRY_GATE_MISSING'],
        },
      };
    }
    await refreshBalanceIfSpent();
    if (!plan?.skipAccount) {
      const accSpan = beginSpan('candidate_account_before_ads', {asin: p.asin});
      const acc = await accountScreen(p, state, {beforeAds: true});
      endSpan(accSpan, {data: {status: acc.status}});
      const accStop = stopOrRecordGap(p, acc);
      if (accStop) return {done: true, result: accStop};
      await refreshBalanceIfSpent();
    }
    if (!plan?.skipAds) {
      const adsSpan = beginSpan('candidate_ads_audit', {asin: p.asin});
      const ads = await adsScreen(p, state);
      endSpan(adsSpan, {data: {status: ads.status}});
      const adsStop = stopOrRecordGap(p, ads);
      if (adsStop) return {done: true, result: adsStop};
      await refreshBalanceIfSpent();
    }
    if (p.adBill) p.demand = analyzeDemand(p);
    const finalAccSpan = beginSpan('candidate_account_after_ads', {asin: p.asin});
    const finalAcc = finalizeAccountAfterAds(p);
    endSpan(finalAccSpan, {data: {status: finalAcc.status}});
    const finalStop = stopOrRecordGap(p, finalAcc);
    if (finalStop) return {done: true, result: finalStop};
    const settleStop = applyCommercialSettlements(p, {capitalSnapshotFor, budgetScreen});
    if (settleStop) return {done: true, result: settleStop};
    const cheapBlock = cheapGateBeforePatent(p, runtime);
    if (cheapBlock) {
      return {
        done: true,
        result: {status: 'rejected', stage: 'entry', reason: cheapBlock, reasonCodes: ['PRE_PATENT_CHEAP_GATE']},
      };
    }
    return {done: false};
  }

  async function verifyPatentPhase(p, state) {
    const plan = getPlan(p);
    if (plan?.result) return plan.result;
    if (runtime.PROFILE?.capabilities && !p.sellerCapabilities) {
      p.sellerCapabilities = {...runtime.PROFILE.capabilities};
    }
    await refreshBalanceIfSpent();
    const keywordSpan = beginSpan('candidate_keyword_patent', {asin: p.asin});
    const kw = await keywordPatentScreen(p, state);
    endSpan(keywordSpan, {data: {status: kw.status}});
    const autoDeepOn = runtime.AUTO_PATENT_DEEP !== false && runtime.AUTO_PATENT_DEEP !== 'off';
    const utilityReview = runtime.UTILITY_REVIEW ?? null;
    const refreshDeepReview = (run = null) => {
      if (autoDeepOn) p.patentDeepReview = buildPatentDeepReview(p, {autoEnabled: true, run, utilityReview});
    };
    const kwStop = applyKeywordOutcome(p, kw, refreshDeepReview);
    if (kwStop) return kwStop;
    // 2026-12-24 用户定调：有关键词在权未闭合疑点的品，定级前自动做权利要求全文深审。
    let autoDeepRun = null;
    if (autoDeepOn) {
      const deepOutcome = await runAutoPatentDeepStage({
        p,
        runtime,
        state,
        beginSpan,
        endSpan,
        refreshDeepReview,
      });
      autoDeepRun = deepOutcome.autoDeepRun;
      if (deepOutcome.stop) return deepOutcome.stop;
    }
    // 外观图搜前止损（2026-12-30）：进图搜前已经 ≥3 项要留意或红牌高危时，不再白烧 450–900 积分图搜
    if (!plan?.skipImage) {
      const preImg = computePreImageGrade(p);
      if (preImg.highRisk || preImg.totalFlags >= 3) {
        p.grade = preImg;
        refreshDeepReview(autoDeepRun);
        return {
          status: 'rejected',
          stage: 'grade',
          reason: preImg.label,
          reasonCodes: [preImg.eliminatedType === 'high_risk' ? ELIMINATED_REASON.HIGH_RISK : ELIMINATED_REASON.FLAGS],
        };
      }
      await refreshBalanceIfSpent();
      const imageSpan = beginSpan('candidate_image_patent', {asin: p.asin});
      const img = await imagePatentScreen(p, state);
      endSpan(imageSpan, {data: {status: img.status}});
      const imgStop = applyImageOutcome(p, img);
      if (imgStop) {
        refreshDeepReview(autoDeepRun);
        return imgStop;
      }
    }
    p.grade = gradeCandidate(p);
    refreshDeepReview(autoDeepRun);
    if (p.grade.eliminated) {
      return {
        status: 'rejected',
        stage: 'grade',
        reason: p.grade.label,
        reasonCodes: [p.grade.eliminatedType === 'high_risk' ? ELIMINATED_REASON.HIGH_RISK : ELIMINATED_REASON.FLAGS],
      };
    }
    return {status: 'passed', stage: 'account', reason: p.grade.label};
  }

  async function verifyCandidate(p, state) {
    const candidateSpan = beginSpan('candidate_verify', {
      asin: p.asin,
      market: p.market,
      title: String(p.title ?? '').slice(0, 120),
    });
    let candidateError = null;
    try {
      const cheap = await verifyCheapPhase(p, state);
      if (cheap.done) return cheap.result;
      return await verifyPatentPhase(p, state);
    } catch (err) {
      candidateError = String(err?.message ?? err).slice(0, 300);
      throw err;
    } finally {
      endSpan(candidateSpan, candidateError ? {status: 'error', data: {error: candidateError}} : {});
    }
  }

  return {verifyCheapPhase, verifyPatentPhase, verifyCandidate};
}

export function createVerifyCandidate(runtime) {
  return createVerifyPhases(runtime).verifyCandidate;
}

function stopOrRecordGap(p, res) {
  if (res.status === 'rejected' || res.status === 'unchecked') return res;
  if (res.status !== 'pass') addSoftGap(p, res);
  return null;
}

function applyCommercialSettlements(p, {capitalSnapshotFor, budgetScreen}) {
  // 放在算账定稿之后读，才不会把中间态/旧快照里的 0 当主词估算值。
  if (p.adBill?.level === 'unknown') p.adEstimate = adEstimateForUnknownBill({account: p.account, adBill: p.adBill});
  if (!p.capital) p.capital = capitalSnapshotFor(p);
  const budget = budgetScreen(p);
  if (budget) {
    if (budget.status === 'rejected' || budget.status === 'unchecked') return budget;
    addSoftGap(p, budget);
  }
  if (p.account?.level === 'watch' && (p.account.reasons ?? []).some((r) => String(r).includes('库存'))) {
    p.supplyStatus = 'pending';
  }
  p.commercialStatus = p.economicsStatus === 'passed' && p.commercialBudget?.status === 'passed' ? 'pass' : 'graded';
  return null;
}

function applyKeywordOutcome(p, kw, refreshDeepReview) {
  if (kw.status === 'rejected' || kw.status === 'unchecked') {
    if (kw.status === 'unchecked' && !p.patentStatus) p.patentStatus = 'unchecked';
    refreshDeepReview(null);
    return kw;
  }
  if (kw.status === 'paused') {
    p.patentConfirmedBlocking = true;
    p.patentStatus = 'paused';
    refreshDeepReview(null);
    return {
      status: 'rejected',
      stage: 'keyword',
      reason: kw.reason ?? '关键词命中强相关在权专利',
      reasonCodes: ['PATENT_CONFIRMED_BLOCKING'],
    };
  }
  if (kw.status !== 'pass') {
    addSoftGap(p, kw);
    if (!['cleared', 'cleared_with_notes'].includes(p.patentStatus)) p.patentStatus = 'graded';
  }
  return null;
}

async function runAutoPatentDeepStage({p, runtime, state, beginSpan, endSpan, refreshDeepReview}) {
  const deepSpan = beginSpan('candidate_patent_auto_deep', {asin: p.asin});
  let autoDeepRun;
  try {
    autoDeepRun = await runAutoPatentUtilityDeep(p, runtime, {state});
  } catch (err) {
    autoDeepRun = {triggered: false, note: `自动深审异常未跑成：${String(err?.message ?? err).slice(0, 80)}`};
    p.patentUtilityPending = true;
    if (!['cleared', 'cleared_with_notes'].includes(p.patentStatus)) p.patentStatus = 'graded';
    addSoftGap(p, {
      stage: 'keyword',
      reason: `自动权利要求深审异常未完成：${String(err?.message ?? err).slice(0, 60)}，按未闭合缺口继续`,
      reasonCodes: ['PATENT_UTILITY_REVIEW_REQUIRED'],
    });
  }
  endSpan(deepSpan, {data: {triggered: Boolean(autoDeepRun?.triggered), blocked: Boolean(autoDeepRun?.blocked)}});
  // 深审一结束立即挂载（后续外观早退或阻断淘汰都不丢已发生的深审记录）
  refreshDeepReview(autoDeepRun);
  if (autoDeepRun?.blocked) {
    // 深审已确认在权专利全覆盖风险：直接走原生淘汰，不烧后续外观图搜的钱。
    return {
      autoDeepRun,
      stop: {
        status: 'rejected',
        stage: 'keyword',
        reason: autoDeepRun.blockReason,
        reasonCodes: ['PATENT_CONFIRMED_BLOCKING'],
      },
    };
  }
  return {autoDeepRun, stop: null};
}

function applyImageOutcome(p, img) {
  if (img.status === 'rejected' || img.status === 'unchecked') return img;
  if (img.status !== 'pass') {
    addSoftGap(p, img);
    if (!['cleared', 'cleared_with_notes'].includes(p.patentStatus)) p.patentStatus = 'graded';
  }
  return null;
}
