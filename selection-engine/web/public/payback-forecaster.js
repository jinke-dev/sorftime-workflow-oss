// payback-forecaster.js — 动态回款周期与现金流预测器（Ramp #5 里程碑 + #6 Mad-Libs/色带/白浮卡 + DD+7/14d J-Curve）

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const fmtCny = (v, signed = false) =>
  v == null || !Number.isFinite(v)
    ? '—'
    : `${v < 0 ? '-' : signed && v > 0 ? '+' : ''}¥${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const fmtUsd = (v, sym = '$') => (v == null || !Number.isFinite(v) ? '—' : `${sym}${Number(v).toFixed(2)}`);
const defaultEsc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const LOGISTICS_PRESETS = [
  {key: 'air', label: '空派', transitDays: 11},
  {key: 'fast_sea', label: '海运快船', transitDays: 19},
  {key: 'slow_sea', label: '海运普船', transitDays: 35},
];
const SCENARIOS = [
  {key: 'conservative', label: '保守', multiplier: 0.5},
  {key: 'base', label: '中性', multiplier: 1.0},
  {key: 'optimistic', label: '乐观', multiplier: 1.5},
];

function normalizeModel(raw) {
  const cf = raw && typeof raw === 'object' ? raw : {};
  const m = cf.measured && typeof cf.measured === 'object' ? cf.measured : cf;
  const cb = m.costBreakdown && typeof m.costBreakdown === 'object' ? m.costBreakdown : {};
  const fxRate = num(cf.fxRate ?? m.fxRate) || 7.0;
  const priceUsd = num(cf.priceUsd ?? m.priceUsd) ?? 25;
  const unitGoodsUsd = num(cf.unitGoodsUsd ?? m.unitGoodsUsd ?? cb.goods);
  const quoteCny = num(cf.quoteCny ?? m.rawQuoteCny ?? m.quoteCny);
  const unitGoodsCny =
    num(cf.unitGoodsCny ?? m.unitGoodsCny) ?? (unitGoodsUsd != null ? round2(unitGoodsUsd * fxRate) : (quoteCny ?? 15));
  const dutyUsd = num(cf.dutyUsd ?? cb.duty) ?? 0;
  const freightUsd = num(cf.freightUsd ?? cb.freight) ?? 0;
  const referralUsd = num(cf.referralUsd ?? cb.referral);
  const returnsUsd = num(cf.returnsUsd ?? cb.returns);
  const adCostPerOrderUsd = num(cf.adCostPerOrderUsd ?? m.adCostPerOrderUsd ?? cb.ad);
  const netProfitPerUnitUsd = num(cf.netProfitPerUnitUsd ?? m.netProfitPerUnitUsd ?? cb.net);
  const breakEvenAcosPct = num(cf.breakEvenAcosPct ?? m.breakEvenAcosPct);
  const hasMeasuredNet =
    typeof cf.hasMeasuredNet === 'boolean'
      ? cf.hasMeasuredNet
      : typeof m.hasMeasuredNet === 'boolean'
        ? m.hasMeasuredNet
        : netProfitPerUnitUsd !== null && adCostPerOrderUsd !== null;
  const firstOrderQty = num(cf.firstOrderQty ?? m.firstOrderQty) || 100;
  const unitLandedCostUsd =
    num(cf.unitLandedCostUsd ?? m.unitLandedCostUsd) ?? (unitGoodsUsd ?? unitGoodsCny / fxRate) + dutyUsd + freightUsd;
  const firstOrderCny =
    num(cf.firstOrderCny ?? m.firstOrderCny) ?? Math.round(unitLandedCostUsd * firstOrderQty * fxRate);
  const adTestBudgetUsd = num(cf.adTestBudgetUsd ?? m.adTestBudgetUsd);
  const adTestBudgetCny =
    num(cf.adTestBudgetCny ?? m.adTestBudgetCny) ??
    (adTestBudgetUsd != null ? Math.round(adTestBudgetUsd * fxRate) : Math.round(firstOrderCny * 0.25));
  const listingMonthlySales = num(cf.listingMonthlySales ?? m.listingMonthlySales);
  const testPaceMonthlyUnits = num(cf.testPaceMonthlyUnits ?? m.testPaceMonthlyUnits);
  const da = cf.defaultAssumptions || {};
  const prodDays = num(da.productionDays) ?? 15;
  const transitDays = num(da.transitDays) ?? 19;
  const inboundDays = num(da.inboundDays) ?? 7;
  const measuredAcosPct =
    hasMeasuredNet && priceUsd > 0 && adCostPerOrderUsd != null ? round1((adCostPerOrderUsd / priceUsd) * 100) : null;
  return {
    currencySymbol: String(cf.currencySymbol || m.currencySymbol || '$'),
    fxRate,
    priceUsd,
    unitGoodsUsd: unitGoodsUsd ?? round2(unitGoodsCny / fxRate),
    unitGoodsCny,
    quoteCny,
    isMultiPackHint: Boolean(
      cf.isMultiPackHint ?? m.packUnitMismatch ?? (quoteCny && unitGoodsCny && unitGoodsCny / quoteCny >= 3),
    ),
    dutyUsd,
    freightUsd,
    referralRate: priceUsd > 0 && referralUsd != null ? referralUsd / priceUsd : 0.15,
    fulfillmentUsd: num(cf.fulfillmentUsd ?? cb.fulfillment) ?? 0,
    returnsRate: priceUsd > 0 && returnsUsd != null ? returnsUsd / priceUsd : 0.03,
    breakEvenAcosPct,
    hasMeasuredNet,
    unitLandedCostUsd,
    firstOrderCny,
    adTestBudgetCny,
    listingMonthlySales,
    monthlyUnitsBase: Math.max(
      10,
      num(cf.monthlyUnits ?? m.monthlyUnits) ?? testPaceMonthlyUnits ?? listingMonthlySales ?? 90,
    ),
    settlementDays: num(cf.settlementDays ?? m.settlementDays ?? cf.rawLeadTimes?.settlementDays) || 17,
    settlementConservativeDays: num(cf.settlementConservativeDays ?? m.settlementConservativeDays) || 26,
    prodDays,
    inboundDays,
    defaultLeadDays: prodDays + transitDays + inboundDays,
    measuredAcosPct,
    defaultAcosPct: measuredAcosPct ?? Math.min(28, Math.max(12, Math.round((breakEvenAcosPct || 36) * 0.48))),
  };
}

export function simulateCashflow(base, params) {
  const priceUsd = Math.max(1, Number(params.priceUsd) || base.priceUsd);
  const goodsCny = Math.max(0.5, Number(params.goodsCny) || base.unitGoodsCny);
  const acosPct = Math.max(0, Math.min(80, Number(params.acosPct)));
  const leadDays = Math.max(14, Math.min(110, Math.round(Number(params.leadDays) || base.defaultLeadDays)));
  const velMult = Number(params.velocityMultiplier) || 1.0;
  const settleDays = params.settlementMode === 'conservative' ? base.settlementConservativeDays : base.settlementDays;

  const goodsUsd = goodsCny / base.fxRate;
  const dutyUsd = base.unitGoodsUsd > 0 ? base.dutyUsd * (goodsUsd / base.unitGoodsUsd) : base.dutyUsd;
  const referralUsd = priceUsd * base.referralRate;
  const returnsUsd = priceUsd * base.returnsRate;
  const adUsd = priceUsd * (acosPct / 100);
  const grossProfitUsd =
    priceUsd - goodsUsd - dutyUsd - base.freightUsd - referralUsd - base.fulfillmentUsd - returnsUsd;
  const netUsd = grossProfitUsd - adUsd;
  const unitLandedUsd = goodsUsd + dutyUsd + base.freightUsd;

  const firstOrderCny = Math.max(
    500,
    Math.round(base.firstOrderCny * (base.unitLandedCostUsd > 0 ? unitLandedUsd / base.unitLandedCostUsd : 1)),
  );
  const adTestCny = Math.max(
    0,
    Math.round(
      base.adTestBudgetCny *
        (base.defaultAcosPct > 0 ? Math.max(0.4, Math.min(2.2, acosPct / base.defaultAcosPct)) : 1),
    ),
  );
  const totalOutlayCny = firstOrderCny + adTestCny;
  const monthlyUnits = base.monthlyUnitsBase * velMult;
  const monthlyNetCny = Math.round(netUsd * monthlyUnits * base.fxRate);
  const prodEnd = Math.min(Math.max(5, base.prodDays), Math.max(5, leadDays - 10));
  const firstPayoutDay = leadDays + settleDays;

  const buildSeries = (maxDay) => {
    const pts = [
      {day: 0, cumCny: -Math.round(firstOrderCny * 0.3), stage: '打样生产（付 30% 定金）'},
      {day: prodEnd, cumCny: -firstOrderCny, stage: '尾款与头程发货'},
      {day: leadDays, cumCny: -firstOrderCny - Math.round(adTestCny * 0.5), stage: 'FBA 入库上架起量'},
    ];
    if (leadDays + 7 < firstPayoutDay)
      pts.push({day: leadDays + 7, cumCny: -totalOutlayCny, stage: '测款广告与储备期 (DD+7)'});
    let cum = -totalOutlayCny;
    let cycle = 0;
    let paybackDay = null;
    for (let d = firstPayoutDay; d <= maxDay; d += 14) {
      pts.push({day: d - 1, cumCny: Math.round(cum), stage: cycle === 0 ? '首笔回款结算前' : '双周结算前'});
      cum += netUsd * (monthlyUnits / 30) * 14 * (cycle === 0 ? 0.65 : cycle === 1 ? 0.85 : 1.0) * base.fxRate;
      if (paybackDay === null && cum >= 0 && netUsd > 0) paybackDay = d;
      pts.push({
        day: d,
        cumCny: Math.round(cum),
        stage: cum >= 0 ? '双周回款 · 纯利兑现' : `第 ${cycle + 1} 期双周回款`,
      });
      cycle += 1;
    }
    if (pts[pts.length - 1].day < maxDay) {
      pts.push({day: maxDay, cumCny: Math.round(cum), stage: cum >= 0 ? '纯利持续兑现' : '资金回流爬坡'});
    }
    return {pts, paybackDay};
  };

  let horizon = 180;
  let sim = buildSeries(horizon);
  if (sim.paybackDay === null && netUsd > 0) {
    const ext = buildSeries(240);
    if (ext.paybackDay !== null) {
      horizon = 240;
      sim = ext;
    }
  }
  return {
    priceUsd: round2(priceUsd),
    goodsCny: round2(goodsCny),
    acosPct: round1(acosPct),
    leadDays,
    prodEnd,
    settleDays,
    horizon,
    paybackDay: sim.paybackDay,
    peakTroughCny: Math.abs(Math.min(...sim.pts.map((p) => p.cumCny))),
    monthlyNetCny,
    firstOrderCny,
    adTestCny,
    totalOutlayCny,
    points: sim.pts,
    unitEconomics: {
      price: round2(priceUsd),
      goods: round2(goodsUsd),
      duty: round2(dutyUsd),
      freight: round2(base.freightUsd),
      referral: round2(referralUsd),
      fulfillment: round2(base.fulfillmentUsd),
      returns: round2(returnsUsd),
      ad: round2(adUsd),
      net: round2(netUsd),
      grossMarginPct: round1(priceUsd > 0 ? (grossProfitUsd / priceUsd) * 100 : 0),
      revenue: Math.round(priceUsd * (base.listingMonthlySales || monthlyUnits)),
    },
  };
}

function renderJCurveSvg(sim, uid) {
  const W = 680;
  const H = 250;
  const padL = 62;
  const padR = 18;
  const padT = 20;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const vals = sim.points.map((p) => p.cumCny).concat([0]);
  const lo = Math.min(...vals) * 1.12;
  const hi = Math.max(Math.max(...vals) * 1.15, Math.abs(lo) * 0.45, 5000);
  const xOf = (d) => padL + (d / sim.horizon) * plotW;
  const yOf = (v) => padT + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const y0 = yOf(0);
  const coords = sim.points.map((p) => ({...p, px: xOf(p.day), py: yOf(p.cumCny)}));
  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.px.toFixed(1)} ${c.py.toFixed(1)}`).join(' ');
  const areaD = `${pathD} L ${coords[coords.length - 1].px.toFixed(1)} ${y0.toFixed(1)} L ${coords[0].px.toFixed(1)} ${y0.toFixed(1)} Z`;
  const bands = [
    {x1: 0, x2: sim.prodEnd, fill: '#f7f6f3', label: '生产'},
    {x1: sim.prodEnd, x2: sim.leadDays, fill: '#f1f0ea', label: '头程入仓'},
    {x1: sim.leadDays, x2: sim.paybackDay ?? sim.horizon, fill: '#f7f9fc', label: '爬坡回本'},
    ...(sim.paybackDay && sim.paybackDay < sim.horizon
      ? [{x1: sim.paybackDay, x2: sim.horizon, fill: '#f2f8f4', label: '纯利兑现'}]
      : []),
  ];
  const trough = coords.reduce((a, b) => (b.cumCny < a.cumCny ? b : a), coords[0]);
  const pbPt = sim.paybackDay != null ? coords.find((c) => c.day === sim.paybackDay && c.cumCny >= 0) || null : null;
  const yTicks = [lo, 0, hi]
    .map((v) => {
      const gy = yOf(v);
      const lbl = Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}万` : `${Math.round(v / 1000)}k`;
      return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="${v === 0 ? '#181816' : '#eceae3'}" stroke-dasharray="${v === 0 ? '4 3' : '2 3'}" stroke-opacity="${v === 0 ? '0.45' : '1'}"/><text x="${padL - 8}" y="${(gy + 3.5).toFixed(1)}" text-anchor="end" class="pf-ax">${v === 0 ? '¥0' : `¥${lbl}`}</text>`;
    })
    .join('');
  const xTicks = [0, 30, 60, 90, 120, 150, 180, ...(sim.horizon > 180 ? [210, 240] : [])]
    .map((d) => `<text x="${xOf(d).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="pf-ax">D${d}</text>`)
    .join('');
  const hitStrips = coords
    .map((c, i) => {
      const x1 = i === 0 ? padL : (coords[i - 1].px + c.px) / 2;
      const x2 = i === coords.length - 1 ? W - padR : (c.px + coords[i + 1].px) / 2;
      return `<rect x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(4, x2 - x1).toFixed(1)}" height="${plotH}" fill="transparent" class="pf-hit" data-pf-idx="${i}"/>`;
    })
    .join('');
  return {
    coords,
    defaultIdx: pbPt ? coords.indexOf(pbPt) : coords.indexOf(trough),
    svg: `<svg viewBox="0 0 ${W} ${H}" class="pf-svg" role="img" aria-label="累计净现金流回本曲线">
      <defs>
        <clipPath id="pf-b-${uid}"><rect x="${padL}" y="${y0.toFixed(1)}" width="${plotW}" height="${Math.max(1, padT + plotH - y0).toFixed(1)}"/></clipPath>
        <clipPath id="pf-a-${uid}"><rect x="${padL}" y="${padT}" width="${plotW}" height="${Math.max(1, y0 - padT).toFixed(1)}"/></clipPath>
        <linearGradient id="pf-gn-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2b55a3" stop-opacity="0.16"/><stop offset="100%" stop-color="#2b55a3" stop-opacity="0.03"/></linearGradient>
        <linearGradient id="pf-gp-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2e7a4e" stop-opacity="0.22"/><stop offset="100%" stop-color="#2e7a4e" stop-opacity="0.03"/></linearGradient>
      </defs>
      ${bands
        .map((b) => {
          const bx = xOf(b.x1);
          const bw = Math.max(0, xOf(b.x2) - bx);
          return `<rect x="${bx.toFixed(1)}" y="${padT}" width="${bw.toFixed(1)}" height="${plotH}" fill="${b.fill}"/>${bw > 44 ? `<text x="${(bx + bw / 2).toFixed(1)}" y="${padT + 13}" text-anchor="middle" class="pf-band-lbl">${b.label}</text>` : ''}`;
        })
        .join('')}
      ${yTicks}
      <path d="${areaD}" fill="url(#pf-gn-${uid})" clip-path="url(#pf-b-${uid})"/><path d="${areaD}" fill="url(#pf-gp-${uid})" clip-path="url(#pf-a-${uid})"/>
      <path d="${pathD}" fill="none" stroke="#2b55a3" stroke-width="2" stroke-linejoin="round" clip-path="url(#pf-b-${uid})"/>
      <path d="${pathD}" fill="none" stroke="#2e7a4e" stroke-width="2" stroke-linejoin="round" clip-path="url(#pf-a-${uid})"/>
      <circle cx="${trough.px.toFixed(1)}" cy="${trough.py.toFixed(1)}" r="3.5" fill="#ffffff" stroke="#2b55a3" stroke-width="1.8"/>
      ${pbPt ? `<circle cx="${pbPt.px.toFixed(1)}" cy="${pbPt.py.toFixed(1)}" r="4.5" fill="#2e7a4e" stroke="#ffffff" stroke-width="2"/>` : ''}
      <line class="pf-crosshair" x1="${trough.px.toFixed(1)}" y1="${padT}" x2="${trough.px.toFixed(1)}" y2="${padT + plotH}" stroke="#181816" stroke-width="1" stroke-dasharray="2 2"/>
      <circle class="pf-active-dot" cx="${trough.px.toFixed(1)}" cy="${trough.py.toFixed(1)}" r="4" fill="#181816" stroke="#ffffff" stroke-width="1.5"/>
      ${xTicks}${hitStrips}
    </svg>`,
  };
}

