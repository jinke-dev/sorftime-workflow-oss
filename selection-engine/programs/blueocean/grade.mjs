// @ts-check
// grade.mjs — 合格候选的 A/B/C 等级 + 淘汰品判定（2026-12-18 定调；2026-12-28 用户改口径）
//
// 2026-12-21 口径：A/B/C/D 曾经是“要留意的事项数”：真缺口 + 警示结论各算 1 项
// （外观 B、弱相关在权、B 级报价、广告账 watch 各至多 1 项）；A=0、B=1、C=2、D=3+。
// 2026-12-28 用户定调：取消 D 级。缺口/提醒合计 3 项及以上，或红牌（外观在权视觉判 A 等高风险）
// 不再给候选等级，直接定为“淘汰品”（letter=null, eliminated=true），走淘汰流程、不进最终候选。
// 只剩 A=0、B=1、C=2 三档候选等级；淘汰品含“3 项以上要留意”和“红牌高风险”两类。
// 查实的结论不叫证据缺口：外观风险/弱相关/广告账 watch 计入要留意项数，进 `conclusions`；
// 2026-12-28 二次定调：核价未核实（B 级参考价）不再计入要留意项数，也不进 `conclusions`，
// 只作提醒展示（与 1688 库存 0 同口径，不计 gapCount/warningCount/totalFlags）。真缺口进 `gaps`。
import {canonicalStage, stageOfGapCode} from './stage-review.mjs';
import {normalizeAccountReminders} from './account.mjs';
import {
  collectAdBudgetGaps,
  collectImageCoverageGaps,
  collectImageRiskStatusGaps,
  collectKeywordPatentGaps,
  collectQuoteAccountGaps,
  collectUtilityClaimGaps,
} from './grade-gap-collect.mjs';

export const GRADE_LETTERS = Object.freeze(['A', 'B', 'C']);
export const ELIMINATED_LABEL = '淘汰品';
/** 淘汰品原因码：3 项以上要留意 / 红牌高风险 */
export const ELIMINATED_REASON = Object.freeze({
  FLAGS: 'ELIMINATED_FLAGS_3PLUS',
  HIGH_RISK: 'ELIMINATED_HIGH_RISK',
});

const ACCOUNT_DERIVED_TEXT = Object.freeze({
  MARGIN_UNKNOWN: '毛利',
  NET_AFTER_AD_UNKNOWN: '扣广告后利润',
  FIRST_ORDER_CASH_UNKNOWN: '首单预算',
});
const ACCOUNT_MISSING_TEXT = Object.freeze({
  duty: '关税',
  freight: '头程',
  goods: '拿货价',
  unitPriceCny: '拿货价',
  weightKg: '重量',
  exchangeRate: '汇率',
});
const CONCLUSION_CODES = new Set([
  'QUOTE_B_GRADE',
  'PATENT_IMAGE_RISK',
  'PATENT_NO_RELEVANT_FOUND',
  'PATENT_UTILITY_AUTO_CLEARED',
  'AD_WATCH',
]);

/** 证据等级只数真缺口；结论另列。 */
const isConclusion = (g, weakHits = 0) =>
  CONCLUSION_CODES.has(g.code) ||
  (g.code === 'PATENT_WEAK' && !g.coverageLimited && !g.lookupFailed && !g.keywordUnknown && weakHits > 0);

/**
 * 同一个根因只扣一次等级。
 * 成本算不出时，毛利、扣广告后利润、首单预算会跟着算不出；这些全部保留为根因下面的连带项，
 * 不再各占一个缺口。缺汇率是独立原因，有它就不合并首单预算缺口。
 */
