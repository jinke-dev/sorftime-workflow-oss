// views-products.js — 纯视觉「选品库」（商品画廊 | 选品批次拼图 | 我的实盘；彻底无 Markdown 墙与内部文件名）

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

function stageLabelMap(state) {
  return Object.fromEntries((state.catalog?.outcomeStages || []).map((x) => [x.key, x.label]));
}

function trackedByAsin(state) {
  const m = new Map();
  for (const r of state.scoreboard?.summary?.records || []) {
    if (r?.asin) m.set(String(r.asin), r);
  }
  return m;
}

function renderGallery(host, state, actions) {
  const esc = actions.esc;
  const filter = state.productFilter || 'all';
  const q = String(state.productQuery || '')
    .trim()
    .toLowerCase();
  const tracked = trackedByAsin(state);
  const labels = stageLabelMap(state);
  const all = state.products || [];
  const filtered = all.filter((p) => {
    if (filter === 'A' && p.grade !== 'A') return false;
    if (filter === 'B' && p.grade !== 'B') return false;
    if (filter === 'hot' && !(Number(p.sales) >= 200)) return false;
    if (filter === 'margin' && !(Number(p.grossMarginPct) >= 35)) return false;
    if (filter === 'tracked' && !tracked.has(p.asin)) return false;
    if (q && !`${p.asin} ${p.title} ${p.market || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const filters = [
    ['all', `全部 ${all.length}`],
    ['A', 'A 级'],
    ['B', 'B 级'],
    ['hot', '月销 200+'],
    ['margin', '毛利 35%+'],
    ['tracked', `实盘 ${tracked.size}`],
  ];

  host.innerHTML = `
    <div class="hub-toolbar">
      <div class="subtabs">
        ${filters.map(([k, l]) => `<button type="button" class="chip ${filter === k ? 'active' : ''}" data-pf="${k}">${l}</button>`).join('')}
      </div>
      <input class="input hub-search" id="prod-search" value="${esc(state.productQuery || '')}" placeholder="搜 ASIN / 品名 / 类目" />
    </div>
    ${
      filtered.length
        ? `<div class="product-grid">${filtered
            .map((p) => {
              const tr = tracked.get(p.asin);
              const trLbl = tr ? labels[tr.stage] || tr.stage : null;
              return `
          <article class="product-card" data-asin="${esc(p.asin)}" tabindex="0" role="button" aria-label="查看 ${esc(p.title)}">
            <div class="product-stage">
              <span class="stage-badge-tl ${gradeClass(p.grade)}">${esc(p.grade ? `${p.grade} 级` : '历史品')}</span>
              <span class="stage-badge-tr">${esc(trLbl || (p.patentStatus === 'cleared' ? `${p.site} · 低风险` : p.site))}</span>
              ${p.image ? `<img class="main-photo" loading="lazy" referrerpolicy="no-referrer" src="${esc(p.image)}" alt="${esc(p.title)}" data-fallback="${esc(p.asin)}" />` : `<div class="photo-fallback">${esc(p.asin)}</div>`}
              ${p.sales != null ? `<span class="stage-badge-bl">月销 ${fmtSales(p.sales)}</span>` : ''}
              ${p.supplierPhoto ? `<span class="supplier-pip" title="1688 参考同款"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(p.supplierPhoto)}" alt="1688 同款" data-fallback="1688" /></span>` : ''}
            </div>
            <div class="product-meta">
              <h3 class="product-title">${esc(p.title)}</h3>
              <div class="product-metrics">
                <div class="pm-cell"><span class="pm-k">售价</span><span class="pm-v">${fmtMoney(p.price)}</span></div>
                <div class="pm-cell"><span class="pm-k">月销额</span><span class="pm-v">${p.revenue == null ? '待核' : `$${(p.revenue / 1000).toFixed(1)}k`}</span></div>
                <div class="pm-cell"><span class="pm-k">毛利率</span><span class="pm-v accent">${p.grossMarginPct == null ? '待核' : `${p.grossMarginPct}%`}</span></div>
              </div>
              <div class="product-foot">
                <span class="product-rating">${p.star != null ? `<b>★</b> ${p.star}` : ''}${p.reviews != null ? ` · ${p.reviews}` : ''}</span>
                <div class="subtabs" style="gap:6px">
                  <button type="button" class="btn btn-sm btn-ghost" data-pdive="${esc(p.asin)}" data-psite="${esc(p.site)}">深挖</button>
                  <button type="button" class="btn btn-sm btn-primary" data-ptrack="${esc(p.asin)}">${tr ? '更新' : '跟进'}</button>
                </div>
              </div>
            </div>
          </article>`;
            })
            .join('')}</div>`
        : `<div class="empty-state">暂无匹配商品<br/><br/><button class="btn btn-primary btn-sm" type="button" data-goto="launcher">去跑一轮蓝海选品</button></div>`
    }
  `;

  attachImgFallback(host);
  host
    .querySelectorAll('[data-goto]')
    .forEach((el) => el.addEventListener('click', () => actions.switchTab?.(el.dataset.goto)));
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
      actions.jumpToDive(b.dataset.pdive, b.dataset.psite);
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
      const hit = filtered.find((x) => x.asin === card.dataset.asin);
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

function renderBatchesPanel(host, state, actions) {
  const esc = actions.esc;
  const batches = (state.reports || []).filter((r) => r.kind === 'blueocean' || r.kind === 'select');

  host.innerHTML = batches.length
    ? `<div class="batch-grid">${batches
        .map((r) => {
          const imgs = Array.isArray(r.previewImages) ? r.previewImages.slice(0, 3) : [];
          const count = r.picksCount ?? 0;
          const htmlUrl = r.hasHtml && r.htmlRel ? `/api/reports/file?path=${encodeURIComponent(r.htmlRel)}` : null;
          const mediaHtml = imgs.length
            ? `<div class="batch-collage cols-${imgs.length}">${imgs
                .map(
                  (u) =>
                    `<div class="batch-shot"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(u)}" alt="${esc(r.displayTitle || '入选商品')}" data-fallback="图" /></div>`,
                )
                .join('')}</div>`
            : `<div class="batch-empty-art"><span class="v-chip">${count > 0 ? `${count} 款入选` : '本轮 0 款入选'}</span></div>`;
          return `
        <article class="batch-card">
          ${mediaHtml}
          <div class="batch-body">
            <h3 class="batch-title">${esc(r.displayTitle || (r.kind === 'blueocean' ? '蓝海选品' : '通用选品'))}</h3>
            <div class="launch-pills">
              <span class="badge ${count > 0 ? 'badge-ok' : 'badge-info'}">${count} 款入选</span>
              ${r.credits != null ? `<span class="v-chip">${r.credits} 积分</span>` : ''}
              ${r.resumable ? '<span class="v-chip v-chip-warn">可续跑</span>' : ''}
            </div>
            <div class="batch-actions">
              ${r.resumable ? `<button class="btn btn-sm btn-ghost" type="button" data-resume="${esc(r.dirRel)}">续跑</button>` : '<span></span>'}
              ${
                htmlUrl
                  ? `<a class="btn btn-sm btn-primary" href="${htmlUrl}" target="_blank" rel="noopener">打开报告</a>`
                  : `<button class="btn btn-sm btn-primary" type="button" data-gen="${esc(r.dirRel)}">生成报告</button>`
              }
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
              ${
                r.image
                  ? `<span class="watch-thumb"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(r.image)}" alt="${esc(r.asin)}" data-fallback="${esc(r.asin.slice(-4))}" /></span>`
                  : `<span class="watch-thumb"><span class="watch-thumb-empty">${esc(String(r.asin || '').slice(-4))}</span></span>`
              }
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
    }
  `;

  attachImgFallback(host);
  host.querySelector('#btn-live-add').addEventListener('click', () => actions.openOutcomeDrawer({}));
  const goBtn = host.querySelector('#btn-go-gallery');
  if (goBtn) {
    goBtn.addEventListener('click', () => {
      state.hubMode = 'gallery';
      actions.switchTab('reports');
    });
  }
  host.querySelectorAll('[data-edit-asin]').forEach((b) =>
    b.addEventListener('click', () => {
      const rec = records.find((x) => x.asin === b.dataset.editAsin);
      actions.openOutcomeDrawer(rec || {asin: b.dataset.editAsin});
    }),
  );
}

export function renderProductHubView(root, state, actions) {
  const mode = ['gallery', 'batches', 'live'].includes(state.hubMode) ? state.hubMode : 'gallery';
  const trackedCount = state.scoreboard?.summary?.trackedCount ?? 0;
  root.innerHTML = `
    <div class="studio-shell">
      <div class="hub-toolbar">
        <div class="seg-control" style="max-width:340px">
          <button type="button" class="seg-pill ${mode === 'gallery' ? 'active' : ''}" data-hub="gallery">商品画廊</button>
          <button type="button" class="seg-pill ${mode === 'batches' ? 'active' : ''}" data-hub="batches">选品批次</button>
          <button type="button" class="seg-pill ${mode === 'live' ? 'active' : ''}" data-hub="live">我的实盘${trackedCount ? ` (${trackedCount})` : ''}</button>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-hub-refresh">刷新</button>
      </div>
      <div id="hub-host" class="studio-shell"></div>
    </div>
  `;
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
  else if (mode === 'batches') renderBatchesPanel(host, state, actions);
  else renderLiveTrackingPanel(host, state, actions);
}

export function renderProductDossierModal(modal, p, esc, actions) {
  modal.querySelector('#product-modal-title').textContent = `${p.asin} · ${p.site}`;
  const body = modal.querySelector('#product-modal-body');
  const htmlUrl = p.htmlRel ? `/api/reports/file?path=${encodeURIComponent(p.htmlRel)}` : null;
  body.innerHTML = `
    <div class="dossier-split">
      <div class="dossier-media">
        <div class="dossier-hero-box">
          ${p.image ? `<img referrerpolicy="no-referrer" src="${esc(p.image)}" alt="${esc(p.title)}" data-fallback="${esc(p.asin)}" />` : `<div class="photo-fallback">${esc(p.asin)}</div>`}
        </div>
        ${
          p.supplierPhoto
            ? `<div class="dossier-sub-photo">
                <img referrerpolicy="no-referrer" src="${esc(p.supplierPhoto)}" alt="1688 货源" data-fallback="1688" />
                <div style="min-width:0"><div style="font-size:12.5px;font-weight:500">1688 参考同款</div><div style="font-size:11.5px;color:var(--text-muted)">${p.quoteCny != null ? `¥${p.quoteCny}` : '价格待核'}${p.moq != null ? ` · 起订 ${p.moq}` : ''}${p.quoteGrade ? ` · ${esc(p.quoteGrade)} 级` : ''}</div></div>
              </div>`
            : ''
        }
      </div>
      <div class="field" style="gap:14px">
        <div class="launch-pills">
          <span class="badge ${p.grade === 'A' ? 'badge-ok' : p.grade === 'B' ? 'badge-info' : 'badge-warn'}">${esc(p.grade ? `${p.grade} 级` : '历史候选')}</span>
          ${p.market ? `<span class="v-chip">${esc(p.market)}</span>` : ''}
          <span class="v-chip">${esc(p.day || '')}</span>
        </div>
        <div style="font-size:14.5px;font-weight:500;line-height:1.45">${esc(p.title)}</div>
        <div class="dossier-stats">
          <div class="dossier-stat"><span>售价</span><strong>${fmtMoney(p.price)}</strong></div>
          <div class="dossier-stat"><span>月销</span><strong>${fmtSales(p.sales)}</strong></div>
          <div class="dossier-stat"><span>毛利率</span><strong style="color:var(--accent)">${p.grossMarginPct == null ? '待核' : `${p.grossMarginPct}%`}</strong></div>
          <div class="dossier-stat"><span>扣广净利</span><strong>${fmtMoney(p.netAfterAd)}</strong></div>
          <div class="dossier-stat"><span>评分 / 评论</span><strong>${p.star ?? '—'} / ${p.reviews ?? '—'}</strong></div>
          <div class="dossier-stat"><span>专利状态</span><strong>${esc(p.patentStatus === 'cleared' ? '低风险' : p.patentStatus === 'cleared_with_notes' ? '有提醒' : p.patentStatus || '待核')}</strong></div>
        </div>
        <div class="ask-row" style="margin-top:4px">
          ${htmlUrl ? `<a class="btn btn-primary" href="${htmlUrl}" target="_blank" rel="noopener">完整报告</a>` : ''}
          <button class="btn btn-ghost" type="button" id="dm-agent">✦ 派给深挖 Agent</button>
          <button class="btn btn-ghost" type="button" id="dm-patent">专利排雷 Agent</button>
          <button class="btn btn-ghost" type="button" id="dm-track">实盘跟进</button>
        </div>
      </div>
    </div>
  `;
  attachImgFallback(body);
  body.querySelector('#dm-agent').onclick = () => {
    modal.close();
    actions.askAgent?.(`帮我深挖 ${p.asin}`, 'dive');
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
