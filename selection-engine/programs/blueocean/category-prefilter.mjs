// category-prefilter.mjs — 类目付费验证前的「结构预筛」（2026-12-25，0 积分，只省不该花的钱，不改任何硬门）
//
// 由头：2026-12-24 US 一轮验 100 个类目（每类目约 category_report 2 + category_trend 25 积分），过闸 45 个，
//   最后只出 4 个候选；榜上行很多死在 变体>6 / 上架>24 月 这类「类目天生结构」的硬门上。
// 口径（自定线，--struct-prefilter-min 可改，0 = 关；默认 1）：
//   · 只用发现阶段已拉回的隐赚榜榜上行（免费字段）看两类「结构性」硬门（有数字才判，缺字段不算「明确不过」）：
//     ① 变体数 > 上限（只看有数字的 variation_count）；② 上架 > 24 个月（online_date 能算时才判）；
//   · 月销/售价/评论/评分等不在这个预筛里判（仍由后面的入口品级门/硬门照旧判）——所以预筛只会跳过
//     「每一行都明确死在变体数或上架年龄上」的类目，不误杀类目、不改任何硬门的判定口径；
//   · 类目里「可能行」= 0 → 验了也不会有候选 → 不送付费类目验证（省 category_report + category_trend 的积分）。
import {ageMonthsOf} from './rules.mjs';
import {sellerTabooReasons} from '../select/seller-taboos.mjs';
import {tabooHits} from './personalize.mjs';
import {certificationFor} from './signals.mjs';

export const STRUCT_PREFILTER_MIN_DEFAULT = 1;

const numOrNull = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** 这一行是否被「结构性」便宜硬门明确挡住（只有变体超限 / 上架 > 上限两种；缺字段不算） */
export function rowBlockedByStructGate(row, limits = {}) {
  const varCount = numOrNull(row?.variation_count);
  const maxVar = numOrNull(limits.maxVariations);
  if (maxVar !== null && varCount !== null && varCount > maxVar) return true;
  const ageMax = numOrNull(limits.ageMaxMonths);
  if (ageMax !== null && row?.online_date) {
    const age = ageMonthsOf(row.online_date, {now: limits.now ?? new Date()});
    if (age !== null && age > ageMax) return true;
  }
  return false;
}

/**
 * 0 积分行级全量可行性预判（用于类目付费验证前过滤与粗排）：
 * 只用免费发现榜字段中**明确存在**的值判价格带/评论/评分/年龄/变体/禁忌/硬认证；
 * 缺字段或 price=0（留给入口有效报价门记账）不算预筛淘汰，避免误隐藏整类目。
 */
export function rowViableForEntry(row, limits = {}) {
  if (rowBlockedByStructGate(row, limits)) return false;
  if (limits.fullEntryCheck) {
    const title = String(row?.title ?? '').trim();
    if (title) {
      if (sellerTabooReasons(title).length) return false;
      if (limits.profile && tabooHits(limits.profile, title).length) return false;
      if (limits.dropCertRequired && limits.site) {
        const cert = certificationFor({title, category: limits.category ?? '', site: limits.site});
        if (cert?.hard?.length) return false;
      }
    }
    const price = numOrNull(row?.price);
    const pMin = numOrNull(limits.priceMin);
    const pMax = numOrNull(limits.priceMax);
    if (price !== null && price > 0) {
      if (pMin !== null && price < pMin) return false;
      if (pMax !== null && price > pMax) return false;
    }
    const rev = numOrNull(row?.rating_count);
    const revMax = numOrNull(limits.reviewMax);
    if (rev !== null && rev >= 0 && revMax !== null && rev > revMax) return false;
    const star = numOrNull(row?.ratings);
    const starMin = numOrNull(limits.ratingMin);
    if (star !== null && star > 0 && starMin !== null && star < starMin) return false;
  }
  return true;
}

/** 榜上这一行能不能当「可能行」（= 没被结构性硬门明确挡住；缺字段按可能行算） */
export function rowPassesStructFit(row, limits = {}) {
  return rowViableForEntry(row, limits);
}

