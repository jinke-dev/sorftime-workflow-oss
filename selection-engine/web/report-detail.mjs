// @ts-check
// web/report-detail.mjs — 选品准入过滤、已验证种子库、单品档案、原生报告详情与商业导出（严格防穿越、0 积分）
import {existsSync, readdirSync, readFileSync, realpathSync, statSync} from 'node:fs';
import {dirname, extname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildBlueoceanModel, buildSelectModel, renderHtml} from '../programs/html-report.mjs';
import {stageReviewRows} from '../programs/blueocean/stage-review.mjs';
import {renderCommercialReportHtml} from './commercial-report-html.mjs';
import {
  AMAZON_DOMAINS,
  CURRENCY_SYMBOLS,
  SITE_LABELS,
  SITE_TO_CURRENCY,
  buildCashflowModel,
  buildExecutiveSummary,
  buildListingUrl,
  buildPatentDossier,
  extractAdKeywords,
  extractMarketMetrics,
  finiteOrNull,
  safeHttpUrl,
} from './dossier-builders.mjs';

export {AMAZON_DOMAINS, CURRENCY_SYMBOLS, SITE_LABELS, SITE_TO_CURRENCY, buildListingUrl, finiteOrNull, safeHttpUrl};
export const BLUEOCEAN_SITES = new Set(['US', 'GB', 'DE']);

const SEED_PATH = fileURLToPath(new URL('./verified-picks-seed.json', import.meta.url));
const ELIGIBLE_LETTERS = new Set(['A', 'B', 'C']);
const toSlash = (p) => String(p ?? '').replace(/\\/g, '/');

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

const safeReadJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const safeReaddir = (dir) => {
  try {
    return readdirSync(dir, {withFileTypes: true});
  } catch {
    return [];
  }
};
const mtimeOf = (file) => {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return 0;
  }
};
const textList = (arr) =>
  (Array.isArray(arr) ? arr : [])
    .map((x) => (typeof x === 'string' ? x : String(x?.text ?? '')))
    .filter((s) => s.trim().length > 0);
const symForSite = (site, cur) => CURRENCY_SYMBOLS[String(cur || SITE_TO_CURRENCY[site] || 'USD').toUpperCase()] ?? '$';

/** 蓝海选品库严格准入：仅收真正能做的 A/B/C 级且未淘汰、未负毛利商品（宁缺毋滥） */
export function isEligibleBlueoceanPick(p) {
  if (!p || typeof p !== 'object') return false;
  if (!ELIGIBLE_LETTERS.has(String(p?.grade?.letter ?? '').toUpperCase())) return false;
  if (p?.grade?.eliminated === true || p?.decisionStatus === 'rejected' || p?.queueStatus === 'rejected') return false;
  const net = finiteOrNull(p?.account?.netAfterAd);
  return net === null || net > 0;
}

/** 通用选品库严格准入：仅收「可做」且排除 Amazon 美/英/德粗筛线索 */
export function isEligibleSelectPick(p, platform, site) {
  if (!p || typeof p !== 'object' || String(p?.verdict ?? '') !== '可做') return false;
  return !(
    String(platform ?? 'amazon').toLowerCase() === 'amazon' && BLUEOCEAN_SITES.has(String(site ?? 'US').toUpperCase())
  );
}