function collapseAccountCascade(gaps, candidate) {
  const cost = gaps.find((g) => g.code === 'COST_INCOMPLETE' && canonicalStage(g.stage) === 'account');
  if (!cost) return gaps;
  const absorbable = new Set(['MARGIN_UNKNOWN', 'NET_AFTER_AD_UNKNOWN']);
  const fx = candidate?.firstOrder?.fx;
  const fxKnown = fx?.ok === true && Number.isFinite(Number(fx?.rate)) && Number(fx.rate) > 0;
  if (fxKnown) absorbable.add('FIRST_ORDER_CASH_UNKNOWN');
  const absorbed = gaps.filter((g) => canonicalStage(g.stage) === 'account' && absorbable.has(g.code));
  if (!absorbed.length) return gaps;
  const missing = (Array.isArray(candidate?.account?.missing) ? candidate.account.missing : [])
    .map((x) => String(x ?? '').trim())
    .filter(Boolean);
  const missingLabel = missing.length ? `（缺${missing.map((x) => ACCOUNT_MISSING_TEXT[x] ?? x).join('、')}）` : '';
  cost.text = `成本算不全${missingLabel}；同一原因连带 ${absorbed
    .map((g) => ACCOUNT_DERIVED_TEXT[g.code] ?? g.code)
    .join('、')}也算不出，只扣 1 项，不重复扣`;
  cost.absorbedCodes = absorbed.map((g) => g.code);
  return gaps.filter((g) => !absorbed.includes(g));
}

/**
 * @param {object} c 蓝海候选（已有 account / adBill / patentStatus / patentImage / supplyStatus / adEstimate 等）
 * @returns {Record<string, any>}
 */
