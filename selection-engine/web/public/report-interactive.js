// report-interactive.js — 商业报告交互引擎（Donut↔成本表双向高亮 + 24 月趋势白浮卡 + 关键词表排序）

export const DONUT_COLORS = [
  ['goods', '头货采购', '#204282'],
  ['duty', '预估关税', '#2b55a3'],
  ['freight', '头程运费', '#4d74bd'],
  ['referral', '平台佣金', '#7a95c7'],
  ['fulfillment', 'FBA 履约', '#96a3b6'],
  ['returns', '退货预提', '#b45309'],
  ['ad', '广告获客', '#c2410c'],
  ['net', '扣广净利', '#2e7a4e'],
];

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const fmtMoney = (v, u = '$') =>
  num(v) === null
    ? '—'
    : `${u}${Math.abs(Number(v)) >= 100 ? Math.round(Number(v)).toLocaleString('en-US') : Number(v).toFixed(2)}`;
const fmtInt = (v) => (num(v) === null ? '—' : Math.round(Number(v)).toLocaleString('en-US'));

export function renderInteractiveDonut(card, esc) {
  const cb = card?.costBreakdown || {};
  const segs = DONUT_COLORS.map(([k, label, color]) => ({k, label, color, val: num(cb[k]) ?? 0})).filter(
    (s) => s.val > 0,
  );
  if (!segs.length) return '<div class="empty-state">暂无单件成本拆解数据</div>';
  const total = segs.reduce((a, b) => a + b.val, 0) || 1;
  const r = 58;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const sym = card.currencySymbol || '$';
  const arcs = segs
    .map((s) => {
      const len = (s.val / total) * c;
      const pct = ((s.val / total) * 100).toFixed(1);
      const el = `<circle class="rv-donut-seg" data-seg-key="${s.k}" data-seg-label="${esc(s.label)}" data-seg-val="${esc(fmtMoney(s.val, sym))}" data-seg-pct="${pct}%" cx="78" cy="78" r="${r}" fill="none" stroke="${s.color}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 78 78)"></circle>`;
      offset += len;
      return el;
    })
    .join('');
  const netVal = fmtMoney(cb.net, sym);
  const netPct = num(cb.net) != null ? `${((Number(cb.net) / total) * 100).toFixed(1)}%` : '';
  return `<div class="rv-donut-wrap" data-rv-donut="1" data-default-label="扣广净利" data-default-val="${esc(netVal)}" data-default-pct="${esc(netPct)}">
    <svg viewBox="0 0 156 156" width="156" height="156" role="img" aria-label="单件成本与净利构成">
      <circle cx="78" cy="78" r="${r}" fill="none" stroke="var(--border)" stroke-width="16"></circle>
      ${arcs}
      <text x="78" y="68" text-anchor="middle" class="rv-donut-k" data-donut-label="1">扣广净利</text>
      <text x="78" y="88" text-anchor="middle" class="rv-donut-v" data-donut-val="1">${esc(netVal)}</text>
      <text x="78" y="103" text-anchor="middle" class="rv-donut-p mono" data-donut-pct="1">${esc(netPct)}</text>
    </svg>
    <div class="rv-legend">${segs.map((s) => `<div class="rv-legend-row" data-seg-key="${s.k}" tabindex="0" role="button"><span><i style="background:${s.color}"></i>${esc(s.label)}</span><span class="mono"><strong>${esc(fmtMoney(s.val, sym))}</strong><em>${((s.val / total) * 100).toFixed(1)}%</em></span></div>`).join('')}</div>
  </div>`;
}

function toQuarterly(pts) {
  const map = new Map();
  for (const p of pts) {
    const raw = String(p.period || '');
    const qKey = /^\d{6}$/.test(raw)
      ? `${raw.slice(0, 4)}-Q${Math.ceil(Number(raw.slice(4, 6)) / 3)}`
      : /^\d{4}-\d{2}/.test(raw)
        ? `${raw.slice(0, 4)}-Q${Math.ceil(Number(raw.slice(5, 7)) / 3)}`
        : raw;
    const cur = map.get(qKey) || {period: qKey, sum: 0, count: 0};
    cur.sum += p.value;
    cur.count += 1;
    map.set(qKey, cur);
  }
  return [...map.values()].map((b) => ({period: b.period, value: Math.round(b.sum / Math.max(1, b.count))}));
}

