// home-charts.js — Ramp #7 首页 2×2 交互洞察卡片（折线/柱状/象限、Top5、专利风控水位、首批资金与回本概览）与 Amazon 外链工具

const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const AMZ_DOMAINS = Object.fromEntries(
  'US:amazon.com,GB:amazon.co.uk,UK:amazon.co.uk,DE:amazon.de,JP:amazon.co.jp,CA:amazon.ca,FR:amazon.fr,IT:amazon.it,ES:amazon.es,MX:amazon.com.mx,AU:amazon.com.au,IN:amazon.in,BR:amazon.com.br,AE:amazon.ae,SA:amazon.sa'
    .split(',')
    .map((p) => p.split(':')),
);

const safeHttp = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);

/** 为任意商品解析直达原页链接：优先 listingUrl / url，Amazon 自动按 14 站拼接 /dp/{ASIN} */
export function listingHrefOf(p) {
  const direct = safeHttp(p?.listingUrl || p?.url);
  if (direct) return direct;
  const plat = String(p?.platform || 'amazon').toLowerCase();
  const asin = String(p?.asin || '').trim();
  if ((plat === 'amazon' || !plat) && /^[A-Z0-9]{10}$/i.test(asin)) {
    return `https://www.${AMZ_DOMAINS[String(p?.site || 'US').toUpperCase()] || 'amazon.com'}/dp/${asin.toUpperCase()}`;
  }
  return null;
}

/** 是否具备实测扣广净利（严禁将 null 广告费补 0） */
export function hasMeasuredNetOf(p) {
  if (p?.hasMeasuredNet === false) return false;
  return p?.netAfterAd != null && Number.isFinite(Number(p.netAfterAd));
}

/** 专利初筛三态分桶：cleared(已清) / notes(有提醒或红牌) / pending(待核或非美站) */
export function patentBucketOf(p) {
  const fto = String(p?.ftoLevel || '').toUpperCase();
  const st = String(p?.patentStatus || '').toLowerCase();
  const plat = String(p?.platform || 'amazon').toLowerCase();
  const site = String(p?.site || 'US').toUpperCase();
  if (fto === 'RED' || st === 'cleared_with_notes' || st === 'graded' || st === 'warn') return 'notes';
  if (st === 'cleared' && plat === 'amazon' && site === 'US') return 'cleared';
  return 'pending';
}

const monthlyNetOf = (p) =>
  hasMeasuredNetOf(p) && Number.isFinite(Number(p?.sales)) ? Math.max(0, Number(p.netAfterAd) * Number(p.sales)) : null;

const shortTitle = (p, max = 26) => {
  const raw = String(p?.title || p?.asin || '').trim();
  return raw.length > max ? `${raw.slice(0, max - 1)}…` : raw;
};

const fmtCnyShort = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n >= 10000 ? `¥${(n / 10000).toFixed(1)}万` : `¥${Math.round(n).toLocaleString('en-US')}`;
};

const fmtPaybackShort = (m) => {
  const n = Number(m);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 1 ? `约 ${Math.max(1, Math.round(n * 30))} 天` : `${n.toFixed(1)} 月`;
};

const medianOf = (arr) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

