// @ts-check
// web/reports-index.mjs — 报告与严格 A/B/C 级选品索引（仅收可做商品；可选合并实测种子库，防路径穿越）
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {
  CURRENCY_SYMBOLS,
  SITE_LABELS,
  SITE_TO_CURRENCY,
  buildListingUrl,
  finiteOrNull,
  isEligibleBlueoceanPick,
  isEligibleSelectPick,
  loadSeedBundle,
  resolveSafeOutFile,
  safeHttpUrl,
} from './report-detail.mjs';
import {extractPickScalars} from './dossier-builders.mjs';

export {CURRENCY_SYMBOLS, resolveSafeOutFile};

const toSlash = (p) => p.replace(/\\/g, '/');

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
    const eligiblePicks = Array.isArray(j?.picks) ? j.picks.filter(isEligibleBlueoceanPick) : null;
    const picksCount = eligiblePicks === null ? null : eligiblePicks.length;
    const incomplete = j?.completion?.status === 'incomplete' || j?.queue?.stop === 'credit_budget';
    const refFile = existsSync(jsonPath) ? jsonPath : existsSync(htmlPath) ? htmlPath : mdPath;
    out.push({
      id: `blueocean:${ent.name}`,
      runName: ent.name,
      origin: 'local',
      seedId: null,
      kind: 'blueocean',
      day: dayStr,
      site: siteCode,
      title: `蓝海选品 · ${siteCode} · ${ent.name}`,
      displayTitle,
      previewImages: collectPreviewImages(eligiblePicks ?? [], 3),
      summary:
        picksCount === null
          ? '结果索引缺'
          : `${picksCount} 个 A/B/C 级候选｜${j?.completion?.status === 'incomplete' ? '未核完可续跑' : '已完成'}`,
      picksCount,
      calls: Number.isFinite(Number(j?.calls)) ? Number(j.calls) : null,
      credits: Number.isFinite(Number(j?.credits)) ? Number(j.credits) : null,
      hasHtml: existsSync(htmlPath) || existsSync(jsonPath),
      htmlRel: existsSync(htmlPath) ? toSlash(relative(outRoot, htmlPath)) : null,
      jsonRel: existsSync(jsonPath) ? toSlash(relative(outRoot, jsonPath)) : null,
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
        origin: 'local',
        seedId: null,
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
        jsonRel: null,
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
          origin: 'local',
          seedId: null,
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
          jsonRel: null,
          mdRel: toSlash(relative(outRoot, childFull)),
          dirRel: toSlash(relative(outRoot, full)),
          resumable: false,
          mtime: mtimeOf(childFull),
        });
      } else if (child.isDirectory() && child.name.startsWith('select-')) {
        const htmlPath = join(childFull, 'report.html');
        const mdPath = join(childFull, 'select.md');
        const jsonPath = join(childFull, 'select.json');
        if (!existsSync(htmlPath) && !existsSync(mdPath) && !existsSync(jsonPath)) continue;
        const j = existsSync(jsonPath) ? safeReadJson(jsonPath) : null;
        const siteCode = String(j?.meta?.site ?? 'US').toUpperCase();
        const platCode = String(j?.meta?.platform ?? 'amazon').toLowerCase();
        const eligible = Array.isArray(j?.picklist)
          ? j.picklist.filter((p) => isEligibleSelectPick(p, platCode, siteCode))
          : null;
        const humanDay = formatHumanDate(day);
        const displayTitle = `${PLAT_LABELS[platCode] ?? `${platCode} `}${SITE_LABELS[siteCode] ?? siteCode}通用选品${humanDay ? ` · ${humanDay}` : ''}`;
        out.push({
          id: `select:${ent.name}/${child.name}`,
          runName: `${ent.name}/${child.name}`,
          origin: 'local',
          seedId: null,
          kind: 'select',
          day,
          site: j?.meta?.site ?? null,
          title: `通用选品 · ${child.name}`,
          displayTitle,
          previewImages: collectPreviewImages(eligible ?? [], 3),
          summary: `${j?.meta?.platform ?? ''} ${eligible ? `${eligible.length} 可做` : ''}`.trim(),
          picksCount: eligible ? eligible.length : null,
          calls: Number.isFinite(Number(j?.meta?.callsUsed)) ? Number(j.meta.callsUsed) : null,
          credits: null,
          hasHtml: existsSync(htmlPath) || existsSync(jsonPath),
          htmlRel: existsSync(htmlPath) ? toSlash(relative(outRoot, htmlPath)) : null,
          jsonRel: existsSync(jsonPath) ? toSlash(relative(outRoot, jsonPath)) : null,
          mdRel: existsSync(mdPath) ? toSlash(relative(outRoot, mdPath)) : null,
          dirRel: toSlash(relative(outRoot, childFull)),
          resumable: false,
          mtime: mtimeOf(existsSync(jsonPath) ? jsonPath : existsSync(htmlPath) ? htmlPath : mdPath),
        });
      }
    }
  }
}

