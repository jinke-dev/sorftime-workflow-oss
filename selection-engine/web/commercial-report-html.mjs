// @ts-check
// web/commercial-report-html.mjs — 离线自包含商业选品评估报告（Bloomberg/Stripe/Evidence.dev 纸质精排风，零外部依赖）

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[ch],
  );

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const fmtMoney = (v, u = '$') => {
  const n = num(v);
  if (n === null) return '—';
  return `${u}${Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)}`;
};
const fmtInt = (v) => (num(v) === null ? '—' : Math.round(Number(v)).toLocaleString('en-US'));
const fmtPct = (v, d = 1) => (num(v) === null ? '—' : `${Number(v).toFixed(d)}%`);
const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : null);

const SEG_COLORS = [
  ['goods', '头货采购', '#204282'],
  ['duty', '预估关税', '#2b55a3'],
  ['freight', '头程运费', '#4d74bd'],
  ['referral', '平台佣金', '#7a95c7'],
  ['fulfillment', 'FBA 履约', '#96a3b6'],
  ['returns', '退货预提', '#b45309'],
  ['ad', '广告获客', '#c2410c'],
  ['net', '扣广净利', '#2e7a4e'],
];

function buildDonutSvg(card) {
  const cb = card.costBreakdown || {};
  const segs = SEG_COLORS.map(([k, label, color]) => ({k, label, color, val: num(cb[k]) ?? 0})).filter(
    (s) => s.val > 0,
  );
  if (!segs.length) return '';
  const total = segs.reduce((a, b) => a + b.val, 0) || 1;
  const r = 56;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = segs.map((s) => {
    const len = (s.val / total) * c;
    const node = `<circle cx="72" cy="72" r="${r}" fill="none" stroke="${s.color}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 72 72)"></circle>`;
    offset += len;
    return node;
  });
  const sym = card.currencySymbol || '$';
  const net = num(cb.net);
  return `
  <div class="donut-wrap">
    <svg viewBox="0 0 144 144" width="144" height="144" role="img" aria-label="单件成本与净利占比">
      <circle cx="72" cy="72" r="${r}" fill="none" stroke="var(--track)" stroke-width="16"></circle>
      ${arcs.join('')}
      <text x="72" y="68" text-anchor="middle" class="d-k">单件净利</text>
      <text x="72" y="88" text-anchor="middle" class="d-v">${esc(net === null ? '—' : fmtMoney(net, sym))}</text>
    </svg>
    <div class="donut-legend">
      ${segs
        .map(
          (s) => `<div class="dl-row">
            <span><i style="background:${s.color}"></i>${esc(s.label)}</span>
            <span class="mono">${esc(fmtMoney(s.val, sym))} <em>${((s.val / total) * 100).toFixed(1)}%</em></span>
          </div>`,
        )
        .join('')}
    </div>
  </div>`;
}

