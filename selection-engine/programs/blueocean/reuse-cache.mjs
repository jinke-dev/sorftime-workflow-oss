// reuse-cache.mjs — 蓝海跨轮取数复用（2026-12-28 用户定调：先堵重复扫描与重复深查）
//
// 三层复用，共用 --reuse-days 窗口（默认 7 天；0 = 关闭），全部 0 积分：
//   ① potential_product（隐赚榜）：同站点同参数窗口内复用上次回包，同一方向词不重复扫；
//   ② product_detail（商品详情，1 积分/次）：同站点同 ASIN 窗口内复用上次回包；
//   ③ 已深查候选结论：同站点同 ASIN 窗口内已核过的结论（通过 / 被拒）直接复用，不再重花算账/广告/专利的钱；
//      命中前核对规则指纹（POLICY / 门槛 / 判据版本），指纹变了宁可重核，不拿旧结论蒙新规则；
//      待核（manual，缺证据）不写缓存：下次要能重试补证据，不能把"没查到"钉死。
// 读写缓存失败一律退回现取（不拦流程）；缓存目录 out/cache/blueocean/{potential,detail,verified}/<site>/，
// 与 out/blueocean 轮次目录分开，不进 git、不污染轮次产物。
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {readFresh, writeCache} from '../../platforms/core/response-cache.mjs';
import {arg} from './run-args.mjs';

export const DEFAULT_REUSE_DAYS = 7;
export const MAX_REUSE_DAYS = 90;
/** 判据/等级口径版本：改动 POLICE 之外的判级逻辑时 +1，旧缓存结论自动作废 */
export const REUSE_RULES_VERSION = 1;

/** 解析 --reuse-days：0–90 的数字（0 = 关闭）。非法值抛错，由调用方拦在花钱之前。 */
export function parseReuseDays(raw) {
  if (raw === null || raw === undefined || raw === '') return DEFAULT_REUSE_DAYS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > MAX_REUSE_DAYS) {
    throw new Error(`--reuse-days 必须是 0–${MAX_REUSE_DAYS} 的数字（0 = 关闭跨轮复用），收到：${String(raw)}`);
  }
  return Math.floor(n);
}

/** 命令行 --reuse-days 的值（默认 7 天） */
export function reuseDaysFromArgv() {
  return parseReuseDays(arg('reuse-days', null));
}

/** ctx 里的复用窗口：没给（测试或老 ctx）按 0 = 关闭，行为与改动前完全一致 */
export function reuseDaysOf(ctx) {
  const raw = ctx?.REUSE_DAYS;
  if (raw === null || raw === undefined || raw === '') return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.floor(n), MAX_REUSE_DAYS);
}

const siteDir = (site) => String(site || 'US').toUpperCase();
const hashOf = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);
const fileSafe = (v) => String(v ?? '').replace(/[^0-9A-Za-z_-]/g, '-');

/** 报错字符串/无数据提示不写入复用缓存，避免把一次故障钉死 7 天 */
export function isErrorReusePayload(raw) {
  if (raw === null || raw === undefined) return true;
  if (typeof raw === 'string') {
    return /an error occurred|no data available|no relevant data|暂无相关数据|积分不足|余额不足|insufficient\s+(request\s+)?quota/i.test(
      raw,
    );
  }
  if (typeof raw === 'object' && raw.error) return true;
  return false;
}

export function potentialCacheFile(REPO, site, args) {
  // 参数按 key 排序后再哈希：同一个查询换个字段顺序命中同一份缓存
  return join(
    REPO,
    'out',
    'cache',
    'blueocean',
    'potential',
    siteDir(site),
    `${hashOf(JSON.stringify(stable(args ?? {})))}.json`,
  );
}

export function readPotentialCache(REPO, site, args, {days} = {}) {
  if (!REPO || !(Number(days) > 0)) return null;
  try {
    return readFresh(potentialCacheFile(REPO, site, args), {maxAgeDays: Number(days)});
  } catch {
    return null;
  }
}

export function writePotentialCache(REPO, site, args, raw) {
  if (!REPO || isErrorReusePayload(raw)) return raw;
  try {
    writeCache(potentialCacheFile(REPO, site, args), raw);
  } catch {
    /* 缓存写失败不拦流程 */
  }
  return raw;
}

export function detailCacheFile(REPO, site, asin) {
  return join(REPO, 'out', 'cache', 'blueocean', 'detail', siteDir(site), `${fileSafe(asin)}.json`);
}

export function readDetailCache(REPO, site, asin, {days} = {}) {
  if (!REPO || !asin || !(Number(days) > 0)) return null;
  try {
    const hit = readFresh(detailCacheFile(REPO, site, asin), {maxAgeDays: Number(days)});
    return isErrorReusePayload(hit) ? null : hit;
  } catch {
    return null;
  }
}

