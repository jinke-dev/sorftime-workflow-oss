// views-report-viewer.js — 工作台原生极光报告视图（零跳转新标签页、实图+1688成本瀑布图+动效条形图+一键下载）

const BAR_COLORS = ['#1183bc', '#53bbdb', '#8ebb69', '#0a4b7a', '#3b9fc9', '#6ba85a'];

const COST_SEGMENTS = [
  ['goods', '货款', '#1183bc'],
  ['duty', '关税', '#0a4b7a'],
  ['freight', '头程', '#3b9fc9'],
  ['referral', '佣金', '#53bbdb'],
  ['fulfillment', '履约', '#74a8c4'],
  ['returns', '退货', '#d9a441'],
  ['ad', '广告', '#e07a5f'],
  ['net', '预估净利', '#8ebb69'],
];

const fmtMoney = (v, u = '$') => (v == null ? '待核' : `${u}${Number(v).toFixed(v >= 100 ? 0 : 2)}`);
const fmtSales = (v) => (v == null ? '待核' : Math.round(Number(v)).toLocaleString('en-US'));
const safeHref = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);

function attachFallback(scope) {
  scope.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener(
      'error',
      () => {
        const box = document.createElement('div');
        box.className = 'photo-fallback';
        box.textContent = img.dataset.fallback || '无图';
        img.replaceWith(box);
      },
      {once: true},
    );
  });
}