export function structFitRowCount(rows = [], limits = {}) {
  let count = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    if (rowViableForEntry(row, limits)) count += 1;
  }
  return count;
}

/**
 * 把「榜上行没有一条过得了结构/免费可行性预筛」的类目挑出来，不送付费类目验证。
 * @returns {{kept: Array<object>, skipped: Array<object>}}
 */
export function prefilterStructHopelessMarkets(
  markets = [],
  limits = {},
  {minRows = STRUCT_PREFILTER_MIN_DEFAULT} = {},
) {
  const min = Math.max(0, Math.trunc(Number(minRows) || 0));
  const list = Array.isArray(markets) ? markets : [];
  if (min <= 0) return {kept: list, skipped: []};
  const kept = [];
  const skipped = [];
  for (const m of list) {
    const rowLimits = limits.fullEntryCheck ? {...limits, category: m?.name ?? ''} : limits;
    const fit = structFitRowCount(m?.rows ?? [], rowLimits);
    if (fit >= min) kept.push(limits.fullEntryCheck ? {...m, viableRows: fit} : m);
    else skipped.push({...m, structFit: fit, ...(limits.fullEntryCheck ? {viableRows: fit} : {})});
  }
  return {kept, skipped};
}

/** 从本轮 ctx 取当前生效的变体上限 / 上架上限 / 免费硬门 → 跑可行性预筛（run-discovery 接线用；软门槛不当淘汰依据） */
export function structPrefilterForCtx(ctx = {}, {unitCredits = 0} = {}) {
  const minRows = Math.max(0, Math.trunc(Number(ctx?.STRUCT_PREFILTER_MIN ?? STRUCT_PREFILTER_MIN_DEFAULT)) || 0);
  const modes = ctx?.POLICY?.entryGateModes ?? {};
  const limits = {
    ageMaxMonths: modes.ageMaxMonths === 'soft' ? null : ctx?.P_AGE_MAX_MONTHS,
    maxVariations: modes.maxVariationCount === 'soft' ? null : (ctx?.POLICY?.maxVariationCount ?? null),
    priceMin: modes.priceBand === 'soft' ? null : (ctx?.P_PRICE_MIN ?? null),
    priceMax: modes.priceBand === 'soft' ? null : (ctx?.P_PRICE_MAX ?? null),
    reviewMax: ctx?.P_REVIEW_MAX ?? null,
    ratingMin: ctx?.P_RATING_MIN ?? null,
    salesMin: modes.salesBand === 'soft' ? null : (ctx?.P_SALES_MIN ?? null),
    salesMax: modes.salesBand === 'soft' ? null : (ctx?.P_SALES_MAX ?? null),
    isKnownBrand: ctx?.isKnownBrand ?? null,
    profile: ctx?.PROFILE ?? null,
    site: ctx?.SITE ?? null,
    dropCertRequired: Boolean(ctx?.POLICY?.dropCertRequired),
    fullEntryCheck: true,
    now: new Date(),
  };
  const {kept, skipped} = prefilterStructHopelessMarkets(ctx?.allMarkets ?? [], limits, {minRows});
  const note = skipped.length
    ? `   类目结构/可行性预筛：跳过 ${skipped.length} 个类目（0 积分免费行级筛选后可过硬门的榜上行不够 ${minRows} 条），不送付费验证（省约 ${skipped.length * unitCredits} 积分）`
    : '';
  return {kept, skipped, minRows, note};
}

/** 结构预筛跳过的类目摘要（只留字段、不带 rows，避免结果 JSON 变大） */
export function summarizeStructSkipped(skipped = []) {
  return (Array.isArray(skipped) ? skipped : []).map((m) => ({
    nodeId: m?.nodeId ?? null,
    name: m?.name ?? '',
    hits: m?.hits ?? 0,
    rows: m?.rows?.length ?? 0,
    structFit: m?.structFit ?? 0,
  }));
}