export function writeDetailCache(REPO, site, asin, raw) {
  if (!REPO || !asin || isErrorReusePayload(raw)) return raw;
  try {
    writeCache(detailCacheFile(REPO, site, asin), raw);
  } catch {
    /* 缓存写失败不拦流程 */
  }
  return raw;
}

export function variationTrendCacheFile(REPO, site, asin) {
  return join(REPO, 'out', 'cache', 'blueocean', 'variation-trend', siteDir(site), `${fileSafe(asin)}.json`);
}

export function readVariationTrendCache(REPO, site, asin, {days} = {}) {
  if (!REPO || !asin || !(Number(days) > 0)) return null;
  try {
    const hit = readFresh(variationTrendCacheFile(REPO, site, asin), {maxAgeDays: Number(days)});
    return isErrorReusePayload(hit) ? null : hit;
  } catch {
    return null;
  }
}

export function writeVariationTrendCache(REPO, site, asin, raw) {
  if (!REPO || !asin || isErrorReusePayload(raw)) return raw;
  try {
    writeCache(variationTrendCacheFile(REPO, site, asin), raw);
  } catch {
    /* 缓存写失败不拦流程 */
  }
  return raw;
}

export function trafficTermsCacheFile(REPO, site, asin) {
  return join(REPO, 'out', 'cache', 'blueocean', 'traffic-terms', siteDir(site), `${fileSafe(asin)}.json`);
}

export function readTrafficTermsCache(REPO, site, asin, {days} = {}) {
  if (!REPO || !asin || !(Number(days) > 0)) return null;
  try {
    const hit = readFresh(trafficTermsCacheFile(REPO, site, asin), {maxAgeDays: Number(days)});
    return isErrorReusePayload(hit) ? null : hit;
  } catch {
    return null;
  }
}

export function writeTrafficTermsCache(REPO, site, asin, raw) {
  if (!REPO || !asin || isErrorReusePayload(raw)) return raw;
  try {
    writeCache(trafficTermsCacheFile(REPO, site, asin), raw);
  } catch {
    /* 缓存写失败不拦流程 */
  }
  return raw;
}

export function verifiedCacheFile(REPO, site, asin) {
  return join(REPO, 'out', 'cache', 'blueocean', 'verified', siteDir(site), `${fileSafe(asin)}.json`);
}

function stable(v) {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = stable(v[k]);
    return out;
  }
  return v;
}

/** 规则指纹：POLICY + 本轮门槛 + 判据版本；任何一个变了就不复用旧结论 */
export function rulesKeyOf(ctx = {}) {
  const material = {
    v: REUSE_RULES_VERSION,
    policy: ctx.POLICY ?? null,
    gates: ctx.EXPERIMENT_GATES ?? null,
    thresholds: {
      minMarginPct: ctx.MIN_MARGIN_PCT ?? null,
      weightMaxKg: ctx.P_WEIGHT_MAX ?? ctx.POLICY?.maxWeightKg ?? null,
      reviewMax: ctx.P_REVIEW_MAX ?? null,
      salesMin: ctx.P_SALES_MIN ?? null,
      salesMax: ctx.P_SALES_MAX ?? null,
      priceMin: ctx.P_PRICE_MIN ?? null,
      priceMax: ctx.P_PRICE_MAX ?? null,
      ageMaxMonths: ctx.P_AGE_MAX_MONTHS ?? null,
      moqMax: ctx.P_MOQ_MAX ?? null,
    },
  };
  return hashOf(JSON.stringify(stable(material)));
}

/** 写一个已深查结论（只在 passed / rejected 时调用；manual 不写） */
export function writeVerifiedOutcome({REPO, site, asin, outcome, snapshot, rulesKey}) {
  if (!REPO || !asin || !outcome?.status) return false;
  try {
    writeCache(verifiedCacheFile(REPO, site, asin), {
      asin: String(asin),
      outcome,
      rulesKey: rulesKey ?? null,
      snapshot: snapshot ?? null,
    });
    return true;
  } catch {
    return false;
  }
}

/** 读已深查结论：窗口内 + 规则指纹一致才返回 {outcome, snapshot, savedAt}，否则 null */
export function readVerifiedOutcome({REPO, site, asin, days, rulesKey}) {
  if (!REPO || !asin || !(Number(days) > 0)) return null;
  try {
    const payload = readFresh(verifiedCacheFile(REPO, site, asin), {maxAgeDays: Number(days)});
    if (!payload || !payload.outcome?.status) return null;
    if (rulesKey && payload.rulesKey !== rulesKey) return null;
    return payload;
  } catch {
    return null;
  }
}
