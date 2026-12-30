// views-products.js — 洁净「选品库」（3 页签对齐侧栏 / 默认隐藏 0 款灰卡 / 去心跳 / 零蓝按钮墙 / 全处 Amazon 直达）
import {hasMeasuredNetOf, listingHrefOf, patentBucketOf} from './home-charts.js';
import {openProductDrawer} from './product-drawer.js';

const svg = (w, vb, body) =>
  `<svg viewBox="${vb}" width="${w}" height="${w}" fill="none" aria-hidden="true">${body}</svg>`;
const CHEV_SVG = svg(
  11,
  '0 0 12 12',
  '<path d="M2.5 4.25 6 7.75l3.5-3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>',
);
const CHECK_SVG = svg(
  12,
  '0 0 16 16',
  '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.15"/><path d="m5.3 8.1 1.8 1.8 3.6-3.7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>',
);
const ALERT_SVG = svg(
  12,
  '0 0 16 16',
  '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.15"/><path d="M8 5.2v3.3M8 10.9h.01" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
);
const SEARCH_SVG = svg(
  13,
  '0 0 20 20',
  '<circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.25"/><path d="m13.2 13.2 3.3 3.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>',
);
const GRID_SVG = svg(
  12,
  '0 0 16 16',
  '<rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/><rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/><rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/><rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/>',
);
const LIST_SVG = svg(
  12,
  '0 0 16 16',
  '<path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>',
);

function attachImgFallback(container, label = '无图') {
  container.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener(
      'error',
      () => {
        const box = document.createElement('div');
        box.className = 'photo-fallback';
        box.textContent = img.dataset.fallback || label;
        img.replaceWith(box);
      },
      {once: true},
    );
  });
}

const fmtMoney = (v, unit = '$') => (v == null ? '待核' : `${unit}${Number(v).toFixed(v >= 100 ? 0 : 2)}`);
const fmtSales = (v) => (v == null ? '待核' : Math.round(Number(v)).toLocaleString('en-US'));
const fmtSplitNum = (val, prefix = '', suffix = '', decimals = 2) => {
  if (val == null || !Number.isFinite(Number(val))) return '—';
  const [i, d] = Number(val).toFixed(decimals).split('.');
  return `${prefix}${Number(i).toLocaleString('en-US')}<span class="num-dec">.${d}${suffix}</span>`;
};
const gradeCls = (g) => (g === 'A' ? 'grade-a' : g === 'B' ? 'grade-b' : 'grade-c');
const toneCls = (t) =>
  t === 'ok' ? 'badge-ok' : t === 'alert' ? 'badge-bad' : t === 'warn' ? 'badge-warn' : 'badge-info';
const extLabelOf = (p) => (String(p?.platform || 'amazon').toLowerCase() === 'amazon' ? 'Amazon ↗' : '原页 ↗');
const stageLabelMap = (state) => Object.fromEntries((state.catalog?.outcomeStages || []).map((x) => [x.key, x.label]));
const trackedByAsin = (state) =>
  new Map((state.scoreboard?.summary?.records || []).filter((r) => r?.asin).map((r) => [String(r.asin), r]));
const reportDownloadUrl = ({jsonRel, htmlRel, seedId}) =>
  seedId
    ? `/api/reports/download?seedId=${encodeURIComponent(seedId)}`
    : jsonRel || htmlRel
      ? `/api/reports/download?path=${encodeURIComponent(jsonRel || htmlRel)}`
      : null;

function patentBtnHtml(p, esc) {
  const isRed = String(p.ftoLevel || '').toUpperCase() === 'RED';
  const b = patentBucketOf(p);
  const [cls, ico, txt] = isRed
    ? ['is-bad', ALERT_SVG, '高警示']
    : b === 'cleared'
      ? ['is-ok', CHECK_SVG, '已清']
      : b === 'notes'
        ? ['is-warn', ALERT_SVG, '有提醒']
        : ['is-muted', ALERT_SVG, '待核'];
  return `<button type="button" class="rh-patent-btn ${cls}" data-open-patent="${esc(p.asin)}" data-pplat="${esc(p.platform || 'amazon')}">${ico}${txt}</button>`;
}

