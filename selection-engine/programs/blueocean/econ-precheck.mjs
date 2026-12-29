// econ-precheck.mjs — 入口经济预检（2026-12-19 前移）：不赚钱的品不再花后面的同款/走势/批次钱
//
// 用户定调：先用已有的履约费占比 + 主词广告占比（保守倍数）粗算“佣金 + 履约 + 广告 + 目标毛利”装不装得下，
// 装不下（≥100%，而且还没算拿货成本）的直接在入口淘汰；算得清但不超线的照常往下走。
// 这是自定线预估，不是最终毛利结论：拿货成本、关税、头程要等算账阶段；这里只用已经花过的数据。
// 口径（2026-12-30 去双重扣减）：分两条独立检查——
//   A) 广告前空间：佣金 + 履约 + 目标毛利 ≥ 95% → 淘汰（还没算拿货成本）；
//   B) 扣估算广告后生存空间：估算 TACOS = 主词广告占比 × adFactor（adClickRatio 已知时 clamp 到 [0.35, 1]，否则 0.8），
//      佣金 + 履约 + 估算 TACOS ≥ 95% → 淘汰（还没算拿货成本）。
// 若调用方显式传入 adMultiplier，仍保留旧乘数兼容供对比/测试。
import {referralFor} from '../../economics/amazon-fee-schedule.mjs';

export const ECON_PRECHECK = Object.freeze({
  adMultiplier: 1.5,
  adFactorDefault: 0.8,
  adFactorMin: 0.35,
  adFactorMax: 1,
  maxUsedPct: 95,
  referralFallbackPct: 15,
  basis:
    '自定线预估：独立双轨检查——(A) 佣金+履约+目标毛利 ≥ 95%，(B) 佣金+履约+主词广告占比×有效广告系数(默认 0.8，有 adTrafficRatio 时取 0.35–1) ≥ 95%，满足任一即淘汰（还没算拿货成本）',
});

const numOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const round1 = (v) => Math.round(v * 10) / 10;

/**
 * @param {{price?:number, feePct?:number|null, adSharePct?:number|null, adClickRatio?:number|null, minMarginPct?:number, category?:string|null, adMultiplier?:number|null, site?:string}} input
 * @returns {{checked:boolean, pass:boolean, reason:string, referralPct?:number|null, adEstimatePct?:number|null, remainingPct?:number|null, preAdUsedPct?:number, postAdUsedPct?:number|null, adFactor?:number|null}}
 */
export function econPrecheck({
  price,
  feePct,
  adSharePct = null,
  adClickRatio = null,
  minMarginPct = 20,
  category = null,
  adMultiplier = null,
  site = 'US',
} = {}) {
  const siteCode = String(site ?? 'US').toUpperCase();
  if (siteCode !== 'US') {
    return {
      checked: false,
      pass: true,
      reason: `非美国站（${siteCode}）暂不套用美国 USD 佣金/FBA 阶梯做经济预检`,
    };
  }
  const p = numOrNull(price);
  if (p === null || p <= 0) {
    return {checked: false, pass: true, reason: '没有有效售价，经济预检不判（后面的硬门会处理）'};
  }
  const fee = numOrNull(feePct);
  if (fee === null) {
    return {checked: false, pass: true, reason: '履约费占比没取到，经济预检判不了'};
  }
  let referral = ECON_PRECHECK.referralFallbackPct;
  try {
    const ref = referralFor({category, salePrice: p});
    const rp = numOrNull(ref?.pct);
    if (rp !== null) referral = rp;
  } catch {
    /* 用默认 15% */
  }
  const ad = numOrNull(adSharePct);
  const margin = numOrNull(minMarginPct) ?? 0;
  const feeRounded = round1(fee);
  const preAdUsed = round1(referral + fee + margin);
  if (preAdUsed >= ECON_PRECHECK.maxUsedPct) {
    return {
      checked: true,
      pass: false,
      referralPct: referral,
      adEstimatePct: null,
      remainingPct: round1(100 - preAdUsed),
      preAdUsedPct: preAdUsed,
      postAdUsedPct: null,
      adFactor: null,
      reason: `经济预检不过（广告前）：佣金 ${referral}% + 履约 ${feeRounded}% + 目标毛利 ${margin}% = ${preAdUsed}% ≥ ${ECON_PRECHECK.maxUsedPct}%（还没算拿货成本）`,
    };
  }
  // 主词广告占比缺失时不能按 0 当“已检查通过”，交由后面的广告账判
  if (ad === null) {
    return {
      checked: false,
      pass: true,
      referralPct: referral,
      adEstimatePct: null,
      remainingPct: null,
      preAdUsedPct: preAdUsed,
      postAdUsedPct: null,
      adFactor: null,
      reason: `经济预检判不了：主词广告占比没取到（只算了佣金 ${referral}% + 履约 ${feeRounded}% + 目标毛利 ${margin}% = ${preAdUsed}%）；不按 0 广告下结论`,
    };
  }
  const clickRatioNum = numOrNull(adClickRatio);
  const explicitMult = numOrNull(adMultiplier);
  const adFactor =
    explicitMult !== null
      ? explicitMult
      : clickRatioNum !== null
        ? Math.min(ECON_PRECHECK.adFactorMax, Math.max(ECON_PRECHECK.adFactorMin, clickRatioNum / 100))
        : ECON_PRECHECK.adFactorDefault;
  const adEstimate = round1(Math.max(0, ad) * adFactor);
  const postAdUsed = round1(referral + fee + adEstimate);
  const worstUsed = Math.max(preAdUsed, postAdUsed);
  const remaining = round1(100 - worstUsed);
  const adFactorLabel = round1(adFactor * 100) / 100;
  const adPart =
    explicitMult !== null
      ? `主词广告 ${round1(ad)}%×${adFactorLabel}=${adEstimate}%`
      : `估算广告占比 ${round1(ad)}%×${adFactorLabel}=${adEstimate}%`;
  const parts = [`佣金 ${referral}%`, `履约 ${feeRounded}%`, adPart];
  if (postAdUsed >= ECON_PRECHECK.maxUsedPct) {
    return {
      checked: true,
      pass: false,
      referralPct: referral,
      adEstimatePct: adEstimate,
      remainingPct: round1(100 - postAdUsed),
      preAdUsedPct: preAdUsed,
      postAdUsedPct: postAdUsed,
      adFactor: adFactorLabel,
      reason: `经济预检不过（扣估算广告）：${parts.join(' + ')} = ${postAdUsed}% ≥ ${ECON_PRECHECK.maxUsedPct}%（还没算拿货成本）`,
    };
  }
  return {
    checked: true,
    pass: true,
    referralPct: referral,
    adEstimatePct: adEstimate,
    remainingPct: remaining,
    preAdUsedPct: preAdUsed,
    postAdUsedPct: postAdUsed,
    adFactor: adFactorLabel,
    reason: `经济预检余量 ${remaining}%（广告前 ${preAdUsed}% / 扣估算广告 ${postAdUsed}%：${parts.join(' + ')}）`,
  };
}