function buildTrendSvg(series = []) {
  const pts = (Array.isArray(series) ? series : [])
    .map((p) => ({period: String(p?.period ?? ''), value: num(p?.value)}))
    .filter((p) => p.period && p.value !== null);
  if (pts.length < 2) return '<div class="empty-box">暂无该类目历史月度趋势数据</div>';
  const W = 580;
  const H = 196;
  const padL = 52;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const vals = pts.map((p) => /** @type {number} */ (p.value));
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const lo = Math.max(0, minV * 0.88);
  const hi = maxV * 1.08 || 1;
  const x = (i) => padL + (i / (pts.length - 1)) * plotW;
  const y = (v) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;
  const coords = pts.map((p, i) => ({px: x(i), py: y(/** @type {number} */ (p.value)), ...p}));
  const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.px.toFixed(1)} ${c.py.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].px.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].px.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const peak = coords.reduce((a, b) => (Number(b.value) > Number(a.value) ? b : a));
  const gridTicks = [0, 0.33, 0.66, 1].map((t) => {
    const gv = lo + (hi - lo) * t;
    const gy = padT + plotH - t * plotH;
    const lbl =
      gv >= 10000 ? `${(gv / 10000).toFixed(1)}w` : gv >= 1000 ? `${(gv / 1000).toFixed(1)}k` : String(Math.round(gv));
    return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="var(--grid)" stroke-dasharray="3 3"/><text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="ax">${lbl}</text>`;
  });
  const xIdx = [0, Math.floor(pts.length / 3), Math.floor((pts.length * 2) / 3), pts.length - 1];
  const xTicks = [...new Set(xIdx)].map((i) => {
    const p = pts[i].period;
    const lbl = p.length === 6 ? `${p.slice(2, 4)}/${p.slice(4)}` : p;
    return `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="ax">${esc(lbl)}</text>`;
  });
  return `
  <svg viewBox="0 0 ${W} ${H}" class="trend-svg" role="img" aria-label="细分市场月度销量趋势">
    <defs><linearGradient id="tr-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b66b3" stop-opacity="0.14"/><stop offset="100%" stop-color="#3b66b3" stop-opacity="0"/></linearGradient></defs>
    ${gridTicks.join('')}
    <path d="${areaD}" fill="url(#tr-fill)"/>
    <path d="${lineD}" fill="none" stroke="#2b3340" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${peak.px.toFixed(1)}" cy="${peak.py.toFixed(1)}" r="3.5" fill="var(--paper)" stroke="#2b55a3" stroke-width="1.8"/>
    <text x="${Math.min(W - 42, Math.max(padL + 24, peak.px)).toFixed(1)}" y="${Math.max(12, peak.py - 8).toFixed(1)}" text-anchor="middle" class="ax-pk">峰值 ${esc(fmtInt(peak.value))}</text>
    ${xTicks.join('')}
  </svg>`;
}

function renderCardHtml(card, idx) {
  const sym = card.currencySymbol || '$';
  const cb = card.costBreakdown || {};
  const mm = card.marketMetrics || {};
  const cap = card.capitalPlan || {};
  const ad = card.adSummary || {};
  const q = card.quote || {};
  const kws = Array.isArray(card.adKeywords) ? card.adKeywords : [];
  const mk = card.mainKeyword || null;
  const ip = card.ipSummary || {};
  const price = num(card.price) || 0;
  const pctOf = (v) => (num(v) === null || !price ? '—' : `${((Number(v) / price) * 100).toFixed(1)}%`);
  const qUrl = safeUrl(q.url || card.supplierUrl);
  const pr = q.priceRangeCny || null;

  const gaugeRow = (label, valStr, pct, tone = '#3b66b3') => `
    <div class="bm-row">
      <div class="bm-head"><span>${esc(label)}</span><strong class="mono">${esc(valStr)}</strong></div>
      <div class="bm-track"><span style="width:${Math.max(2, Math.min(100, Number(pct) || 0)).toFixed(1)}%;background:${tone}"></span></div>
    </div>`;

  const ledgerRows = [
    ['销售单价', fmtMoney(card.price, sym), '100.0%'],
    ['头货采购', fmtMoney(cb.goods, sym), pctOf(cb.goods)],
    ['预估关税', fmtMoney(cb.duty, sym), pctOf(cb.duty)],
    ['头程运费', fmtMoney(cb.freight, sym), pctOf(cb.freight)],
    ['平台佣金', fmtMoney(cb.referral, sym), pctOf(cb.referral)],
    ['FBA 履约', fmtMoney(cb.fulfillment, sym), pctOf(cb.fulfillment)],
    ['退货预提', fmtMoney(cb.returns, sym), pctOf(cb.returns)],
    ['广告获客 / 单', fmtMoney(cb.ad, sym), pctOf(cb.ad)],
  ];

  const prPos =
    pr && num(pr.max) > num(pr.min)
      ? Math.max(4, Math.min(96, ((Number(pr.mid) - Number(pr.min)) / (Number(pr.max) - Number(pr.min))) * 100))
      : 50;

  return `
  <article class="sheet" id="pick-${idx + 1}">
    <section class="cover">
      <div class="cover-main">
        <div class="crumb">${esc(card.site || 'US')} · ${esc(card.market || '细分市场')} · ${esc(card.asin)}</div>
        <h2>${esc(card.title)}</h2>
        <div class="meta-line">
          <span class="tag tag-${card.grade === 'A' ? 'ok' : card.grade === 'B' ? 'info' : 'warn'}">${esc(card.grade ? `${card.grade} 级` : card.gradeLabel || '候选')}</span>
          ${card.brand ? `<span>品牌：${esc(card.brand)}</span>` : ''}
          ${card.star != null ? `<span>评分：${esc(card.star)} (${esc(fmtInt(card.reviews))} 评)</span>` : ''}
          ${card.ageMonths != null ? `<span>上架：${esc(card.ageMonths)} 个月</span>` : ''}
        </div>
        ${card.executiveSummary ? `<p class="verdict">${esc(card.executiveSummary)}</p>` : ''}
      </div>
      <div class="kpi-4">
        <div class="k-cell"><span>目标售价</span><strong class="mono">${esc(fmtMoney(card.price, sym))}</strong><em>月销 ${esc(fmtInt(card.sales))} 件</em></div>
        <div class="k-cell"><span>预估月销额</span><strong class="mono">${esc(fmtMoney(card.revenue, sym))}</strong><em>按当前价×月销</em></div>
        <div class="k-cell"><span>参考毛利率</span><strong class="mono accent">${esc(fmtPct(card.grossMarginPct))}</strong><em>盈亏平衡 ACOS ${esc(fmtPct(ad.breakEvenAcosPct))}</em></div>
        <div class="k-cell"><span>扣广单件净利</span><strong class="mono ok">${esc(fmtMoney(cb.net, sym))}</strong><em>每单广告 ${esc(fmtMoney(cb.ad, sym))}</em></div>
      </div>
    </section>

    <section class="sec">
      <div class="sec-hd"><span class="sec-no">01</span><h3>利润模型与首单资金测算</h3></div>
      <div class="grid-2">
        <div class="panel">${buildDonutSvg(card)}</div>
        <div class="panel">
          <table class="tbl">
            <thead><tr><th>核算科目</th><th class="r">单件金额</th><th class="r">占售价</th></tr></thead>
            <tbody>
              ${ledgerRows.map(([k, v, p]) => `<tr><td>${esc(k)}</td><td class="r mono">${esc(v)}</td><td class="r mono muted">${esc(p)}</td></tr>`).join('')}
              <tr class="tr-sum"><td>扣广单件净利</td><td class="r mono">${esc(fmtMoney(cb.net, sym))}</td><td class="r mono">${esc(pctOf(cb.net))}</td></tr>
            </tbody>
          </table>
          ${
            cap.cashRequiredCny != null || cap.firstOrderCny != null
              ? `<div class="cap-strip">
                  <div><span>首单到岸货款</span><strong class="mono">¥${esc(fmtInt(cap.firstOrderCny))}</strong></div>
                  <div><span>测款广告预算</span><strong class="mono">¥${esc(fmtInt(cap.adTestBudgetCny))}</strong></div>
                  <div><span>总启动现金</span><strong class="mono">¥${esc(fmtInt(cap.cashRequiredCny))}</strong></div>
                  <div><span>盈亏余量</span><strong class="mono ok">¥${esc(fmtInt(cap.headroomCny))}</strong></div>
                </div>`
              : ''
          }
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="sec-hd"><span class="sec-no">02</span><h3>细分市场趋势与竞争格局</h3></div>
      <div class="grid-2">
        <div class="panel">
          <div class="p-hd">
            <strong>${esc(mm.name || card.market || '细分市场')} · 近 24 月销量趋势</strong>
            <span class="mini-tags">
              ${mm.yoy != null ? `<em class="tag ${Number(mm.yoy) >= 0 ? 'tag-ok' : 'tag-warn'}">同比 ${Number(mm.yoy) >= 0 ? '+' : ''}${esc(Number(mm.yoy).toFixed(1))}%</em>` : ''}
              ${mm.seasonal?.ratio != null ? `<em class="tag">峰谷比 ${esc(mm.seasonal.ratio)}x</em>` : ''}
            </span>
          </div>
          ${buildTrendSvg(mm.trendSeries)}
        </div>
        <div class="panel">
          <div class="bm-list">
            ${gaugeRow('细分市场月销额', mm.monthlyAmount != null ? `${sym}${Math.round(Number(mm.monthlyAmount)).toLocaleString('en-US')}` : '—', mm.monthlyAmount ? 85 : 0)}
            ${gaugeRow('前三品牌集中度', fmtPct(mm.top3BrandShare), mm.top3BrandShare, '#204282')}
            ${gaugeRow('前三卖家集中度', fmtPct(mm.top3SellerShare), mm.top3SellerShare, '#4d74bd')}
            ${gaugeRow('新卖家进入空间', fmtPct(mm.headroomPct), mm.headroomPct, '#2e7a4e')}
            ${gaugeRow('类目平均退货率', fmtPct(mm.returnRate), Number(mm.returnRate) * 4, Number(mm.returnRate) > 8 ? '#c2410c' : '#7a7870')}
            ${gaugeRow('近 3 月新品占比', fmtPct(mm.newProduct3mShare), Number(mm.newProduct3mShare) * 5, '#2e7a4e')}
          </div>
          ${mm.marketRisks?.length ? `<div class="note-warn">${esc(mm.marketRisks[0])}</div>` : ''}
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="sec-hd"><span class="sec-no">03</span><h3>流量词结构与广告成本</h3></div>
      <div class="panel">
        ${
          mk?.keyword
            ? `<div class="mk-bar">主力词：<strong>${esc(mk.keyword)}</strong> · 前 3 点击份额 <span class="mono">${esc(fmtPct(mk.top3ClickSharePct))}</span> · 前 3 转化份额 <span class="mono">${esc(fmtPct(mk.top3ConversionSharePct))}</span></div>`
            : ''
        }
        ${
          kws.length
            ? `<div class="tbl-wrap"><table class="tbl">
                <thead><tr><th>核心关键词</th><th class="r">月搜索量</th><th>自然 / 广告位占比</th><th class="r">CPC</th><th class="r">CVR</th><th class="r">广告单费</th><th class="r">ACOS</th></tr></thead>
                <tbody>
                  ${kws
                    .map((w) => {
                      const org = Math.max(0, Math.min(100, Number(w.organicRatioPct) || 0));
                      const adv = Math.max(0, Math.min(100, Number(w.adRatioPct) || 0));
                      return `<tr>
                        <td><strong>${esc(w.keyword)}</strong></td>
                        <td class="r mono">${esc(fmtInt(w.monthlySearchVolume))}</td>
                        <td><div class="ratio-bar"><span class="r-org" style="width:${org}%"></span><span class="r-adv" style="width:${adv}%"></span></div><div class="ratio-lbl mono">自然 ${org}% / 广告 ${adv}%</div></td>
                        <td class="r mono">${w.cpc == null ? '—' : `$${Number(w.cpc).toFixed(2)}`}</td>
                        <td class="r mono">${w.cvrPct == null ? '—' : `${Number(w.cvrPct).toFixed(1)}%`}</td>
                        <td class="r mono">${w.costPerOrder == null ? '—' : `$${Number(w.costPerOrder).toFixed(2)}`}</td>
                        <td class="r mono">${w.acosDerived == null ? '—' : `${Number(w.acosDerived).toFixed(1)}%`}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table></div>`
            : '<div class="empty-box">暂无该商品核心流量词广告明细</div>'
        }
      </div>
    </section>

    <section class="sec">
      <div class="sec-hd"><span class="sec-no">04</span><h3>1688 货源对比与知识产权评估</h3></div>
      <div class="grid-2">
        <div class="panel">
          <div class="p-hd"><strong>1688 参考报价${q.grade ? ` · ${esc(q.grade)} 级` : ''}</strong>${qUrl ? `<a class="lnk" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer">查看原链接 ↗</a>` : ''}</div>
          <div class="q-price mono">${q.cny == null ? '待核' : `¥${esc(q.cny)}`} <span>${q.moq != null ? `起订 ${esc(q.moq)} 件` : ''}${q.store ? ` · ${esc(q.store)}` : ''}</span></div>
          ${
            pr
              ? `<div class="range-wrap">
                  <div class="range-track"><span class="range-dot" style="left:${prPos.toFixed(1)}%"></span></div>
                  <div class="range-lbl mono"><span>最低 ¥${esc(pr.min)}</span><strong>中位 ¥${esc(pr.mid)} (${esc(pr.samples)} 样本)</strong><span>最高 ¥${esc(pr.max)}</span></div>
                </div>`
              : ''
          }
          ${q.caveats?.length ? `<p class="muted-sm">${esc(q.caveats[0])}</p>` : ''}
        </div>
        <div class="panel">
          <table class="tbl">
            <thead><tr><th>评估维度</th><th>当前结论</th></tr></thead>
            <tbody>
              <tr><td>关键词专利初筛</td><td>${esc(ip.keywordSummary || '已检索并核查法律状态')}</td></tr>
              <tr><td>外观图搜视觉复核</td><td>${esc(ip.designSummary || '待核 / 见附录')}</td></tr>
              <tr><td>税则与合规说明</td><td>${esc(ip.dutySummary || '以报关行正式归类为准')}</td></tr>
            </tbody>
          </table>
          <p class="muted-sm">知识产权结论仅作采购前初筛参考，不保证没有漏检，不构成正式法律意见。</p>
        </div>
      </div>
    </section>
  </article>`;
}

const STYLE = `
  :root, html[data-theme="light"] {
    color-scheme: light;
    --bg: #faf9f6; --paper: #ffffff; --sub: #f5f4f0; --line: #eae9e4; --grid: #f1f0eb; --track: #efeee9;
    --ink: #20201e; --muted: #6b6a64; --dim: #96948d; --brand: #2b55a3; --ok: #2e7a4e; --ok-bg: #eef7f1;
    --info-bg: #eff3fa; --info-tx: #204282; --warn-bg: #fef6e7; --warn-tx: #b45309;
  }
  html[data-theme="dark"] {
    color-scheme: dark;
    --bg: #090d12; --paper: #0e141c; --sub: #131b26; --line: rgba(255,255,255,0.09); --grid: rgba(255,255,255,0.07); --track: rgba(255,255,255,0.07);
    --ink: #f1f5f9; --muted: #94a3b8; --dim: #64748b; --brand: #53bbdb; --ok: #9fd179; --ok-bg: rgba(142,187,105,0.16);
    --info-bg: rgba(83,187,219,0.14); --info-tx: #a0dcea; --warn-bg: rgba(245,183,73,0.14); --warn-tx: #f6c96c;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 13.5px/1.55 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Source Han Sans SC', 'Noto Sans SC', 'Alibaba PuHuiTi', 'Microsoft YaHei UI', sans-serif; -webkit-font-smoothing: antialiased; }
  .mono { font-family: 'JetBrains Mono', 'SFMono-Regular', ui-monospace, 'Cascadia Mono', Consolas, monospace; font-variant-numeric: tabular-nums; }
  .page { max-width: 1120px; margin: 0 auto; padding: 24px 20px 64px; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 16px; border-bottom: 1px solid var(--line); margin-bottom: 24px; flex-wrap: wrap; }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 14px; }
  .brand svg { width: 18px; height: 18px; color: var(--brand); }
  .brand span.sub { color: var(--dim); font-weight: 400; font-size: 12px; }
  .tb-btn { border: 1px solid var(--line); background: var(--paper); color: var(--ink); border-radius: 7px; padding: 6px 12px; font: inherit; font-size: 12px; cursor: pointer; }
  .tb-btn:hover { border-color: var(--brand); }
  .sheet { background: var(--paper); border: 1px solid var(--line); border-radius: 12px; padding: 28px 32px; margin-bottom: 24px; }
  .cover { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(280px, 1fr); gap: 24px; padding-bottom: 24px; border-bottom: 1px solid var(--line); }
  .crumb { font-size: 11.5px; color: var(--dim); letter-spacing: 0.02em; margin-bottom: 8px; }
  .cover h2 { margin: 0 0 10px; font-size: 20px; line-height: 1.35; font-weight: 600; }
  .meta-line { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: 12px; color: var(--muted); }
  .verdict { margin: 14px 0 0; padding: 10px 14px; border-left: 3px solid var(--brand); background: var(--sub); color: var(--ink); font-size: 13px; border-radius: 0 6px 6px 0; }
  .kpi-4 { display: grid; grid-template-columns: repeat(2, 1fr); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; align-self: start; }
  .k-cell { padding: 14px 16px; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .k-cell:nth-child(2n) { border-right: none; }
  .k-cell:nth-child(n+3) { border-bottom: none; }
  .k-cell span { display: block; font-size: 11px; color: var(--dim); }
  .k-cell strong { display: block; font-size: 22px; font-weight: 600; margin: 4px 0 2px; }
  .k-cell strong.accent { color: var(--brand); }
  .k-cell strong.ok { color: var(--ok); }
  .k-cell em { font-style: normal; font-size: 11px; color: var(--muted); }
  .sec { margin-top: 26px; }
  .sec-hd { display: flex; align-items: baseline; gap: 10px; margin-bottom: 12px; }
  .sec-no { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 12px; color: var(--brand); font-weight: 600; }
  .sec-hd h3 { margin: 0; font-size: 15px; font-weight: 600; }
  .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .panel { border: 1px solid var(--line); border-radius: 8px; padding: 16px 18px; background: var(--paper); min-width: 0; }
  .panel:has(> .donut-wrap) { display: flex; flex-direction: column; justify-content: center; }
  .p-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; font-size: 13px; flex-wrap: wrap; }
  .donut-wrap { display: grid; grid-template-columns: 144px minmax(0, 1fr); gap: 18px; align-items: center; }
  .d-k { font-size: 10px; fill: var(--dim); }
  .d-v { font-size: 15px; font-weight: 600; fill: var(--ink); }
  .donut-legend { display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
  .dl-row { display: flex; justify-content: space-between; gap: 8px; }
  .dl-row i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }
  .dl-row em { font-style: normal; color: var(--dim); margin-left: 4px; }
  .tbl-wrap { overflow-x: auto; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .tbl th, .tbl td { padding: 8px 8px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
  .tbl th { font-size: 11px; color: var(--dim); font-weight: 600; white-space: nowrap; }
  .tbl td.r, .tbl th.r { text-align: right; white-space: nowrap; }
  .tbl tr:last-child td { border-bottom: none; }
  .tbl .muted { color: var(--dim); }
  .tbl .tr-sum td { font-weight: 600; background: var(--sub); border-top: 1px solid var(--line); }
  .cap-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
  .cap-strip span { display: block; font-size: 10.5px; color: var(--dim); }
  .cap-strip strong { font-size: 13.5px; }
  .cap-strip strong.ok { color: var(--ok); }
  .trend-svg { width: 100%; height: auto; display: block; }
  .ax { font-size: 10px; fill: var(--dim); }
  .ax-pk { font-size: 10px; fill: var(--brand); font-weight: 600; }
  .bm-list { display: flex; flex-direction: column; gap: 11px; }
  .bm-head { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; }
  .bm-track { height: 6px; border-radius: 99px; background: var(--track); overflow: hidden; }
  .bm-track span { display: block; height: 100%; border-radius: 99px; }
  .mk-bar { font-size: 12.5px; color: var(--muted); padding: 8px 12px; background: var(--sub); border-radius: 6px; margin-bottom: 12px; border: 1px solid var(--line); }
  .ratio-bar { display: flex; height: 6px; width: 120px; background: var(--track); border-radius: 99px; overflow: hidden; }
  .r-org { background: #3b66b3; }
  .r-adv { background: #e07a5f; }
  .ratio-lbl { font-size: 10.5px; color: var(--dim); margin-top: 3px; }
  .q-price { font-size: 26px; font-weight: 600; margin: 6px 0 12px; }
  .q-price span { font-size: 12px; font-weight: 400; color: var(--muted); margin-left: 8px; }
  .range-track { position: relative; height: 6px; border-radius: 99px; background: var(--track); margin: 8px 0 6px; }
  .range-dot { position: absolute; top: -3px; width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; background: var(--brand); border: 2px solid var(--paper); }
  .range-lbl { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
  .tag { display: inline-flex; padding: 2px 8px; border-radius: 5px; font-size: 11px; font-weight: 600; font-style: normal; background: var(--track); color: var(--muted); }
  .tag-ok { background: var(--ok-bg); color: var(--ok); }
  .tag-info { background: var(--info-bg); color: var(--info-tx); }
  .tag-warn { background: var(--warn-bg); color: var(--warn-tx); }
  .lnk { color: var(--brand); font-size: 12px; text-decoration: none; }
  .lnk:hover { text-decoration: underline; }
  .note-warn { margin-top: 12px; padding: 8px 10px; border-radius: 6px; background: var(--warn-bg); color: var(--warn-tx); font-size: 12px; }
  .muted-sm { margin: 10px 0 0; font-size: 11.5px; color: var(--dim); }
  .empty-box { padding: 24px; text-align: center; color: var(--dim); font-size: 12.5px; background: var(--sub); border-radius: 6px; }
  details.appendix { background: var(--paper); border: 1px solid var(--line); border-radius: 10px; padding: 14px 20px; }
  details.appendix summary { cursor: pointer; font-weight: 600; font-size: 13px; color: var(--muted); }
  .foot { margin-top: 20px; font-size: 11.5px; color: var(--dim); }
  @media print { .tb-actions { display: none; } body { background: #fff; } .sheet { border-color: #d1d5db; break-inside: avoid; } }
  @media (max-width: 860px) { .cover, .grid-2, .donut-wrap { grid-template-columns: 1fr; } .cap-strip { grid-template-columns: repeat(2, 1fr); } }
`;

/** 导出专业商业选品评估单文件 HTML（默认纸质浅色，支持切换暗色与打印存 PDF） */
export function renderCommercialReportHtml(report) {
  const r = report || {};
  const cards = Array.isArray(r.pickCards) ? r.pickCards : [];
  const appendixTables = Array.isArray(r.model?.tables) ? r.model.tables : [];
  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.displayTitle || 'Sorftime 商业选品评估报告')}</title>
<style>${STYLE}</style>
</head>
<body>
<main class="page">
  <header class="top">
    <div class="brand">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.5C13 8 16 11 21.5 12C16 13 13 16 12 21.5C11 16 8 13 2.5 12C8 11 11 8 12 2.5Z" fill="currentColor"/></svg>
      <span>Sorftime 商业选品评估报告</span>
      <span class="sub">${esc(r.site || 'US')} · ${esc(r.day || '')}</span>
    </div>
    <div class="tb-actions">
      <button type="button" class="tb-btn" id="sf-theme">暗 / 亮主题</button>
      <button type="button" class="tb-btn" id="sf-print">打印 / 存 PDF</button>
    </div>
  </header>
  ${cards.map((c, i) => renderCardHtml(c, i)).join('\n')}
  ${
    appendixTables.length
      ? `<details class="appendix">
          <summary>附录：原始排查记录与数据口径（${appendixTables.length} 张表）</summary>
          ${appendixTables
            .filter((t) => Array.isArray(t.rows) && t.rows.length)
            .map(
              (t) =>
                `<div style="margin-top:16px"><div style="font-size:12.5px;font-weight:600;margin-bottom:6px">${esc(t.title)}</div><div class="tbl-wrap"><table class="tbl"><thead><tr>${(t.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows
                  .slice(0, 40)
                  .map(
                    (row) =>
                      `<tr>${row
                        .map((cell) => {
                          if (cell && typeof cell === 'object' && safeUrl(cell.href))
                            return `<td><a class="lnk" href="${esc(cell.href)}" target="_blank" rel="noopener noreferrer">${esc(cell.text || cell.href)}</a></td>`;
                          return `<td>${esc(cell)}</td>`;
                        })
                        .join('')}</tr>`,
                  )
                  .join('')}</tbody></table></div></div>`,
            )
            .join('')}
        </details>`
      : ''
  }
  <footer class="foot">本报告基于 Sorftime 实时接口数据自动整理，仅供参考，不承诺盈利；采购与开模前请复核 1688 实盘报价、头程运费、关税归类及正式 FTO。</footer>
</main>
<script>
(function(){
  var t=document.getElementById('sf-theme');
  if(t)t.addEventListener('click',function(){var h=document.documentElement;h.setAttribute('data-theme',h.getAttribute('data-theme')==='dark'?'light':'dark');});
  var p=document.getElementById('sf-print');
  if(p)p.addEventListener('click',function(){window.print();});
})();
</script>
</body>
</html>`;
}
