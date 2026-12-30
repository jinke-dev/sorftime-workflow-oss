// @ts-check
// web/reports-index.mjs — 报告索引与安全路径解析（严格限制在 out/ 目录内，防路径穿越）
import {existsSync, readdirSync, readFileSync, realpathSync, statSync} from 'node:fs';
import {isAbsolute, join, relative, resolve, sep} from 'node:path';

const toSlash = (p) => p.replace(/\\/g, '/');

const SITE_LABELS = Object.freeze({
  US: '美国站',
  GB: '英国站',
  DE: '德国站',
  JP: '日本站',
  CA: '加拿大站',
  FR: '法国站',
  IT: '意大利站',
  ES: '西班牙站',
  MX: '墨西哥站',
  AU: '澳洲站',
  IN: '印度站',
  BR: '巴西站',
  AE: '阿联酋站',
  SA: '沙特站',
  SG: '新加坡站',
  MY: '马来站',
  TH: '泰国站',
  VN: '越南站',
  PH: '菲律宾站',
  ID: '印尼站',
  TW: '台湾站',
  EU: '欧洲站',
});

export const CURRENCY_SYMBOLS = Object.freeze({
  USD: '$',
  GBP: '£',
  EUR: '€',
  JPY: '¥',
  CAD: 'C$',
  SGD: 'S$',
  MXN: 'MX$',
  AUD: 'A$',
  BRL: 'R$',
  MYR: 'RM',
  THB: '฿',
  VND: '₫',
  PHP: '₱',
  IDR: 'Rp',
  TWD: 'NT$',
  INR: '₹',
  AED: 'AED ',
  SAR: 'SAR ',
});

const SITE_TO_CURRENCY = Object.freeze({
  US: 'USD',
  GB: 'GBP',
  DE: 'EUR',
  FR: 'EUR',
  IT: 'EUR',
  ES: 'EUR',
  EU: 'EUR',
  JP: 'JPY',
  CA: 'CAD',
  SG: 'SGD',
  MX: 'MXN',
  AU: 'AUD',
  BR: 'BRL',
  MY: 'MYR',
  TH: 'THB',
  VN: 'VND',
  PH: 'PHP',
  ID: 'IDR',
  TW: 'TWD',
  IN: 'INR',
  AE: 'AED',
  SA: 'SAR',
});

const PLAT_LABELS = Object.freeze({
  amazon: '',
  walmart: 'Walmart ',
  tiktok: 'TikTok ',
  temu: 'Temu ',
  shopee: 'Shopee ',
});