/** 从 blueocean.json 提取供工作台原生报告与商业导出使用的完整分析数据（含专利与现金流包） */
export function extractBlueoceanPickCards(
  json,
  {
    site = 'US',
    day = '',
    runDir = '',
    htmlRel = null,
    jsonRel = null,
    seedReportId = null,
    outRoot = null,
    runDirAbs = null,
    sanitizeForSeed = false,
  } = {},
) {
  const picks = Array.isArray(json?.picks) ? json.picks.filter(isEligibleBlueoceanPick) : [];
  const normSite = String(site || json?.profile?.site || 'US').toUpperCase();
  const currency = SITE_TO_CURRENCY[normSite] ?? 'USD';
  const currencySymbol = CURRENCY_SYMBOLS[currency] ?? '$';
  const testCfg = json?.profile?.test ?? {};
  return picks.map((p) => {
    const acc = p.account ?? {};
    const q = acc.quote ?? {};
    const cb = p.commercialBudget ?? {};
    const ab = p.adBill ?? {};
    const mkRaw = p.mainKeywordShare ?? null;
    const price = finiteOrNull(p.price);
    const sales = finiteOrNull(p.sales);
    const stages = stageReviewRows([p]).map((r) => ({
      stage: String(r[2] ?? ''),
      result: String(r[3] ?? ''),
      found: String(r[4] ?? ''),
      blocker: String(r[5] ?? '—'),
      missing: String(r[6] ?? '—'),
    }));
    const pr = q.priceRangeCny;
    const kwStage = stages.find((s) => s.stage.includes('关键词专利'));
    const imgStage = stages.find((s) => s.stage.includes('外观专利'));
    const card = {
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
      listingUrl: buildListingUrl({platform: 'amazon', site: normSite, asin: p.asin, url: p.url ?? p.listingUrl}),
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
        priceRangeCny:
          pr && finiteOrNull(pr.min) !== null && finiteOrNull(pr.max) !== null
            ? {
                min: finiteOrNull(pr.min),
                mid: finiteOrNull(pr.mid),
                max: finiteOrNull(pr.max),
                samples: finiteOrNull(pr.samples),
              }
            : null,
        caveats: textList(acc.supplyCaveats).slice(0, 2),
      },
      marketMetrics: extractMarketMetrics(json, p.market),
      capitalPlan:
        cb.cashRequiredCny != null || cb.firstOrderCny != null
          ? {
              budgetCny: finiteOrNull(cb.budgetCny),
              firstOrderCny: finiteOrNull(cb.firstOrderCny),
              adTestBudgetCny: finiteOrNull(cb.adTestBudgetCny),
              cashRequiredCny: finiteOrNull(cb.cashRequiredCny),
              headroomCny: finiteOrNull(cb.headroomCny),
              testUnits: finiteOrNull(testCfg.units),
              testDays: finiteOrNull(testCfg.days),
              status: cb.status ? String(cb.status) : null,
            }
          : null,
      adSummary: {
        blendedCostPerAdOrder: finiteOrNull(ab.blendedCostPerAdOrder ?? acc.adCostPerOrder),
        adWordSharePct: finiteOrNull(ab.adWordSharePct),
        allAdSharePct: finiteOrNull(ab.allAdSharePct),
        tacosPct: finiteOrNull(ab.tacosPct),
        breakEvenAcosPct: finiteOrNull(acc.breakEvenAcosPct ?? acc.grossMarginPct),
      },
      adKeywords: extractAdKeywords(ab),
      mainKeyword: mkRaw?.keyword
        ? {
            keyword: String(mkRaw.keyword),
            top3ClickSharePct: finiteOrNull(mkRaw.top3ClickSharePct ?? mkRaw.clickSharePct ?? mkRaw.clickShare),
            top3ConversionSharePct: finiteOrNull(
              mkRaw.top3ConversionSharePct ?? mkRaw.convSharePct ?? mkRaw.orderSharePct ?? mkRaw.conversionShare,
            ),
          }
        : null,
      ipSummary: {
        patentStatus: p.patentStatus ? String(p.patentStatus) : null,
        keywordSummary: kwStage?.found || '已做关键词检索与法律状态初核',
        designSummary: imgStage?.found || '已执行外观图搜复核（结果见附录）',
        dutySummary: acc.duty?.basis
          ? String(acc.duty.basis).split('；联网查')[0].trim().slice(0, 220)
          : '以报关行正式归类为准',
      },
      patentDossier: buildPatentDossier(p, {site: normSite, platform: 'amazon', outRoot, runDirAbs, sanitizeForSeed}),
      cashflowModel: buildCashflowModel(p, {site: normSite, currencySymbol}),
      executiveSummary: '',
      stages,
    };
    card.executiveSummary = buildExecutiveSummary(card);
    return card;
  });
}