function renderWaterfall(card, esc) {
  const cb = card.costBreakdown;
  if (!cb) return '';
  const segs = COST_SEGMENTS.map(([k, label, color]) => ({
    key: k,
    label,
    color,
    val: Number(cb[k]),
  })).filter((s) => Number.isFinite(s.val) && s.val > 0);
  if (!segs.length) return '';
  const total = segs.reduce((sum, s) => sum + s.val, 0) || 1;
  const sym = card.currencySymbol || '$';
  return `
    <div class="rv-waterfall-wrap">
      <div class="rv-wf-title">
        <span>单件成本与净利结构（售价 ${fmtMoney(card.price, sym)}）</span>
        <span>${card.totalCost != null ? `总成本 ${fmtMoney(card.totalCost, sym)}` : ''}</span>
      </div>
      <div class="rv-wf-bar">
        ${segs.map((s) => `<span class="rv-wf-seg" style="width:${((s.val / total) * 100).toFixed(1)}%;background:${s.color}" title="${esc(s.label)} ${fmtMoney(s.val, sym)}"></span>`).join('')}
      </div>
      <div class="rv-wf-legend">
        ${segs.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)} ${fmtMoney(s.val, sym)}</span>`).join('')}
      </div>
    </div>`;
}

function renderPickCard(card, esc) {
  const sym = card.currencySymbol || '$';
  const gradeCls =
    card.grade === 'A'
      ? 'badge-ok'
      : card.grade === 'B'
        ? 'badge-info'
        : card.grade === 'C'
          ? 'badge-warn'
          : 'badge-ok';
  const qUrl = safeHref(card.quote?.url || card.supplierUrl);
  const qPhoto = safeHref(card.quote?.photo || card.supplierPhoto);
  const stages = Array.isArray(card.stages) ? card.stages : [];
  return `
    <article class="rv-pick-card">
      <div class="rv-pick-media">
        ${card.image ? `<img class="rv-main-img" loading="lazy" referrerpolicy="no-referrer" src="${esc(card.image)}" alt="${esc(card.title)}" data-fallback="${esc(card.asin)}" />` : `<div class="photo-fallback">${esc(card.asin)}</div>`}
        ${qPhoto ? `<span class="supplier-pip" title="1688 参考同款"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(qPhoto)}" alt="1688" data-fallback="1688" /></span>` : ''}
      </div>
      <div class="rv-pick-body">
        <div class="rv-pick-head">
          <div style="min-width:0">
            <h3 class="rv-pick-title">${esc(card.title)}</h3>
            <div class="launch-pills" style="margin-top:6px">
              <span class="badge ${gradeCls}">${esc(card.grade ? `${card.grade} 级` : card.gradeLabel || '可做')}</span>
              <span class="v-chip">${esc(card.asin)}</span>
              ${card.market ? `<span class="v-chip">${esc(card.market)}</span>` : ''}
              ${card.brand ? `<span class="v-chip">${esc(card.brand)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="rv-metrics-row">
          <div class="rv-metric-box"><span>售价</span><strong>${fmtMoney(card.price, sym)}</strong></div>
          <div class="rv-metric-box"><span>月销</span><strong>${fmtSales(card.sales)}</strong></div>
          <div class="rv-metric-box"><span>毛利率</span><strong class="is-accent">${card.grossMarginPct == null ? '待核' : `${card.grossMarginPct}%`}</strong></div>
          <div class="rv-metric-box"><span>扣广净利</span><strong class="is-ok">${fmtMoney(card.netAfterAd, sym)}</strong></div>
          <div class="rv-metric-box"><span>1688 报价</span><strong>${card.quote?.cny == null ? '待核' : `¥${card.quote.cny}`}${card.quote?.grade ? ` · ${esc(card.quote.grade)}` : ''}</strong></div>
        </div>
        ${renderWaterfall(card, esc)}
        ${
          stages.length
            ? `<div class="rv-gates">${stages
                .map((st) => {
                  const ok = /通过/.test(st.result);
                  const warn = /缺口|待核/.test(st.result);
                  return `<span class="rv-gate-pill ${ok ? 'is-ok' : warn ? 'is-warn' : ''}" title="${esc(st.found || st.missing)}">${ok ? '✓' : '·'} ${esc(st.stage)}：${esc(st.result)}</span>`;
                })
                .join('')}</div>`
            : ''
        }
        ${
          card.warnings?.length || card.reminders?.length
            ? `<div class="ag-art-warn">${[...card.warnings, ...card.reminders]
                .slice(0, 2)
                .map((w) => `<div>⚠ ${esc(w)}</div>`)
                .join('')}</div>`
            : ''
        }
        <div class="rv-pick-foot">
          <div class="subtabs" style="gap:6px">
            <button type="button" class="btn btn-sm btn-ghost" data-rv-dive="${esc(card.asin)}" data-rv-site="${esc(card.site || 'US')}" data-rv-plat="${esc(card.platform || 'amazon')}">单品深挖</button>
            <button type="button" class="btn btn-sm btn-ghost" data-rv-patent="${esc(card.asin)}">专利排雷</button>
            <button type="button" class="btn btn-sm btn-primary" data-rv-track="${esc(card.asin)}" data-rv-title="${esc(card.title)}" data-rv-grade="${esc(card.grade || '')}">实盘跟进</button>
          </div>
          ${qUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer">1688 原链接 ↗</a>` : ''}
        </div>
      </div>
    </article>`;
}

function renderBarBlock(title, items = [], unit = '', esc) {
  const rows = items.filter((x) => Number.isFinite(Number(x?.value)));
  if (!rows.length) return '';
  const max = Math.max(...rows.map((x) => Number(x.value)), 1);
  return `
    <div>
      <div style="font-size:13px;font-weight:600;color:var(--text-muted);margin-bottom:10px">${esc(title)}</div>
      <div class="rv-bar-list">
        ${rows
          .map((item, i) => {
            const pct = Math.max(2, Math.round((Number(item.value) / max) * 100));
            const color = BAR_COLORS[i % BAR_COLORS.length];
            return `
          <div class="rv-bar-row">
            <span class="rv-bar-label" title="${esc(item.label)}">${esc(item.label)}</span>
            <div class="rv-bar-track"><div class="rv-bar-fill" style="width:${pct}%;background:${color};--i:${i}"></div></div>
            <span class="rv-bar-val">${Math.round(Number(item.value)).toLocaleString('en-US')}${esc(unit)}</span>
          </div>`;
          })
          .join('')}
      </div>
    </div>`;
}

function cellPill(cell, esc) {
  if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
    const href = safeHref(cell.href);
    const txt = esc(cell.text ?? cell.href ?? '');
    return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${txt}</a>` : txt;
  }
  const s = String(cell ?? '').trim();
  const txt = esc(cell);
  if (/^(?:A\s*级|A级（|通过|可做)/.test(s)) return `<span class="badge badge-ok">${txt}</span>`;
  if (/^(?:B\s*级|B级（)/.test(s)) return `<span class="badge badge-info">${txt}</span>`;
  if (/^(?:C\s*级|C级（|待核|有缺口)/.test(s)) return `<span class="badge badge-warn">${txt}</span>`;
  if (/^(?:已淘汰|淘汰品|淘汰|不做)/.test(s)) return `<span class="badge badge-bad">${txt}</span>`;
  return txt;
}