const sliceSelectHtml = ({id, label, value, options, esc}) => {
  const cur = options.find((o) => o[0] === value) || options[0];
  return `<div class="rh-slice-field"><label for="${esc(id)}">${esc(label)}</label><div class="rh-sel-display"><span>${esc(cur[1])}</span>${CHEV_SVG}</div><select class="rh-sel-native" id="${esc(id)}" aria-label="${esc(label)}">${options.map(([v, t]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
};

function filterProducts(all, state, tracked) {
  const filter = state.productFilter || 'all';
  const platFilter = state.productPlatform || 'all';
  const q = String(state.productQuery || '')
    .trim()
    .toLowerCase();
  return all.filter((p) => {
    const pk = String(p.platform || 'amazon').toLowerCase();
    if (platFilter !== 'all' && pk !== platFilter) return false;
    if (['A', 'B', 'C'].includes(filter) && p.grade !== filter) return false;
    if (filter === 'hot' && !(Number(p.sales) >= 200)) return false;
    if (filter === 'margin' && !(Number(p.grossMarginPct) >= 35)) return false;
    if (filter === 'tracked' && !tracked.has(p.asin)) return false;
    return !q || `${p.asin} ${p.title} ${p.market || ''} ${pk} ${p.site || ''}`.toLowerCase().includes(q);
  });
}

function renderGallery(host, state, actions) {
  const esc = actions.esc;
  const viewMode = state.productViewMode === 'table' ? 'table' : 'gallery';
  const tracked = trackedByAsin(state);
  const labels = stageLabelMap(state);
  const all = state.products || [];
  const filtered = filterProducts(all, state, tracked);

  const cnt = (g) => all.filter((p) => p.grade === g).length;
  const platCounts = {all: all.length, amazon: 0, tiktok: 0, temu: 0, shopee: 0, walmart: 0};
  for (const p of all) {
    const pk = String(p.platform || 'amazon').toLowerCase();
    if (pk in platCounts) platCounts[pk] += 1;
  }
  const platOpts = [
    ['all', `全部平台 (${all.length})`],
    ['amazon', `Amazon (${platCounts.amazon})`],
    ['tiktok', `TikTok (${platCounts.tiktok})`],
    ['temu', `Temu (${platCounts.temu})`],
    ['shopee', `Shopee (${platCounts.shopee})`],
    ['walmart', `Walmart (${platCounts.walmart})`],
  ].filter(([k]) => k === 'all' || platCounts[k] > 0);
  const gradeOpts = [
    ['all', `全部维度 (${all.length})`],
    ['A', `A 级 (${cnt('A')})`],
    ['B', `B 级 (${cnt('B')})`],
    ['C', `C 级 (${cnt('C')})`],
    ['hot', '月销 200+'],
    ['margin', '毛利 35%+'],
    ['tracked', `实盘 (${tracked.size})`],
  ];

  const emptyHtml = `<div class="empty-state">当前筛选下暂无符合条件的 A/B/C 级商品（严格剔除淘汰品与未过闸线索）<br/><br/><button class="btn btn-ink btn-sm" type="button" data-goto="launcher">启动一轮全平台选品</button></div>`;

  const galleryHtml = `<div class="product-grid">${filtered
    .map((p) => {
      const tr = tracked.get(p.asin);
      const sym = p.currencySymbol || '$';
      const pk = String(p.platform || 'amazon').toLowerCase();
      const badgeText = p.grade ? `${p.grade} 级` : p.verdict || '可做';
      const trLbl = tr ? labels[tr.stage] || tr.stage : null;
      const pct = Math.max(0, Math.min(100, Number(p.grossMarginPct) || 0));
      const href = listingHrefOf(p);
      return `
        <article class="product-card" data-asin="${esc(p.asin)}" data-plat="${esc(pk)}" tabindex="0" role="button" aria-label="查看 ${esc(p.title)}">
          <div class="product-stage">
            <span class="rh-grade stage-grade-corner ${gradeCls(p.grade)}">${esc(badgeText)}</span>
            ${trLbl ? `<span class="stage-track-corner">${esc(trLbl)}</span>` : ''}
            ${p.image ? `<img class="main-photo" loading="lazy" referrerpolicy="no-referrer" src="${esc(p.image)}" alt="${esc(p.title)}" data-fallback="${esc(p.asin)}" />` : `<div class="photo-fallback">${esc(p.asin)}</div>`}
            ${p.supplierPhoto ? `<span class="supplier-pip" title="1688 参考同款"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(p.supplierPhoto)}" alt="1688 同款" data-fallback="1688" /></span>` : ''}
          </div>
          <div class="product-meta">
            <div class="product-kicker">${esc(p.asin)} · ${esc(p.site)}${p.market ? ` · ${esc(p.market)}` : ''}</div>
            <h3 class="product-title">${esc(p.title)}</h3>
            <div class="product-margin-row"><div class="product-margin-head"><span>毛利率</span><strong class="mono">${p.grossMarginPct != null ? `${Number(p.grossMarginPct).toFixed(1)}%` : '待核'}</strong></div><div class="rh-bar-track"><span class="rh-bar-fill" style="width:${pct}%"></span></div></div>
            <div class="product-metrics-clean"><div><span>售价</span><strong class="mono">${fmtMoney(p.price, sym)}</strong></div><div><span>月销</span><strong class="mono">${fmtSales(p.sales)}</strong></div><div><span>净利</span><strong class="mono">${hasMeasuredNetOf(p) ? fmtMoney(p.netAfterAd, sym) : '待核'}</strong></div></div>
            <div class="product-foot">
              <span class="product-rating">${p.star != null ? `${p.star} ★` : ''}${p.reviews != null ? ` · ${p.reviews}` : ''}</span>
              <div class="product-foot-actions">
                ${href ? `<a class="btn btn-sm btn-link-quiet" href="${esc(href)}" target="_blank" rel="noopener noreferrer" data-ext-link="1">${extLabelOf(p)}</a>` : ''}
                <button type="button" class="btn btn-sm btn-link-quiet" data-pdive="${esc(p.asin)}" data-psite="${esc(p.site)}" data-pplat="${esc(pk)}">深挖</button>
                <button type="button" class="btn btn-sm btn-ghost" data-ptrack="${esc(p.asin)}">${tr ? '更新' : '跟进'}</button>
              </div>
            </div>
          </div>
        </article>`;
    })
    .join('')}</div>`;

  const tableHtml = `
    <div class="rh-table-section lib-table-bleed"><div class="rh-table-wrap"><table class="rh-table rh-home-table">
      <thead><tr><th>商品</th><th>等级</th><th>毛利率</th><th class="is-right">售价</th><th class="is-right">月销</th><th class="is-right">单件净利</th><th class="is-right">专利初筛</th><th class="is-right">原页</th></tr></thead>
      <tbody>${filtered
        .map((p) => {
          const sym = p.currencySymbol || '$';
          const pk = String(p.platform || 'amazon').toLowerCase();
          const pct = Math.max(0, Math.min(100, Number(p.grossMarginPct) || 0));
          const href = listingHrefOf(p);
          return `<tr class="rh-row" data-asin="${esc(p.asin)}" data-plat="${esc(pk)}" tabindex="0"><td class="rh-cell-prod">${p.image ? `<img class="rh-thumb" loading="lazy" referrerpolicy="no-referrer" src="${esc(p.image)}" alt="" data-fallback="${esc(p.asin.slice(-4))}" />` : `<span class="rh-thumb rh-thumb-empty">${esc(p.asin.slice(-4))}</span>`}<div class="rh-prod-text"><div class="rh-prod-title">${esc(p.title)}</div><div class="rh-prod-meta">${esc(p.asin)} · ${esc(p.site)}${p.market ? ` · ${esc(p.market)}` : ''}</div></div></td><td><span class="rh-grade ${gradeCls(p.grade)}">${esc(p.grade || '—')}</span></td><td><div class="rh-margin-val mono">${p.grossMarginPct != null ? `${Number(p.grossMarginPct).toFixed(1)}%` : '待核'}</div><div class="rh-bar-track"><span class="rh-bar-fill" style="width:${pct}%"></span></div></td><td class="is-right rh-num mono">${fmtMoney(p.price, sym)}</td><td class="is-right rh-num mono">${fmtSales(p.sales)}</td><td class="is-right rh-num mono">${hasMeasuredNetOf(p) ? fmtMoney(p.netAfterAd, sym) : '<span class="rh-muted">待核</span>'}</td><td class="is-right">${patentBtnHtml(p, esc)}</td><td class="rh-cell-link">${href ? `<a class="rh-ext-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" data-ext-link="1">${extLabelOf(p)}</a>` : '<span class="rh-muted">—</span>'}</td></tr>`;
        })
        .join('')}</tbody>
    </table></div></div>`;

  host.innerHTML = `
    <div class="rh-filter-bar lib-filter-bar">
      <div class="rh-filter-left">
        <div class="rh-search-inline">${SEARCH_SVG}<input id="prod-search" value="${esc(state.productQuery || '')}" placeholder="筛选 ASIN / 品名 / 平台 / 类目…" /></div>
        ${platOpts.length > 2 ? sliceSelectHtml({id: 'lib-sel-plat', label: '平台', value: state.productPlatform || 'all', options: platOpts, esc}) : ''}
        ${sliceSelectHtml({id: 'lib-sel-filter', label: '筛选', value: state.productFilter || 'all', options: gradeOpts, esc})}
      </div>
      <div class="rh-seg-toggle" role="group" aria-label="切换视图">
        <button type="button" class="rh-seg-btn ${viewMode === 'gallery' ? 'active' : ''}" data-vm="gallery">${GRID_SVG} 画廊</button>
        <button type="button" class="rh-seg-btn ${viewMode === 'table' ? 'active' : ''}" data-vm="table">${LIST_SVG} 表格</button>
      </div>
    </div>
    ${filtered.length ? (viewMode === 'table' ? tableHtml : galleryHtml) : emptyHtml}`;

  attachImgFallback(host);
  const onAll = (sel, fn) => host.querySelectorAll(sel).forEach((el) => el.addEventListener('click', (e) => fn(el, e)));
  onAll('[data-ext-link]', (_, e) => e.stopPropagation());
  onAll('[data-goto]', (el) => actions.switchTab?.(el.dataset.goto));
  onAll('[data-vm]', (b) => {
    state.productViewMode = b.dataset.vm;
    actions.tick();
    renderGallery(host, state, actions);
  });
  host.querySelector('#lib-sel-plat')?.addEventListener('change', (e) => {
    state.productPlatform = e.target.value;
    renderGallery(host, state, actions);
  });
  host.querySelector('#lib-sel-filter')?.addEventListener('change', (e) => {
    state.productFilter = e.target.value;
    renderGallery(host, state, actions);
  });
  host.querySelector('#prod-search')?.addEventListener('input', (e) => {
    state.productQuery = e.target.value;
    renderGallery(host, state, actions);
    const next = host.querySelector('#prod-search');
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });
  onAll('[data-pdive]', (b, e) => {
    e.stopPropagation();
    actions.jumpToDive(b.dataset.pdive, b.dataset.psite, b.dataset.pplat);
  });
  onAll('[data-ptrack]', (b, e) => {
    e.stopPropagation();
    const tr = tracked.get(b.dataset.ptrack);
    const hit = filtered.find((x) => x.asin === b.dataset.ptrack);
    actions.openOutcomeDrawer(
      tr || {asin: hit?.asin || b.dataset.ptrack, title: hit?.title || '', predicted: {grade: hit?.grade || ''}},
    );
  });
  onAll('[data-open-patent]', (b, e) => {
    e.stopPropagation();
    const hit = filtered.find((x) => x.asin === b.dataset.openPatent && (x.platform || 'amazon') === b.dataset.pplat);
    if (hit) actions.openProductModal(hit, 'patent');
  });
  host.querySelectorAll('.product-card, .rh-row').forEach((el) => {
    const open = () => {
      const hit = filtered.find((x) => x.asin === el.dataset.asin && (x.platform || 'amazon') === el.dataset.plat);
      if (hit) actions.openProductModal(hit, 'overview');
    };
    el.addEventListener('click', (e) => !e.target.closest('a, button') && open());
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });
}

function renderReportsPanel(host, state, actions) {
  const esc = actions.esc;
  const sub = state.reportSubTab === 'artifacts' ? 'artifacts' : 'batches';
  const allBatches = (state.reports || []).filter((r) => r.kind === 'blueocean' || r.kind === 'select');
  const withPicks = allBatches.filter((r) => (r.picksCount ?? 0) > 0);
  const zeroBatches = allBatches.filter((r) => (r.picksCount ?? 0) <= 0);
  const nonHbArtifacts = (state.artifacts || []).filter((a) => a.kind !== 'heartbeat');

  const topBar = `
    <div class="lib-report-bar">
      <div class="rh-seg-toggle" role="tablist" aria-label="切换选品报告类型">
        <button type="button" role="tab" aria-selected="${sub === 'batches'}" class="rh-seg-btn ${sub === 'batches' ? 'active' : ''}" data-rsub="batches">选品批次 (${withPicks.length})</button>
        <button type="button" role="tab" aria-selected="${sub === 'artifacts'}" class="rh-seg-btn ${sub === 'artifacts' ? 'active' : ''}" data-rsub="artifacts">深挖与诊断档案 (${nonHbArtifacts.length})</button>
      </div>
      ${sub === 'batches' && zeroBatches.length > 0 ? `<label class="wf-zero-toggle"><input type="checkbox" id="chk-show-zero-batches" ${state.showZeroBatches ? 'checked' : ''} /><span>显示隐藏的 ${zeroBatches.length} 条 0 款排查记录</span></label>` : ''}
    </div>`;

  if (sub === 'artifacts') {
    const kindFilter = ['all', 'dive', 'stage', 'market'].includes(state.artifactKind) ? state.artifactKind : 'all';
    const filtered = kindFilter === 'all' ? nonHbArtifacts : nonHbArtifacts.filter((a) => a.kind === kindFilter);
    const kinds = [
      ['all', '全部', nonHbArtifacts.length],
      ['dive', '单品深挖', nonHbArtifacts.filter((a) => a.kind === 'dive').length],
      ['stage', '上架诊断', nonHbArtifacts.filter((a) => a.kind === 'stage').length],
      ['market', '市场证据', nonHbArtifacts.filter((a) => a.kind === 'market').length],
    ];
    host.innerHTML = `${topBar}<div class="lib-sub-tabs">${kinds.map(([k, l, n]) => `<button type="button" class="rh-tab ${kindFilter === k ? 'active' : ''}" data-ak="${k}">${esc(l)}<span>${n}</span></button>`).join('')}</div>${
      filtered.length
        ? `<div class="artifact-grid">${filtered
            .map((a) => {
              const rel = a.jsonRel || a.htmlRel || a.mdRel || null;
              return `<article class="lib-flat-card"><div class="lib-card-head"><span class="lib-card-title">${esc(a.title)}</span><span class="badge ${toneCls(a.verdictTone)}">${esc(a.verdict)}</span></div><div class="lib-card-sub">${esc(a.subtitle || '')}</div><div class="lib-kv-grid">${(
                a.metrics || []
              )
                .slice(0, 4)
                .map((k) => `<div><span>${esc(k.label)}</span><strong class="mono">${esc(k.value)}</strong></div>`)
                .join('')}</div>${
                a.highlights?.length
                  ? `<div class="lib-highlights">${a.highlights
                      .slice(0, 2)
                      .map((h) => `<div>${esc(h)}</div>`)
                      .join('')}</div>`
                  : ''
              }<div class="lib-card-foot"><button type="button" class="btn btn-sm btn-ghost" data-art-ai="${esc(a.id)}">让 AI 解读</button>${rel ? `<button type="button" class="btn btn-sm btn-ink" data-art-open="${esc(rel)}">查看报告</button>` : ''}</div></article>`;
            })
            .join('')}</div>`
        : `<div class="empty-state">暂无单品深挖或诊断档案<br/><br/><button class="btn btn-ink btn-sm" type="button" data-goto="launcher">启动一次单品核价深挖</button></div>`
    }`;
  } else {
    const visible = state.showZeroBatches ? [...withPicks, ...zeroBatches] : withPicks;
    host.innerHTML = `${topBar}${
      visible.length
        ? `<div class="batch-grid">${visible
            .map((r) => {
              const imgs = Array.isArray(r.previewImages) ? r.previewImages.slice(0, 3) : [];
              const count = r.picksCount ?? 0;
              const canOpen = Boolean(r.seedId || r.jsonRel || r.htmlRel);
              const dlUrl = reportDownloadUrl({jsonRel: r.jsonRel, htmlRel: r.htmlRel, seedId: r.seedId});
              const mediaHtml = imgs.length
                ? `<div class="batch-collage cols-${imgs.length}">${imgs.map((u) => `<div class="batch-shot"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(u)}" alt="${esc(r.displayTitle || '入选商品')}" data-fallback="图" /></div>`).join('')}</div>`
                : `<div class="batch-empty-art">${count > 0 ? `${count} 款 A/B/C 级` : '未出货排查记录'}</div>`;
              return `<article class="batch-card ${count === 0 ? 'is-zero-batch' : ''}">${mediaHtml}<div class="batch-body"><h3 class="batch-title">${esc(r.displayTitle || (r.kind === 'blueocean' ? '亚马逊蓝海选品' : '全平台选品'))}</h3><div class="batch-meta-row"><span class="badge ${count > 0 ? 'badge-ok' : 'badge-info'}">${count} 款合格</span>${r.origin === 'seed' ? '<span class="v-chip">实测示例</span>' : ''}${r.credits != null ? `<span class="v-chip mono">${r.credits} 积分</span>` : ''}${r.resumable ? '<span class="v-chip v-chip-warn">可续跑</span>' : ''}</div><div class="batch-actions"><div class="ask-row" style="gap:4px">${r.resumable ? `<button class="btn btn-sm btn-ghost" type="button" data-resume="${esc(r.dirRel)}">续跑</button>` : ''}${dlUrl ? `<a class="btn btn-sm btn-link-quiet" href="${esc(dlUrl)}" download>下载 HTML</a>` : ''}</div>${canOpen ? `<button class="btn btn-sm btn-ink" type="button" data-batch-open="${esc(r.jsonRel || r.htmlRel || '')}" data-batch-seed="${esc(r.seedId || '')}">打开报告</button>` : `<button class="btn btn-sm btn-ink" type="button" data-gen="${esc(r.dirRel)}">生成报告</button>`}</div></div></article>`;
            })
            .join('')}</div>`
        : `<div class="empty-state">暂无已出货的选品批次<br/><br/><button class="btn btn-ink btn-sm" type="button" data-goto="launcher">启动第一轮选品</button></div>`
    }`;
  }

  attachImgFallback(host);
  const onAll = (sel, fn) => host.querySelectorAll(sel).forEach((el) => el.addEventListener('click', () => fn(el)));
  onAll('[data-rsub]', (b) => {
    state.reportSubTab = b.dataset.rsub;
    actions.tick();
    renderReportsPanel(host, state, actions);
  });
  host.querySelector('#chk-show-zero-batches')?.addEventListener('change', (e) => {
    state.showZeroBatches = Boolean(e.target.checked);
    renderReportsPanel(host, state, actions);
  });
  onAll('[data-goto]', (el) => actions.switchTab?.(el.dataset.goto));
  onAll('[data-ak]', (b) => {
    state.artifactKind = b.dataset.ak;
    renderReportsPanel(host, state, actions);
  });
  onAll('[data-art-ai]', (b) => {
    const hit = nonHbArtifacts.find((x) => x.id === b.dataset.artAi);
    if (hit) actions.readbackArtifact?.(hit);
  });
  onAll('[data-art-open]', (b) => actions.openReportViewer?.({path: b.dataset.artOpen}));
  onAll('[data-gen]', (b) => actions.generateHtml(b.dataset.gen));
  onAll('[data-resume]', (b) => actions.resumeBlueocean?.(b.dataset.resume));
  onAll('[data-batch-open]', (b) =>
    actions.openReportViewer?.({path: b.dataset.batchOpen || '', seedId: b.dataset.batchSeed || ''}),
  );
}

function renderLiveTrackingPanel(host, state, actions) {
  const esc = actions.esc;
  const s = state.scoreboard?.summary || {};
  const records = s.records || [];
  const labels = stageLabelMap(state);
  host.innerHTML = `
    <div class="live-kpi-bar">
      <div class="rh-kpi-strip" style="margin-bottom:0">
        <div class="rh-kpi"><div class="rh-kpi-label">跟进中</div><div class="rh-kpi-num mono">${s.trackedCount ?? 0}</div><div class="rh-kpi-sub">已入库实盘记录</div></div>
        <div class="rh-kpi"><div class="rh-kpi-label">已闭环</div><div class="rh-kpi-num mono">${s.closedCount ?? 0}<span class="num-dec"> / ${s.minClosed ?? 5}</span></div><div class="rh-kpi-sub">满 5 笔开启校准</div></div>
        <div class="rh-kpi"><div class="rh-kpi-label">实盘胜率</div><div class="rh-kpi-num mono">${s.winRatePct == null ? '待攒' : fmtSplitNum(s.winRatePct, '', '%', 1)}</div><div class="rh-kpi-sub">仅认真实拿样/上架结果</div></div>
      </div>
      <button class="btn btn-ink" id="btn-live-add" type="button">＋ 登记实盘</button>
    </div>
    ${
      records.length
        ? `<div class="rh-table-section lib-table-bleed"><div class="rh-table-wrap"><table class="rh-table live-table"><thead><tr><th>商品</th><th>阶段</th><th class="is-right">实际到岸</th><th class="is-right">月净利</th><th class="is-right">操作</th></tr></thead><tbody>${records
            .map((r) => {
              const href = listingHrefOf(r);
              return `<tr class="rh-row" data-edit-asin="${esc(r.asin)}"><td class="rh-cell-prod">${r.image ? `<img class="rh-thumb" loading="lazy" referrerpolicy="no-referrer" src="${esc(r.image)}" alt="" data-fallback="${esc(String(r.asin || '').slice(-4))}" />` : `<span class="rh-thumb rh-thumb-empty">${esc(String(r.asin || '').slice(-4))}</span>`}<div class="rh-prod-text"><div class="rh-prod-title">${esc(r.title || r.asin)}</div><div class="rh-prod-meta mono">${esc(r.asin)}${r.note ? ` · ${esc(r.note)}` : ''}</div></div></td><td><span class="badge ${r.stage === 'profitable' ? 'badge-ok' : r.stage === 'loss' || r.stage === 'abandoned' ? 'badge-bad' : 'badge-info'}">${esc(labels[r.stage] || r.stage)}</span></td><td class="is-right rh-num mono">${r.actual?.realLandedUsd == null ? '<span class="rh-muted">待填</span>' : `$${r.actual.realLandedUsd}`}</td><td class="is-right rh-num mono">${r.actual?.monthlyNetProfitUsd == null ? '<span class="rh-muted">待填</span>' : `$${r.actual.monthlyNetProfitUsd}`}</td><td class="rh-cell-patent"><div class="live-row-actions">${href ? `<a class="btn btn-sm btn-link-quiet" href="${esc(href)}" target="_blank" rel="noopener noreferrer" data-ext-link="1">${extLabelOf(r)}</a>` : ''}<button class="btn btn-sm btn-ghost" type="button" data-edit-btn="${esc(r.asin)}">更新</button></div></td></tr>`;
            })
            .join('')}</tbody></table></div></div>`
        : `<div class="empty-state">还没开始实盘跟进<br/><br/><button class="btn btn-ink btn-sm" id="btn-go-gallery" type="button">去精选商品挑品登记</button></div>`
    }`;
  attachImgFallback(host);
  host.querySelectorAll('[data-ext-link]').forEach((a) => a.addEventListener('click', (e) => e.stopPropagation()));
  host.querySelector('#btn-live-add').addEventListener('click', () => actions.openOutcomeDrawer({}));
  host.querySelector('#btn-go-gallery')?.addEventListener('click', () => {
    state.hubMode = 'gallery';
    actions.switchTab('reports');
  });
  const openRec = (asin) => actions.openOutcomeDrawer(records.find((x) => x.asin === asin) || {asin});
  host.querySelectorAll('[data-edit-btn]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      openRec(b.dataset.editBtn);
    }),
  );
  host
    .querySelectorAll('tr[data-edit-asin]')
    .forEach((tr) =>
      tr.addEventListener('click', (e) => !e.target.closest('a, button') && openRec(tr.dataset.editAsin)),
    );
}

