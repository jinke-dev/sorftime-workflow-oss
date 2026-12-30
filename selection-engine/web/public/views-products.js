// views-products.js — 视觉商品库画廊（Listing 原图 + 1688 缩略对比 + 极简动销卡）与历史报告视图

function renderInlineSafe(raw, esc) {
  return esc(raw)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');
}

function renderVisualMarkdown(md, esc) {
  const lines = String(md ?? '').split(/\r?\n/);
  const blocks = [];
  let bullets = [];
  let tableRows = [];

  const flushBullets = () => {
    if (!bullets.length) return;
    blocks.push(
      `<div class="md-vis-grid">${bullets.map((b) => `<div class="md-vis-pill">${renderInlineSafe(b, esc)}</div>`).join('')}</div>`,
    );
    bullets = [];
  };
  const flushTable = () => {
    if (!tableRows.length) return;
    const rows = tableRows.filter((r) => !/^\|\s*[-: ]+\|/.test(r));
    if (rows.length) {
      const cells = (r) =>
        r
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(1).map(cells);
      blocks.push(
        `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${renderInlineSafe(c, esc)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${renderInlineSafe(c, esc)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
    }
    tableRows = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') {
      flushBullets();
      flushTable();
      continue;
    }
    if (line.startsWith('|') && line.endsWith('|')) {
      flushBullets();
      tableRows.push(line);
      continue;
    }
    flushTable();
    if (/^#{1,4}\s+/.test(line)) {
      flushBullets();
      blocks.push(`<h4 class="md-vis-h">${renderInlineSafe(line.replace(/^#{1,4}\s+/, ''), esc)}</h4>`);
    } else if (/^[-•*]\s+/.test(line)) {
      bullets.push(line.replace(/^[-•*]\s+/, ''));
    } else {
      bullets.push(line);
    }
  }
  flushBullets();
  flushTable();
  return blocks.join('') || '<div class="empty-state">暂无内容</div>';
}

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

function renderGallery(host, state, actions) {
  const esc = actions.esc;
  const filter = state.productFilter || 'all';
  const q = String(state.productQuery || '')
    .trim()
    .toLowerCase();
  const all = state.products || [];
  const filtered = all.filter((p) => {
    if (filter === 'A' && p.grade !== 'A') return false;
    if (filter === 'B' && p.grade !== 'B') return false;
    if (filter === 'hot' && !(Number(p.sales) >= 200)) return false;
    if (filter === 'margin' && !(Number(p.grossMarginPct) >= 35)) return false;
    if (q && !`${p.asin} ${p.title} ${p.market || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const filters = [
    ['all', `全部 ${all.length}`],
    ['A', 'A 级'],
    ['B', 'B 级'],
    ['hot', '月销 200+'],
    ['margin', '毛利 35%+'],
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
            .map(
              (p) => `
          <article class="product-card" data-asin="${esc(p.asin)}" tabindex="0" role="button" aria-label="查看 ${esc(p.title)}">
            <div class="product-stage">
              <span class="stage-badge-tl ${gradeClass(p.grade)}">${esc(p.grade ? `${p.grade} 级` : '历史品')}</span>
              <span class="stage-badge-tr">${esc(p.site)}${p.patentStatus === 'cleared' ? ' · 低风险' : ''}</span>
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
                  <button type="button" class="btn btn-sm btn-primary" data-ptrack="${esc(p.asin)}">记分牌</button>
                </div>
              </div>
            </div>
          </article>`,
            )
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
      const hit = filtered.find((x) => x.asin === b.dataset.ptrack);
      actions.openOutcomeDrawer({
        asin: hit?.asin || b.dataset.ptrack,
        title: hit?.title || '',
        predicted: {grade: hit?.grade || ''},
      });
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

function renderReportsPanel(host, state, actions) {
  const esc = actions.esc;
  const filter = state.reportFilter || 'all';
  const all = state.reports || [];
  const filtered = filter === 'all' ? all : all.filter((r) => r.kind === filter);
  const kinds = [
    ['all', '全部'],
    ['blueocean', '蓝海'],
    ['select', '选品'],
    ['dive', '深挖'],
    ['stage', '环节'],
    ['boards', '汇总'],
    ['heartbeat', '心跳'],
  ];

  host.innerHTML = `
    <div class="hub-toolbar">
      <div class="subtabs">
        ${kinds.map(([k, l]) => `<button type="button" class="chip ${filter === k ? 'active' : ''}" data-rf="${k}">${l}</button>`).join('')}
      </div>
      <button type="button" class="btn btn-sm btn-ghost" id="btn-reload-reports">刷新</button>
    </div>
    <div class="reports-split">
      <div class="report-list">
        ${
          filtered.length
            ? filtered
                .map(
                  (r) => `
              <button type="button" class="report-item ${state.selectedReportId === r.id ? 'active' : ''}" data-rid="${esc(r.id)}">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                  <span class="badge ${r.hasHtml ? 'badge-ok' : 'badge-info'}">${esc(r.kind)}</span>
                  <span style="font-size:11px;color:var(--text-dim)">${esc(r.day || '')}</span>
                </div>
                <div style="margin-top:7px;font-weight:500;font-size:13.5px">${esc(r.title.replace(/^[^·]+·\s*/, ''))}</div>
                ${r.picksCount != null ? `<div style="margin-top:5px"><span class="v-chip">${r.picksCount} 候选</span></div>` : ''}
              </button>`,
                )
                .join('')
            : '<div class="empty-state">暂无报告</div>'
        }
      </div>
      <div id="report-preview" class="spotlight-card" style="padding:16px">
        <div class="empty-state">点击左侧报告预览</div>
      </div>
    </div>
  `;

  host.querySelectorAll('[data-rf]').forEach((b) =>
    b.addEventListener('click', () => {
      state.reportFilter = b.dataset.rf;
      renderReportsPanel(host, state, actions);
    }),
  );
  host.querySelector('#btn-reload-reports').addEventListener('click', () => actions.reloadReports());

  let showRaw = false;
  let cachedText = '';
  const showPreview = async (r) => {
    state.selectedReportId = r.id;
    showRaw = false;
    const box = host.querySelector('#report-preview');
    const rel = r.htmlRel || r.mdRel;
    if (!rel) return (box.innerHTML = '<div class="empty-state">无可预览文件</div>');
    const url = `/api/reports/file?path=${encodeURIComponent(rel)}`;
    box.innerHTML = `
      <div class="section-head" style="margin-bottom:10px">
        <div class="launch-pills">
          <h3 style="font-size:15px">${esc(r.title)}</h3>
          ${r.credits !== null ? `<span class="v-chip v-chip-warn">${r.credits} 积分</span>` : ''}
        </div>
        <div class="subtabs">
          ${!r.hasHtml ? '<button class="btn btn-sm btn-ghost" id="btn-toggle-raw" type="button">原文</button>' : ''}
          <a class="btn btn-sm btn-ghost" href="${url}" target="_blank" rel="noopener">新窗口</a>
          ${!r.hasHtml && r.kind === 'blueocean' ? '<button class="btn btn-sm btn-primary" id="btn-gen-html" type="button">生成 HTML</button>' : ''}
        </div>
      </div>
      ${r.hasHtml ? `<iframe class="report-frame" sandbox="allow-scripts" src="${url}" title="${esc(r.title)}"></iframe>` : '<div id="md-body" class="md-visual">加载中…</div>'}
    `;
    const genBtn = box.querySelector('#btn-gen-html');
    if (genBtn) genBtn.addEventListener('click', () => actions.generateHtml(r.dirRel));
    if (!r.hasHtml) {
      const bodyEl = box.querySelector('#md-body');
      try {
        const res = await fetch(url);
        cachedText = await res.text();
        bodyEl.innerHTML = renderVisualMarkdown(cachedText, esc);
      } catch (err) {
        bodyEl.textContent = err.message;
      }
      const rawBtn = box.querySelector('#btn-toggle-raw');
      if (rawBtn) {
        rawBtn.onclick = () => {
          showRaw = !showRaw;
          rawBtn.textContent = showRaw ? '视图' : '原文';
          bodyEl.className = showRaw ? 'md-view' : 'md-visual';
          if (showRaw) bodyEl.textContent = cachedText;
          else bodyEl.innerHTML = renderVisualMarkdown(cachedText, esc);
        };
      }
    }
  };
  host.querySelectorAll('[data-rid]').forEach((b) =>
    b.addEventListener('click', () => {
      host.querySelectorAll('.report-item').forEach((el) => el.classList.remove('active'));
      b.classList.add('active');
      const hit = filtered.find((r) => r.id === b.dataset.rid);
      if (hit) showPreview(hit);
    }),
  );
  const activeItem = filtered.find((r) => r.id === state.selectedReportId) || filtered[0];
  if (activeItem) showPreview(activeItem);
}

export function renderProductHubView(root, state, actions) {
  const mode = state.hubMode || 'gallery';
  root.innerHTML = `
    <div class="studio-shell">
      <div class="hub-toolbar">
        <div class="seg-control" style="max-width:260px">
          <button type="button" class="seg-pill ${mode === 'gallery' ? 'active' : ''}" data-hub="gallery">商品画廊</button>
          <button type="button" class="seg-pill ${mode === 'reports' ? 'active' : ''}" data-hub="reports">历史报告</button>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-hub-refresh">刷新商品库</button>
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
  else renderReportsPanel(host, state, actions);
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
          ${htmlUrl ? `<a class="btn btn-primary" href="${htmlUrl}" target="_blank" rel="noopener">完整 HTML 报告</a>` : ''}
          <button class="btn btn-ghost" type="button" id="dm-dive">单品深挖</button>
          <button class="btn btn-ghost" type="button" id="dm-track">登记记分牌</button>
        </div>
      </div>
    </div>
  `;
  attachImgFallback(body);
  body.querySelector('#dm-dive').onclick = () => {
    modal.close();
    actions.jumpToDive(p.asin, p.site);
  };
  body.querySelector('#dm-track').onclick = () => {
    modal.close();
    actions.openOutcomeDrawer({asin: p.asin, title: p.title, predicted: {grade: p.grade || ''}});
  };
  modal.showModal();
}