let seqUid = 0;

export function renderPaybackForecaster(host, cashflowModel, {esc, onSimulate = null, compact = false} = {}) {
  if (!host) return;
  const safeEsc = esc || defaultEsc;
  const base = normalizeModel(cashflowModel);
  const uid = ++seqUid;
  const st = {
    assumptionMode: false,
    priceUsd: base.priceUsd,
    goodsCny: base.unitGoodsCny,
    acosPct: base.defaultAcosPct,
    leadDays: base.defaultLeadDays,
    logisticsKey: 'fast_sea',
    velocityMultiplier: 1.0,
    settlementMode: 'typical',
  };

  function renderNullGuard() {
    host.innerHTML = `<div class="pf-null-card wb-col">
      <div class="wb-between"><span class="badge badge-warn">缺广告费实测 · 待核</span><span class="mono pw-dim">汇率 1 USD = ${base.fxRate.toFixed(2)} CNY</span></div>
      <h4>缺广告费实测，回本周期待核</h4>
      <p class="pw-txt">该商品暂无实测广告单费，严格遵守数字纪律不补 0 冒充低广告费，亦不绘制回本曲线。下方为已实测参数，可手动切入假设推演试算：</p>
      <div class="pf-null-kpis wb-card">
        <div><span>目标售价</span><strong class="mono">${safeEsc(fmtUsd(base.priceUsd, base.currencySymbol))}</strong></div>
        <div><span>整包拿货参考</span><strong class="mono">¥${base.unitGoodsCny.toFixed(2)}</strong></div>
        <div><span>首单到岸货款</span><strong class="mono">${safeEsc(fmtCny(base.firstOrderCny))}</strong></div>
        <div><span>盈亏平衡 ACOS</span><strong class="mono">${base.breakEvenAcosPct != null ? `${base.breakEvenAcosPct.toFixed(1)}%` : '待核'}</strong></div>
      </div>
      <div><button type="button" class="btn btn-sm btn-ink" data-pf-enter="1">切入假设推演（试填广告 ACOS）</button></div>
    </div>`;
    host.querySelector('[data-pf-enter]')?.addEventListener('click', () => {
      st.assumptionMode = true;
      mountActiveShell();
    });
  }

  function syncActiveView() {
    const sim = simulateCashflow(base, st);
    const pbCls =
      sim.paybackDay == null || sim.paybackDay > 180 ? 'is-bad' : sim.paybackDay > 120 ? 'is-warn' : 'is-ok';
    const pbText = sim.paybackDay != null ? `第 ${sim.paybackDay} 天` : '超过 240 天 / 无法回本';
    const isMod =
      !base.hasMeasuredNet ||
      Math.abs(st.priceUsd - base.priceUsd) > 0.01 ||
      Math.abs(st.goodsCny - base.unitGoodsCny) > 0.05 ||
      (base.measuredAcosPct != null && Math.abs(st.acosPct - base.measuredAcosPct) > 0.1) ||
      st.velocityMultiplier !== 1.0;

    const badgesEl = host.querySelector('[data-pf-badges]');
    if (badgesEl) {
      badgesEl.innerHTML = `${!base.hasMeasuredNet || isMod ? '<span class="pf-badge-assume">含手动假设</span>' : '<span class="badge badge-ok">已载入实测基准</span>'}<span class="v-chip">结算：DD+7 + 14 天双周（${sim.settleDays} 天）</span><span class="v-chip">仅供参考 · 不承诺盈利</span>`;
    }
    const mlEl = host.querySelector('[data-pf-madlibs]');
    if (mlEl) {
      mlEl.innerHTML = `按当前假设推演：售价 <button type="button" class="pf-token mono" data-pf-focus="price">${safeEsc(fmtUsd(sim.priceUsd, base.currencySymbol))}</button> · 整包拿货 <button type="button" class="pf-token mono" data-pf-focus="goods">¥${sim.goodsCny.toFixed(2)}</button> · 广告 ACOS <button type="button" class="pf-token mono" data-pf-focus="acos">${sim.acosPct.toFixed(1)}%</button> · 备货与头程 <button type="button" class="pf-token mono" data-pf-focus="lead">${sim.leadDays} 天</button>，预计 <strong class="pf-payback-num ${pbCls} mono">${safeEsc(pbText)}</strong> 盈亏平衡回本，资金峰值占用 <strong class="mono">${safeEsc(fmtCny(sim.peakTroughCny))}</strong>，回本后月净现金流 <strong class="mono ${sim.monthlyNetCny >= 0 ? 'is-ok' : 'is-bad'}">${safeEsc(fmtCny(sim.monthlyNetCny, true))}</strong><span class="pf-fx-note">（汇率 1 USD = ${base.fxRate.toFixed(2)} CNY，仅供参考，不承诺盈利）。</span>`;
      mlEl.querySelectorAll('[data-pf-focus]').forEach((tok) =>
        tok.addEventListener('click', () => {
          const box = host.querySelector(`[data-pf-box="${tok.dataset.pfFocus}"]`);
          const inp = box?.querySelector('input');
          if (box && inp) {
            box.classList.add('is-flash');
            inp.focus();
            window.setTimeout(() => box.classList.remove('is-flash'), 700);
          }
        }),
      );
    }

    const tlEl = host.querySelector('[data-pf-timeline]');
    if (tlEl) {
      const nodes = [
        {label: '打样生产', tag: 'D0', pct: 2},
        {label: '头程运输', tag: `D${sim.prodEnd}`, pct: Math.min(28, (sim.prodEnd / sim.horizon) * 100)},
        {
          label: 'FBA 入库起量',
          tag: `D${sim.leadDays}`,
          pct: Math.max(24, Math.min(54, (sim.leadDays / sim.horizon) * 100)),
        },
        {
          label: '盈亏平衡回本',
          tag: sim.paybackDay != null ? `D${sim.paybackDay} ★` : '未回本',
          pct: sim.paybackDay != null ? Math.max(58, Math.min(86, (sim.paybackDay / sim.horizon) * 100)) : 80,
          isPb: true,
        },
        {label: '纯利兑现', tag: `D${sim.horizon}`, pct: 98},
      ];
      tlEl.innerHTML = `<div class="pf-tl-rail"></div>${nodes.map((n) => `<div class="pf-tl-node ${n.isPb ? `is-payback ${pbCls}` : ''}" style="left:${n.pct.toFixed(1)}%"><span class="pf-tl-dot"></span><strong class="mono">${safeEsc(n.tag)}</strong><span>${safeEsc(n.label)}</span></div>`).join('')}`;
    }

    const chartBox = host.querySelector('[data-pf-chart]');
    if (chartBox) {
      const chart = renderJCurveSvg(sim, uid);
      chartBox.innerHTML = `${chart.svg}<div class="ramp-tip-card pf-tip" data-pf-tip="1"></div>`;
      const tipEl = chartBox.querySelector('[data-pf-tip]');
      const crossEl = chartBox.querySelector('.pf-crosshair');
      const dotEl = chartBox.querySelector('.pf-active-dot');
      const svgEl = chartBox.querySelector('.pf-svg');
      const showTip = (idx) => {
        const pt = chart.coords[idx] || chart.coords[chart.defaultIdx];
        if (!pt || !tipEl || !crossEl || !dotEl) return;
        crossEl.setAttribute('x1', pt.px.toFixed(1));
        crossEl.setAttribute('x2', pt.px.toFixed(1));
        dotEl.setAttribute('cx', pt.px.toFixed(1));
        dotEl.setAttribute('cy', pt.py.toFixed(1));
        const gap =
          pt.cumCny >= 0 ? `已回本超额 ${fmtCny(pt.cumCny, true)}` : `距回本差 ${fmtCny(Math.abs(pt.cumCny))}`;
        tipEl.innerHTML = `<div class="rt-head"><strong class="mono">第 ${pt.day} 天</strong><span>${safeEsc(pt.stage)}</span></div><div class="rt-row"><span>累计净现金流</span><strong class="mono ${pt.cumCny >= 0 ? 'is-ok' : ''}">${safeEsc(fmtCny(pt.cumCny, true))}</strong></div><div class="rt-row"><span>回本进度</span><span class="mono">${safeEsc(gap)}</span></div>`;
        const pctX = (pt.px / 680) * 100;
        tipEl.style.left = pctX > 62 ? 'auto' : `${Math.max(4, pctX + 2).toFixed(1)}%`;
        tipEl.style.right = pctX > 62 ? `${Math.max(4, 100 - pctX + 2).toFixed(1)}%` : 'auto';
        tipEl.style.top = '10px';
      };
      showTip(chart.defaultIdx);
      svgEl?.querySelectorAll('[data-pf-idx]').forEach((r) => {
        r.addEventListener('mouseenter', () => showTip(Number(r.dataset.pfIdx)));
        r.addEventListener('click', () => showTip(Number(r.dataset.pfIdx)));
      });
      svgEl?.addEventListener('mouseleave', () => showTip(chart.defaultIdx));
    }

    host
      .querySelectorAll('[data-pf-log]')
      .forEach((b) => b.classList.toggle('active', b.dataset.pfLog === st.logisticsKey));
    host
      .querySelectorAll('[data-pf-vel]')
      .forEach((b) => b.classList.toggle('active', Number(b.dataset.pfVel) === st.velocityMultiplier));
    host
      .querySelectorAll('[data-pf-settle]')
      .forEach((b) => b.classList.toggle('active', b.dataset.pfSettle === st.settlementMode));
    const vals = {
      priceUsd: fmtUsd(st.priceUsd, base.currencySymbol),
      goodsCny: `¥${st.goodsCny.toFixed(2)}`,
      acosPct: `${st.acosPct.toFixed(1)}%`,
      leadDays: `${st.leadDays} 天`,
    };
    for (const [k, txt] of Object.entries(vals)) {
      const lbl = host.querySelector(`[data-pf-val="${k}"]`);
      if (lbl) lbl.textContent = txt;
      const inp = host.querySelector(`[data-pf-sl="${k}"]`);
      if (inp && Number(inp.value) !== st[k]) inp.value = String(st[k]);
    }
    return sim;
  }

  function mountActiveShell() {
    const pMin = Math.max(2, Math.floor(base.priceUsd * 0.55));
    const pMax = Math.max(pMin + 10, Math.ceil(base.priceUsd * 1.65));
    const gMin = Math.max(0.5, round1(base.unitGoodsCny * 0.4));
    const gMax = Math.max(gMin + 5, Math.ceil(base.unitGoodsCny * 2.2));
    host.innerHTML = `<div class="pf-shell wb-col ${compact ? 'is-compact' : ''}">
      <div class="wb-row" data-pf-badges="1"></div>
      <p class="pf-madlibs" data-pf-madlibs="1"></p>
      <div class="pf-preset-bar wb-row">
        <div class="wb-row"><span class="wb-dim">物流预设</span>${LOGISTICS_PRESETS.map((l) => `<button type="button" class="wb-pill" data-pf-log="${l.key}" data-pf-days="${l.transitDays}">${l.label} ${l.transitDays}天</button>`).join('')}</div>
        <div class="wb-row"><span class="wb-dim">动销情景</span>${SCENARIOS.map((s) => `<button type="button" class="wb-pill" data-pf-vel="${s.multiplier}">${s.label} ${s.multiplier.toFixed(1)}×</button>`).join('')}</div>
        <div class="wb-row"><span class="wb-dim">结算节奏</span><button type="button" class="wb-pill" data-pf-settle="typical">典型 ${base.settlementDays} 天</button><button type="button" class="wb-pill" data-pf-settle="conservative">保守 ${base.settlementConservativeDays} 天</button><button type="button" class="btn btn-sm btn-link-quiet" data-pf-reset="1">重置实测</button></div>
      </div>
      <div class="pf-timeline" data-pf-timeline="1" aria-label="回款关键里程碑"></div>
      <div class="wb-card pf-chart-wrap" data-pf-chart="1"></div>
      <div class="wb-grid-2">
        <label class="wb-card pf-slider-box wb-col" data-pf-box="price"><div class="wb-between pf-sl-head"><span>目标售价 (${safeEsc(base.currencySymbol)}) <em class="v-chip">实测基准</em></span><strong class="mono" data-pf-val="priceUsd"></strong></div><input type="range" data-pf-sl="priceUsd" min="${pMin}" max="${pMax}" step="0.5" value="${st.priceUsd}" /></label>
        <label class="wb-card pf-slider-box wb-col" data-pf-box="goods"><div class="wb-between pf-sl-head"><span>整包采购价 (¥) <em class="v-chip">实测基准</em></span><strong class="mono" data-pf-val="goodsCny"></strong></div><input type="range" data-pf-sl="goodsCny" min="${gMin}" max="${gMax}" step="${gMax > 40 ? 1 : 0.2}" value="${st.goodsCny}" />${base.isMultiPackHint && base.quoteCny != null ? `<small class="wb-dim">含多件整包折算，1688 单件参考 ¥${base.quoteCny}</small>` : ''}</label>
        <label class="wb-card pf-slider-box wb-col" data-pf-box="acos"><div class="wb-between pf-sl-head"><span>广告 ACOS (%) <em class="${base.hasMeasuredNet ? 'v-chip' : 'pf-badge-assume'}">${base.hasMeasuredNet ? '实测基准' : '可调假设'}</em></span><strong class="mono" data-pf-val="acosPct"></strong></div><input type="range" data-pf-sl="acosPct" min="0" max="60" step="0.5" value="${st.acosPct}" /></label>
        <label class="wb-card pf-slider-box wb-col" data-pf-box="lead"><div class="wb-between pf-sl-head"><span>备货+头程总天数 <em class="pf-badge-assume">可调假设</em></span><strong class="mono" data-pf-val="leadDays"></strong></div><input type="range" data-pf-sl="leadDays" min="18" max="90" step="1" value="${st.leadDays}" /></label>
      </div>
    </div>`;

    host.querySelectorAll('[data-pf-sl]').forEach((inp) =>
      inp.addEventListener('input', () => {
        const key = inp.dataset.pfSl;
        st[key] = Number(inp.value);
        if (key === 'leadDays') st.logisticsKey = '';
        onSimulate?.(syncActiveView());
      }),
    );
    host.querySelectorAll('[data-pf-log]').forEach((b) =>
      b.addEventListener('click', () => {
        st.logisticsKey = b.dataset.pfLog;
        st.leadDays = base.prodDays + Number(b.dataset.pfDays) + base.inboundDays;
        onSimulate?.(syncActiveView());
      }),
    );
    host.querySelectorAll('[data-pf-vel]').forEach((b) =>
      b.addEventListener('click', () => {
        st.velocityMultiplier = Number(b.dataset.pfVel) || 1.0;
        onSimulate?.(syncActiveView());
      }),
    );
    host.querySelectorAll('[data-pf-settle]').forEach((b) =>
      b.addEventListener('click', () => {
        st.settlementMode = b.dataset.pfSettle;
        onSimulate?.(syncActiveView());
      }),
    );
    host.querySelector('[data-pf-reset]')?.addEventListener('click', () => {
      Object.assign(st, {
        priceUsd: base.priceUsd,
        goodsCny: base.unitGoodsCny,
        acosPct: base.defaultAcosPct,
        leadDays: base.defaultLeadDays,
        logisticsKey: 'fast_sea',
        velocityMultiplier: 1.0,
        settlementMode: 'typical',
      });
      if (!base.hasMeasuredNet) {
        st.assumptionMode = false;
        renderNullGuard();
      } else {
        onSimulate?.(syncActiveView(), {reset: true});
      }
    });
    syncActiveView();
  }

  if (!base.hasMeasuredNet && !st.assumptionMode) renderNullGuard();
  else mountActiveShell();
}