export function renderInteractiveTrend(series = [], {mode = 'line', esc} = {}) {
  const safeEsc = esc || ((s) => String(s ?? ''));
  const rawPts = (Array.isArray(series) ? series : [])
    .map((p) => ({period: String(p?.period ?? ''), value: num(p?.value)}))
    .filter((p) => p.period && p.value !== null);
  if (rawPts.length < 2) return '<div class="empty-state">暂无该类目 24 个月销量趋势数据</div>';
  const pts = mode === 'quarter' ? toQuarterly(rawPts) : rawPts;
  const [W, H, padL, padR, padT, padB] = [540, 212, 48, 14, 18, 26];
  const [plotW, plotH] = [W - padL - padR, H - padT - padB];
  const vals = pts.map((p) => p.value);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const lo = mode === 'quarter' ? 0 : Math.max(0, Math.min(...vals) * 0.86);
  const hi = Math.max(...vals) * 1.1 || 1;
  const x = (i) =>
    mode === 'quarter' ? padL + ((i + 0.5) / pts.length) * plotW : padL + (i / Math.max(1, pts.length - 1)) * plotW;
  const y = (v) => padT + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const coords = pts.map((p, i) => {
    const prev = i > 0 ? pts[i - 1].value : null;
    const mom = prev && prev > 0 ? ((p.value - prev) / prev) * 100 : null;
    const dev = avg > 0 ? ((p.value - avg) / avg) * 100 : null;
    const label = /^\d{6}$/.test(p.period) ? `${p.period.slice(0, 4)}-${p.period.slice(4)}` : p.period;
    return {...p, px: x(i), py: y(p.value), mom, dev, label};
  });
  const peakIdx = coords.reduce((best, c, i) => (c.value > coords[best].value ? i : best), 0);
  const peak = coords[peakIdx];
  const yTicks = [0, 0.33, 0.66, 1]
    .map((t) => {
      const gv = lo + (hi - lo) * t;
      const gy = padT + plotH - t * plotH;
      const lbl =
        gv >= 10000 ? `${(gv / 10000).toFixed(1)}w` : gv >= 1000 ? `${(gv / 1000).toFixed(1)}k` : Math.round(gv);
      return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/><text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="rv-ax">${lbl}</text>`;
    })
    .join('');
  const xIdx =
    pts.length <= 8
      ? pts.map((_, i) => i)
      : [...new Set([0, Math.floor(pts.length / 3), Math.floor((pts.length * 2) / 3), pts.length - 1])];
  const xTicks = xIdx
    .map((i) => {
      const p = pts[i].period;
      return `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="rv-ax">${safeEsc(/^\d{6}$/.test(p) ? `${p.slice(2, 4)}/${p.slice(4)}` : p.replace(/^20/, ''))}</text>`;
    })
    .join('');
  const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.px.toFixed(1)} ${c.py.toFixed(1)}`).join(' ');
  const barW = Math.max(12, Math.min(36, (plotW / pts.length) * 0.56));
  const geomSvg =
    mode === 'quarter'
      ? coords
          .map(
            (c, i) =>
              `<rect class="rv-tr-bar" data-tr-idx="${i}" x="${(c.px - barW / 2).toFixed(1)}" y="${c.py.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, padT + plotH - c.py).toFixed(1)}" rx="2" fill="${i === peakIdx ? '#2b55a3' : '#7a95c7'}"/>`,
          )
          .join('')
      : `<path d="${lineD} L ${coords[coords.length - 1].px.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].px.toFixed(1)} ${(padT + plotH).toFixed(1)} Z" fill="url(#rv-tr-grad)"/><path d="${lineD}" fill="none" stroke="#2b55a3" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`;
  const hitsSvg = coords
    .map((c, i) => {
      const x1 = i === 0 ? padL : (coords[i - 1].px + c.px) / 2;
      const x2 = i === coords.length - 1 ? W - padR : (c.px + coords[i + 1].px) / 2;
      return `<rect class="rv-tr-hit" data-tr-idx="${i}" data-tr-label="${safeEsc(c.label)}" data-tr-val="${c.value}" data-tr-mom="${c.mom == null ? '' : c.mom.toFixed(1)}" data-tr-dev="${c.dev == null ? '' : c.dev.toFixed(1)}" data-tr-px="${c.px.toFixed(1)}" data-tr-py="${c.py.toFixed(1)}" x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(6, x2 - x1).toFixed(1)}" height="${plotH}" fill="transparent"/>`;
    })
    .join('');

  return `<div class="rv-trend-wrap" data-rv-trend-box="1" data-peak-idx="${peakIdx}">
    <svg viewBox="0 0 ${W} ${H}" class="rv-trend-svg" role="img" aria-label="细分市场销量趋势">
      <defs><linearGradient id="rv-tr-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b66b3" stop-opacity="0.18"/><stop offset="100%" stop-color="#3b66b3" stop-opacity="0"/></linearGradient></defs>
      ${yTicks}${geomSvg}
      <line class="rv-tr-crosshair" x1="${peak.px.toFixed(1)}" y1="${padT}" x2="${peak.px.toFixed(1)}" y2="${padT + plotH}" stroke="#181816" stroke-width="1" stroke-dasharray="2 2"/>
      <circle class="rv-tr-dot" cx="${peak.px.toFixed(1)}" cy="${peak.py.toFixed(1)}" r="4" fill="#ffffff" stroke="#181816" stroke-width="1.8"/>
      ${xTicks}${hitsSvg}
    </svg>
    <div class="ramp-tip-card rv-tr-tip" data-tr-tip="1"></div>
  </div>`;
}

function bindTrendBox(box, esc) {
  if (!box) return;
  const tip = box.querySelector('[data-tr-tip]');
  const cross = box.querySelector('.rv-tr-crosshair');
  const dot = box.querySelector('.rv-tr-dot');
  const hits = [...box.querySelectorAll('.rv-tr-hit')];
  if (!tip || !hits.length) return;
  const peakIdx = Number(box.dataset.peakIdx) || 0;
  const show = (idx) => {
    const h = hits[idx] || hits[peakIdx];
    if (!h) return;
    const px = Number(h.dataset.trPx);
    const py = Number(h.dataset.trPy);
    const mom = h.dataset.trMom;
    const dev = h.dataset.trDev;
    cross?.setAttribute('x1', px.toFixed(1));
    cross?.setAttribute('x2', px.toFixed(1));
    dot?.setAttribute('cx', px.toFixed(1));
    dot?.setAttribute('cy', py.toFixed(1));
    tip.innerHTML = `<div class="rt-head"><strong class="mono">${esc(h.dataset.trLabel)}</strong><span>${idx === peakIdx ? '区间峰值' : '月度趋势'}</span></div><div class="rt-row"><span>月销量</span><strong class="mono">${esc(fmtInt(h.dataset.trVal))}</strong></div><div class="rt-row"><span>环比</span><strong class="mono ${Number(mom) >= 0 ? 'is-ok' : ''}">${esc(mom === '' ? '—' : `${Number(mom) >= 0 ? '+' : ''}${mom}%`)}</strong></div><div class="rt-row"><span>较均值偏离</span><span class="mono">${esc(dev === '' ? '—' : `${Number(dev) >= 0 ? '+' : ''}${dev}%`)}</span></div>`;
    const pctX = (px / 540) * 100;
    tip.style.left = pctX > 58 ? 'auto' : `${Math.max(4, pctX + 3).toFixed(1)}%`;
    tip.style.right = pctX > 58 ? `${Math.max(4, 100 - pctX + 3).toFixed(1)}%` : 'auto';
    tip.style.top = '8px';
  };
  show(peakIdx);
  hits.forEach((h) => {
    const i = Number(h.dataset.trIdx);
    h.addEventListener('mouseenter', () => show(i));
    h.addEventListener('click', () => show(i));
  });
  box.addEventListener('mouseleave', () => show(peakIdx));
}

export function bindDonutInteractions(root) {
  if (!root) return;
  let pinnedKey = null;
  const apply = (key) => {
    const dw = root.querySelector('[data-rv-donut]');
    if (!dw) return;
    const lblEl = dw.querySelector('[data-donut-label]');
    const valEl = dw.querySelector('[data-donut-val]');
    const pctEl = dw.querySelector('[data-donut-pct]');
    const segs = root.querySelectorAll('.rv-donut-seg[data-seg-key]');
    const legs = root.querySelectorAll('.rv-legend-row[data-seg-key]');
    const rows = root.querySelectorAll('tr.rv-ledger-row[data-seg-key]');
    const set = (el, txt) => {
      if (el) el.textContent = txt;
    };
    if (!key) {
      segs.forEach((s) => s.classList.remove('is-active', 'is-dim'));
      legs.forEach((r) => r.classList.remove('is-active'));
      rows.forEach((r) => r.classList.remove('is-active'));
      set(lblEl, dw.dataset.defaultLabel || '扣广净利');
      set(valEl, dw.dataset.defaultVal || '—');
      set(pctEl, dw.dataset.defaultPct || '');
      return;
    }
    let arc = null;
    segs.forEach((s) => {
      const hit = s.dataset.segKey === key;
      s.classList.toggle('is-active', hit);
      s.classList.toggle('is-dim', !hit);
      if (hit) arc = s;
    });
    legs.forEach((r) => r.classList.toggle('is-active', r.dataset.segKey === key));
    rows.forEach((r) => r.classList.toggle('is-active', r.dataset.segKey === key));
    if (arc) {
      set(lblEl, arc.dataset.segLabel || '');
      set(valEl, arc.dataset.segVal || '—');
      set(pctEl, arc.dataset.segPct || '');
    }
  };
  root.querySelectorAll('[data-seg-key]').forEach((el) => {
    const key = el.dataset.segKey;
    el.addEventListener('mouseenter', () => apply(key));
    el.addEventListener('mouseleave', () => apply(pinnedKey));
    el.addEventListener('click', () => {
      pinnedKey = pinnedKey === key ? null : key;
      apply(pinnedKey);
    });
  });
}

export function bindReportInteractions(root, card, esc) {
  if (!root) return;
  const safeEsc = esc || ((s) => String(s ?? ''));
  bindDonutInteractions(root);

  const trendSlot = root.querySelector('#rv-trend-slot');
  if (trendSlot) {
    bindTrendBox(trendSlot.querySelector('[data-rv-trend-box]'), safeEsc);
    root.querySelectorAll('[data-tr-mode]').forEach((btn) =>
      btn.addEventListener('click', () => {
        root.querySelectorAll('[data-tr-mode]').forEach((b) => b.classList.toggle('active', b === btn));
        trendSlot.innerHTML = renderInteractiveTrend(card?.marketMetrics?.trendSeries || [], {
          mode: btn.dataset.trMode,
          esc: safeEsc,
        });
        bindTrendBox(trendSlot.querySelector('[data-rv-trend-box]'), safeEsc);
      }),
    );
  }

  const kwTable = root.querySelector('table[data-kw-table]');
  if (kwTable) {
    const tbody = kwTable.querySelector('tbody');
    let sortKey = null;
    let sortDir = -1;
    kwTable.querySelectorAll('th[data-kw-sort]').forEach((th) =>
      th.addEventListener('click', () => {
        const key = th.dataset.kwSort;
        sortDir = sortKey === key ? -sortDir : key === 'keyword' ? 1 : -1;
        sortKey = key;
        [...tbody.querySelectorAll('tr')]
          .sort((a, b) => {
            const av = a.getAttribute(`data-sort-${key}`) ?? '';
            const bv = b.getAttribute(`data-sort-${key}`) ?? '';
            if (key === 'keyword') return av.localeCompare(bv) * sortDir;
            return ((av === '' ? -Infinity : Number(av)) - (bv === '' ? -Infinity : Number(bv))) * sortDir;
          })
          .forEach((r) => tbody.appendChild(r));
        kwTable.querySelectorAll('th[data-kw-sort]').forEach((h) => {
          h.classList.toggle('is-sorted', h === th);
          const ind = h.querySelector('.sort-ind');
          if (ind) ind.textContent = h === th ? (sortDir > 0 ? ' ↑' : ' ↓') : '';
        });
      }),
    );
  }
}