function renderProfitSvg(items, mode = 'line', width = 520) {
  if (!items.length) return '<div class="bento-empty">当前筛选下暂无商品数据</div>';
  const W = Math.max(360, Math.round(width || 520));
  const [H, padL, padR, padT, padB] = [152, 36, 12, 14, 22];
  const [plotW, plotH] = [W - padL - padR, H - padT - padB];

  if (mode === 'quadrant') {
    const pts = items.map((p) => ({
      p,
      sales: Math.max(0, Number(p.sales) || 0),
      gm: Math.max(0, Math.min(100, Number(p.grossMarginPct) || 0)),
      mNet: monthlyNetOf(p),
    }));
    const maxSales = Math.max(100, Math.ceil((Math.max(...pts.map((d) => d.sales), 100) * 1.12) / 50) * 50);
    const maxGm = Math.max(60, Math.min(100, Math.ceil((Math.max(...pts.map((d) => d.gm), 50) * 1.12) / 10) * 10));
    const maxNet = Math.max(1, ...pts.map((d) => d.mNet || 0));
    const xOf = (s) => padL + (s / maxSales) * plotW;
    const yOf = (g) => padT + plotH - (g / maxGm) * plotH;
    const mx = xOf(medianOf(pts.map((d) => d.sales))).toFixed(1);
    const my = yOf(medianOf(pts.map((d) => d.gm))).toFixed(1);
    const dots = pts
      .map(({p, sales, gm, mNet}) => {
        const [cx, cy] = [xOf(sales).toFixed(1), yOf(gm).toFixed(1)];
        const r = (mNet != null ? 4.5 + Math.sqrt(mNet / maxNet) * 6.5 : 4.2).toFixed(1);
        const g = String(p.grade || 'C').toUpperCase();
        const fill =
          mNet == null
            ? 'rgba(180,83,9,0.12)'
            : g === 'A'
              ? 'rgba(43,85,163,0.78)'
              : g === 'B'
                ? 'rgba(92,122,174,0.68)'
                : 'rgba(142,140,132,0.58)';
        const stroke = mNet == null ? '#b45309' : g === 'A' ? '#204282' : '#5e5d57';
        return `<circle class="bento-quad-dot" data-chart-asin="${escHtml(p.asin)}" data-cx="${cx}" data-cy="${cy}" cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"${mNet == null ? ' stroke-dasharray="2 1.5"' : ''} />`;
      })
      .join('');
    return `<svg class="bento-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="毛利率与月销四象限分布"><rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#fcfcfa" stroke="#f0efe9" /><line x1="${mx}" y1="${padT}" x2="${mx}" y2="${padT + plotH}" stroke="#d6d4cc" stroke-dasharray="3 3" /><line x1="${padL}" y1="${my}" x2="${W - padR}" y2="${my}" stroke="#d6d4cc" stroke-dasharray="3 3" /><text class="bento-quad-lbl" x="${W - padR - 4}" y="${padT + 11}" text-anchor="end">高销高毛利</text><text class="bento-quad-lbl" x="${padL + 4}" y="${padT + 11}" text-anchor="start">小而美高利</text><text class="bento-axis" x="${padL - 5}" y="${padT + 4}" text-anchor="end">${maxGm}%</text><text class="bento-axis" x="${padL - 5}" y="${padT + plotH}" text-anchor="end">0%</text><text class="bento-axis" x="${padL}" y="${H - 5}" text-anchor="start">0 件/月</text><text class="bento-axis" x="${W - padR}" y="${H - 5}" text-anchor="end">${maxSales} 件/月</text>${dots}</svg>`;
  }

  const ordered = [...items].sort((a, b) => (Number(a.grossMarginPct) || 0) - (Number(b.grossMarginPct) || 0));
  const vals = ordered.map((p) => Math.max(0, Number(p.grossMarginPct) || 0));
  const maxVal = Math.max(...vals, 1) <= 80 ? 80 : 100;
  const ticks = maxVal === 80 ? [0, 40, 80] : [0, 50, 100];
  const yOf = (v) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;
  const xOf = (i) => (ordered.length === 1 ? padL + plotW / 2 : padL + (i / (ordered.length - 1)) * plotW);
  const gridY = ticks
    .map(
      (v) =>
        `<line class="bento-grid-h" x1="${padL}" y1="${yOf(v).toFixed(1)}" x2="${W - padR}" y2="${yOf(v).toFixed(1)}" /><text class="bento-axis" x="${padL - 6}" y="${(yOf(v) + 3.2).toFixed(1)}" text-anchor="end">${v}%</text>`,
    )
    .join('');
  const avgY = yOf(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
  const avgLine = `<line class="bento-avg" x1="${padL}" y1="${avgY}" x2="${W - padR}" y2="${avgY}" />`;

  let body;
  if (mode === 'bar') {
    const slotW = plotW / ordered.length;
    const barW = Math.min(30, Math.max(8, slotW * 0.56));
    body = ordered
      .map((p, i) => {
        const g = String(p.grade || 'C').toUpperCase();
        const fill = g === 'A' ? '#2b55a3' : g === 'B' ? '#7289b0' : '#cfcdc5';
        const x = padL + i * slotW + (slotW - barW) / 2;
        const y = yOf(vals[i]);
        const h = Math.max(2, padT + plotH - y);
        const lbl = i % Math.max(1, Math.ceil(ordered.length / 6)) === 0 ? String(p.asin || '').slice(-4) : '';
        return `<rect class="bento-bar" data-chart-asin="${escHtml(p.asin)}" data-cx="${(x + barW / 2).toFixed(1)}" data-cy="${y.toFixed(1)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${fill}" />${lbl ? `<text class="bento-axis" x="${(x + barW / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${escHtml(lbl)}</text>` : ''}`;
      })
      .join('');
  } else {
    const pts = ordered.map((p, i) => ({x: xOf(i), y: yOf(vals[i]), p}));
    const lineD = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${padT + plotH} L ${pts[0].x.toFixed(1)} ${padT + plotH} Z`;
    const strips = pts
      .map(({x, y, p}, i) => {
        const left = i === 0 ? padL : (pts[i - 1].x + x) / 2;
        const right = i === pts.length - 1 ? W - padR : (x + pts[i + 1].x) / 2;
        const showLbl = i === 0 || i === pts.length - 1 || i === Math.floor(pts.length / 2);
        return `<rect class="bento-hit" data-chart-asin="${escHtml(p.asin)}" data-cx="${x.toFixed(1)}" data-cy="${y.toFixed(1)}" x="${left.toFixed(1)}" y="${padT}" width="${Math.max(8, right - left).toFixed(1)}" height="${plotH}" />${showLbl ? `<text class="bento-axis" x="${x.toFixed(1)}" y="${H - 5}" text-anchor="middle">${escHtml(String(p.asin || '').slice(-4))}</text>` : ''}`;
      })
      .join('');
    body = `<defs><linearGradient id="bento-blue-grad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#3b66b3" stop-opacity="0.22" /><stop offset="75%" stop-color="#3b66b3" stop-opacity="0.05" /><stop offset="100%" stop-color="#3b66b3" stop-opacity="0.0" /></linearGradient></defs><path d="${areaD}" fill="url(#bento-blue-grad)" /><path class="bento-line" d="${lineD}" /><line class="bento-hover-line" id="bento-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" hidden /><circle id="bento-hover-dot" cx="0" cy="0" r="3.8" fill="#2b55a3" stroke="#ffffff" stroke-width="1.8" hidden />${strips}`;
  }
  return `<svg class="bento-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="收益分布图">${gridY}${avgLine}${body}</svg>`;
}

function buildTop5CardHtml(items) {
  const ranked = [...items]
    .sort((a, b) => {
      const [na, nb] = [monthlyNetOf(a), monthlyNetOf(b)];
      if (na != null && nb != null) return nb - na;
      if (na != null || nb != null) return na != null ? -1 : 1;
      return (Number(b.grossMarginPct) || 0) - (Number(a.grossMarginPct) || 0);
    })
    .slice(0, 5);
  const margins = items.map((p) => Number(p.grossMarginPct)).filter((v) => Number.isFinite(v) && v > 0);
  const avgGm = margins.length ? (margins.reduce((a, b) => a + b, 0) / margins.length).toFixed(1) : null;
  const measuredCnt = ranked.filter((p) => monthlyNetOf(p) != null).length;
  const topNet = ranked.length ? monthlyNetOf(ranked[0]) : null;
  const summary = items.length
    ? `${avgGm ? `平均毛利率 ${avgGm}%` : '毛利率待核'} · Top ${ranked.length} 中 ${measuredCnt} 款有实测月净利${topNet != null ? `（最高 $${Math.round(topNet).toLocaleString('en-US')}/月）` : ''}`
    : '暂无入库商品，点击右上角「新建选品」开始';
  const rows = ranked.length
    ? ranked
        .map((p) => {
          const g = String(p.grade || 'C').toUpperCase();
          const mNet = monthlyNetOf(p);
          const thumb = p.image
            ? `<img class="bento-mini-thumb" src="${escHtml(p.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" />`
            : `<span class="bento-mini-thumb is-empty">${escHtml(String(p.site || 'US'))}</span>`;
          return `<button type="button" class="bento-rank-row" data-bento-open="${escHtml(p.asin)}">${thumb}<span class="bento-rank-title">${escHtml(shortTitle(p, 28))}</span><span class="rh-grade grade-${escHtml(g.toLowerCase())}">${escHtml(g)}</span><span class="bento-rank-val mono">${mNet != null ? `${escHtml(p.currencySymbol || '$')}${Math.round(mNet).toLocaleString('en-US')}/月` : '<span class="rh-muted">待核</span>'}</span></button>`;
        })
        .join('')
    : '<div class="bento-empty">暂无可排行商品</div>';
  return `<article class="bento-card"><div class="bento-head"><button type="button" class="bento-title-btn" data-goto="reports">高潜力单品排行 <span class="bento-arr">→</span></button><span class="bento-meta">Top ${ranked.length}</span></div><div class="bento-ai-line"><span class="bento-spark" aria-hidden="true">✳</span><span>${escHtml(summary)}</span></div><div class="bento-rank-list">${rows}</div></article>`;
}

function buildPatentCardHtml(allProducts, activeBucket) {
  const counts = {cleared: 0, notes: 0, pending: 0};
  let redCount = 0;
  for (const p of allProducts) {
    counts[patentBucketOf(p)] += 1;
    if (String(p.ftoLevel || '').toUpperCase() === 'RED') redCount += 1;
  }
  const total = Math.max(1, allProducts.length);
  const seg = (k, cls, lbl) =>
    counts[k]
      ? `<button type="button" class="bseg ${cls}" style="width:${((counts[k] / total) * 100).toFixed(1)}%" data-patent-bucket="${k}" title="${lbl} ${counts[k]} 款"></button>`
      : '';
  const bkt = (k, cls, lbl) =>
    `<button type="button" class="bento-bucket ${activeBucket === k ? 'active' : ''}" data-patent-bucket="${k}"><span class="bb-head"><span class="bb-dot ${cls}"></span>${lbl}</span><strong class="mono">${counts[k]}</strong></button>`;
  return `
    <article class="bento-card">
      <div class="bento-head">
        <button type="button" class="bento-title-btn" data-patent-jump="1">专利与风控水位 <span class="bento-arr">→</span></button>
        <button type="button" class="bento-link-btn" data-patent-jump="1">${counts.notes + counts.pending > 0 ? '核查首个提醒/待核 ↗' : '进入专利工作台 ↗'}</button>
      </div>
      <div class="bento-pat-summary"><span>已清 <strong class="mono">${counts.cleared}</strong> · 有提醒 <strong class="mono">${counts.notes}</strong> · 待核 <strong class="mono">${counts.pending}</strong></span>${redCount > 0 ? `<span class="badge badge-bad">含高警示 ${redCount}</span>` : ''}</div>
      <div class="bento-seg-bar" role="img" aria-label="专利初筛状态占比">${seg('cleared', 'is-ok', '已清')}${seg('notes', 'is-warn', '有提醒')}${seg('pending', 'is-pending', '待核')}</div>
      <div class="bento-bucket-grid">${bkt('cleared', 'is-ok', '已清')}${bkt('notes', 'is-warn', '有提醒')}${bkt('pending', 'is-pending', '待核')}</div>
      <div class="bento-footnote">初筛底稿 · 不构成法律意见 · 点击分桶联动筛选下表</div>
    </article>`;
}

function buildPaybackCardHtml(items) {
  const measured = items.filter(hasMeasuredNetOf);
  const missing = items.filter((p) => !hasMeasuredNetOf(p));
  const pickList = [...measured.slice(0, missing.length ? 3 : 4), ...missing.slice(0, 1)].slice(0, 4);
  const maxCash = Math.max(1, ...pickList.map((p) => Number(p.cashRequiredCny) || 0));
  const rows = pickList.length
    ? pickList
        .map((p) => {
          const g = String(p.grade || 'C').toUpperCase();
          const okNet = hasMeasuredNetOf(p);
          const cashVal = Number(p.cashRequiredCny);
          const barPct =
            Number.isFinite(cashVal) && cashVal > 0 ? Math.max(12, Math.min(100, (cashVal / maxCash) * 100)) : 0;
          const pb = fmtPaybackShort(p.paybackMonthsStatic);
          const rightHtml = !okNet
            ? '<span class="bento-pb-missing">待核（缺广告费）</span>'
            : `<span class="mono">${escHtml(fmtCnyShort(cashVal) || '资金待核')}${pb ? ` · ${escHtml(pb)}` : ''}</span>`;
          return `<button type="button" class="bento-pb-row" data-payback-open="${escHtml(p.asin)}"><span class="bento-pb-name"><span class="rh-grade grade-${escHtml(g.toLowerCase())}">${escHtml(g)}</span>${escHtml(shortTitle(p, 16))}</span><span class="bento-pb-track">${barPct > 0 ? `<span class="bento-pb-fill ${okNet ? '' : 'is-warn'}" style="width:${barPct.toFixed(1)}%"></span>` : '<span class="bento-pb-dash"></span>'}</span><span class="bento-pb-val">${rightHtml}</span></button>`;
        })
        .join('')
    : '<div class="bento-empty">暂无回款概览样本</div>';
  return `<article class="bento-card"><div class="bento-head"><button type="button" class="bento-title-btn" data-payback-jump="1">首批资金与回本概览 <span class="bento-arr">→</span></button><span class="bento-meta">点单品进推演</span></div><div class="bento-pb-list">${rows}</div><div class="bento-footnote">不含未实测生产/头程天数 · 点击任意单品进动态推演</div></article>`;
}

export function renderInsightsGridHtml(allProducts, filteredProducts, uiState = {}) {
  const mode = uiState.chartMode || 'line';
  const btn = (m, lbl) =>
    `<button type="button" class="rh-seg-btn ${mode === m ? 'active' : ''}" data-bento-mode="${m}">${lbl}</button>`;
  return `
    <div class="rh-bento-grid">
      <article class="bento-card">
        <div class="bento-head">
          <button type="button" class="bento-title-btn" data-goto="reports">收益分布与象限 <span class="bento-arr">→</span></button>
          <div class="rh-seg-toggle bento-seg" role="group" aria-label="切换分布图样式">${btn('line', '折线')}${btn('bar', '柱状')}${btn('quadrant', '象限')}</div>
        </div>
        <div class="bento-chart-wrap"><div id="bento-profit-slot">${renderProfitSvg(filteredProducts, mode)}</div><div class="ramp-tip-card bento-tip" id="bento-profit-tip" hidden></div></div>
      </article>
      ${buildTop5CardHtml(filteredProducts)}
      ${buildPatentCardHtml(allProducts, uiState.patent || 'all')}
      ${buildPaybackCardHtml(filteredProducts)}
    </div>`;
}

export function bindInsightsGrid(root, allProducts, getFiltered, uiState, actions, onFilterChange) {
  const host = root.querySelector('#rh-bento-host');
  if (!host) return {refresh() {}};
  let lastW = 0;
  const findItem = (asin) => allProducts.find((p) => p.asin === asin);

  const wireProfitChart = () => {
    const [slot, wrap, tip] = ['#bento-profit-slot', '.bento-chart-wrap', '#bento-profit-tip'].map((s) =>
      host.querySelector(s),
    );
    if (!slot || !wrap || !tip) return;
    lastW = Math.max(360, Math.round(slot.clientWidth || 520));
    slot.innerHTML = renderProfitSvg(getFiltered(), uiState.chartMode || 'line', lastW);
    const hLine = slot.querySelector('#bento-hover-line');
    const hDot = slot.querySelector('#bento-hover-dot');
    const hideTip = () => {
      tip.hidden = true;
      if (hLine) hLine.hidden = true;
      if (hDot) hDot.hidden = true;
    };
    slot.querySelectorAll('[data-chart-asin]').forEach((el) => {
      el.addEventListener('pointerenter', () => {
        const p = findItem(el.dataset.chartAsin);
        if (!p) return;
        const [cx, cy] = [Number(el.dataset.cx) || 0, Number(el.dataset.cy) || 0];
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
        const mNet = monthlyNetOf(p);
        const sym = p.currencySymbol || '$';
        const gmStr = p.grossMarginPct != null ? `${Number(p.grossMarginPct).toFixed(1)}%` : '待核';
        const netStr = mNet != null ? `${sym}${Math.round(mNet).toLocaleString('en-US')}/月` : '待核（缺广告费）';
        const salesStr = Number.isFinite(Number(p.sales))
          ? `${Math.round(Number(p.sales)).toLocaleString('en-US')} 件/月`
          : '—';
        tip.innerHTML = `<div class="rtc-head"><strong class="mono">${escHtml(p.asin)}</strong><span class="rh-grade grade-${escHtml(String(p.grade || 'c').toLowerCase())}">${escHtml(p.grade || '—')}</span></div><div class="rtc-title">${escHtml(shortTitle(p, 30))}</div><div class="rtc-kv"><span>毛利率</span><strong class="mono">${escHtml(gmStr)}</strong></div><div class="rtc-kv"><span>月净利</span><strong class="mono">${escHtml(netStr)}</strong></div><div class="rtc-kv"><span>月销量</span><strong class="mono">${escHtml(salesStr)}</strong></div>`;
        tip.hidden = false;
        const wr = wrap.getBoundingClientRect();
        const [px, py, tw, th] = [
          (cx / lastW) * wr.width,
          (cy / 152) * wr.height,
          tip.offsetWidth || 168,
          tip.offsetHeight || 96,
        ];
        const tx = Math.min(Math.max(4, wr.width - tw - 6), px + 12 > wr.width - tw ? px - tw - 12 : px + 12);
        const ty = Math.min(Math.max(2, wr.height - th - 4), Math.max(2, py - th / 2));
        tip.style.transform = `translate(${tx.toFixed(0)}px, ${ty.toFixed(0)}px)`;
      });
      el.addEventListener('pointerleave', hideTip);
      el.addEventListener('click', () => {
        const p = findItem(el.dataset.chartAsin);
        if (p) actions.openProductModal(p, 'overview');
      });
    });
  };

  const renderAndBind = () => {
    const items = getFiltered();
    host.innerHTML = renderInsightsGridHtml(allProducts, items, uiState);
    wireProfitChart();
    const bind = (sel, fn) => host.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
    bind('[data-goto]', (b) => actions.switchTab?.(b.dataset.goto));
    bind('[data-bento-mode]', (b) => {
      uiState.chartMode = b.dataset.bentoMode;
      host.querySelectorAll('[data-bento-mode]').forEach((x) => x.classList.toggle('active', x === b));
      wireProfitChart();
    });
    bind('[data-bento-open]', (b) => {
      const p = findItem(b.dataset.bentoOpen);
      if (p) actions.openProductModal(p, 'overview');
    });
    bind('[data-payback-open]', (b) => {
      const p = findItem(b.dataset.paybackOpen);
      if (p) actions.openProductModal(p, 'payback');
    });
    bind('[data-payback-jump]', () => {
      const t = items[0] || allProducts[0];
      if (t) actions.openProductModal(t, 'payback');
    });
    bind('[data-patent-jump]', () => {
      const t =
        allProducts.find((p) => String(p.ftoLevel || '').toUpperCase() === 'RED') ||
        allProducts.find((p) => patentBucketOf(p) !== 'cleared') ||
        allProducts[0];
      if (t) actions.openProductModal(t, 'patent');
    });
    bind('[data-patent-bucket]', (b) => {
      uiState.patent = uiState.patent === b.dataset.patentBucket ? 'all' : b.dataset.patentBucket;
      onFilterChange?.();
    });
  };

  renderAndBind();
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (!host.isConnected) return ro.disconnect();
      const nextW = Math.max(360, Math.round(host.querySelector('#bento-profit-slot')?.clientWidth || 520));
      if (Math.abs(nextW - lastW) > 10) wireProfitChart();
    });
    ro.observe(host);
  }
  return {refresh: renderAndBind};
}