export function renderProductHubView(root, state, actions) {
  if (state.hubMode === 'artifacts') {
    state.hubMode = 'batches';
    state.reportSubTab = 'artifacts';
  }
  const mode = ['gallery', 'batches', 'live'].includes(state.hubMode) ? state.hubMode : 'gallery';
  const prodCount = state.products?.length ?? 0;
  const withPicksCount = (state.reports || []).filter(
    (r) => (r.kind === 'blueocean' || r.kind === 'select') && (r.picksCount ?? 0) > 0,
  ).length;
  const artCount = (state.artifacts || []).filter((a) => a.kind !== 'heartbeat').length;
  const trackedCount = state.scoreboard?.summary?.trackedCount ?? 0;

  root.innerHTML = `
    <div class="ramp-home lib-shell">
      <header class="rh-header">
        <div><div class="rh-crumb">Sorftime · 资产库</div><h1 class="rh-title">选品库</h1></div>
        <div class="rh-header-right">
          <button type="button" class="rh-btn rh-btn-secondary" id="btn-hub-refresh">刷新</button>
          <button type="button" class="rh-btn rh-btn-primary" id="btn-hub-new">新建选品</button>
        </div>
      </header>
      <div class="rh-tabs lib-top-tabs" role="tablist" aria-label="选品库分类">
        <button type="button" role="tab" aria-selected="${mode === 'gallery'}" class="rh-tab ${mode === 'gallery' ? 'active' : ''}" data-hub="gallery">精选商品<span>${prodCount}</span></button>
        <button type="button" role="tab" aria-selected="${mode === 'batches'}" class="rh-tab ${mode === 'batches' ? 'active' : ''}" data-hub="batches">选品报告<span>${withPicksCount + artCount}</span></button>
        <button type="button" role="tab" aria-selected="${mode === 'live'}" class="rh-tab ${mode === 'live' ? 'active' : ''}" data-hub="live">实盘追踪<span>${trackedCount}</span></button>
      </div>
      <div id="hub-host" class="lib-host"></div>
    </div>`;

  actions.syncNavSub?.();
  root.querySelectorAll('[data-hub]').forEach((b) =>
    b.addEventListener('click', () => {
      state.hubMode = b.dataset.hub;
      actions.tick();
      renderProductHubView(root, state, actions);
    }),
  );
  root.querySelector('#btn-hub-refresh').addEventListener('click', () => actions.reloadReports());
  root.querySelector('#btn-hub-new').addEventListener('click', () => actions.switchTab('launcher'));
  const host = root.querySelector('#hub-host');
  if (mode === 'gallery') renderGallery(host, state, actions);
  else if (mode === 'batches') renderReportsPanel(host, state, actions);
  else renderLiveTrackingPanel(host, state, actions);
}

/** 兼容旧调用签名：统一委派至 Ramp 全高右侧滑出商品检验抽屉 */
export function renderProductDossierModal(_modal, p, esc, actions) {
  openProductDrawer(p, {esc, actions, initialTab: 'overview'});
}
