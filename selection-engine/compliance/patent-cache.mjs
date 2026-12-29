// @ts-check
// compliance/patent-cache.mjs — 专利检索与详情共享磁盘缓存（防重复烧 patent_search / patent_request 积分）
// 路径遵循 process.env.SORFTIME_CACHE_DIR（离线测试由 _offline.mjs 隔离到临时目录），默认 <REPO_ROOT>/out/cache。
// 报错文本、无数据文本、额度不足提示一律不写缓存。

import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {REPO_ROOT} from '../audit/raw-log-store.mjs';
import {writeCache} from '../platforms/core/response-cache.mjs';

export const PATENT_DETAIL_TTL_DAYS = 30;
export const PATENT_DETAIL_EXPIRED_TTL_DAYS = 90;
export const PATENT_SEARCH_TTL_DAYS = 14;

/** @param {unknown} v */
function stable(v) {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = stable(/** @type {Record<string, unknown>} */ (v)[k]);
    return out;
  }
  return v;
}

export function patentCacheRoot() {
  return process.env.SORFTIME_CACHE_DIR || join(REPO_ROOT, 'out', 'cache');
}

/** 是否是错误/空数据/额度提示等不可缓存回包
 * @param {unknown} raw
 */
export function isUncacheablePatentPayload(raw) {
  if (raw === null || raw === undefined) return true;
  if (raw instanceof Error) return true;
  if (typeof raw === 'string') return true;
  if (typeof raw === 'object') {
    const rec = /** @type {Record<string, unknown>} */ (raw);
    if (rec.__dryRun || rec.error || rec.ok === false) return true;
    if (typeof rec.data === 'string') return true;
    if (rec.data === null || rec.data === undefined) {
      // 扁平详情对象（无 data 包装）若带公开号/法律状态则仍可缓存
      const hasDetailFields =
        'legal_status' in rec || 'legalStatus' in rec || 'status' in rec || 'publication_no' in rec;
      if (!hasDetailFields) return true;
    }
  }
  return false;
}

/** @param {string} pubNo */
export function patentDetailCacheFile(pubNo) {
  const safe = String(pubNo ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Za-z_-]/g, '-');
  return join(patentCacheRoot(), 'patent-detail', `${safe}.json`);
}

/** @param {unknown} raw */
function isExpiredStatusRaw(raw) {
  if (!raw || typeof raw !== 'object') return false;
  const rec = /** @type {Record<string, unknown>} */ (raw);
  const d =
    rec.data && typeof rec.data === 'object' && !Array.isArray(rec.data)
      ? /** @type {Record<string, unknown>} */ (rec.data)
      : rec;
  const s = d.legal_status ?? d.legalStatus ?? d.status ?? d.law_status ?? null;
  if (s === 1 || s === 4 || s === '1' || s === '4') return true;
  return /(expir|失效|过期|届满|终止|未缴年费|lapsed)/i.test(String(s ?? ''));
}

/**
 * 读专利详情磁盘缓存（过期专利延长 TTL 至 90 天，其余 30 天）。
 * @param {string} pubNo
 * @param {{now?: number, maxAgeDays?: number, expiredAgeDays?: number}} [opts]
 */
export function readPatentDetailCache(
  pubNo,
  {now = Date.now(), maxAgeDays = PATENT_DETAIL_TTL_DAYS, expiredAgeDays = PATENT_DETAIL_EXPIRED_TTL_DAYS} = {},
) {
  if (process.env.SORFTIME_PATENT_CACHE === 'off') return null;
  const clean = String(pubNo ?? '').trim();
  if (!clean) return null;
  const file = patentDetailCacheFile(clean);
  if (!existsSync(file)) return null;
  try {
    const rec = JSON.parse(readFileSync(file, 'utf8'));
    if (!rec || rec.savedAt === undefined || rec.payload === undefined) return null;
    if (isUncacheablePatentPayload(rec.payload)) return null;
    const ttlDays = isExpiredStatusRaw(rec.payload) ? expiredAgeDays : maxAgeDays;
    const ageMs = now - Date.parse(rec.savedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > ttlDays * 86400000) return null;
    return rec.payload;
  } catch {
    return null;
  }
}

/**
 * 写专利详情磁盘缓存（错误/空数据跳过）。
 * @param {string} pubNo
 * @param {unknown} raw
 */
export function writePatentDetailCache(pubNo, raw) {
  if (process.env.SORFTIME_PATENT_CACHE === 'off') return raw;
  const clean = String(pubNo ?? '').trim();
  if (!clean || isUncacheablePatentPayload(raw)) return raw;
  try {
    writeCache(patentDetailCacheFile(clean), raw);
  } catch {
    /* 缓存写失败不拦流程 */
  }
  return raw;
}

/**
 * @param {string} tool
 * @param {unknown} args
 */
export function patentSearchCacheFile(tool, args) {
  const key = JSON.stringify(stable({tool: String(tool ?? ''), args: args ?? {}}));
  const hash = createHash('sha1').update(key).digest('hex').slice(0, 16);
  return join(patentCacheRoot(), 'patent-search', `${hash}.json`);
}

/**
 * 读专利检索磁盘缓存（默认 14 天）。
 * @param {string} tool
 * @param {unknown} args
 * @param {{now?: number, maxAgeDays?: number}} [opts]
 */
export function readPatentSearchCache(tool, args, {now = Date.now(), maxAgeDays = PATENT_SEARCH_TTL_DAYS} = {}) {
  if (process.env.SORFTIME_PATENT_CACHE === 'off') return null;
  const file = patentSearchCacheFile(tool, args);
  if (!existsSync(file)) return null;
  try {
    const rec = JSON.parse(readFileSync(file, 'utf8'));
    if (!rec || rec.savedAt === undefined || rec.payload === undefined) return null;
    if (isUncacheablePatentPayload(rec.payload)) return null;
    const ageMs = now - Date.parse(rec.savedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > maxAgeDays * 86400000) return null;
    return rec.payload;
  } catch {
    return null;
  }
}

/**
 * 写专利检索磁盘缓存（错误/空数据跳过）。
 * @param {string} tool
 * @param {unknown} args
 * @param {unknown} raw
 */
export function writePatentSearchCache(tool, args, raw) {
  if (process.env.SORFTIME_PATENT_CACHE === 'off') return raw;
  if (isUncacheablePatentPayload(raw)) return raw;
  try {
    writeCache(patentSearchCacheFile(tool, args), raw);
  } catch {
    /* 缓存写失败不拦流程 */
  }
  return raw;
}