/** 扫描 out/ 下的历史报告与可续跑蓝海轮次，可选合并官方实测种子批次（Web 端可设 includeHeartbeat: false 过滤心跳） */
export function scanReports({outRoot, limit = 120, includeSeed = false, includeHeartbeat = true} = {}) {
  const rows = [];
  if (outRoot && existsSync(outRoot)) {
    indexBlueocean(outRoot, rows);
    indexSimpleMdFolder(outRoot, 'boards', 'boards', '日报/汇总', rows);
    indexSimpleMdFolder(outRoot, 'dive', 'dive', '单品深挖', rows);
    indexSimpleMdFolder(outRoot, 'stage', 'stage', '环节诊断', rows);
    indexSimpleMdFolder(outRoot, 'market', 'market', '市场体检', rows);
    if (includeHeartbeat) indexSimpleMdFolder(outRoot, 'heartbeat', 'heartbeat', '每日心跳', rows);
  }
  rows.sort((a, b) => b.mtime - a.mtime);
  if (includeSeed) {
    const existingRuns = new Set(rows.map((r) => r.runName).filter(Boolean));
    for (const s of loadSeedBundle().reports) {
      if (s.runName && existingRuns.has(s.runName)) continue;
      rows.push({
        id: s.id,
        seedId: s.id,
        runName: s.runName,
        origin: 'seed',
        kind: s.kind || 'blueocean',
        day: s.day || '',
        site: s.site || 'US',
        title: s.displayTitle || '蓝海实测',
        displayTitle: s.displayTitle || '蓝海实测',
        previewImages: Array.isArray(s.previewImages) ? s.previewImages.slice(0, 3) : [],
        summary: `${s.picksCount ?? 0} 个 A/B/C 级实测候选`,
        picksCount: s.picksCount ?? 0,
        calls: null,
        credits: s.credits ?? null,
        hasHtml: true,
        htmlRel: null,
        jsonRel: null,
        mdRel: null,
        dirRel: null,
        resumable: false,
        mtime: 0,
      });
    }
  }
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
    const day = ent.name.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? '';
    items.push({name: ent.name, day, fullDir, jsonPath, mtime: mtimeOf(jsonPath)});
  }
  items.sort((a, b) => b.day.localeCompare(a.day) || b.mtime - a.mtime || b.name.localeCompare(a.name));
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
  items.sort((a, b) => b.day.localeCompare(a.day) || b.mtime - a.mtime || b.name.localeCompare(a.name));
  return items;
}