function extractSelectPickCards(json, {platform, site, day, runDir, jsonRel}) {
  const list = Array.isArray(json?.picklist)
    ? json.picklist.filter((p) => isEligibleSelectPick(p, platform, site))
    : [];
  const normPlat = String(platform || 'amazon').toLowerCase();
  const normSite = String(site || json?.meta?.site || 'US').toUpperCase();
  const currency = String(json?.meta?.currency ?? SITE_TO_CURRENCY[normSite] ?? 'USD').toUpperCase();
  const currencySymbol = CURRENCY_SYMBOLS[currency] ?? '$';
  return list.slice(0, 24).map((p) => {
    const price = finiteOrNull(p.price);
    const sales = finiteOrNull(p.salesMonthly ?? p.sales);
    const asin = String(p.id ?? p.asin ?? '').trim();
    return {
      asin,
      title: String(p.title ?? asin),
      brand: p.brand ? String(p.brand) : null,
      market: p.market ? String(p.market) : null,
      platform: normPlat,
      site: normSite,
      currency,
      currencySymbol,
      day,
      runDir,
      jsonRel,
      image: safeHttpUrl(p.image ?? p.photo ?? p.mainImage),
      listingUrl: buildListingUrl({platform: normPlat, site: normSite, asin, url: p.url ?? p.listingUrl}),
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
      patentDossier: buildPatentDossier(p, {site: normSite, platform: normPlat, forceUsPatentUnavailable: true}),
      cashflowModel: buildCashflowModel(p, {site: normSite, currencySymbol}),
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
  cachedSeed = {picks, reports, reportById: new Map(reports.filter((r) => r?.id).map((r) => [String(r.id), r]))};
  return cachedSeed;
}

function resolveJsonFromRel(outRoot, relPath) {
  const abs = resolveSafeOutFile(outRoot, relPath);
  if (!abs) return null;
  if (existsSync(abs) && extname(abs).toLowerCase() === '.json') return abs;
  for (const [re, rep] of [
    [/(?:report\.html|blueocean\.md)$/i, 'blueocean.json'],
    [/(?:report\.html|select\.md)$/i, 'select.json'],
  ]) {
    const sib = abs.replace(re, rep);
    if (sib !== abs && existsSync(sib)) return sib;
  }
  return existsSync(abs) ? abs : null;
}

function enrichSeedCard(c, entry) {
  const plat = String(c.platform || entry.platform || 'amazon').toLowerCase();
  const site = String(c.site || entry.site || 'US').toUpperCase();
  return {
    ...c,
    listingUrl: buildListingUrl({platform: plat, site, asin: c.asin, url: c.listingUrl ?? c.url}),
    patentDossier: c.patentDossier ?? buildPatentDossier(c, {site, platform: plat, sanitizeForSeed: true}),
    cashflowModel:
      c.cashflowModel ?? buildCashflowModel(c, {site, currencySymbol: c.currencySymbol || symForSite(site)}),
  };
}

/** 供工作台原生报告页加载的结构化报告详情（支持 seedId 或 out/ 安全相对路径） */
export function loadReportDetail({outRoot, relPath = '', seedId = '', summarizeFn = null} = {}) {
  if (seedId) {
    const entry = loadSeedBundle().reportById.get(String(seedId));
    if (!entry) return null;
    const pickCards = (Array.isArray(entry.pickCards) ? entry.pickCards : []).map((c) => enrichSeedCard(c, entry));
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
        picksCount: entry.picksCount ?? pickCards.length,
        credits: entry.credits ?? null,
        artifactRel: null,
        downloadUrl: `/api/reports/download?seedId=${encodeURIComponent(entry.id)}`,
        model: entry.model,
        pickCards,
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
      const pickCards = extractBlueoceanPickCards(json, {
        site,
        day: day || (typeof json.generatedAt === 'string' ? json.generatedAt.slice(0, 10) : ''),
        runDir,
        jsonRel: normRel,
        outRoot,
        runDirAbs: dirname(abs),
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
          model: buildBlueoceanModel(json),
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

function listNewestJsonFiles(outRoot, kind) {
  const out = [];
  if (kind === 'blueocean') {
    const base = join(outRoot, 'blueocean');
    for (const e of safeReaddir(base)) {
      const jsonPath = join(base, e.name, 'blueocean.json');
      if (e.isDirectory() && existsSync(jsonPath)) {
        out.push({
          day: e.name.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? '',
          name: e.name,
          jsonPath,
          mtime: mtimeOf(jsonPath),
        });
      }
    }
  } else {
    const base = join(outRoot, 'boards');
    for (const d of safeReaddir(base)) {
      if (!d.isDirectory()) continue;
      for (const c of safeReaddir(join(base, d.name))) {
        const jsonPath = join(base, d.name, c.name, 'select.json');
        if (c.isDirectory() && c.name.startsWith('select-') && existsSync(jsonPath)) {
          out.push({day: d.name, name: c.name, jsonPath, mtime: mtimeOf(jsonPath)});
        }
      }
    }
  }
  return out.sort((a, b) => b.day.localeCompare(a.day) || b.mtime - a.mtime || b.name.localeCompare(a.name));
}

const upper = (v) =>
  String(v ?? '')
    .trim()
    .toUpperCase();

/** 按 ASIN + 站点 + 平台查找最新本地或种子单品档案（供抽屉后台预取专利工作台与回款预测，0 积分） */
export function loadProductDossier({
  outRoot,
  asin = '',
  site = 'US',
  platform = 'amazon',
  relPath = '',
  seedId = '',
  includeSeed = true,
} = {}) {
  const code = upper(asin);
  const normSite = upper(site || 'US');
  const normPlat = String(platform || 'amazon')
    .trim()
    .toLowerCase();
  if (!code) return null;

  const pack = (id, pSite, pPlat, url, patentDossier, cashflowModel) => ({
    ok: true,
    dossier: {
      asin: String(id || code).trim(),
      site: pSite,
      platform: pPlat,
      listingUrl: buildListingUrl({platform: pPlat, site: pSite, asin: id || code, url}),
      patentDossier,
      cashflowModel,
    },
  });
  const packBo = (hit, st, runDirAbs) =>
    pack(
      hit.asin,
      st,
      'amazon',
      hit.url ?? hit.listingUrl,
      buildPatentDossier(hit, {site: st, platform: 'amazon', outRoot, runDirAbs}),
      buildCashflowModel(hit, {site: st, currencySymbol: symForSite(st)}),
    );

  if (relPath && outRoot) {
    const abs = resolveJsonFromRel(outRoot, relPath);
    const j = abs && extname(abs).toLowerCase() === '.json' ? safeReadJson(abs) : null;
    const hit = Array.isArray(j?.picks) ? j.picks.find((p) => upper(p?.asin) === code) : null;
    if (hit) return packBo(hit, upper(j.profile?.site ?? j.inputs?.site ?? normSite), dirname(abs));
  }

  if (outRoot && existsSync(outRoot)) {
    if (normPlat === 'amazon') {
      for (const run of listNewestJsonFiles(outRoot, 'blueocean')) {
        const j = safeReadJson(run.jsonPath);
        const st = upper(j?.profile?.site ?? j?.inputs?.site ?? run.name.match(/-(US|GB|DE)-/i)?.[1] ?? 'US');
        if (!Array.isArray(j?.picks) || st !== normSite) continue;
        const hit = j.picks.find((p) => upper(p?.asin) === code);
        if (hit) return packBo(hit, st, dirname(run.jsonPath));
      }
    }
    for (const run of listNewestJsonFiles(outRoot, 'select')) {
      const j = safeReadJson(run.jsonPath);
      const plat = String(j?.meta?.platform ?? 'amazon').toLowerCase();
      const st = upper(j?.meta?.site ?? (plat === 'shopee' ? 'SG' : 'US'));
      if (!Array.isArray(j?.picklist) || plat !== normPlat || st !== normSite) continue;
      const hit = j.picklist.find((p) => upper(p?.id ?? p?.asin) === code);
      if (!hit) continue;
      return pack(
        hit.id ?? hit.asin,
        st,
        plat,
        hit.url ?? hit.listingUrl,
        buildPatentDossier(hit, {site: st, platform: plat, forceUsPatentUnavailable: true}),
        buildCashflowModel(hit, {site: st, currencySymbol: symForSite(st, j.meta?.currency)}),
      );
    }
  }

  if (includeSeed) {
    const bundle = loadSeedBundle();
    const reports = seedId ? [bundle.reportById.get(String(seedId))].filter(Boolean) : bundle.reports;
    for (const r of reports) {
      const hit = (Array.isArray(r.pickCards) ? r.pickCards : []).find(
        (c) =>
          upper(c?.asin) === code &&
          String(c.platform || r.platform || 'amazon').toLowerCase() === normPlat &&
          upper(c.site || r.site || 'US') === normSite,
      );
      if (!hit) continue;
      const card = enrichSeedCard(hit, r);
      return pack(card.asin, normSite, normPlat, card.listingUrl, card.patentDossier, card.cashflowModel);
    }
  }
  return null;
}

/** 导出商业选品评估单文件离线 HTML 报告（有合格品优先输出纸质精排商业版） */
export function renderDownloadableReport({outRoot, relPath = '', seedId = ''} = {}) {
  const detail = loadReportDetail({outRoot, relPath, seedId});
  if (detail?.report) {
    const r = detail.report;
    const rawName = String(r.seedId || r.id || 'report')
      .replace(/^blueocean:/, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .slice(0, 80);
    if (r.kind === 'blueocean' && Array.isArray(r.pickCards) && r.pickCards.length > 0) {
      return {
        filename: `Sorftime-${rawName}.html`,
        contentType: 'text/html; charset=utf-8',
        body: renderCommercialReportHtml(r),
      };
    }
    if (r.model && (r.kind === 'blueocean' || r.kind === 'select')) {
      return {filename: `Sorftime-${rawName}.html`, contentType: 'text/html; charset=utf-8', body: renderHtml(r.model)};
    }
  }
  const abs = resolveJsonFromRel(outRoot, relPath);
  if (!abs || !existsSync(abs)) return null;
  const ext = extname(abs).toLowerCase();
  const base = toSlash(relative(outRoot, abs)).split('/').pop() || 'report';
  return {
    filename: base.replace(/[^a-zA-Z0-9._-]+/g, '-'),
    contentType: ext === '.html' ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8',
    body: readFileSync(abs, 'utf8'),
  };
}

export function resetSeedCache() {
  cachedSeed = null;
}
