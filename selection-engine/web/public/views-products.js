// views-products.js — 统一选品库（严格 A/B/C 级 + 跨平台可做；原生报告预览 + 零 D 级 + 零 Markdown 墙）

function attachImgFallback(container, label = '暂无图') {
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
const gradeClass = (g) =>
  g === 'A' ? 'grade-pill-A' : g === 'B' ? 'grade-pill-B' : g === 'C' ? 'grade-pill-C' : 'grade-pill-other';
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

function renderGallery(host, state, actions) {
  const esc = actions.esc;
  const filter = state.productFilter || 'all';
  const platFilter = state.productPlatform || 'all';
  const q = String(state.productQuery || '')
    .trim()
    .toLowerCase();
  const tracked = trackedByAsin(state);
  const labels = stageLabelMap(state);
  const all = state.products || [];
  const hasLocal = all.some((p) => p.origin === 'local');
  const hasSeed = all.some((p) => p.origin === 'seed');

  const cntA = all.filter((p) => p.grade === 'A').length;
  const cntB = all.filter((p) => p.grade === 'B').length;
  const cntC = all.filter((p) => p.grade === 'C').length;
  const platCounts = {all: all.length, amazon: 0, tiktok: 0, temu: 0, shopee: 0, walmart: 0};
  for (const p of all) {
    const pk = String(p.platform || 'amazon').toLowerCase();
    if (pk in platCounts) platCounts[pk] += 1;
  }

  const filtered = all.filter((p) => {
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

  const filters = [
    ['all', `全部 ${all.length}`],
    ['A', `A 级 (${cntA})`],
    ['B', `B 级 (${cntB})`],
    ['C', `C 级 (${cntC})`],
    ['hot', '月销 200+'],
    ['margin', '毛利 35%+'],
    ['tracked', `实盘 ${tracked.size}`],
  ];
  const platTabs = [
    ['all', '全平台'],
    ['amazon', `Amazon (${platCounts.amazon})`],
    ['tiktok', `TikTok (${platCounts.tiktok})`],
    ['temu', `Temu (${platCounts.temu})`],
    ['shopee', `Shopee (${platCounts.shopee})`],
    ['walmart', `Walmart (${platCounts.walmart})`],
  ].filter(([k]) => k === 'all' || platCounts[k] > 0);

  host.innerHTML = `
    <div class="hub-toolbar" style="flex-wrap:wrap;gap:10px">
      <div class="subtabs">
        ${platTabs.length > 2 ? platTabs.map(([k, l]) => `<button type="button" class="chip ${platFilter === k ? 'active' : ''}" data-pp="${k}">${esc(l)}</button>`).join('') : ''}
        ${filters.map(([k, l]) => `<button type="button" class="chip ${filter === k ? 'active' : ''}" data-pf="${k}">${esc(l)}</button>`).join('')}
      </div>
      <input class="input hub-search" id="prod-search" value="${esc(state.productQuery || '')}" placeholder="搜 ASIN / 品名 / 平台 / 类目" />
    </div>
    ${
      filtered.length
        ? `<div class="product-grid">${filtered
            .map((p) => {
              const tr = tracked.get(p.asin);
              const sym = p.currencySymbol || '$';
              const pk = String(p.platform || 'amazon').toLowerCase();
              const trLbl = tr ? labels[tr.stage] || tr.stage : null;
              const badgeLeft = p.grade ? `${p.grade} 级` : p.verdict || '可做';
              const originHint =
                hasLocal && hasSeed
                  ? p.origin === 'seed'
                    ? ' · 实测'
                    : ' · 自跑'
                  : p.origin === 'seed'
                    ? ' · 实测'
                    : '';
              const badgeRight =
                trLbl ||
                `${p.patentStatus === 'cleared' ? `${p.site} · 低风险` : `${pk === 'amazon' ? '' : `${pk} · `}${p.site}`}${originHint}`;
              const thirdLabel = p.grossMarginPct != null ? '毛利率' : '评论数';
              const thirdVal = p.grossMarginPct != null ? `${p.grossMarginPct}%` : (p.reviews ?? '待核');
              return `
          <article class="product-card" data-asin="${esc(p.asin)}" data-plat="${esc(pk)}" tabindex="0" role="button" aria-label="查看 ${esc(p.title)}">
            <div class="product-stage">
              <span class="stage-badge-tl ${gradeClass(p.grade)}">${esc(badgeLeft)}</span>
              <span class="stage-badge-tr">${esc(badgeRight)}</span>
              ${p.image ? `<img class="main-photo" loading="lazy" referrerpolicy="no-referrer" src="${esc(p.image)}" alt="${esc(p.title)}" data-fallback="${esc(p.asin)}" />` : `<div class="photo-fallback">${esc(p.asin)}</div>`}
              ${p.sales != null ? `<span class="stage-badge-bl">月销 ${fmtSales(p.sales)}</span>` : ''}
              ${p.supplierPhoto ? `<span class="supplier-pip" title="1688 参考同款"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(p.supplierPhoto)}" alt="1688 同款" data-fallback="1688" /></span>` : ''}
            </div>
            <div class="product-meta">
              <h3 class="product-title">${esc(p.title)}</h3>
              <div class="product-metrics">
                <div class="pm-cell"><span class="pm-k">售价</span><span class="pm-v">${fmtMoney(p.price, sym)}</span></div>
                <div class="pm-cell"><span class="pm-k">月销额</span><span class="pm-v">${p.revenue == null ? '待核' : `${sym}${(p.revenue / 1000).toFixed(1)}k`}</span></div>
                <div class="pm-cell"><span class="pm-k">${thirdLabel}</span><span class="pm-v accent">${esc(thirdVal)}</span></div>
              </div>
              <div class="product-foot">
                <span class="product-rating">${p.star != null ? `<b>★</b> ${p.star}` : ''}${p.reviews != null ? ` · ${p.reviews}` : ''}</span>
                <div class="subtabs" style="gap:6px">
                  <button type="button" class="btn btn-sm btn-ghost" data-pdive="${esc(p.asin)}" data-psite="${esc(p.site)}" data-pplat="${esc(pk)}">深挖</button>
                  <button type="button" class="btn btn-sm btn-primary" data-ptrack="${esc(p.asin)}">${tr ? '更新' : '跟进'}</button>
                </div>
              </div>
            </div>
          </article>`;
            })
            .join('')}</div>`
        : `<div class="empty-state">当前筛选下暂无符合条件的 A/B/C 级商品（宁缺毋滥，不混入 D 级或待核线索）<br/><br/><button class="btn btn-primary btn-sm" type="button" data-goto="launcher">去跑一轮全平台选品</button></div>`
    }`;

  attachImgFallback(host);
  host
    .querySelectorAll('[data-goto]')
    .forEach((el) => el.addEventListener('click', () => actions.switchTab?.(el.dataset.goto)));
  host.querySelectorAll('[data-pp]').forEach((b) =>
    b.addEventListener('click', () => {
      state.productPlatform = b.dataset.pp;
      renderGallery(host, state, actions);
    }),
  );
  host.querySelectorAll('[data-pf]').forEach((b) =>
    b.addEventListener('click', () => {
      state.productFilter = b.dataset.pf;
      renderGallery(host, state, actions);
    }),
  );
  const searchEl = host.querySelector('#prod-search');
  searchEl.addEventListener('input', () => {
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
  host.querySelectorAll('.product-card').forEach((card) => {
    const open = () => {
      const hit = filtered.find((x) => x.asin === card.dataset.asin && (x.platform || 'amazon') === card.dataset.plat);
      if (hit) actions.openProductModal(hit);
    };
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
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
    ['all', `全部 ${list.length}`],
    ['dive', '单品深挖'],
    ['stage', '上架诊断'],
    ['market', '市场证据'],
    ['heartbeat', '系统心跳'],
  ];
  host.innerHTML = `
    <div class="hub-toolbar">
      <div class="subtabs">${kinds.map(([k, l]) => `<button type="button" class="chip ${kindFilter === k ? 'active' : ''}" data-ak="${k}">${esc(l)}</button>`).join('')}</div>
    </div>
    ${
      filtered.length
        ? `<div class="artifact-grid">${filtered
            .map((a) => {
              const rel = a.jsonRel || a.htmlRel || a.mdRel || null;
              return `
          <article class="ag-artifact-card">
            <div class="ag-card-head">
              <span class="ag-card-title">${esc(a.title)}</span>
              <span class="badge ${toneCls(a.verdictTone)}">${esc(a.verdict)}</span>
            </div>
            <div class="ag-card-sub">${esc(a.subtitle || '')}</div>
            <div class="ag-kpi-strip">
              ${(a.metrics || [])
                .slice(0, 4)
                .map(
                  (k) => `<div class="ag-kpi-cell"><span>${esc(k.label)}</span><strong>${esc(k.value)}</strong></div>`,
                )
                .join('')}
            </div>
            ${
              a.highlights?.length
                ? `<div class="ag-art-list">${a.highlights
                    .slice(0, 2)
                    .map((h) => `<div>• ${esc(h)}</div>`)
                    .join('')}</div>`
                : ''
            }
            <div class="ag-card-actions">
              <button type="button" class="btn btn-sm btn-primary" data-art-ai="${esc(a.id)}">✦ 派给 Agent 解读</button>
              ${rel ? `<button type="button" class="btn btn-sm btn-ghost" data-art-open="${esc(rel)}">完整报告</button>` : ''}
            </div>
          </article>`;
            })
            .join('')}</div>`
        : `<div class="empty-state">暂无结构化分析档案<br/><br/><button class="btn btn-primary btn-sm" type="button" data-goto="launcher">去运行一次深挖或心跳</button></div>`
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
  host.querySelectorAll('[data-art-open]').forEach((b) =>
    b.addEventListener('click', () => {
      actions.openReportViewer?.({path: b.dataset.artOpen});
    }),
  );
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
            : `<div class="batch-empty-art"><span class="v-chip">${count > 0 ? `${count} 款 A/B/C 级` : '本轮 0 款合格'}</span></div>`;
          return `
        <article class="batch-card">
          ${mediaHtml}
          <div class="batch-body">
            <h3 class="batch-title">${esc(r.displayTitle || (r.kind === 'blueocean' ? '蓝海选品' : '跨平台选品'))}</h3>
            <div class="launch-pills">
              <span class="badge ${count > 0 ? 'badge-ok' : 'badge-info'}">${count} 款合格</span>
              ${r.origin === 'seed' ? '<span class="v-chip">官方实测</span>' : ''}
              ${r.credits != null ? `<span class="v-chip">${r.credits} 积分</span>` : ''}
              ${r.resumable ? '<span class="v-chip v-chip-warn">可续跑</span>' : ''}
            </div>
            <div class="batch-actions">
              <div class="subtabs" style="gap:6px">
                ${r.resumable ? `<button class="btn btn-sm btn-ghost" type="button" data-resume="${esc(r.dirRel)}">续跑</button>` : ''}
                ${dlUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(dlUrl)}" download>下载</a>` : ''}
              </div>
              ${canOpen ? `<button class="btn btn-sm btn-primary" type="button" data-batch-open="${esc(r.jsonRel || r.htmlRel || '')}" data-batch-seed="${esc(r.seedId || '')}">打开报告</button>` : `<button class="btn btn-sm btn-primary" type="button" data-gen="${esc(r.dirRel)}">生成报告</button>`}
            </div>
          </div>
        </article>`;
        })
        .join('')}</div>`
    : `<div class="empty-state">暂无选品批次<br/><br/><button class="btn btn-primary btn-sm" type="button" data-goto="launcher">启动第一轮选品</button></div>`;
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
    <div class="track-strip">
      <div class="track-stat"><span>跟进中</span><strong>${s.trackedCount ?? 0}</strong></div>
      <div class="track-stat"><span>已闭环</span><strong>${s.closedCount ?? 0} / ${s.minClosed ?? 5}</strong></div>
      <div class="track-stat"><span>实盘胜率</span><strong class="mint">${s.winRatePct == null ? '待积累' : `${s.winRatePct}%`}</strong></div>
      <button class="btn btn-primary" id="btn-live-add" type="button">＋ 登记实盘</button>
    </div>
    ${
      records.length
        ? `<div class="card-grid-3">${records
            .map(
              (r) => `
          <div class="item-glass-card">
            <div class="watch-card-row">
              ${r.image ? `<span class="watch-thumb"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(r.image)}" alt="${esc(r.asin)}" data-fallback="${esc(r.asin.slice(-4))}" /></span>` : `<span class="watch-thumb"><span class="watch-thumb-empty">${esc(String(r.asin || '').slice(-4))}</span></span>`}
              <div style="min-width:0;flex:1">
                <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
                  <span class="v-chip">${esc(r.asin)}</span>
                  <span class="badge ${r.stage === 'profitable' ? 'badge-ok' : r.stage === 'loss' || r.stage === 'abandoned' ? 'badge-bad' : 'badge-info'}">${esc(labels[r.stage] || r.stage)}</span>
                </div>
                <div style="margin-top:5px;font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.title || r.asin)}</div>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto">
              <span class="v-chip">${r.actual?.monthlyNetProfitUsd == null ? '净利待填' : `$${r.actual.monthlyNetProfitUsd}/月`}</span>
              <button class="btn btn-sm btn-ghost" data-edit-asin="${esc(r.asin)}" type="button">更新</button>
            </div>
          </div>`,
            )
            .join('')}</div>`
        : `<div class="empty-state">还没开始实盘跟进<br/><br/><button class="btn btn-primary btn-sm" id="btn-go-gallery" type="button">去商品画廊挑品跟进</button></div>`
    }`;
  attachImgFallback(host);
  host.querySelector('#btn-live-add').addEventListener('click', () => actions.openOutcomeDrawer({}));
  host.querySelector('#btn-go-gallery')?.addEventListener('click', () => {
    state.hubMode = 'gallery';
    actions.switchTab('reports');
  });
  host.querySelectorAll('[data-edit-asin]').forEach((b) =>
    b.addEventListener('click', () => {
      const rec = records.find((x) => x.asin === b.dataset.editAsin);
      actions.openOutcomeDrawer(rec || {asin: b.dataset.editAsin});
    }),
  );
}

export function renderProductHubView(root, state, actions) {
  const mode = ['gallery', 'artifacts', 'batches', 'live'].includes(state.hubMode) ? state.hubMode : 'gallery';
  const trackedCount = state.scoreboard?.summary?.trackedCount ?? 0;
  const artCount = state.artifacts?.length ?? 0;
  root.innerHTML = `
    <div class="studio-shell">
      <div class="hub-toolbar">
        <div class="seg-control hub-seg">
          <button type="button" class="seg-pill ${mode === 'gallery' ? 'active' : ''}" data-hub="gallery">商品画廊</button>
          <button type="button" class="seg-pill ${mode === 'artifacts' ? 'active' : ''}" data-hub="artifacts">分析档案${artCount ? ` (${artCount})` : ''}</button>
          <button type="button" class="seg-pill ${mode === 'batches' ? 'active' : ''}" data-hub="batches">选品批次</button>
          <button type="button" class="seg-pill ${mode === 'live' ? 'active' : ''}" data-hub="live">我的实盘${trackedCount ? ` (${trackedCount})` : ''}</button>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-hub-refresh">刷新</button>
      </div>
      <div id="hub-host" class="studio-shell"></div>
    </div>`;
  root.querySelectorAll('[data-hub]').forEach((b) =>
    b.addEventListener('click', () => {
      state.hubMode = b.dataset.hub;
      actions.tick();
      renderProductHubView(root, state, actions);
    }),
  );
  root.querySelector('#btn-hub-refresh').addEventListener('click', () => actions.reloadReports());
  const host = root.querySelector('#hub-host');
  if (mode === 'gallery') renderGallery(host, state, actions);
  else if (mode === 'artifacts') renderArtifactsPanel(host, state, actions);
  else if (mode === 'batches') renderBatchesPanel(host, state, actions);
  else renderLiveTrackingPanel(host, state, actions);
}

export function renderProductDossierModal(modal, p, esc, actions) {
  const sym = p.currencySymbol || '$';
  const pk = String(p.platform || 'amazon').toLowerCase();
  modal.querySelector('#product-modal-title').textContent = `${p.asin} · ${pk} ${p.site}`;
  const body = modal.querySelector('#product-modal-body');
  const canOpen = Boolean(p.seedReportId || p.jsonRel || p.htmlRel);
  const dlUrl = reportDownloadUrl({jsonRel: p.jsonRel, htmlRel: p.htmlRel, seedId: p.seedReportId});
  body.innerHTML = `
    <div class="dossier-split">
      <div class="dossier-media">
        <div class="dossier-hero-box">
          ${p.image ? `<img referrerpolicy="no-referrer" src="${esc(p.image)}" alt="${esc(p.title)}" data-fallback="${esc(p.asin)}" />` : `<div class="photo-fallback">${esc(p.asin)}</div>`}
        </div>
        ${p.supplierPhoto ? `<div class="dossier-sub-photo"><img referrerpolicy="no-referrer" src="${esc(p.supplierPhoto)}" alt="1688 货源" data-fallback="1688" /><div style="min-width:0"><div style="font-size:12.5px;font-weight:500">1688 参考同款</div><div style="font-size:11.5px;color:var(--text-muted)">${p.quoteCny != null ? `¥${p.quoteCny}` : '价格待核'}${p.moq != null ? ` · 起订 ${p.moq}` : ''}${p.quoteGrade ? ` · ${esc(p.quoteGrade)} 级` : ''}</div></div></div>` : ''}
      </div>
      <div class="field" style="gap:14px">
        <div class="launch-pills">
          <span class="badge ${p.grade === 'A' ? 'badge-ok' : p.grade === 'B' ? 'badge-info' : 'badge-warn'}">${esc(p.grade ? `${p.grade} 级` : p.verdict || pk)}</span>
          ${p.origin === 'seed' ? '<span class="v-chip">官方实测</span>' : ''}
          ${p.market ? `<span class="v-chip">${esc(p.market)}</span>` : ''}
          <span class="v-chip">${esc(p.day || '')}</span>
        </div>
        <div style="font-size:14.5px;font-weight:500;line-height:1.45">${esc(p.title)}</div>
        <div class="dossier-stats">
          <div class="dossier-stat"><span>售价</span><strong>${fmtMoney(p.price, sym)}</strong></div>
          <div class="dossier-stat"><span>月销</span><strong>${fmtSales(p.sales)}</strong></div>
          <div class="dossier-stat"><span>毛利率</span><strong style="color:var(--accent)">${p.grossMarginPct == null ? '待核' : `${p.grossMarginPct}%`}</strong></div>
          <div class="dossier-stat"><span>扣广净利</span><strong>${fmtMoney(p.netAfterAd, sym)}</strong></div>
          <div class="dossier-stat"><span>评分 / 评论</span><strong>${p.star ?? '—'} / ${p.reviews ?? '—'}</strong></div>
          <div class="dossier-stat"><span>专利状态</span><strong>${esc(p.patentStatus === 'cleared' ? '低风险' : p.patentStatus === 'cleared_with_notes' ? '有提醒' : p.patentStatus || '待核')}</strong></div>
        </div>
        <div class="ask-row" style="margin-top:4px">
          ${canOpen ? `<button class="btn btn-primary" type="button" id="dm-report">完整报告</button>` : ''}
          ${dlUrl ? `<a class="btn btn-ghost" href="${esc(dlUrl)}" download>下载 HTML</a>` : ''}
          <button class="btn btn-ghost" type="button" id="dm-agent">✦ 派给核价 Agent</button>
          <button class="btn btn-ghost" type="button" id="dm-patent">专利排雷 Agent</button>
          <button class="btn btn-ghost" type="button" id="dm-track">实盘跟进</button>
        </div>
      </div>
    </div>`;
  attachImgFallback(body);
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