function buildTabs(model) {
  const tabs = [];
  for (const t of Array.isArray(model?.tables) ? model.tables : []) {
    tabs.push({
      key: `t-${tabs.length}`,
      label: String(t.title || '明细')
        .replace(/（[^）]*）/, '')
        .trim(),
      fullTitle: t.title,
      headers: t.headers || [],
      rows: t.rows || [],
      note: t.note || '',
      emptyText: t.emptyText || '暂无数据',
    });
  }
  if (Array.isArray(model?.costRows) && model.costRows.length) {
    tabs.push({
      key: 'cost',
      label: '费用口径',
      fullTitle: '接口调用与积分开销',
      headers: ['项目', '数值'],
      rows: model.costRows,
      note: '实际扣费以 Sorftime 后台余额差为准。',
      emptyText: '暂无数据',
    });
  }
  return tabs;
}

function renderActiveTable(host, tab, esc) {
  if (!tab) {
    host.innerHTML = '<div class="empty-state">暂无明细表</div>';
    return;
  }
  if (!tab.rows.length) {
    host.innerHTML = `<div class="empty-state">${esc(tab.emptyText)}</div>`;
    return;
  }
  host.innerHTML = `
    <div style="font-size:13px;color:var(--text-muted);margin-bottom:8px">${esc(tab.fullTitle)}</div>
    <div class="rv-table-wrap">
      <table class="rv-table">
        <thead><tr>${tab.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${tab.rows.map((r) => `<tr>${r.map((c) => `<td>${cellPill(c, esc)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>
    ${tab.note ? `<div style="font-size:11.5px;color:var(--text-dim);margin-top:8px">${esc(tab.note)}</div>` : ''}`;
}

export function renderReportViewer(root, state, actions) {
  const esc = actions.esc;
  const r = state.activeReport;
  if (!r) {
    root.innerHTML = `<div class="empty-state">报告未加载<br/><br/><button type="button" class="btn btn-primary btn-sm" id="rv-back-empty">返回选品库</button></div>`;
    root.querySelector('#rv-back-empty')?.addEventListener('click', () => actions.switchTab('reports'));
    return;
  }
  const m = r.model || {};
  const plain = Array.isArray(m.plain) ? m.plain : [];
  const leadPlain = plain.slice(0, 3);
  const extraPlain = plain.slice(3);
  const kpis = Array.isArray(m.kpis) ? m.kpis : [];
  const pickCards = Array.isArray(r.pickCards) ? r.pickCards : [];
  const tabs = buildTabs(m);
  const activeTabKey = tabs.some((t) => t.key === state.reportTabKey) ? state.reportTabKey : tabs[0]?.key;
  const activeTab = tabs.find((t) => t.key === activeTabKey) || tabs[0];
  const hasCharts = Boolean(m.funnel || m.charts?.length);

  root.innerHTML = `
    <div class="rv-shell">
      <div class="rv-topbar">
        <div class="rv-top-left">
          <button type="button" class="btn btn-sm btn-ghost" id="rv-back">← 返回选品库</button>
          <span class="rv-top-title">${esc(r.displayTitle || m.title || '完整报告')}</span>
          <span class="badge ${r.origin === 'seed' ? 'badge-info' : 'badge-ok'}">${r.origin === 'seed' ? '官方实测' : '我的自跑'}</span>
          ${r.day ? `<span class="v-chip">${esc(r.day)}</span>` : ''}
        </div>
        <div class="rv-top-right">
          ${r.artifactRel ? `<button type="button" class="btn btn-sm btn-ghost" id="rv-ask-ai">✦ 派给 Agent 解读</button>` : ''}
          ${r.downloadUrl ? `<a class="btn btn-sm btn-primary" href="${esc(r.downloadUrl)}" download>⬇ 下载独立 HTML 报告</a>` : ''}
        </div>
      </div>

      <section class="rv-hero">
        <div class="rv-hero-kicker">Sorftime · 工作台原生选品报告（0 积分本地展示）</div>
        <h1>${esc(m.title || r.displayTitle || '选品报告')}</h1>
        ${m.subtitle ? `<p class="rv-hero-sub">${esc(m.subtitle)}</p>` : ''}
        ${
          leadPlain.length
            ? `<div class="rv-summary-grid">${leadPlain.map((line) => `<div class="rv-summary-chip">${esc(line)}</div>`).join('')}</div>`
            : ''
        }
        ${
          extraPlain.length
            ? `<details class="rv-more-notes"><summary>展开更多口径说明（${extraPlain.length} 条）</summary><ul>${extraPlain.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></details>`
            : ''
        }
      </section>

      ${
        kpis.length
          ? `<section class="rv-kpis">${kpis
              .slice(0, 6)
              .map(
                (k, i) => `
          <div class="rv-kpi" style="--i:${i}">
            <div class="rv-kpi-k">${esc(k.label)}</div>
            <div class="rv-kpi-v ${i === 3 ? 'is-accent' : ''}">${esc(k.value)}</div>
            ${k.hint ? `<div class="rv-kpi-h">${esc(k.hint)}</div>` : ''}
          </div>`,
              )
              .join('')}</section>`
          : ''
      }

      ${
        pickCards.length
          ? `<section class="rv-section">
          <div class="rv-section-title">
            <h2>合格入选商品（${pickCards.length} 款）</h2>
            <span class="v-chip">仅展示严格过闸商品 · 宁缺毋滥</span>
          </div>
          <div class="rv-pick-list">${pickCards.map((c) => renderPickCard(c, esc)).join('')}</div>
        </section>`
          : `<section class="rv-section"><div class="rv-section-title"><h2>合格入选商品（0 款）</h2></div><div class="empty-state">本轮严格口径下没有合格商品（不会放宽门槛凑数）。</div></section>`
      }

      ${
        hasCharts
          ? `<section class="rv-section">
          <div class="rv-section-title"><h2>漏斗与类目分布</h2></div>
          <div class="rv-charts-2">
            ${m.funnel ? renderBarBlock(m.funnel.title || '筛选漏斗', m.funnel.items, m.funnel.valueLabel || '', esc) : ''}
            ${(m.charts || [])
              .slice(0, 1)
              .map((c) => renderBarBlock(c.title || '类目分布', c.items, c.valueLabel || '', esc))
              .join('')}
          </div>
        </section>`
          : ''
      }

      ${
        tabs.length
          ? `<section class="rv-section">
          <div class="rv-section-title">
            <h2>全流程明细档案</h2>
            <div class="rv-tabs">${tabs.map((t) => `<button type="button" class="chip ${t.key === activeTab?.key ? 'active' : ''}" data-rv-tab="${esc(t.key)}">${esc(t.label)}</button>`).join('')}</div>
          </div>
          <div id="rv-table-host"></div>
        </section>`
          : ''
      }

      <footer class="rv-foot">
        ${(Array.isArray(m.footnotes) ? m.footnotes : []).map((f) => `<div>${esc(f)}</div>`).join('')}
      </footer>
    </div>`;

  attachFallback(root);
  const tableHost = root.querySelector('#rv-table-host');
  if (tableHost && activeTab) renderActiveTable(tableHost, activeTab, esc);

  root.querySelector('#rv-back')?.addEventListener('click', () => {
    actions.switchTab(state.activeReportReturnTab || 'reports');
  });
  root.querySelector('#rv-ask-ai')?.addEventListener('click', () => {
    actions.readbackArtifact({jsonRel: r.artifactRel, kind: r.kind, id: r.id});
  });
  root.querySelectorAll('[data-rv-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      state.reportTabKey = b.dataset.rvTab;
      root.querySelectorAll('[data-rv-tab]').forEach((el) => el.classList.toggle('active', el === b));
      const next = tabs.find((t) => t.key === state.reportTabKey);
      if (tableHost && next) renderActiveTable(tableHost, next, esc);
    }),
  );
  root.querySelectorAll('[data-rv-dive]').forEach((b) =>
    b.addEventListener('click', () => {
      actions.jumpToDive(b.dataset.rvDive, b.dataset.rvSite, b.dataset.rvPlat);
    }),
  );
  root.querySelectorAll('[data-rv-patent]').forEach((b) =>
    b.addEventListener('click', () => {
      actions.askAgent(`核查 ${b.dataset.rvPatent} 专利和侵权风险`, 'patent');
    }),
  );
  root.querySelectorAll('[data-rv-track]').forEach((b) =>
    b.addEventListener('click', () => {
      actions.openOutcomeDrawer({
        asin: b.dataset.rvTrack,
        title: b.dataset.rvTitle || '',
        predicted: {grade: b.dataset.rvGrade || ''},
      });
    }),
  );
}