/** 扫描严格准入的 A/B/C 级蓝海商品与非美英德可做商品（宁缺毋滥，绝不混入 D 级或待核线索） */
export function scanProducts({outRoot, limit = 160, includeSeed = false} = {}) {
  const seen = new Set();
  const products = [];
  if (outRoot && existsSync(outRoot)) {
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
      const jsonRel = toSlash(relative(outRoot, run.jsonPath));
      for (const p of j.picks) {
        const asin = String(p?.asin ?? '').trim();
        const dedupKey = `amazon:${site}:${asin}`;
        if (!asin || seen.has(dedupKey)) continue;
        // 先占坑，防止旧批次把新批次降级为 D 或淘汰的商品“复活”回来
        seen.add(dedupKey);
        if (!isEligibleBlueoceanPick(p)) continue;
        const price = finiteOrNull(p.price);
        const sales = finiteOrNull(p.sales);
        const q = p.account?.quote ?? {};
        const sym = CURRENCY_SYMBOLS[currency] ?? '$';
        const scalars = extractPickScalars(p, {
          site,
          platform: 'amazon',
          currencySymbol: sym,
          runDirAbs: run.fullDir,
        });
        products.push({
          asin,
          platform: 'amazon',
          sourceKind: 'blueocean',
          origin: 'local',
          seedReportId: null,
          site,
          currency,
          currencySymbol: sym,
          day,
          runDir: run.name,
          htmlRel,
          jsonRel,
          title: String(p.title ?? asin),
          brand: p.brand ? String(p.brand) : null,
          market: p.market ? String(p.market) : null,
          image: safeHttpUrl(p.image),
          listingUrl: buildListingUrl({platform: 'amazon', site, asin, url: p.url ?? p.listingUrl}),
          supplierPhoto: safeHttpUrl(q.photo),
          supplierUrl: safeHttpUrl(q.url),
          price,
          sales,
          revenue: price && price > 0 && sales && sales > 0 ? Math.round(price * sales) : null,
          star: finiteOrNull(p.star),
          reviews: finiteOrNull(p.reviews),
          grade: String(p.grade.letter).toUpperCase(),
          gradeLabel: p.grade?.label ? String(p.grade.label) : `${String(p.grade.letter).toUpperCase()} 级`,
          grossMarginPct: finiteOrNull(p.account?.grossMarginPct),
          netAfterAd: finiteOrNull(p.account?.netAfterAd),
          quoteCny: finiteOrNull(q.cny ?? q.listedPriceCny),
          moq: finiteOrNull(q.moq),
          quoteGrade: q.grade ? String(q.grade) : null,
          patentStatus: p.patentStatus ? String(p.patentStatus) : null,
          ageMonths: finiteOrNull(p.ageMonths),
          ...scalars,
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
      const jsonRel = toSlash(relative(outRoot, run.jsonPath));
      for (const p of j.picklist) {
        const asin = String(p?.id ?? p?.asin ?? '').trim();
        const dedupKey = `${platform}:${site}:${asin}`;
        if (!asin || seen.has(dedupKey)) continue;
        if (!isEligibleSelectPick(p, platform, site)) continue;
        seen.add(dedupKey);
        const price = finiteOrNull(p.price);
        const sales = finiteOrNull(p.salesMonthly ?? p.sales);
        const rev = finiteOrNull(p.revenueMonthly) ?? (price && sales ? Math.round(price * sales) : null);
        products.push({
          asin,
          platform,
          sourceKind: 'select',
          origin: 'local',
          seedReportId: null,
          site,
          currency,
          currencySymbol: CURRENCY_SYMBOLS[currency] ?? '$',
          day: /^\d{4}-\d{2}-\d{2}$/.test(run.day) ? run.day : '',
          runDir: `${run.day}/${run.name}`,
          htmlRel,
          jsonRel,
          title: String(p.title ?? asin),
          brand: p.brand ? String(p.brand) : null,
          market: p.market ? String(p.market) : null,
          image: safeHttpUrl(p.image ?? p.photo ?? p.mainImage),
          listingUrl: buildListingUrl({platform, site, asin, url: p.url ?? p.listingUrl}),
          supplierPhoto: null,
          supplierUrl: null,
          price,
          sales,
          revenue: rev,
          star: finiteOrNull(p.star),
          reviews: finiteOrNull(p.reviewCount ?? p.reviews),
          grade: null,
          gradeLabel: String(p.verdict ?? '可做'),
          verdict: p.verdict ? String(p.verdict) : null,
          grossMarginPct: null,
          netAfterAd: null,
          quoteCny: null,
          moq: null,
          quoteGrade: null,
          patentStatus: null,
          ageMonths: finiteOrNull(p.ageMonths),
          ftoLevel: null,
          ftoGapCount: null,
          designBlockingCount: null,
          paybackMonthsStatic: null,
          cashRequiredCny: null,
          firstOrderQty: null,
          settlementDays: platform === 'amazon' ? 17 : null,
          hasMeasuredNet: false,
        });
        if (products.length >= limit) return products;
      }
    }
  }
  if (includeSeed) {
    for (const sp of loadSeedBundle().picks) {
      const asin = String(sp?.asin ?? '').trim();
      const platform = String(sp?.platform ?? 'amazon').toLowerCase();
      const site = String(sp?.site ?? 'US').toUpperCase();
      const dedupKey = `${platform}:${site}:${asin}`;
      if (!asin || seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      products.push({
        ftoLevel: null,
        ftoGapCount: null,
        designBlockingCount: null,
        paybackMonthsStatic: null,
        cashRequiredCny: null,
        firstOrderQty: null,
        settlementDays: platform === 'amazon' ? 17 : null,
        hasMeasuredNet: finiteOrNull(sp.netAfterAd) !== null,
        ...sp,
        listingUrl: buildListingUrl({platform, site, asin, url: sp.listingUrl ?? sp.url}),
        origin: 'seed',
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
