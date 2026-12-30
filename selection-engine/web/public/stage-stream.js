// stage-stream.js — 98%+ 实机级 1:1 Ramp 首页（Reporting #02 + Ask #05 + Vendors #18 + Seat Intel #19）与流式状态分类器

const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const PIPELINE_NODES = [
  {key: 'market', label: '市场体检', sub: 'Market', tab: 'market', desc: '验证类目体量与趋势'},
  {key: 'competitor', label: '竞品榜源', sub: 'Scan', tab: 'stage', desc: '反推类目与竞品核查'},
  {key: 'discovery', label: '蓝海发现', sub: 'Discovery', tab: 'blueocean', desc: '画像过闸筛伪蓝海'},
  {key: 'profit', label: '利润 1688', sub: 'Profit', tab: 'dive', desc: '同款核价与净利精算'},
  {key: 'risk', label: '专利风控', sub: 'Patent', tab: 'dive', desc: '商标外观与红牌初筛'},
  {key: 'report', label: '报告沉淀', sub: 'Report', tab: 'reports', desc: '可视化报告与记分牌'},
];

export const DEMO_STREAM_SCRIPT = [
  {stageIdx: 0, severity: 'info', title: '锁定站点与类目', badge: {text: 'US 类目', kind: 'asin'}, delayMs: 650},
  {stageIdx: 1, severity: 'info', title: '扫描隐赚榜竞品', badge: {text: '隐赚榜', kind: 'asin'}, delayMs: 700},
  {stageIdx: 2, severity: 'pass', title: '画像初筛通过', badge: {text: '候选过闸', kind: 'pass'}, delayMs: 720},
  {stageIdx: 3, severity: 'warn', title: '1688 件数待核', badge: {text: '1688 待核', kind: 'warn'}, delayMs: 820},
  {stageIdx: 4, severity: 'alert', title: '专利红牌示例', badge: {text: '红牌拦截', kind: 'alert'}, delayMs: 840},
  {stageIdx: 5, severity: 'pass', title: '报告归档演示完成', badge: {text: '演示结束', kind: 'pass'}, delayMs: 660},
];

export function getNodeFocusRatio(index) {
  const idx = Math.max(0, Math.min(PIPELINE_NODES.length - 1, Number(index) || 0));
  return {focusX: 0.16 + idx * 0.142, focusY: idx >= 3 ? 0.54 : 0.59};
}

export function renderPipelineHtml() {
  return '';
}

export function classifyStreamLine(text, command = '') {
  const s = String(text ?? '');
  let stageIdx = null;
  if (/report\.html|蓝海\.md|写入[：:]|记分牌|产物[：:]|汇总[：:]|completed|已完成|心跳正常|心跳日报/i.test(s)) {
    stageIdx = 5;
  } else if (/专利|FTO|外观|商标|权利要求|patent|USPTO|红牌/i.test(s)) {
    stageIdx = 4;
  } else if (/1688|到岸|成本|利润|算账|预算|供货价|offer|dive/i.test(s)) {
    stageIdx = 3;
  } else if (/入口|候选|蓝海|过闸|探索抽查|批次[：:]|筛选|pick/i.test(s)) {
    stageIdx = 2;
  } else if (/隐赚|竞品|评论|榜单|potential|同款|review/i.test(s)) {
    stageIdx = 1;
  } else if (/方向词|类目|市场|preflight|余额|目标反推|category|心跳|基线|知识库/i.test(s)) {
    stageIdx = 0;
  } else if (command === 'market') {
    stageIdx = 0;
  }
  let severity = 'info';
  if (/红牌|淘汰品|高度相似|专利拦截|冲突|失败|错误|error|fatal|exception|exit=[1-9]/i.test(s)) {
    severity = 'alert';
  } else if (/提醒|待核|缺口|疑似错配|未返回|警告|warn|insufficient|跳过|暂停/i.test(s)) {
    severity = 'warn';
  } else if (/通过|合格|完成|cleared|A 级|GRADE A|心跳正常|已登记|ready|✅/i.test(s)) {
    severity = 'pass';
  }
  const asins = s.match(/\bB0[A-Z0-9]{8}\b/g);
  return {stageIdx, severity, badges: asins ? [{text: asins[0], kind: 'asin'}] : []};
}

