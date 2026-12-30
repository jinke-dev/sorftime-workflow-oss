// @ts-check
// web/report-detail.mjs — 选品准入过滤、已验证种子库读取、工作台原生报告详情与下载渲染（严格防穿越、0 积分）
import {existsSync, readFileSync, realpathSync} from 'node:fs';
import {extname, isAbsolute, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildBlueoceanModel, buildSelectModel, renderHtml} from '../programs/html-report.mjs';
import {stageReviewRows} from '../programs/blueocean/stage-review.mjs';

export const BLUEOCEAN_SITES = new Set(['US', 'GB', 'DE']);

export const SITE_LABELS = Object.freeze({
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

export const SITE_TO_CURRENCY = Object.freeze({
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

const SEED_PATH = fileURLToPath(new URL('./verified-picks-seed.json', import.meta.url));
const ELIGIBLE_LETTERS = new Set(['A', 'B', 'C']);

const toSlash = (p) => String(p ?? '').replace(/\\/g, '/');

export const finiteOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** 仅允许 http/https 图片或商品链接，防止 javascript: 等协议注入 */
export function safeHttpUrl(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : null;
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

function safeReadJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** 蓝海选品库严格准入：仅收真正能做的 A/B/C 级且未淘汰、未负毛利商品（宁缺毋滥） */
export function isEligibleBlueoceanPick(p) {
  if (!p || typeof p !== 'object') return false;
  const letter = String(p?.grade?.letter ?? '').toUpperCase();
  if (!ELIGIBLE_LETTERS.has(letter)) return false;
  if (p?.grade?.eliminated === true) return false;
  if (p?.decisionStatus === 'rejected' || p?.queueStatus === 'rejected') return false;
  const net = finiteOrNull(p?.account?.netAfterAd);
  if (net !== null && net <= 0) return false;
  return true;
}

/** 通用选品库严格准入：仅收「可做」且排除 Amazon 美/英/德粗筛线索（以免绕过蓝海深审） */
export function isEligibleSelectPick(p, platform, site) {
  if (!p || typeof p !== 'object') return false;
  if (String(p?.verdict ?? '') !== '可做') return false;
  const plat = String(platform ?? 'amazon').toLowerCase();
  const st = String(site ?? 'US').toUpperCase();
  if (plat === 'amazon' && BLUEOCEAN_SITES.has(st)) return false;
  return true;
}

function textList(arr) {
  return (Array.isArray(arr) ? arr : [])
    .map((x) => (typeof x === 'string' ? x : String(x?.text ?? '')))
    .filter((s) => s.trim().length > 0);
}

/** 从 blueocean.json 提取供工作台原生报告展示的富视觉候选卡片（含成本瀑布与 4 关状态） */
export function extractBlueoceanPickCards(
  json,
  {site = 'US', day = '', runDir = '', htmlRel = null, jsonRel = null, seedReportId = null} = {},
) {
  const picks = Array.isArray(json?.picks) ? json.picks.filter(isEligibleBlueoceanPick) : [];
  const normSite = String(site || json?.profile?.site || 'US').toUpperCase();
  const currency = SITE_TO_CURRENCY[normSite] ?? 'USD';
  const currencySymbol = CURRENCY_SYMBOLS[currency] ?? '$';
  return picks.map((p) => {
    const acc = p.account ?? {};
    const q = acc.quote ?? {};
    const price = finiteOrNull(p.price);
    const sales = finiteOrNull(p.sales);
    const rows = stageReviewRows([p]);
    const stages = rows.map((r) => ({
      stage: String(r[2] ?? ''),
      result: String(r[3] ?? ''),
      found: String(r[4] ?? ''),
      blocker: String(r[5] ?? '—'),
      missing: String(r[6] ?? '—'),
    }));
    return {
      asin: String(p.asin ?? '').trim(),
      title: String(p.title ?? p.asin ?? ''),
      brand: p.brand ? String(p.brand) : null,
      market: p.market ? String(p.market) : null,
      site: normSite,
      currency,
      currencySymbol,
      day,
      runDir,
      htmlRel,
      jsonRel,
      seedReportId,
      image: safeHttpUrl(p.image),
      supplierPhoto: safeHttpUrl(q.photo),
      supplierUrl: safeHttpUrl(q.url),
      price,
      sales,
      revenue: price && price > 0 && sales && sales > 0 ? Math.round(price * sales) : null,
      star: finiteOrNull(p.star),
      reviews: finiteOrNull(p.reviews),
      ageMonths: finiteOrNull(p.ageMonths),
      grade: String(p.grade.letter).toUpperCase(),
      gradeLabel: p.grade?.label ? String(p.grade.label) : `${String(p.grade.letter).toUpperCase()} 级`,
      warnings: textList(p.grade?.warnings),
      reminders: textList(p.grade?.reminders),
      conclusions: textList(p.grade?.conclusions),
      gaps: textList(p.grade?.gaps),
      patentStatus: p.patentStatus ? String(p.patentStatus) : null,
      grossMarginPct: finiteOrNull(acc.grossMarginPct),
      netAfterAd: finiteOrNull(acc.netAfterAd),
      adCostPerOrder: finiteOrNull(acc.adCostPerOrder),
      totalCost: finiteOrNull(acc.totalCost),
      costBreakdown: {
        goods: finiteOrNull(acc.goods?.usd),
        duty: finiteOrNull(acc.duty?.usd),
        freight: finiteOrNull(acc.freight?.usd),
        referral: finiteOrNull(acc.referral?.usd),
        fulfillment: finiteOrNull(acc.fulfillment?.usd),
        returns: finiteOrNull(acc.returns?.usd),
        ad: finiteOrNull(acc.adCostPerOrder),
        net: finiteOrNull(acc.netAfterAd),
      },
      quote: {
        cny: finiteOrNull(q.cny ?? q.listedPriceCny),
        moq: finiteOrNull(q.moq),
        grade: q.grade ? String(q.grade) : null,
        store: q.store ? String(q.store) : null,
        title: q.title ? String(q.title) : null,
        url: safeHttpUrl(q.url),
        photo: safeHttpUrl(q.photo),
      },
      stages,
    };
  });
}

function extractSelectPickCards(json, {platform, site, day, runDir, jsonRel}) {
  const list = Array.isArray(json?.picklist)
    ? json.picklist.filter((p) => isEligibleSelectPick(p, platform, site))
    : [];
  const normSite = String(site || json?.meta?.site || 'US').toUpperCase();
  const currency = String(json?.meta?.currency ?? SITE_TO_CURRENCY[normSite] ?? 'USD').toUpperCase();
  const currencySymbol = CURRENCY_SYMBOLS[currency] ?? '$';
  return list.slice(0, 24).map((p) => {
    const price = finiteOrNull(p.price);
    const sales = finiteOrNull(p.salesMonthly ?? p.sales);
    return {
      asin: String(p.id ?? p.asin ?? '').trim(),
      title: String(p.title ?? p.id ?? ''),
      brand: p.brand ? String(p.brand) : null,
      market: p.market ? String(p.market) : null,
      platform: String(platform || 'amazon').toLowerCase(),
      site: normSite,
      currency,
      currencySymbol,
      day,
      runDir,
      jsonRel,
      image: safeHttpUrl(p.image ?? p.photo ?? p.mainImage),
      supplierPhoto: null,
      supplierUrl: null,
      price,
      sales,
      revenue: finiteOrNull(p.revenueMonthly) ?? (price && sales ? Math.round(price * sales) : null),
      star: finiteOrNull(p.star),
      reviews: finiteOrNull(p.reviewCount ?? p.reviews),
      ageMonths: finiteOrNull(p.ageMonths),
      grade: null,
      gradeLabel: String(p.verdict ?? '可做'),
      warnings: textList(p.pending),
      reminders: [],
      conclusions: textList(p.meet),
      gaps: textList(p.unknown),
      patentStatus: null,
      grossMarginPct: null,
      netAfterAd: null,
      adCostPerOrder: null,
      totalCost: null,
      costBreakdown: null,
      quote: null,
      stages: [],
    };
  });
}

let cachedSeed = null;

/** 读取随仓库分发的已验证 A/B/C 级实测种子库（内存缓存；文件缺失时安全返回空） */
export function loadSeedBundle({force = false} = {}) {
  if (cachedSeed && !force) return cachedSeed;
  const empty = {picks: [], reports: [], reportById: new Map()};
  if (!existsSync(SEED_PATH)) return empty;
  const data = safeReadJson(SEED_PATH);
  if (!data || typeof data !== 'object') return empty;
  const picks = Array.isArray(data.picks) ? data.picks.filter((p) => ELIGIBLE_LETTERS.has(String(p?.grade ?? ''))) : [];
  const reports = Array.isArray(data.reports) ? data.reports : [];
  const reportById = new Map();
  for (const r of reports) if (r?.id) reportById.set(String(r.id), r);
  cachedSeed = {picks, reports, reportById};
  return cachedSeed;
}

function resolveJsonFromRel(outRoot, relPath) {
  const abs = resolveSafeOutFile(outRoot, relPath);
  if (!abs) return null;
  if (existsSync(abs) && extname(abs).toLowerCase() === '.json') return abs;
  const siblingBo = abs.replace(/(?:report\.html|blueocean\.md)$/i, 'blueocean.json');
  if (siblingBo !== abs && existsSync(siblingBo)) return siblingBo;
  const siblingSel = abs.replace(/(?:report\.html|select\.md)$/i, 'select.json');
  if (siblingSel !== abs && existsSync(siblingSel)) return siblingSel;
  return existsSync(abs) ? abs : null;
}

/** 供工作台原生报告页加载的结构化报告详情（支持 seedId 或 out/ 安全相对路径） */
export function loadReportDetail({outRoot, relPath = '', seedId = '', summarizeFn = null} = {}) {
  if (seedId) {
    const entry = loadSeedBundle().reportById.get(String(seedId));
    if (!entry) return null;
    return {
      ok: true,
      report: {
        id: entry.id,
        seedId: entry.id,
        origin: 'seed',
        kind: entry.kind || 'blueocean',
        day: entry.day || '',
        site: entry.site || 'US',
        platform: entry.platform || 'amazon',
        displayTitle: entry.displayTitle || entry.model?.title || '蓝海选品报告',
        picksCount: entry.picksCount ?? (Array.isArray(entry.pickCards) ? entry.pickCards.length : 0),
        credits: entry.credits ?? null,
        artifactRel: null,
        downloadUrl: `/api/reports/download?seedId=${encodeURIComponent(entry.id)}`,
        model: entry.model,
        pickCards: Array.isArray(entry.pickCards) ? entry.pickCards : [],
      },
    };
  }
  const abs = resolveJsonFromRel(outRoot, relPath);
  if (!abs || !existsSync(abs)) return null;
  const normRel = toSlash(relative(outRoot, abs));
  const ext = extname(abs).toLowerCase();
  const base = normRel.split('/').pop() || '';
  const day = normRel.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? '';

  if (ext === '.json') {
    const json = safeReadJson(abs);
    if (!json || typeof json !== 'object') return null;
    if (base === 'blueocean.json' || (Array.isArray(json.passedMarkets) && Array.isArray(json.picks))) {
      const site = String(
        json.profile?.site ?? json.inputs?.site ?? normRel.match(/-(US|GB|DE)-/i)?.[1] ?? 'US',
      ).toUpperCase();
      const runDir = normRel.split('/')[1] || '';
      const model = buildBlueoceanModel(json);
      const pickCards = extractBlueoceanPickCards(json, {
        site,
        day: day || (typeof json.generatedAt === 'string' ? json.generatedAt.slice(0, 10) : ''),
        runDir,
        jsonRel: normRel,
      });
      return {
        ok: true,
        report: {
          id: `blueocean:${runDir}`,
          seedId: null,
          origin: 'local',
          kind: 'blueocean',
          day,
          site,
          platform: 'amazon',
          displayTitle: `${SITE_LABELS[site] ?? site}蓝海选品报告${day ? ` · ${day}` : ''}`,
          picksCount: pickCards.length,
          credits: finiteOrNull(json.credits),
          artifactRel: normRel,
          downloadUrl: `/api/reports/download?path=${encodeURIComponent(normRel)}`,
          model,
          pickCards,
        },
      };
    }
    if (base === 'select.json' || Array.isArray(json.picklist)) {
      const platform = String(json.meta?.platform ?? 'amazon').toLowerCase();
      const site = String(json.meta?.site ?? 'US').toUpperCase();
      const model = buildSelectModel(json);
      const pickCards = extractSelectPickCards(json, {platform, site, day, runDir: normRel, jsonRel: normRel});
      return {
        ok: true,
        report: {
          id: `select:${normRel}`,
          seedId: null,
          origin: 'local',
          kind: 'select',
          day,
          site,
          platform,
          displayTitle: model.title || `${platform} ${site} 选品报告`,
          picksCount: pickCards.length,
          credits: null,
          artifactRel: normRel,
          downloadUrl: `/api/reports/download?path=${encodeURIComponent(normRel)}`,
          model,
          pickCards,
        },
      };
    }
  }

  // Fallback for dive / stage / market / heartbeat files
  const summary = typeof summarizeFn === 'function' ? summarizeFn({outRoot, relPath: normRel}) : null;
  if (!summary) return null;
  return {
    ok: true,
    report: {
      id: normRel,
      seedId: null,
      origin: 'local',
      kind: summary.kind || 'artifact',
      day: summary.day || day,
      site: summary.site || 'US',
      platform: summary.platform || 'amazon',
      displayTitle: summary.title || base,
      picksCount: null,
      credits: null,
      artifactRel: normRel,
      downloadUrl: `/api/reports/download?path=${encodeURIComponent(normRel)}`,
      model: {
        kind: summary.kind,
        title: summary.title,
        subtitle: summary.subtitle || '',
        generatedAt: summary.day || '未记录',
        sourceLabel: '结构化本地档案（0 积分读取）',
        plain: [...(summary.highlights || []), ...(summary.warnings || [])],
        kpis: (summary.metrics || []).map((m) => ({label: m.label, value: m.value, hint: ''})),
        funnel: null,
        charts: [],
        tables: [],
        costRows: [],
        footnotes: ['结果仅供选品判断参考，不保证盈利；专利/FTO 为初筛底稿非法律意见。'],
      },
      pickCards: [],
    },
  };
}

/** 导出升级版单文件离线 HTML 报告（或原始 .md/.html 附件） */
export function renderDownloadableReport({outRoot, relPath = '', seedId = ''} = {}) {
  if (seedId) {
    const entry = loadSeedBundle().reportById.get(String(seedId));
    if (!entry?.model) return null;
    const safeName = String(entry.id)
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .slice(0, 80);
    return {
      filename: `Sorftime-${safeName}.html`,
      contentType: 'text/html; charset=utf-8',
      body: renderHtml(entry.model),
    };
  }
  const abs = resolveJsonFromRel(outRoot, relPath);
  if (!abs || !existsSync(abs)) return null;
  const ext = extname(abs).toLowerCase();
  const base = toSlash(relative(outRoot, abs)).split('/').pop() || 'report';
  if (ext === '.json') {
    const json = safeReadJson(abs);
    if (!json || typeof json !== 'object') return null;
    const model =
      base === 'blueocean.json' || (Array.isArray(json.passedMarkets) && Array.isArray(json.picks))
        ? buildBlueoceanModel(json)
        : base === 'select.json' || Array.isArray(json.picklist)
          ? buildSelectModel(json)
          : null;
    if (model) {
      const parent = toSlash(relative(outRoot, abs)).split('/').slice(-2, -1)[0] || 'run';
      const safeParent = parent.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 72);
      return {
        filename: `Sorftime-${safeParent}.html`,
        contentType: 'text/html; charset=utf-8',
        body: renderHtml(model),
      };
    }
  }
  const contentType = ext === '.html' ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8';
  return {
    filename: base.replace(/[^a-zA-Z0-9._-]+/g, '-'),
    contentType,
    body: readFileSync(abs, 'utf8'),
  };
}

export function resetSeedCache() {
  cachedSeed = null;
}
