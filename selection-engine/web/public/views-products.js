// views-products.js — 1:1 Ramp #18/#19 选品库与 #22 左右分栏商品核验弹窗（严格 A/B/C 级 + 全平台可做）

const CHEV_SVG =
  '<svg viewBox="0 0 12 12" width="11" height="11" fill="none" aria-hidden="true"><path d="M2.5 4.25 6 7.75l3.5-3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BOLT_SVG =
  '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" aria-hidden="true"><path d="M8.8 1.5 3.6 9h4.2l-.6 5.5 5.2-7.5H8.2l.6-5.5Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const CLOSE_SVG =
  '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
const CHECK_SVG =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.15"/><path d="m5.3 8.1 1.8 1.8 3.6-3.7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CLOCK_SVG =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.15"/><path d="M8 5v3.4l2 1.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
const SEARCH_SVG =
  '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.25"/><path d="m13.2 13.2 3.3 3.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>';
const GRID_SVG =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true"><rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/><rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/><rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/><rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.2"/></svg>';
const LIST_SVG =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';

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
  const intStr = Number(i).toLocaleString('en-US');
  return `${prefix}${intStr}<span class="num-dec">.${d}${suffix}</span>`;
};
const safeHref = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);
const gradeCls = (g) => (g === 'A' ? 'grade-a' : g === 'B' ? 'grade-b' : 'grade-c');
const toneCls = (t) =>
  t === 'ok' ? 'badge-ok' : t === 'alert' ? 'badge-bad' : t === 'warn' ? 'badge-warn' : 'badge-info';

function stageLabelMap(state) {
  return Object.fromEntries((state.catalog?.outcomeStages || []).map((x) => [x.key, x.label]));
}

function trackedByAsin(state) {
  const m = new Map();
  for (const r of state.scoreboard?.summary?.records || []) if (r?.asin) m.set(String(r.asin), r);
  return m;
}

function reportDownloadUrl({jsonRel, htmlRel, seedId}) {
  if (seedId) return `/api/reports/download?seedId=${encodeURIComponent(seedId)}`;
  const rel = jsonRel || htmlRel;
  return rel ? `/api/reports/download?path=${encodeURIComponent(rel)}` : null;
}

function patentBadgeHtml(status) {
  if (status === 'cleared') return `<span class="rh-patent is-ok">${CHECK_SVG} 已清</span>`;
  if (status === 'cleared_with_notes') return `<span class="rh-patent is-warn">${CLOCK_SVG} 有提醒</span>`;
  return `<span class="rh-patent is-warn">${CLOCK_SVG} 待核</span>`;
}

function patentFullLabel(status) {
  if (status === 'cleared') return '已清（低风险 · 非法律意见）';
  if (status === 'cleared_with_notes') return '有提醒（需复核 · 非法律意见）';
  return '待核（采购前建议复核）';
}

function sliceSelectHtml({id, label, value, options, esc}) {
  const current = options.find((o) => o[0] === value) || options[0];
  return `
    <div class="rh-slice-field">
      <label for="${esc(id)}">${esc(label)}</label>
      <div class="rh-sel-display"><span>${esc(current[1])}</span>${CHEV_SVG}</div>
      <select class="rh-sel-native" id="${esc(id)}" aria-label="${esc(label)}">
        ${options.map(([v, t]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}
      </select>
    </div>`;
}