export function renderVisualStatusBar({
  mode = 'idle',
  tone = 'info',
  activeNode = 0,
  completedMax = -1,
  nodeStates = {},
  title = '',
  canOpenReport = false,
} = {}) {
  if (mode === 'idle') return '';
  const node = PIPELINE_NODES[activeNode] || PIPELINE_NODES[0];
  const label = mode === 'live' ? '执行中' : mode === 'done' ? (tone === 'alert' ? '已中止' : '已完成') : node.label;
  const segs = PIPELINE_NODES.map((_, i) => {
    const sev = nodeStates[i];
    const cls = [
      'seg-bar',
      sev === 'alert'
        ? 'is-alert'
        : sev === 'warn'
          ? 'is-warn'
          : i === activeNode && mode === 'live'
            ? 'is-active'
            : i <= completedMax || mode === 'done'
              ? 'is-done'
              : '',
    ]
      .filter(Boolean)
      .join(' ');
    return `<span class="${cls}"></span>`;
  }).join('');
  const action =
    canOpenReport && mode === 'done'
      ? '<button class="rh-btn rh-btn-primary" type="button" id="btn-stream-report">查看报告</button>'
      : mode === 'live'
        ? '<button class="rh-btn rh-btn-secondary" type="button" id="btn-live-logs">查看日志</button>'
        : '';
  return `
    <div class="visual-pulse-bar is-active-mode tone-${escHtml(tone)}" aria-live="polite">
      <div class="pulse-left"><span class="pulse-status-pill">${escHtml(label)}</span><span class="pulse-title">${escHtml(title || node.desc)}</span></div>
      <div class="pulse-center"><div class="seg-meter">${segs}</div></div>
      <div class="pulse-right">${action}</div>
    </div>
  `;
}

export function createTypewriterStream(lines, {onStep, onComplete, lineDelayMs = 680} = {}) {
  let cancelled = false;
  let timer = 0;
  let idx = 0;
  const stop = () => {
    cancelled = true;
    if (timer) window.clearTimeout(timer);
  };
  const next = () => {
    if (cancelled) return;
    if (idx >= lines.length) {
      onComplete?.();
      return;
    }
    const item = lines[idx];
    idx += 1;
    onStep?.(item, idx - 1, lines.length);
    timer = window.setTimeout(next, item.delayMs ?? lineDelayMs);
  };
  timer = window.setTimeout(next, 120);
  return {stop};
}

export function fmtSplitNum(num, {prefix = '', suffix = '', decimals = 1} = {}) {
  const n = Number(num);
  if (!Number.isFinite(n)) return '—';
  const [intRaw, dec] = Math.abs(n).toFixed(decimals).split('.');
  const intFmt = Number(intRaw).toLocaleString('en-US');
  const sign = n < 0 ? '-' : '';
  return decimals > 0
    ? `${sign}${escHtml(prefix)}${intFmt}<span class="num-dec">.${dec}${escHtml(suffix)}</span>`
    : `${sign}${escHtml(prefix)}${intFmt}${escHtml(suffix)}`;
}

const valueOf = (p, metric) =>
  metric === 'monthly'
    ? p.netAfterAd != null && Number.isFinite(Number(p.sales))
      ? Math.max(0, Number(p.netAfterAd) * Number(p.sales))
      : 0
    : Math.max(0, Number(p.grossMarginPct) || 0);

function roundScale(rawMax, metric) {
  if (metric === 'monthly') {
    const step = rawMax <= 4000 ? 1000 : rawMax <= 10000 ? 2000 : 5000;
    const maxVal = Math.max(step * 4, Math.ceil(rawMax / step) * step);
    const ticks = [];
    for (let v = 0; v <= maxVal; v += step) ticks.push(v);
    return {maxVal, ticks, fmt: (v) => (v === 0 ? '$0' : `$${(v / 1000).toFixed(v % 1000 ? 1 : 0)}K`)};
  }
  const maxVal = rawMax <= 80 ? 80 : 100;
  const ticks = maxVal === 80 ? [0, 20, 40, 60, 80] : [0, 25, 50, 75, 100];
  return {maxVal, ticks, fmt: (v) => `${v}%`};
}