export function gradeCandidate(c = {}) {
  const gaps = [];
  const add = (code, text, stage = null, extra = null) => {
    const where = canonicalStage(stage) ?? stageOfGapCode(code);
    const existing = gaps.find((g) => g.code === code && canonicalStage(g.stage) === where);
    if (existing) {
      if (!existing.stage && where) existing.stage = where;
      return;
    }
    gaps.push({code, text, ...(extra ?? {}), ...(where ? {stage: where} : {})});
  };
  const adLevel = c.adBill?.level ?? 'unknown';
  const adEstimateValue = Number(c.adEstimate?.adCostPerOrderUsd);
  const adEstimateOk =
    c.adEstimate?.estimated === true &&
    c.adEstimate?.adCostPerOrderUsd !== null &&
    c.adEstimate?.adCostPerOrderUsd !== undefined &&
    Number.isFinite(adEstimateValue) &&
    adEstimateValue > 0;
  // 完整广告账 unknown 且主词没给出正数估算：后面只记一条 AD_NOT_ESTIMABLE，
  // 不再把“扣广告后利润算不出”当第二个缺口重复扣（同一根因）。
  // addSoftGap(finalAcc) 会先把它写进 gradingGaps，所以早先的 gradingGaps 也要跳过。
  const adSourceDisabled =
    (Array.isArray(c.gradingGaps) &&
      c.gradingGaps.some((g) => g?.code === 'AD_SOURCE_UNSUPPORTED' || g?.code === 'AD_AUDIT_DISABLED')) ||
    (c.adValidation?.status === 'pending' && /非美国站|不支持|已关闭/.test(String(c.adValidation?.reason ?? '')));
  const adEstimateUnavailable = adSourceDisabled || (adLevel === 'unknown' && c.adEstimate != null && !adEstimateOk);
  // 2026-12-21 用户定调：缺证据不再转人工，也不一刀切淘汰；每一步留下的缺口都带进等级。
  // 2026-12-28：累计 3 项以上或红牌改判淘汰品，由调用方转入淘汰流程。
  for (const gap of Array.isArray(c.gradingGaps) ? c.gradingGaps : []) {
    if (!gap?.code) continue;
    // 这两项由下面按当前证据重算；旧快照里的文案（“写进证据缺口”）不能带回来。
    if (gap.code === 'QUOTE_B_GRADE' || gap.code === 'PATENT_IMAGE_RISK') continue;
    if (gap.code === 'NET_AFTER_AD_UNKNOWN' && adEstimateUnavailable) continue;
    add(String(gap.code), String(gap.text ?? gap.reason ?? gap.code), gap.stage);
  }

  collectQuoteAccountGaps(c, add, gaps, adEstimateUnavailable);
  collectAdBudgetGaps(c, add, gaps, {adEstimateOk, adEstimateUnavailable, adLevel});
  const weakHits = collectKeywordPatentGaps(c, add, gaps);
  const image = collectImageCoverageGaps(c, add);
  collectImageRiskStatusGaps(c, add, gaps, image);
  collectUtilityClaimGaps(c, add);

  // 2026-12-25 用户定调：1688 接口显示库存 0 不作为评级项，只作提醒（不计 gapCount/warningCount）
  // 2026-12-28 二次定调：核价未核实（B 级参考价）同样只作提醒，不再计要留意项数、不再列进已核实结论
  const allConclusions = gaps.filter((g) => isConclusion(g, weakHits));
  const quoteBReminders = allConclusions
    .filter((g) => g.code === 'QUOTE_B_GRADE')
    .map((g) => ({code: g.code, text: g.text, ...(g.stage ? {stage: g.stage} : {})}));
  const reminders = [...normalizeAccountReminders(c?.account?.reminders), ...quoteBReminders];
  const conclusions = allConclusions.filter((g) => g.code !== 'QUOTE_B_GRADE');
  const unresolved = gaps.filter((g) => !isConclusion(g, weakHits));
  const collapsed = collapseAccountCascade(unresolved, c);
  const gapCount = collapsed.length;
  const rawGapCount = unresolved.length;
  const evidenceLetter = gapCount === 0 ? 'A' : gapCount === 1 ? 'B' : gapCount === 2 ? 'C' : null;
  const highRisk =
    conclusions.some((g) => g.riskLevel === 'high') ||
    c.patentConfirmedBlocking === true ||
    c.patentStatus === 'paused';
  const canDesign = c?.sellerCapabilities?.design === true;
  const designMitigated = canDesign
    ? conclusions.filter((g) => g.code === 'PATENT_IMAGE_RISK' && g.riskLevel === 'medium')
    : [];
  if (designMitigated.length) {
    reminders.push({
      code: 'PATENT_IMAGE_RISK',
      text: '外观 B 级相似：你具备改款能力，可通过外观改款避让，不计淘汰项',
      stage: 'image',
    });
  }
  const warnings = conclusions.filter(
    (g) =>
      g.riskLevel !== 'high' &&
      !designMitigated.includes(g) &&
      (g.code === 'PATENT_WEAK' ||
        g.code === 'AD_WATCH' ||
        (g.code === 'PATENT_IMAGE_RISK' && g.riskLevel === 'medium')),
  );
  const warningCount = warnings.length;
  const totalFlags = gapCount + warningCount;
  const eliminated = highRisk || totalFlags >= 3;
  const eliminatedType = eliminated ? (highRisk ? 'high_risk' : 'flags') : null;
  const letter = eliminated ? null : totalFlags === 0 ? 'A' : totalFlags === 1 ? 'B' : 'C';
  const label = eliminated
    ? highRisk
      ? `${ELIMINATED_LABEL}（高风险，不推荐）`
      : `${ELIMINATED_LABEL}（${totalFlags} 项要留意）`
    : totalFlags === 0
      ? 'A级（证据齐全）'
      : `${letter}级（${totalFlags} 项要留意）`;
  return {
    letter,
    eliminated,
    eliminatedType,
    evidenceLetter,
    highRisk,
    label,
    estimated: gapCount > 0,
    gapCount,
    warningCount,
    totalFlags,
    ...(rawGapCount !== gapCount ? {rawGapCount} : {}),
    gaps: collapsed,
    conclusionCount: conclusions.length,
    conclusions,
    warnings,
    reminders,
  };
}