function formatHumanDate(day) {
  const m = String(day ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[2])}月${Number(m[3])}日` : '';
}

function collectPreviewImages(items, limit = 3) {
  const out = [];
  for (const item of Array.isArray(items) ? items : []) {
    const img = safeHttpUrl(item?.image ?? item?.mainImage ?? item?.picUrl);
    if (img && !out.includes(img)) out.push(img);
    if (out.length >= limit) break;
  }
  return out;
}

/** 仅允许 http/https 图片或商品链接，防止 javascript: 等协议注入 */
function safeHttpUrl(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : null;
}

const finiteOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function safeReadJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function safeReaddir(dir) {
  try {
    return readdirSync(dir, {withFileTypes: true});
  } catch {
    return [];
  }
}

function mtimeOf(file) {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

/** 严格将相对路径解析到 outRoot 内部；越界、空字节或绝对路径一律返回 null */
export function resolveSafeOutFile(outRoot, relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) return null;
  if (relPath.includes('\0') || isAbsolute(relPath) || /^[A-Za-z]:/.test(relPath)) return null;
  const cleaned = relPath.replace(/\\/g, '/');
  if (cleaned.split('/').some((seg) => seg === '..')) return null;
  const rootAbs = resolve(outRoot);
  const target = resolve(rootAbs, cleaned);
  if (target !== rootAbs && !target.startsWith(`${rootAbs}${sep}`)) return null;
  if (existsSync(target) && existsSync(rootAbs)) {
    const rootReal = realpathSync(rootAbs);
    const targetReal = realpathSync(target);
    if (targetReal !== rootReal && !targetReal.startsWith(`${rootReal}${sep}`)) return null;
  }
  return target;
}

function indexBlueocean(outRoot, out) {
  const dir = join(outRoot, 'blueocean');
  for (const ent of safeReaddir(dir)) {
    if (!ent.isDirectory()) continue;
    const fullDir = join(dir, ent.name);
    const jsonPath = join(fullDir, 'blueocean.json');
    const htmlPath = join(fullDir, 'report.html');
    const mdPath = join(fullDir, 'blueocean.md');
    if (!existsSync(jsonPath) && !existsSync(htmlPath) && !existsSync(mdPath)) continue;
    const j = existsSync(jsonPath) ? safeReadJson(jsonPath) : null;
    const dayMatch = ent.name.match(/^(\d{4}-\d{2}-\d{2})-(US|GB|DE)-/);
    const siteCode = String(dayMatch?.[2] ?? j?.profile?.site ?? 'US').toUpperCase();
    const dayStr = dayMatch?.[1] ?? (typeof j?.generatedAt === 'string' ? j.generatedAt.slice(0, 10) : '');
    const modeMatch = ent.name.match(/-(铺货|精铺|精品|品牌化)(?:-\d+)?$/);
    const modeLabel = modeMatch ? ` · ${modeMatch[1]}` : '';
    const humanDay = formatHumanDate(dayStr);
    const displayTitle = `${SITE_LABELS[siteCode] ?? siteCode}蓝海选品${humanDay ? ` · ${humanDay}` : ''}${modeLabel}`;
    const picksCount = Array.isArray(j?.picks) ? j.picks.length : null;
    const incomplete = j?.completion?.status === 'incomplete' || j?.queue?.stop === 'credit_budget';
    const refFile = existsSync(jsonPath) ? jsonPath : existsSync(htmlPath) ? htmlPath : mdPath;
    out.push({
      id: `blueocean:${ent.name}`,
      kind: 'blueocean',
      day: dayStr,
      site: siteCode,
      title: `蓝海选品 · ${siteCode} · ${ent.name}`,
      displayTitle,
      previewImages: collectPreviewImages(j?.picks, 3),
      summary:
        picksCount === null
          ? '结果索引缺'
          : `${picksCount} 个候选｜${j?.completion?.status === 'incomplete' ? '未核完可续跑' : '已完成'}`,
      picksCount,
      calls: Number.isFinite(Number(j?.calls)) ? Number(j.calls) : null,
      credits: Number.isFinite(Number(j?.credits)) ? Number(j.credits) : null,
      hasHtml: existsSync(htmlPath),
      htmlRel: existsSync(htmlPath) ? toSlash(relative(outRoot, htmlPath)) : null,
      mdRel: existsSync(mdPath) ? toSlash(relative(outRoot, mdPath)) : null,
      dirRel: toSlash(relative(outRoot, fullDir)),
      resumable: Boolean(incomplete && existsSync(jsonPath)),
      mtime: mtimeOf(refFile),
    });
  }
}

function indexSimpleMdFolder(outRoot, folder, kind, label, out) {
  const dir = join(outRoot, folder);
  for (const ent of safeReaddir(dir)) {
    const full = join(dir, ent.name);
    if (ent.isFile() && ent.name.endsWith('.md')) {
      const dayMatch = ent.name.match(/^(\d{4}-\d{2}-\d{2})/);
      out.push({
        id: `${kind}:${ent.name}`,
        kind,
        day: dayMatch?.[1] ?? '',
        site: null,
        title: `${label} · ${ent.name.replace(/\.md$/, '')}`,
        summary: ent.name,
        picksCount: null,
        calls: null,
        credits: null,
        hasHtml: false,
        htmlRel: null,
        mdRel: toSlash(relative(outRoot, full)),
        dirRel: toSlash(relative(outRoot, dir)),
        resumable: false,
        mtime: mtimeOf(full),
      });
      continue;
    }
    if (!ent.isDirectory()) continue;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(ent.name) ? ent.name : '';
    for (const child of safeReaddir(full)) {
      const childFull = join(full, child.name);
      if (child.isFile() && child.name.endsWith('.md')) {
        const stem = child.name.replace(/\.md$/, '');
        const siblingHtml = join(full, `${stem}.html`);
        const hasHtml = existsSync(siblingHtml);
        out.push({
          id: `${kind}:${ent.name}/${child.name}`,
          kind,
          day,
          site: null,
          title: `${label} · ${stem}`,
          summary: `${ent.name}/${child.name}`,
          picksCount: null,
          calls: null,
          credits: null,
          hasHtml,
          htmlRel: hasHtml ? toSlash(relative(outRoot, siblingHtml)) : null,
          mdRel: toSlash(relative(outRoot, childFull)),
          dirRel: toSlash(relative(outRoot, full)),
          resumable: false,
          mtime: mtimeOf(childFull),
        });
      } else if (child.isDirectory() && child.name.startsWith('select-')) {
        const htmlPath = join(childFull, 'report.html');
        const mdPath = join(childFull, 'select.md');
        const jsonPath = join(childFull, 'select.json');
        if (!existsSync(htmlPath) && !existsSync(mdPath)) continue;
        const j = existsSync(jsonPath) ? safeReadJson(jsonPath) : null;
        const siteCode = String(j?.meta?.site ?? 'US').toUpperCase();
        const platCode = String(j?.meta?.platform ?? 'amazon').toLowerCase();
        const humanDay = formatHumanDate(day);
        const displayTitle = `${PLAT_LABELS[platCode] ?? `${platCode} `}${SITE_LABELS[siteCode] ?? siteCode}通用选品${humanDay ? ` · ${humanDay}` : ''}`;
        out.push({
          id: `select:${ent.name}/${child.name}`,
          kind: 'select',
          day,
          site: j?.meta?.site ?? null,
          title: `通用选品 · ${child.name}`,
          displayTitle,
          previewImages: collectPreviewImages(j?.picklist, 3),
          summary: `${j?.meta?.platform ?? ''} ${Array.isArray(j?.picklist) ? `${j.picklist.length} 线索` : ''}`.trim(),
          picksCount: Array.isArray(j?.picklist) ? j.picklist.length : null,
          calls: Number.isFinite(Number(j?.meta?.callsUsed)) ? Number(j.meta.callsUsed) : null,
          credits: null,
          hasHtml: existsSync(htmlPath),
          htmlRel: existsSync(htmlPath) ? toSlash(relative(outRoot, htmlPath)) : null,
          mdRel: existsSync(mdPath) ? toSlash(relative(outRoot, mdPath)) : null,
          dirRel: toSlash(relative(outRoot, childFull)),
          resumable: false,
          mtime: mtimeOf(existsSync(htmlPath) ? htmlPath : mdPath),
        });
      }
    }
  }
}

/** 扫描 out/ 下的历史报告与可续跑蓝海轮次，按修改时间倒序返回 */
export function scanReports({outRoot, limit = 120} = {}) {
  if (!outRoot || !existsSync(outRoot)) return [];
  const rows = [];
  indexBlueocean(outRoot, rows);
  indexSimpleMdFolder(outRoot, 'boards', 'boards', '日报/汇总', rows);
  indexSimpleMdFolder(outRoot, 'dive', 'dive', '单品深挖', rows);
  indexSimpleMdFolder(outRoot, 'stage', 'stage', '环节诊断', rows);
  indexSimpleMdFolder(outRoot, 'market', 'market', '市场体检', rows);
  indexSimpleMdFolder(outRoot, 'heartbeat', 'heartbeat', '每日心跳', rows);
  rows.sort((a, b) => b.mtime - a.mtime);
  return rows.slice(0, limit).map(({mtime, ...rest}) => {
    void mtime;
    return rest;
  });
}

function readBlueoceanRunDirs(outRoot) {
  const dir = join(outRoot, 'blueocean');
  if (!existsSync(dir)) return [];
  const items = [];
  for (const ent of safeReaddir(dir)) {
    if (!ent.isDirectory()) continue;
    const fullDir = join(dir, ent.name);
    const jsonPath = join(fullDir, 'blueocean.json');
    if (!existsSync(jsonPath)) continue;
    items.push({name: ent.name, fullDir, jsonPath, mtime: mtimeOf(jsonPath)});
  }
  items.sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name));
  return items;
}

function readSelectRunFiles(outRoot) {
  const bd = join(outRoot, 'boards');
  if (!existsSync(bd)) return [];
  const items = [];
  for (const dayEnt of safeReaddir(bd)) {
    if (!dayEnt.isDirectory()) continue;
    const dayDir = join(bd, dayEnt.name);
    for (const child of safeReaddir(dayDir)) {
      if (!child.isDirectory() || !child.name.startsWith('select-')) continue;
      const fullDir = join(dayDir, child.name);
      const jsonPath = join(fullDir, 'select.json');
      if (!existsSync(jsonPath)) continue;
      items.push({day: dayEnt.name, name: child.name, fullDir, jsonPath, mtime: mtimeOf(jsonPath)});
    }
  }
  items.sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name));
  return items;
}

/** 扫描 out/blueocean/ 与 out/boards/ 下全部 5 平台候选商品（含原图与币种，0 积分） */
export function scanProducts({outRoot, limit = 160} = {}) {
  if (!outRoot || !existsSync(outRoot)) return [];
  const seen = new Set();
  const products = [];
  for (const run of readBlueoceanRunDirs(outRoot)) {
    const j = safeReadJson(run.jsonPath);
    if (!j || !Array.isArray(j.picks)) continue;
    const site = String(
      j.profile?.site ?? j.inputs?.site ?? run.name.match(/-(US|GB|DE)-/i)?.[1] ?? 'US',
    ).toUpperCase();
    const currency = SITE_TO_CURRENCY[site] ?? 'USD';
    const day =
      typeof j.generatedAt === 'string' && j.generatedAt.length >= 10
        ? j.generatedAt.slice(0, 10)
        : (run.name.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? '');
    const htmlPath = join(run.fullDir, 'report.html');
    const htmlRel = existsSync(htmlPath) ? toSlash(relative(outRoot, htmlPath)) : null;
    for (const p of j.picks) {
      const asin = String(p?.asin ?? '').trim();
      const dedupKey = `amazon:${site}:${asin}`;
      if (!asin || seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      const price = finiteOrNull(p.price);
      const sales = finiteOrNull(p.sales);
      const q = p.account?.quote ?? {};
      products.push({
        asin,
        platform: 'amazon',
        sourceKind: 'blueocean',
        site,
        currency,
        currencySymbol: CURRENCY_SYMBOLS[currency] ?? '$',
        day,
        runDir: run.name,
        htmlRel,
        title: String(p.title ?? asin),
        market: p.market ? String(p.market) : null,
        image: safeHttpUrl(p.image),
        supplierPhoto: safeHttpUrl(q.photo),
        supplierUrl: safeHttpUrl(q.url),
        price,
        sales,
        revenue: price && price > 0 && sales && sales > 0 ? Math.round(price * sales) : null,
        star: finiteOrNull(p.star),
        reviews: finiteOrNull(p.reviews),
        grade: p.grade?.letter ? String(p.grade.letter) : null,
        grossMarginPct: finiteOrNull(p.account?.grossMarginPct),
        netAfterAd: finiteOrNull(p.account?.netAfterAd),
        quoteCny: finiteOrNull(q.cny ?? q.listedPriceCny),
        moq: finiteOrNull(q.moq),
        quoteGrade: q.grade ? String(q.grade) : null,
        patentStatus: p.patentStatus ? String(p.patentStatus) : null,
        ageMonths: finiteOrNull(p.ageMonths),
      });
      if (products.length >= limit) return products;
    }
  }
  for (const run of readSelectRunFiles(outRoot)) {
    const j = safeReadJson(run.jsonPath);
    if (!j || !Array.isArray(j.picklist)) continue;
    const platform = String(j.meta?.platform ?? 'amazon').toLowerCase();
    const site = String(j.meta?.site ?? (platform === 'shopee' ? 'SG' : 'US')).toUpperCase();
    const currency = String(j.meta?.currency ?? SITE_TO_CURRENCY[site] ?? 'USD').toUpperCase();
    const htmlPath = join(run.fullDir, 'report.html');
    const htmlRel = existsSync(htmlPath) ? toSlash(relative(outRoot, htmlPath)) : null;
    for (const p of j.picklist) {
      const asin = String(p?.id ?? p?.asin ?? '').trim();
      const dedupKey = `${platform}:${site}:${asin}`;
      if (!asin || seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      const price = finiteOrNull(p.price);
      const sales = finiteOrNull(p.salesMonthly ?? p.sales);
      const rev = finiteOrNull(p.revenueMonthly) ?? (price && sales ? Math.round(price * sales) : null);
      products.push({
        asin,
        platform,
        sourceKind: 'select',
        site,
        currency,
        currencySymbol: CURRENCY_SYMBOLS[currency] ?? '$',
        day: /^\d{4}-\d{2}-\d{2}$/.test(run.day) ? run.day : '',
        runDir: `${run.day}/${run.name}`,
        htmlRel,
        title: String(p.title ?? asin),
        market: p.market ? String(p.market) : null,
        image: safeHttpUrl(p.image ?? p.photo ?? p.mainImage),
        supplierPhoto: null,
        supplierUrl: null,
        price,
        sales,
        revenue: rev,
        star: finiteOrNull(p.star),
        reviews: finiteOrNull(p.reviewCount ?? p.reviews),
        grade: null,
        verdict: p.verdict ? String(p.verdict) : null,
        grossMarginPct: null,
        netAfterAd: null,
        quoteCny: null,
        moq: null,
        quoteGrade: null,
        patentStatus: null,
        ageMonths: finiteOrNull(p.ageMonths),
      });
      if (products.length >= limit) return products;
    }
  }
  return products;
}

/** 从本地 blueocean.json 与 candidates.jsonl 汇总 ASIN → 真实商品原图映射表（给记分牌配图，0 积分） */
export function buildAsinImageMap({outRoot} = {}) {
  const map = new Map();
  if (!outRoot || !existsSync(outRoot)) return map;
  for (const run of readBlueoceanRunDirs(outRoot)) {
    const j = safeReadJson(run.jsonPath);
    for (const p of j?.picks ?? []) {
      const asin = String(p?.asin ?? '').trim();
      const img = safeHttpUrl(p?.image);
      if (asin && img && !map.has(asin)) map.set(asin, img);
    }
    const candPath = join(run.fullDir, 'candidates.jsonl');
    if (existsSync(candPath)) {
      try {
        for (const line of readFileSync(candPath, 'utf8').split(/\r?\n/)) {
          if (!line.trim()) continue;
          const c = JSON.parse(line);
          const asin = String(c?.asin ?? '').trim();
          const img = safeHttpUrl(c?.image);
          if (asin && img && !map.has(asin)) map.set(asin, img);
        }
      } catch {
        /* 单行损坏跳过 */
      }
    }
  }
  return map;
}