function renderRampChartSvg(items, chartType = 'line', metric = 'margin', containerW = 1200) {
  if (!items.length) {
    return '<div class="rh-empty" style="padding:118px 0">当前筛选下暂无可绘制数据</div>';
  }
  const ordered = [...items].sort((a, b) => valueOf(a, metric) - valueOf(b, metric));
  const vals = ordered.map((p) => valueOf(p, metric));
  const {maxVal, ticks, fmt} = roundScale(Math.max(...vals, 1), metric);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const W = Math.max(560, Math.round(containerW || 1200));
  const H = 300;
  const padL = 48;
  const padR = 16;
  const padT = 22;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const yOf = (v) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;
  const xOf = (i) => (ordered.length === 1 ? padL + plotW / 2 : padL + (i / (ordered.length - 1)) * plotW);

  const gridY = ticks
    .map(
      (v) =>
        `<text class="rh-axis-text" x="${padL - 10}" y="${(yOf(v) + 3.5).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`,
    )
    .join('');

  const slotW = plotW / ordered.length;
  const gridV = ordered
    .map((p, i) => {
      const x = chartType === 'bar' ? padL + (i + 0.5) * slotW : xOf(i);
      const shortCode = String(p.asin || '').slice(-4);
      return `<line class="rh-grid-v" x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + plotH}" /><text class="rh-axis-text" x="${x.toFixed(1)}" y="${H - 9}" text-anchor="middle">${escHtml(shortCode)}</text>`;
    })
    .join('');

  const baseLine = `<line class="rh-base-line" x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" />`;
  const avgY = yOf(avg).toFixed(1);
  const avgLine = `<line class="rh-avg-line" x1="${padL}" y1="${avgY}" x2="${W - padR}" y2="${avgY}" />`;

  let bodySvg;
  if (chartType === 'bar') {
    const barW = Math.min(48, Math.max(12, slotW * 0.54));
    bodySvg = ordered
      .map((p, i) => {
        const g = String(p.grade || 'C').toUpperCase();
        const fill = g === 'A' ? '#2c3d35' : g === 'B' ? '#707880' : '#c9c7be';
        const val = valueOf(p, metric);
        const x = padL + i * slotW + (slotW - barW) / 2;
        const y = yOf(val);
        const h = Math.max(2, padT + plotH - y);
        const monthly =
          p.netAfterAd != null && Number.isFinite(Number(p.sales))
            ? Math.round(Number(p.netAfterAd) * Number(p.sales))
            : '';
        return `<rect class="rh-bar-rect" data-asin="${escHtml(p.asin)}" data-val="${val.toFixed(1)}" data-net="${monthly}" data-cx="${(x + barW / 2).toFixed(1)}" data-cy="${y.toFixed(1)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${fill}" />`;
      })
      .join('');
  } else {
    const pts = ordered.map((p, i) => ({x: xOf(i), y: yOf(valueOf(p, metric)), v: valueOf(p, metric), p}));
    const lineD = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${padT + plotH} L ${pts[0].x.toFixed(1)} ${padT + plotH} Z`;
    const strips = pts
      .map(({x, y, v, p}, i) => {
        const left = i === 0 ? padL : (pts[i - 1].x + x) / 2;
        const right = i === pts.length - 1 ? W - padR : (x + pts[i + 1].x) / 2;
        const monthly =
          p.netAfterAd != null && Number.isFinite(Number(p.sales))
            ? Math.round(Number(p.netAfterAd) * Number(p.sales))
            : '';
        return `<rect class="rh-hit-strip" data-asin="${escHtml(p.asin)}" data-val="${v.toFixed(1)}" data-net="${monthly}" data-cx="${x.toFixed(1)}" data-cy="${y.toFixed(1)}" x="${left.toFixed(1)}" y="${padT}" width="${Math.max(8, right - left).toFixed(1)}" height="${plotH}" />`;
      })
      .join('');
    bodySvg = `
      <defs>
        <linearGradient id="ramp-area-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="rgba(68, 84, 78, 0.22)" />
          <stop offset="72%" stop-color="rgba(68, 84, 78, 0.06)" />
          <stop offset="100%" stop-color="rgba(68, 84, 78, 0.01)" />
        </linearGradient>
      </defs>
      <path d="${areaD}" fill="url(#ramp-area-grad)" />
      <path class="rh-line-path" d="${lineD}" />
      <line class="rh-hover-line" id="rh-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" hidden />
      <circle id="rh-hover-dot" cx="0" cy="0" r="3.8" fill="#181816" stroke="#ffffff" stroke-width="1.8" hidden />
      ${strips}
    `;
  }

  return `<svg class="rh-chart-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="精选商品指标分布图">${gridV}${baseLine}${gridY}${avgLine}${bodySvg}</svg>`;
}

function renderPickRowHtml(p) {
  const grade = String(p.grade || 'C').toUpperCase();
  const title = String(p.title || p.asin || '未命名商品');
  const metaParts = [p.asin, p.site || 'US', p.market || ''].filter(Boolean);
  const margin = Number(p.grossMarginPct);
  const hasMargin = Number.isFinite(margin) && margin > 0;
  const barPct = hasMargin ? Math.max(4, Math.min(100, margin)) : 0;
  const priceText = Number.isFinite(Number(p.price))
    ? `${escHtml(p.currencySymbol || '$')}${Number(p.price).toFixed(2)}`
    : '待核';
  const salesText = Number.isFinite(Number(p.sales)) ? Math.round(Number(p.sales)).toLocaleString('en-US') : '—';
  const netVal = p.netAfterAd != null && Number.isFinite(Number(p.netAfterAd)) ? Number(p.netAfterAd) : null;
  const netHtml =
    netVal != null
      ? `<span class="rh-num mono">${escHtml(p.currencySymbol || '$')}${netVal.toFixed(2)}</span>`
      : '<span class="rh-muted">待核</span>';
  const isCleared = p.patentStatus === 'cleared';
  const patentIcon = isCleared
    ? '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.2"/><path d="m5.5 8.1 1.7 1.7 3.4-3.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.2"/><path d="M8 5.2v3.3M8 10.9h.01" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const thumbHtml = p.image
    ? `<img class="rh-thumb" src="${escHtml(p.image)}" alt="${escHtml(title.slice(0, 40))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
    : `<span class="rh-thumb rh-thumb-empty">${escHtml(String(p.site || 'US'))}</span>`;

  return `
    <tr class="rh-row" data-asin="${escHtml(p.asin)}" tabindex="0" role="button" aria-label="查看 ${escHtml(p.asin)} 详情">
      <td class="rh-cell-prod">${thumbHtml}<div class="rh-prod-text"><div class="rh-prod-title">${escHtml(title)}</div><div class="rh-prod-meta">${escHtml(metaParts.join(' · '))}</div></div></td>
      <td><span class="rh-grade grade-${escHtml(grade.toLowerCase())}">${escHtml(grade)}</span></td>
      <td><div class="rh-margin-val mono">${hasMargin ? `${margin.toFixed(1)}%` : '待核'}</div><div class="rh-bar-track"><span class="rh-bar-fill" style="width:${barPct.toFixed(1)}%"></span></div></td>
      <td class="is-right rh-num mono">${priceText}</td>
      <td class="is-right rh-num mono">${escHtml(salesText)}</td>
      <td class="is-right">${netHtml}</td>
      <td class="rh-cell-patent"><span class="rh-patent ${isCleared ? 'is-ok' : 'is-warn'}">${patentIcon}${isCleared ? '已清' : '待核'}</span></td>
    </tr>
  `;
}

export function bindOverviewTable(root, products, actions) {
  const list = Array.isArray(products) ? products : [];
  let grade = 'all';
  let query = '';
  let site = 'all';
  let chartType = 'line';
  let metric = 'margin';

  const tbody = root.querySelector('#hp-tbody');
  const chartSlot = root.querySelector('#ramp-chart-slot');
  const tip = root.querySelector('#ramp-chart-tip');
  const chipsEl = root.querySelector('#rh-active-chips');
  const searchEl = root.querySelector('#ask-input');
  const gradeSel = root.querySelector('#hp-grade-select');
  const siteSel = root.querySelector('#hp-site-select');
  const metricSel = root.querySelector('#hp-metric-select');

  const getFiltered = () => {
    const q = query.trim().toLowerCase();
    return list.filter((p) => {
      if (grade !== 'all' && String(p.grade || '').toUpperCase() !== grade) return false;
      if (site !== 'all' && String(p.site || '').toUpperCase() !== site) return false;
      if (q && !`${p.asin || ''} ${p.title || ''} ${p.market || ''} ${p.site || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  };

  const renderChips = () => {
    if (!chipsEl) return;
    const chips = [];
    if (grade !== 'all') chips.push({k: 'grade', label: `等级: ${grade} 级`});
    if (site !== 'all') chips.push({k: 'site', label: `站点: ${site}`});
    if (query.trim()) chips.push({k: 'query', label: `关键词: ${query.trim()}`});
    chipsEl.hidden = chips.length === 0;
    chipsEl.innerHTML = chips
      .map(
        (c) =>
          `<button class="rh-filter-chip" type="button" data-clear="${c.k}">${escHtml(c.label)} <span>×</span></button>`,
      )
      .join('');
    chipsEl.querySelectorAll('[data-clear]').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.dataset.clear === 'grade') grade = 'all';
        else if (b.dataset.clear === 'site') site = 'all';
        else if (b.dataset.clear === 'query' && searchEl) {
          query = '';
          searchEl.value = '';
        }
        syncAll();
      });
    });
  };

  const chartWidth = () => Math.max(560, Math.round(chartSlot?.clientWidth || 1200));
  let lastChartW = 0;

  const bindChartTips = () => {
    const wrap = root.querySelector('.rh-chart-wrap');
    const hLine = chartSlot?.querySelector('#rh-hover-line');
    const hDot = chartSlot?.querySelector('#rh-hover-dot');
    if (!chartSlot || !tip || !wrap) return;
    const targets = [...chartSlot.querySelectorAll('[data-asin]')];
    const showFor = (el) => {
      const cx = Number(el.dataset.cx) || 0;
      const cy = Number(el.dataset.cy) || 0;
      if (hLine) {
        hLine.setAttribute('x1', cx);
        hLine.setAttribute('x2', cx);
        hLine.hidden = false;
      }
      if (hDot) {
        hDot.setAttribute('cx', cx);
        hDot.setAttribute('cy', cy);
        hDot.hidden = false;
      }
      const label =
        metric === 'monthly'
          ? `月净利 $${Math.round(Number(el.dataset.val) || 0).toLocaleString('en-US')}`
          : `${el.dataset.val}%${el.dataset.net ? ` · 月净利 $${Number(el.dataset.net).toLocaleString('en-US')}` : ''}`;
      tip.hidden = false;
      tip.textContent = `${el.dataset.asin} · ${label}`;
      const er = el.getBoundingClientRect();
      const wr = wrap.getBoundingClientRect();
      const isLine = el.classList.contains('rh-hit-strip');
      const svgEl = chartSlot.querySelector('svg');
      const sr = svgEl ? svgEl.getBoundingClientRect() : wr;
      const curW = Math.max(560, lastChartW || chartWidth());
      const scale = Math.min(sr.width / curW, sr.height / 300);
      const ox = sr.left - wr.left + (sr.width - curW * scale) / 2;
      const oy = sr.top - wr.top + (sr.height - 300 * scale) / 2;
      const px = isLine ? ox + cx * scale : er.left - wr.left + er.width / 2;
      const py = isLine ? oy + cy * scale : er.top - wr.top;
      const tx = Math.min(Math.max(4, wr.width - tip.offsetWidth - 8), Math.max(4, px - tip.offsetWidth / 2));
      const ty = Math.max(2, py - 34);
      tip.style.transform = `translate(${tx}px, ${ty}px)`;
    };
    const showDefaultPeak = () => {
      if (chartType !== 'line' || !targets.length) {
        tip.hidden = true;
        if (hLine) hLine.hidden = true;
        if (hDot) hDot.hidden = true;
        return;
      }
      let peakEl = targets[0];
      for (const el of targets) {
        if ((Number(el.dataset.val) || 0) >= (Number(peakEl.dataset.val) || 0)) peakEl = el;
      }
      showFor(peakEl);
    };
    targets.forEach((el) => {
      el.addEventListener('pointerenter', () => showFor(el));
      el.addEventListener('pointerleave', showDefaultPeak);
      el.addEventListener('click', () => {
        const item = list.find((x) => x.asin === el.dataset.asin);
        if (item) actions.openProductModal(item);
      });
    });
    showDefaultPeak();
  };

  const bindRows = () => {
    tbody?.querySelectorAll('.rh-row').forEach((row) => {
      const open = () => {
        const item = list.find((x) => x.asin === row.dataset.asin);
        if (item) actions.openProductModal(item);
      };
      row.addEventListener('click', open);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  };

  const syncSelLabel = (sel) => {
    const lbl = sel?.closest('.rh-slice-field')?.querySelector('.rh-sel-text');
    if (lbl && sel.selectedOptions?.[0]) lbl.textContent = sel.selectedOptions[0].textContent;
  };

  const renderChartOnly = () => {
    if (!chartSlot) return;
    lastChartW = chartWidth();
    chartSlot.innerHTML = renderRampChartSvg(getFiltered(), chartType, metric, lastChartW);
    if (tip) tip.hidden = true;
    bindChartTips();
  };

  const syncAll = () => {
    const items = getFiltered();
    if (tbody) {
      tbody.innerHTML = items.length
        ? items.map(renderPickRowHtml).join('')
        : '<tr><td colspan="7" class="rh-empty">没有符合条件的精选商品</td></tr>';
    }
    if (chartSlot) {
      lastChartW = chartWidth();
      chartSlot.innerHTML = renderRampChartSvg(items, chartType, metric, lastChartW);
    }
    if (tip) tip.hidden = true;
    root.querySelectorAll('[data-grade-tab]').forEach((t) => {
      const active = t.dataset.gradeTab === grade;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    if (gradeSel && gradeSel.value !== grade) gradeSel.value = grade;
    if (siteSel && siteSel.value !== site) siteSel.value = site;
    syncSelLabel(gradeSel);
    syncSelLabel(siteSel);
    syncSelLabel(metricSel);
    renderChips();
    bindRows();
    bindChartTips();
  };

  root.querySelectorAll('[data-grade-tab]').forEach((btn) =>
    btn.addEventListener('click', () => {
      grade = btn.dataset.gradeTab || 'all';
      syncAll();
    }),
  );
  searchEl?.addEventListener('input', () => {
    query = searchEl.value;
    syncAll();
  });
  gradeSel?.addEventListener('change', () => {
    grade = gradeSel.value || 'all';
    syncAll();
  });
  siteSel?.addEventListener('change', () => {
    site = siteSel.value || 'all';
    syncAll();
  });
  metricSel?.addEventListener('change', () => {
    metric = metricSel.value || 'margin';
    syncAll();
  });
  root.querySelectorAll('.rh-seg-btn').forEach((btn) =>
    btn.addEventListener('click', () => {
      chartType = btn.dataset.chart || 'line';
      root.querySelectorAll('.rh-seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      syncAll();
    }),
  );
  bindRows();
  renderChartOnly();
  if (chartSlot && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (!chartSlot.isConnected) {
        ro.disconnect();
        return;
      }
      const nextW = chartWidth();
      if (Math.abs(nextW - lastChartW) > 6) renderChartOnly();
    });
    ro.observe(chartSlot);
  }
}

export function buildOverviewHtml({balance, products = [], productsCount = 0, ready = 0, total = 5}) {
  const list = Array.isArray(products) ? products : [];
  const cntA = list.filter((p) => String(p.grade || '').toUpperCase() === 'A').length;
  const cntB = list.filter((p) => String(p.grade || '').toUpperCase() === 'B').length;
  const cntC = list.filter((p) => String(p.grade || '').toUpperCase() === 'C').length;
  const totalCount = productsCount || list.length;
  const sites = [...new Set(list.map((p) => String(p.site || '').toUpperCase()).filter(Boolean))];
  const margins = list.map((p) => Number(p.grossMarginPct)).filter((v) => Number.isFinite(v) && v > 0);
  const avgMargin = margins.length ? margins.reduce((a, b) => a + b, 0) / margins.length : null;
  let bestMonthlyNet = null;
  let bestItem = null;
  for (const p of list) {
    const n = Number(p.netAfterAd);
    const s = Number(p.sales);
    if (
      p.netAfterAd != null &&
      Number.isFinite(n) &&
      Number.isFinite(s) &&
      n > 0 &&
      s > 0 &&
      (bestMonthlyNet == null || n * s > bestMonthlyNet)
    ) {
      bestMonthlyNet = n * s;
      bestItem = p;
    }
  }
  const balText = balance == null ? `${ready}/${total}` : Number(balance).toLocaleString('en-US');
  const balLabel = balance == null ? '通道就绪' : '可用积分';
  const balHint = balance == null ? '点击查余额 · 0 积分' : '0 积分实时';

  return `
    <div class="ramp-home">
      <header class="rh-header">
        <div>
          <div class="rh-crumb">Sorftime</div>
          <h1 class="rh-title">指挥台</h1>
        </div>
        <div class="rh-header-right">
          <button class="rh-btn rh-btn-secondary" id="dock-ops" type="button">0 积分心跳</button>
          <button class="rh-btn rh-btn-primary" type="button" data-goto="launcher">新建选品</button>
        </div>
      </header>

      <div id="stream-strip" class="rh-stream-host"></div>

      <div class="rh-filter-bar">
        <div class="rh-filter-left">
          <form id="ask-form" class="rh-search-inline">
            <svg class="ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.25" />
              <path d="m13.2 13.2 3.3 3.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" />
            </svg>
            <input id="ask-input" type="search" aria-label="筛选商品或回车问 AI" placeholder="筛选 ASIN / 类目，或回车问 AI…" />
          </form>
          <div class="rh-slice-field">
            <label for="hp-grade-select">等级</label>
            <div class="rh-sel-display"><span class="rh-sel-text">全部等级</span><svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.75 4.5 3.25 3.25 3.25-3.25" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
            <select class="rh-sel-native" id="hp-grade-select">
              <option value="all">全部等级</option>
              <option value="A">A 级</option>
              <option value="B">B 级</option>
              <option value="C">C 级</option>
            </select>
          </div>
          <div class="rh-slice-field">
            <label for="hp-site-select">站点</label>
            <div class="rh-sel-display"><span class="rh-sel-text">全部站点</span><svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.75 4.5 3.25 3.25 3.25-3.25" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
            <select class="rh-sel-native" id="hp-site-select">
              <option value="all">全部站点</option>
              ${sites.map((s) => `<option value="${escHtml(s)}">${escHtml(s)}</option>`).join('')}
            </select>
          </div>
          <div class="rh-slice-field">
            <label for="hp-metric-select">指标</label>
            <div class="rh-sel-display"><span class="rh-sel-text">预估毛利率 (%)</span><svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.75 4.5 3.25 3.25 3.25-3.25" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
            <select class="rh-sel-native" id="hp-metric-select">
              <option value="margin">预估毛利率 (%)</option>
              <option value="monthly">预估月净利 ($)</option>
            </select>
          </div>
        </div>
      </div>

      <section class="rh-kpi-row" aria-label="核心指标与图表切换">
        <div class="rh-kpi-strip">
          <div class="rh-kpi">
            <div class="rh-kpi-label">可做精选品</div>
            <div class="rh-kpi-num">${totalCount}</div>
            <div class="rh-kpi-sub">A ${cntA} · B ${cntB} · C ${cntC}</div>
          </div>
          <div class="rh-kpi">
            <div class="rh-kpi-label">平均预估毛利率</div>
            <div class="rh-kpi-num">${avgMargin != null ? fmtSplitNum(avgMargin, {suffix: '%', decimals: 1}) : '—'}</div>
            <div class="rh-kpi-sub">${margins.length} 款实测样本</div>
          </div>
          <div class="rh-kpi">
            <div class="rh-kpi-label">最高预估月净利</div>
            <div class="rh-kpi-num">${bestMonthlyNet != null ? fmtSplitNum(bestMonthlyNet, {prefix: bestItem?.currencySymbol || '$', decimals: 2}) : '—'}</div>
            <div class="rh-kpi-sub">${bestItem ? escHtml(`${bestItem.asin} · ${bestItem.market || bestItem.site || 'US'}`) : '待核算'}</div>
          </div>
          <button class="rh-kpi rh-kpi-btn" type="button" id="card-balance-check" title="0 积分查询 Sorftime 余额">
            <div class="rh-kpi-label">${escHtml(balLabel)}</div>
            <div class="rh-kpi-num" id="ov-balance">${escHtml(balText)}</div>
            <div class="rh-kpi-sub">${escHtml(balHint)}</div>
          </button>
        </div>
        <div class="rh-seg-toggle" role="group" aria-label="图表视图切换">
          <button class="rh-seg-btn active" type="button" data-chart="line">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m2 11.5 4-4 3 2.5 5-5.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
            折线
          </button>
          <button class="rh-seg-btn" type="button" data-chart="bar">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 13V8.5M8 13V4.5M12.5 13V6.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
            柱状
          </button>
        </div>
      </section>

      <section class="rh-chart-section" aria-label="精选品分布图">
        <div class="rh-chart-legend" role="tablist" aria-label="按等级切换维度">
          <span class="rh-legend-prefix">维度</span>
          <button class="rh-dim-tab active" type="button" role="tab" aria-selected="true" data-grade-tab="all">全部</button>
          <button class="rh-dim-tab" type="button" role="tab" aria-selected="false" data-grade-tab="A"><span class="leg-dot is-a"></span>A 级</button>
          <button class="rh-dim-tab" type="button" role="tab" aria-selected="false" data-grade-tab="B"><span class="leg-dot is-b"></span>B 级</button>
          <button class="rh-dim-tab" type="button" role="tab" aria-selected="false" data-grade-tab="C"><span class="leg-dot is-c"></span>C 级</button>
        </div>
        <div class="rh-chart-wrap">
          <div id="ramp-chart-slot">${renderRampChartSvg(list, 'line', 'margin')}</div>
          <div class="rh-chart-tip" id="ramp-chart-tip" hidden></div>
        </div>
      </section>

      <section class="rh-table-section" aria-label="严选可做商品">
        <div class="rh-table-head">
          <div class="rh-tabs" role="tablist" aria-label="精选商品等级页签">
            <button class="rh-tab active" type="button" role="tab" aria-selected="true" data-grade-tab="all">全部精选 <span>${totalCount}</span></button>
            <button class="rh-tab" type="button" role="tab" aria-selected="false" data-grade-tab="A">A 级 <span>${cntA}</span></button>
            <button class="rh-tab" type="button" role="tab" aria-selected="false" data-grade-tab="B">B 级 <span>${cntB}</span></button>
            <button class="rh-tab" type="button" role="tab" aria-selected="false" data-grade-tab="C">C 级 <span>${cntC}</span></button>
          </div>
          <button class="rh-more-link" type="button" data-goto="reports">进入完整选品库 →</button>
        </div>
        <div class="rh-active-chips" id="rh-active-chips" hidden></div>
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
            <tbody id="hp-tbody">
              ${list.length ? list.map(renderPickRowHtml).join('') : '<tr><td colspan="7" class="rh-empty">暂无过闸商品</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}