function filterProducts(all, state, tracked) {
  const filter = state.productFilter || 'all';
  const platFilter = state.productPlatform || 'all';
  const q = String(state.productQuery || '')
    .trim()
    .toLowerCase();
  return all.filter((p) => {
    const pk = String(p.platform || 'amazon').toLowerCase();
    if (platFilter !== 'all' && pk !== platFilter) return false;
    if (filter === 'A' && p.grade !== 'A') return false;
    if (filter === 'B' && p.grade !== 'B') return false;
    if (filter === 'C' && p.grade !== 'C') return false;
    if (filter === 'hot' && !(Number(p.sales) >= 200)) return false;
    if (filter === 'margin' && !(Number(p.grossMarginPct) >= 35)) return false;
    if (filter === 'tracked' && !tracked.has(p.asin)) return false;
    if (q && !`${p.asin} ${p.title} ${p.market || ''} ${pk} ${p.site || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderGallery(host, state, actions) {
  const esc = actions.esc;
  const viewMode = state.productViewMode === 'table' ? 'table' : 'gallery';
  const tracked = trackedByAsin(state);
  const labels = stageLabelMap(state);
  const all = state.products || [];
  const filtered = filterProducts(all, state, tracked);

  const cntA = all.filter((p) => p.grade === 'A').length;
  const cntB = all.filter((p) => p.grade === 'B').length;
  const cntC = all.filter((p) => p.grade === 'C').length;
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
    ['A', `A 级 (${cntA})`],
    ['B', `B 级 (${cntB})`],
    ['C', `C 级 (${cntC})`],
    ['hot', '月销 200+'],
    ['margin', '毛利 35%+'],
    ['tracked', `实盘 (${tracked.size})`],
  ];

  const emptyHtml = `<div class="empty-state">当前筛选下暂无符合条件的 A/B/C 级商品（宁缺毋滥，不混入 D 级或待核线索）<br/><br/><button class="btn btn-primary btn-sm" type="button" data-goto="launcher">启动一轮全平台选品</button></div>`;

  const galleryHtml = `<div class="product-grid">${filtered
    .map((p) => {
      const tr = tracked.get(p.asin);
      const sym = p.currencySymbol || '$';
      const pk = String(p.platform || 'amazon').toLowerCase();
      const badgeText = p.grade ? `${p.grade} 级` : p.verdict || '可做';
      const trLbl = tr ? labels[tr.stage] || tr.stage : null;
      const pct = Math.max(0, Math.min(100, Number(p.grossMarginPct) || 0));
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
            <div class="product-margin-row">
              <div class="product-margin-head">
                <span>毛利率</span>
                <strong class="mono">${p.grossMarginPct != null ? `${Number(p.grossMarginPct).toFixed(1)}%` : '待核'}</strong>
              </div>
              <div class="rh-bar-track"><span class="rh-bar-fill" style="width:${pct}%"></span></div>
            </div>
            <div class="product-metrics-clean">
              <div><span>售价</span><strong class="mono">${fmtMoney(p.price, sym)}</strong></div>
              <div><span>月销</span><strong class="mono">${fmtSales(p.sales)}</strong></div>
              <div><span>净利</span><strong class="mono">${fmtMoney(p.netAfterAd, sym)}</strong></div>
            </div>
            <div class="product-foot">
              <span class="product-rating">${p.star != null ? `${p.star} ★` : ''}${p.reviews != null ? ` · ${p.reviews}` : ''}</span>
              <div class="product-foot-actions">
                <button type="button" class="btn btn-sm btn-link-quiet" data-pdive="${esc(p.asin)}" data-psite="${esc(p.site)}" data-pplat="${esc(pk)}">深挖</button>
                <button type="button" class="btn btn-sm btn-ghost" data-ptrack="${esc(p.asin)}">${tr ? '更新' : '跟进'}</button>
              </div>
            </div>
          </div>
        </article>`;
    })
    .join('')}</div>`;

  const tableHtml = `
    <div class="rh-table-section lib-table-bleed">
      <div class="rh-table-wrap">
        <table class="rh-table">
          <thead>
            <tr>
              <th>商品</th>
              <th>等级</th>
              <th>毛利率</th>
              <th class="is-right">售价</th>
              <th class="is-right">月销</th>
              <th class="is-right">单件净利</th>
              <th class="is-right">专利初筛</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((p) => {
                const sym = p.currencySymbol || '$';
                const pk = String(p.platform || 'amazon').toLowerCase();
                const pct = Math.max(0, Math.min(100, Number(p.grossMarginPct) || 0));
                return `
                  <tr class="rh-row" data-asin="${esc(p.asin)}" data-plat="${esc(pk)}" tabindex="0">
                    <td class="rh-cell-prod">
                      ${p.image ? `<img class="rh-thumb" loading="lazy" referrerpolicy="no-referrer" src="${esc(p.image)}" alt="" data-fallback="${esc(p.asin.slice(-4))}" />` : `<span class="rh-thumb rh-thumb-empty">${esc(p.asin.slice(-4))}</span>`}
                      <div class="rh-prod-text">
                        <div class="rh-prod-title">${esc(p.title)}</div>
                        <div class="rh-prod-meta">${esc(p.asin)} · ${esc(p.site)}${p.market ? ` · ${esc(p.market)}` : ''}</div>
                      </div>
                    </td>
                    <td><span class="rh-grade ${gradeCls(p.grade)}">${esc(p.grade || '—')}</span></td>
                    <td>
                      <div class="rh-margin-val mono">${p.grossMarginPct != null ? `${Number(p.grossMarginPct).toFixed(1)}%` : '待核'}</div>
                      <div class="rh-bar-track"><span class="rh-bar-fill" style="width:${pct}%"></span></div>
                    </td>
                    <td class="is-right rh-num mono">${fmtMoney(p.price, sym)}</td>
                    <td class="is-right rh-num mono">${fmtSales(p.sales)}</td>
                    <td class="is-right rh-num mono">${p.netAfterAd != null ? fmtMoney(p.netAfterAd, sym) : '<span class="rh-muted">待核</span>'}</td>
                    <td class="rh-cell-patent">${patentBadgeHtml(p.patentStatus)}</td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;

  host.innerHTML = `
    <div class="rh-filter-bar lib-filter-bar">
      <div class="rh-filter-left">
        <div class="rh-search-inline">
          ${SEARCH_SVG}
          <input id="prod-search" value="${esc(state.productQuery || '')}" placeholder="筛选 ASIN / 品名 / 平台 / 类目…" />
        </div>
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
  host
    .querySelectorAll('[data-goto]')
    .forEach((el) => el.addEventListener('click', () => actions.switchTab?.(el.dataset.goto)));
  host.querySelectorAll('[data-vm]').forEach((b) =>
    b.addEventListener('click', () => {
      state.productViewMode = b.dataset.vm;
      actions.tick();
      renderGallery(host, state, actions);
    }),
  );
  host.querySelector('#lib-sel-plat')?.addEventListener('change', (e) => {
    state.productPlatform = e.target.value;
    renderGallery(host, state, actions);
  });
  host.querySelector('#lib-sel-filter')?.addEventListener('change', (e) => {
    state.productFilter = e.target.value;
    renderGallery(host, state, actions);
  });
  const searchEl = host.querySelector('#prod-search');
  searchEl?.addEventListener('input', () => {
    state.productQuery = searchEl.value;
    renderGallery(host, state, actions);
    const next = host.querySelector('#prod-search');
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });
  host.querySelectorAll('[data-pdive]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      actions.jumpToDive(b.dataset.pdive, b.dataset.psite, b.dataset.pplat);
    }),
  );
  host.querySelectorAll('[data-ptrack]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const tr = tracked.get(b.dataset.ptrack);
      const hit = filtered.find((x) => x.asin === b.dataset.ptrack);
      actions.openOutcomeDrawer(
        tr || {asin: hit?.asin || b.dataset.ptrack, title: hit?.title || '', predicted: {grade: hit?.grade || ''}},
      );
    }),
  );
  host.querySelectorAll('.product-card, .rh-row').forEach((el) => {
    const open = () => {
      const hit = filtered.find((x) => x.asin === el.dataset.asin && (x.platform || 'amazon') === el.dataset.plat);
      if (hit) actions.openProductModal(hit);
    };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });
}

function renderArtifactsPanel(host, state, actions) {
  const esc = actions.esc;
  const list = state.artifacts || [];
  const kindFilter = state.artifactKind || 'all';
  const filtered = kindFilter === 'all' ? list : list.filter((a) => a.kind === kindFilter);
  const kinds = [
    ['all', '全部', list.length],
    ['dive', '单品深挖', list.filter((a) => a.kind === 'dive').length],
    ['stage', '上架诊断', list.filter((a) => a.kind === 'stage').length],
    ['market', '市场证据', list.filter((a) => a.kind === 'market').length],
    ['heartbeat', '系统心跳', list.filter((a) => a.kind === 'heartbeat').length],
  ];
  host.innerHTML = `
    <div class="lib-sub-tabs">
      ${kinds.map(([k, l, n]) => `<button type="button" class="rh-tab ${kindFilter === k ? 'active' : ''}" data-ak="${k}">${esc(l)}<span>${n}</span></button>`).join('')}
    </div>
    ${
      filtered.length
        ? `<div class="artifact-grid">${filtered
            .map((a) => {
              const rel = a.jsonRel || a.htmlRel || a.mdRel || null;
              return `
          <article class="lib-flat-card">
            <div class="lib-card-head">
              <span class="lib-card-title">${esc(a.title)}</span>
              <span class="badge ${toneCls(a.verdictTone)}">${esc(a.verdict)}</span>
            </div>
            <div class="lib-card-sub">${esc(a.subtitle || '')}</div>
            <div class="lib-kv-grid">
              ${(a.metrics || [])
                .slice(0, 4)
                .map((k) => `<div><span>${esc(k.label)}</span><strong class="mono">${esc(k.value)}</strong></div>`)
                .join('')}
            </div>
            ${
              a.highlights?.length
                ? `<div class="lib-highlights">${a.highlights
                    .slice(0, 2)
                    .map((h) => `<div>${esc(h)}</div>`)
                    .join('')}</div>`
                : ''
            }
            <div class="lib-card-foot">
              <button type="button" class="btn btn-sm btn-ghost" data-art-ai="${esc(a.id)}">派给 Agent 解读</button>
              ${rel ? `<button type="button" class="btn btn-sm btn-primary" data-art-open="${esc(rel)}">查看报告</button>` : ''}
            </div>
          </article>`;
            })
            .join('')}</div>`
        : `<div class="empty-state">暂无结构化分析档案<br/><br/><button class="btn btn-primary btn-sm" type="button" data-goto="launcher">启动一次深挖或心跳</button></div>`
    }`;
  host
    .querySelectorAll('[data-goto]')
    .forEach((el) => el.addEventListener('click', () => actions.switchTab?.(el.dataset.goto)));
  host.querySelectorAll('[data-ak]').forEach((b) =>
    b.addEventListener('click', () => {
      state.artifactKind = b.dataset.ak;
      renderArtifactsPanel(host, state, actions);
    }),
  );
  host.querySelectorAll('[data-art-ai]').forEach((b) =>
    b.addEventListener('click', () => {
      const hit = filtered.find((x) => x.id === b.dataset.artAi);
      if (hit) actions.readbackArtifact?.(hit);
    }),
  );
  host
    .querySelectorAll('[data-art-open]')
    .forEach((b) => b.addEventListener('click', () => actions.openReportViewer?.({path: b.dataset.artOpen})));
}

function renderBatchesPanel(host, state, actions) {
  const esc = actions.esc;
  const batches = (state.reports || []).filter((r) => r.kind === 'blueocean' || r.kind === 'select');
  host.innerHTML = batches.length
    ? `<div class="batch-grid">${batches
        .map((r) => {
          const imgs = Array.isArray(r.previewImages) ? r.previewImages.slice(0, 3) : [];
          const count = r.picksCount ?? 0;
          const canOpen = Boolean(r.seedId || r.jsonRel || r.htmlRel);
          const dlUrl = reportDownloadUrl({jsonRel: r.jsonRel, htmlRel: r.htmlRel, seedId: r.seedId});
          const mediaHtml = imgs.length
            ? `<div class="batch-collage cols-${imgs.length}">${imgs.map((u) => `<div class="batch-shot"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(u)}" alt="${esc(r.displayTitle || '入选商品')}" data-fallback="图" /></div>`).join('')}</div>`
            : `<div class="batch-empty-art">${count > 0 ? `${count} 款 A/B/C 级` : '本轮严格门槛下 0 款合格'}</div>`;
          return `
        <article class="batch-card">
          ${mediaHtml}
          <div class="batch-body">
            <h3 class="batch-title">${esc(r.displayTitle || (r.kind === 'blueocean' ? '蓝海选品' : '跨平台选品'))}</h3>
            <div class="batch-meta-row">
              <span class="badge ${count > 0 ? 'badge-ok' : 'badge-info'}">${count} 款合格</span>
              ${r.origin === 'seed' ? '<span class="v-chip">实测示例</span>' : ''}
              ${r.credits != null ? `<span class="v-chip mono">${r.credits} 积分</span>` : ''}
              ${r.resumable ? '<span class="v-chip v-chip-warn">可续跑</span>' : ''}
            </div>
            <div class="batch-actions">
              <div class="ask-row" style="gap:4px">
                ${r.resumable ? `<button class="btn btn-sm btn-ghost" type="button" data-resume="${esc(r.dirRel)}">续跑</button>` : ''}
                ${dlUrl ? `<a class="btn btn-sm btn-link-quiet" href="${esc(dlUrl)}" download>下载 HTML</a>` : ''}
              </div>
              ${canOpen ? `<button class="btn btn-sm btn-primary" type="button" data-batch-open="${esc(r.jsonRel || r.htmlRel || '')}" data-batch-seed="${esc(r.seedId || '')}">打开报告</button>` : `<button class="btn btn-sm btn-primary" type="button" data-gen="${esc(r.dirRel)}">生成报告</button>`}
            </div>
          </div>
        </article>`;
        })
        .join('')}</div>`
    : `<div class="empty-state">暂无历史选品批次<br/><br/><button class="btn btn-primary btn-sm" type="button" data-goto="launcher">启动第一轮选品</button></div>`;
  attachImgFallback(host);
  host
    .querySelectorAll('[data-goto]')
    .forEach((el) => el.addEventListener('click', () => actions.switchTab?.(el.dataset.goto)));
  host
    .querySelectorAll('[data-gen]')
    .forEach((b) => b.addEventListener('click', () => actions.generateHtml(b.dataset.gen)));
  host
    .querySelectorAll('[data-resume]')
    .forEach((b) => b.addEventListener('click', () => actions.resumeBlueocean?.(b.dataset.resume)));
  host.querySelectorAll('[data-batch-open]').forEach((b) =>
    b.addEventListener('click', () => {
      actions.openReportViewer?.({path: b.dataset.batchOpen || '', seedId: b.dataset.batchSeed || ''});
    }),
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
      <button class="btn btn-primary" id="btn-live-add" type="button">＋ 登记实盘</button>
    </div>
    ${
      records.length
        ? `<div class="rh-table-section lib-table-bleed">
            <div class="rh-table-wrap">
              <table class="rh-table live-table">
                <thead>
                  <tr><th>商品</th><th>阶段</th><th class="is-right">实际到岸</th><th class="is-right">月净利</th><th class="is-right">操作</th></tr>
                </thead>
                <tbody>
                  ${records
                    .map(
                      (r) => `
                    <tr class="rh-row" data-edit-asin="${esc(r.asin)}">
                      <td class="rh-cell-prod">
                        ${r.image ? `<img class="rh-thumb" loading="lazy" referrerpolicy="no-referrer" src="${esc(r.image)}" alt="" data-fallback="${esc(String(r.asin || '').slice(-4))}" />` : `<span class="rh-thumb rh-thumb-empty">${esc(String(r.asin || '').slice(-4))}</span>`}
                        <div class="rh-prod-text">
                          <div class="rh-prod-title">${esc(r.title || r.asin)}</div>
                          <div class="rh-prod-meta mono">${esc(r.asin)}${r.note ? ` · ${esc(r.note)}` : ''}</div>
                        </div>
                      </td>
                      <td><span class="badge ${r.stage === 'profitable' ? 'badge-ok' : r.stage === 'loss' || r.stage === 'abandoned' ? 'badge-bad' : 'badge-info'}">${esc(labels[r.stage] || r.stage)}</span></td>
                      <td class="is-right rh-num mono">${r.actual?.realLandedUsd == null ? '<span class="rh-muted">待填</span>' : `$${r.actual.realLandedUsd}`}</td>
                      <td class="is-right rh-num mono">${r.actual?.monthlyNetProfitUsd == null ? '<span class="rh-muted">待填</span>' : `$${r.actual.monthlyNetProfitUsd}`}</td>
                      <td class="rh-cell-patent"><button class="btn btn-sm btn-ghost" type="button" data-edit-btn="${esc(r.asin)}">更新</button></td>
                    </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>`
        : `<div class="empty-state">还没开始实盘跟进<br/><br/><button class="btn btn-primary btn-sm" id="btn-go-gallery" type="button">去精选商品挑品登记</button></div>`
    }`;
  attachImgFallback(host);
  host.querySelector('#btn-live-add').addEventListener('click', () => actions.openOutcomeDrawer({}));
  host.querySelector('#btn-go-gallery')?.addEventListener('click', () => {
    state.hubMode = 'gallery';
    actions.switchTab('reports');
  });
  const openRec = (asin) => {
    const rec = records.find((x) => x.asin === asin);
    actions.openOutcomeDrawer(rec || {asin});
  };
  host.querySelectorAll('[data-edit-btn]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      openRec(b.dataset.editBtn);
    }),
  );
  host
    .querySelectorAll('tr[data-edit-asin]')
    .forEach((tr) => tr.addEventListener('click', () => openRec(tr.dataset.editAsin)));
}

export function renderProductHubView(root, state, actions) {
  const mode = ['gallery', 'artifacts', 'batches', 'live'].includes(state.hubMode) ? state.hubMode : 'gallery';
  const prodCount = state.products?.length ?? 0;
  const artCount = state.artifacts?.length ?? 0;
  const batchCount = (state.reports || []).filter((r) => r.kind === 'blueocean' || r.kind === 'select').length;
  const trackedCount = state.scoreboard?.summary?.trackedCount ?? 0;

  root.innerHTML = `
    <div class="ramp-home lib-shell">
      <header class="rh-header">
        <div>
          <div class="rh-crumb">Sorftime · 资产库</div>
          <h1 class="rh-title">选品库</h1>
        </div>
        <div class="rh-header-right">
          <button type="button" class="rh-btn rh-btn-secondary" id="btn-hub-refresh">刷新</button>
          <button type="button" class="rh-btn rh-btn-primary" id="btn-hub-new">新建选品</button>
        </div>
      </header>
      <div class="rh-tabs lib-top-tabs" role="tablist" aria-label="选品库分类">
        <button type="button" role="tab" aria-selected="${mode === 'gallery'}" class="rh-tab ${mode === 'gallery' ? 'active' : ''}" data-hub="gallery">精选商品<span>${prodCount}</span></button>
        <button type="button" role="tab" aria-selected="${mode === 'artifacts'}" class="rh-tab ${mode === 'artifacts' ? 'active' : ''}" data-hub="artifacts">分析档案<span>${artCount}</span></button>
        <button type="button" role="tab" aria-selected="${mode === 'batches'}" class="rh-tab ${mode === 'batches' ? 'active' : ''}" data-hub="batches">历史报告<span>${batchCount}</span></button>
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
  else if (mode === 'artifacts') renderArtifactsPanel(host, state, actions);
  else if (mode === 'batches') renderBatchesPanel(host, state, actions);
  else renderLiveTrackingPanel(host, state, actions);
}

/** 1:1 Ramp #22 左右对开分栏商品核验弹窗（左暖亚麻原件证据，右纯白 AI 结构化核验） */
export function renderProductDossierModal(modal, p, esc, actions) {
  const sym = p.currencySymbol || '$';
  const pk = String(p.platform || 'amazon').toLowerCase();
  modal.querySelector('#product-modal-title').textContent = `${p.asin} · ${pk} ${p.site}`;
  const body = modal.querySelector('#product-modal-body');
  const canOpen = Boolean(p.seedReportId || p.jsonRel || p.htmlRel);
  const dlUrl = reportDownloadUrl({jsonRel: p.jsonRel, htmlRel: p.htmlRel, seedId: p.seedReportId});
  const qUrl = safeHref(p.supplierUrl);
  const pct = Math.max(0, Math.min(100, Number(p.grossMarginPct) || 0));
  const netHtml = p.netAfterAd != null ? fmtSplitNum(p.netAfterAd, sym, '', 2) : '待核';
  const marginHtml = p.grossMarginPct != null ? fmtSplitNum(p.grossMarginPct, '', '%', 1) : '待核';

  body.innerHTML = `
    <div class="dm-split">
      <div class="dm-left">
        <div class="dm-photo-sheet">
          ${p.image ? `<img referrerpolicy="no-referrer" src="${esc(p.image)}" alt="${esc(p.title)}" data-fallback="${esc(p.asin)}" />` : `<div class="photo-fallback">${esc(p.asin)}</div>`}
        </div>
        ${
          p.supplierPhoto
            ? `<div class="dm-supplier-bar">
                <img referrerpolicy="no-referrer" src="${esc(p.supplierPhoto)}" alt="1688 参考同款" data-fallback="1688" />
                <div class="dm-supplier-info">
                  <strong>1688 参考同款</strong>
                  <span>${p.quoteCny != null ? `¥${p.quoteCny}` : '价格待核'}${p.moq != null ? ` · 起订 ${p.moq}` : ''}${p.quoteGrade ? ` · ${esc(p.quoteGrade)} 级` : ''}</span>
                </div>
                ${qUrl ? `<a class="dm-ext-link" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer" title="打开 1688 原链接">↗</a>` : ''}
              </div>`
            : `<div class="dm-supplier-empty">暂无 1688 参考图 · 可派给核价 Agent 补查</div>`
        }
      </div>

      <div class="dm-right">
        <div class="dm-right-scroll">
          <div class="dm-top-row">
            <div class="dm-crumb">
              <span class="rh-grade ${gradeCls(p.grade)}">${esc(p.grade || '—')}</span>
              <span>${esc(p.market || '细分市场')}</span>
              <span class="dm-dot">·</span>
              <span class="mono">${esc(p.day || '')}</span>
            </div>
            <button class="icon-btn" type="button" id="dm-close-btn" aria-label="关闭商品详情">${CLOSE_SVG}</button>
          </div>

          <div class="dm-ai-banner">${BOLT_SVG}<span>Multi-Agent 已自动完成 1688 核价、利润核算与专利初筛</span></div>

          <h3 class="dm-title">${esc(p.title)}</h3>

          <div class="dm-headline-kpis">
            <div class="dm-kpi">
              <span class="dm-kpi-label">扣广单件净利</span>
              <div class="dm-kpi-num mono">${netHtml}</div>
            </div>
            <div class="dm-kpi">
              <span class="dm-kpi-label">预估毛利率</span>
              <div class="dm-kpi-num mono">${marginHtml}</div>
              <div class="rh-bar-track dm-kpi-bar"><span class="rh-bar-fill" style="width:${pct}%"></span></div>
            </div>
          </div>

          <div class="dm-kv-list">
            <div class="dm-kv-row">
              <span class="dm-kv-k">ASIN / 平台</span>
              <span class="dm-kv-v mono">${esc(p.asin)} · ${esc(pk)} ${esc(p.site)}</span>
            </div>
            <div class="dm-kv-row">
              <span class="dm-kv-k">${BOLT_SVG}售价 / 月销</span>
              <span class="dm-kv-v mono">${fmtMoney(p.price, sym)} · ${fmtSales(p.sales)} 件/月</span>
            </div>
            <div class="dm-kv-row">
              <span class="dm-kv-k">评分与评论</span>
              <span class="dm-kv-v mono">${p.star ?? '—'} ★ · ${p.reviews ?? '—'} 条</span>
            </div>
            <div class="dm-kv-row">
              <span class="dm-kv-k">${BOLT_SVG}专利初筛</span>
              <span class="dm-kv-v">${esc(patentFullLabel(p.patentStatus))}</span>
            </div>
            <div class="dm-kv-row">
              <span class="dm-kv-k">${BOLT_SVG}1688 报价</span>
              <span class="dm-kv-v mono">${p.quoteCny != null ? `¥${p.quoteCny}${p.moq != null ? ` · 起订 ${p.moq}` : ''}${p.quoteGrade ? ` · ${esc(p.quoteGrade)} 级` : ''}` : '待核'}</span>
            </div>
          </div>
        </div>

        <div class="dm-foot">
          <div class="dm-foot-left">
            ${dlUrl ? `<a class="btn btn-link-quiet" href="${esc(dlUrl)}" download>下载 HTML</a>` : ''}
            <button class="btn btn-link-quiet" type="button" id="dm-track">实盘跟进</button>
          </div>
          <div class="dm-foot-right">
            <button class="btn btn-ghost" type="button" id="dm-agent">核价 Agent</button>
            <button class="btn btn-ghost" type="button" id="dm-patent">专利 Agent</button>
            ${canOpen ? `<button class="btn btn-primary" type="button" id="dm-report">查看报告 →</button>` : ''}
          </div>
        </div>
      </div>
    </div>`;

  attachImgFallback(body);
  body.querySelector('#dm-close-btn')?.addEventListener('click', () => modal.close());
  body.querySelector('#dm-report')?.addEventListener('click', () => {
    modal.close();
    actions.openReportViewer?.({path: p.jsonRel || p.htmlRel || '', seedId: p.seedReportId || ''});
  });
  body.querySelector('#dm-agent').onclick = () => {
    modal.close();
    actions.askAgent?.(`帮我深挖 ${pk} ${p.site} ${p.asin}`, 'sourcing');
  };
  body.querySelector('#dm-patent').onclick = () => {
    modal.close();
    actions.askAgent?.(`核查 ${p.asin} 专利和侵权风险`, 'patent');
  };
  body.querySelector('#dm-track').onclick = () => {
    modal.close();
    actions.openOutcomeDrawer({asin: p.asin, title: p.title, predicted: {grade: p.grade || ''}});
  };
  modal.showModal();
}
