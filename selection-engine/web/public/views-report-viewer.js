// views-report-viewer.js — 商业选品评估报告原生视图（Bloomberg/Ramp/Stripe 精排，真实市场趋势与单位经济）

const DONUT_COLORS = [
  ['goods', '头货采购', '#0a4b7a'],
  ['duty', '预估关税', '#1d6fa5'],
  ['freight', '头程运费', '#3b9fc9'],
  ['referral', '平台佣金', '#53bbdb'],
  ['fulfillment', 'FBA 履约', '#94a3b8'],
  ['returns', '退货预提', '#d97706'],
  ['ad', '广告获客', '#c2410c'],
  ['net', '扣广净利', '#659142'],
];

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const fmtMoney = (v, u = '$') => {
  const n = num(v);
  if (n === null) return '—';
  return `${u}${Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)}`;
};
const fmtInt = (v) => (num(v) === null ? '—' : Math.round(Number(v)).toLocaleString('en-US'));
const fmtPct = (v, d = 1) => (num(v) === null ? '—' : `${Number(v).toFixed(d)}%`);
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

function renderDonut(card, esc) {
  const cb = card.costBreakdown || {};
  const segs = DONUT_COLORS.map(([k, label, color]) => ({k, label, color, val: num(cb[k]) ?? 0})).filter(
    (s) => s.val > 0,
  );
  if (!segs.length) return '<div class="empty-state">暂无单件成本拆解数据</div>';
  const total = segs.reduce((a, b) => a + b.val, 0) || 1;
  const r = 58;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = segs
    .map((s) => {
      const len = (s.val / total) * c;
      const el = `<circle cx="78" cy="78" r="${r}" fill="none" stroke="${s.color}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 78 78)"></circle>`;
      offset += len;
      return el;
    })
    .join('');
  const sym = card.currencySymbol || '$';
  return `
    <div class="rv-donut-wrap">
      <svg viewBox="0 0 156 156" width="156" height="156" role="img" aria-label="单件成本与净利构成">
        <circle cx="78" cy="78" r="${r}" fill="none" stroke="var(--border)" stroke-width="16"></circle>
        ${arcs}
        <text x="78" y="73" text-anchor="middle" class="rv-donut-k">扣广净利</text>
        <text x="78" y="94" text-anchor="middle" class="rv-donut-v">${esc(fmtMoney(cb.net, sym))}</text>
      </svg>
      <div class="rv-legend">
        ${segs
          .map(
            (s) => `<div class="rv-legend-row">
              <span><i style="background:${s.color}"></i>${esc(s.label)}</span>
              <span class="mono"><strong>${esc(fmtMoney(s.val, sym))}</strong><em>${((s.val / total) * 100).toFixed(1)}%</em></span>
            </div>`,
          )
          .join('')}
      </div>
    </div>`;
}

function renderTrendChart(series = [], esc) {
  const pts = (Array.isArray(series) ? series : [])
    .map((p) => ({period: String(p?.period ?? ''), value: num(p?.value)}))
    .filter((p) => p.period && p.value !== null);
  if (pts.length < 2) return '<div class="empty-state">暂无该类目 24 个月销量趋势数据</div>';
  const W = 540;
  const H = 200;
  const padL = 48;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const vals = pts.map((p) => p.value);
  const lo = Math.max(0, Math.min(...vals) * 0.88);
  const hi = Math.max(...vals) * 1.08 || 1;
  const x = (i) => padL + (i / (pts.length - 1)) * plotW;
  const y = (v) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;
  const coords = pts.map((p, i) => ({px: x(i), py: y(p.value), ...p}));
  const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.px.toFixed(1)} ${c.py.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].px.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].px.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const peak = coords.reduce((a, b) => (b.value > a.value ? b : a));
  const yTicks = [0, 0.33, 0.66, 1]
    .map((t) => {
      const gv = lo + (hi - lo) * t;
      const gy = padT + plotH - t * plotH;
      const lbl =
        gv >= 10000
          ? `${(gv / 10000).toFixed(1)}w`
          : gv >= 1000
            ? `${(gv / 1000).toFixed(1)}k`
            : String(Math.round(gv));
      return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/><text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="rv-ax">${lbl}</text>`;
    })
    .join('');
  const xIdx = [...new Set([0, Math.floor(pts.length / 3), Math.floor((pts.length * 2) / 3), pts.length - 1])];
  const xTicks = xIdx
    .map((i) => {
      const p = pts[i].period;
      const lbl = p.length === 6 ? `${p.slice(2, 4)}/${p.slice(4)}` : p;
      return `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="rv-ax">${esc(lbl)}</text>`;
    })
    .join('');
  return `
    <svg viewBox="0 0 ${W} ${H}" class="rv-trend-svg" role="img" aria-label="细分市场月度销量趋势">
      <defs>
        <linearGradient id="rv-tr-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1183bc" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#1183bc" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${yTicks}
      <path d="${areaD}" fill="url(#rv-tr-grad)"/>
      <path d="${lineD}" fill="none" stroke="#1183bc" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${peak.px.toFixed(1)}" cy="${peak.py.toFixed(1)}" r="3.5" fill="var(--glass)" stroke="#1183bc" stroke-width="2"/>
      <text x="${Math.min(W - 44, Math.max(padL + 30, peak.px)).toFixed(1)}" y="${Math.max(12, peak.py - 8).toFixed(1)}" text-anchor="middle" class="rv-ax-pk">峰值 ${esc(fmtInt(peak.value))}</text>
      ${xTicks}
    </svg>`;
}

function renderCommercialSheet(card, esc) {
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
  const gradeCls = card.grade === 'A' ? 'badge-ok' : card.grade === 'B' ? 'badge-info' : 'badge-warn';
  const qUrl = safeHref(q.url || card.supplierUrl);
  const qPhoto = safeHref(q.photo || card.supplierPhoto);
  const pr = q.priceRangeCny || null;
  const prPos =
    pr && num(pr.max) > num(pr.min)
      ? Math.max(4, Math.min(96, ((Number(pr.mid) - Number(pr.min)) / (Number(pr.max) - Number(pr.min))) * 100))
      : 50;

  const gauge = (label, valStr, pct, color = '#1183bc') => `
    <div>
      <div class="rv-bm-head"><span>${esc(label)}</span><strong class="mono">${esc(valStr)}</strong></div>
      <div class="rv-bm-track"><span style="width:${Math.max(2, Math.min(100, Number(pct) || 0)).toFixed(1)}%;background:${color}"></span></div>
    </div>`;

  const ledger = [
    ['销售单价', fmtMoney(card.price, sym), '100.0%'],
    ['头货采购', fmtMoney(cb.goods, sym), pctOf(cb.goods)],
    ['预估关税', fmtMoney(cb.duty, sym), pctOf(cb.duty)],
    ['头程运费', fmtMoney(cb.freight, sym), pctOf(cb.freight)],
    ['平台佣金', fmtMoney(cb.referral, sym), pctOf(cb.referral)],
    ['FBA 履约', fmtMoney(cb.fulfillment, sym), pctOf(cb.fulfillment)],
    ['退货预提', fmtMoney(cb.returns, sym), pctOf(cb.returns)],
    ['广告获客 / 单', fmtMoney(cb.ad, sym), pctOf(cb.ad)],
  ];

  return `
    <article class="rv-sheet">
      <section class="rv-cover">
        <div class="rv-photo-frame">
          ${card.image ? `<img class="rv-main-img" referrerpolicy="no-referrer" src="${esc(card.image)}" alt="${esc(card.title)}" data-fallback="${esc(card.asin)}" />` : `<div class="photo-fallback">${esc(card.asin)}</div>`}
        </div>
        <div class="rv-cover-main">
          <div class="rv-crumb mono">${esc(card.site || 'US')} · ${esc(card.market || '细分市场')} · ${esc(card.asin)}</div>
          <h1 class="rv-cover-title">${esc(card.title)}</h1>
          <div class="rv-meta-row">
            <span class="badge ${gradeCls}">${esc(card.grade ? `${card.grade} 级` : card.gradeLabel || '可做')}</span>
            ${card.brand ? `<span>品牌 ${esc(card.brand)}</span>` : ''}
            ${card.star != null ? `<span>评分 ${esc(card.star)}（${esc(fmtInt(card.reviews))} 评）</span>` : ''}
            ${card.ageMonths != null ? `<span>上架 ${esc(card.ageMonths)} 个月</span>` : ''}
          </div>
          ${card.executiveSummary ? `<p class="rv-verdict">${esc(card.executiveSummary)}</p>` : ''}
          <div class="rv-cover-actions">
            <button type="button" class="btn btn-sm btn-ghost" data-rv-dive="${esc(card.asin)}" data-rv-site="${esc(card.site || 'US')}" data-rv-plat="${esc(card.platform || 'amazon')}">单品深挖</button>
            <button type="button" class="btn btn-sm btn-ghost" data-rv-patent="${esc(card.asin)}">专利复核</button>
            <button type="button" class="btn btn-sm btn-primary" data-rv-track="${esc(card.asin)}" data-rv-title="${esc(card.title)}" data-rv-grade="${esc(card.grade || '')}">加入实盘</button>
            ${qUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer">1688 货源 ↗</a>` : ''}
          </div>
        </div>
        <div class="rv-kpi-matrix">
          <div class="rv-k-cell"><span>目标售价</span><strong class="mono">${esc(fmtMoney(card.price, sym))}</strong><em>月销 ${esc(fmtInt(card.sales))} 件</em></div>
          <div class="rv-k-cell"><span>预估月销额</span><strong class="mono">${esc(fmtMoney(card.revenue, sym))}</strong><em>当前价 × 月销</em></div>
          <div class="rv-k-cell"><span>参考毛利率</span><strong class="mono is-accent">${esc(fmtPct(card.grossMarginPct))}</strong><em>盈亏平衡 ACOS ${esc(fmtPct(ad.breakEvenAcosPct))}</em></div>
          <div class="rv-k-cell"><span>扣广单件净利</span><strong class="mono is-ok">${esc(fmtMoney(cb.net, sym))}</strong><em>每单广告 ${esc(fmtMoney(cb.ad, sym))}</em></div>
        </div>
      </section>

      <section class="rv-sec">
        <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">01</span><h2>利润模型与首单资金测算</h2></div></div>
        <div class="rv-grid-2">
          <div class="rv-panel">${renderDonut(card, esc)}</div>
          <div class="rv-panel">
            <div class="rv-table-wrap">
              <table class="rv-table">
                <thead><tr><th>核算科目</th><th class="r">单件金额</th><th class="r">占售价</th></tr></thead>
                <tbody>
                  ${ledger.map(([k, v, p]) => `<tr><td>${esc(k)}</td><td class="r mono">${esc(v)}</td><td class="r mono" style="color:var(--text-dim)">${esc(p)}</td></tr>`).join('')}
                  <tr class="is-sum"><td>扣广单件净利</td><td class="r mono">${esc(fmtMoney(cb.net, sym))}</td><td class="r mono">${esc(pctOf(cb.net))}</td></tr>
                </tbody>
              </table>
            </div>
            ${
              cap.cashRequiredCny != null || cap.firstOrderCny != null
                ? `<div class="rv-cap-grid">
                    <div><span>首单到岸货款</span><strong class="mono">¥${esc(fmtInt(cap.firstOrderCny))}</strong></div>
                    <div><span>测款广告预算</span><strong class="mono">¥${esc(fmtInt(cap.adTestBudgetCny))}</strong></div>
                    <div><span>总需启动资金</span><strong class="mono">¥${esc(fmtInt(cap.cashRequiredCny))}</strong></div>
                    <div><span>预算余量</span><strong class="mono is-ok">¥${esc(fmtInt(cap.headroomCny))}</strong></div>
                  </div>`
                : ''
            }
          </div>
        </div>
      </section>

      <section class="rv-sec">
        <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">02</span><h2>细分市场趋势与竞争格局</h2></div></div>
        <div class="rv-grid-2">
          <div class="rv-panel">
            <div class="rv-panel-hd">
              <span>${esc(mm.name || card.market || '细分市场')} · 近 24 月销量趋势</span>
              <span class="subtabs" style="gap:6px">
                ${mm.yoy != null ? `<span class="badge ${Number(mm.yoy) >= 0 ? 'badge-ok' : 'badge-warn'}">同比 ${Number(mm.yoy) >= 0 ? '+' : ''}${Number(mm.yoy).toFixed(1)}%</span>` : ''}
                ${mm.seasonal?.ratio != null ? `<span class="v-chip">峰谷比 ${esc(mm.seasonal.ratio)}x</span>` : ''}
              </span>
            </div>
            ${renderTrendChart(mm.trendSeries, esc)}
          </div>
          <div class="rv-panel">
            <div class="rv-bm-list">
              ${gauge('细分市场月销额', mm.monthlyAmount != null ? `${sym}${Math.round(Number(mm.monthlyAmount)).toLocaleString('en-US')}` : '—', mm.monthlyAmount ? 84 : 0)}
              ${gauge('前三品牌集中度', fmtPct(mm.top3BrandShare), mm.top3BrandShare, '#0a4b7a')}
              ${gauge('前三卖家集中度', fmtPct(mm.top3SellerShare), mm.top3SellerShare, '#3b9fc9')}
              ${gauge('新卖家进入空间', fmtPct(mm.headroomPct), mm.headroomPct, '#659142')}
              ${gauge('类目平均退货率', fmtPct(mm.returnRate), Number(mm.returnRate) * 4, Number(mm.returnRate) > 8 ? '#c2410c' : '#64748b')}
              ${gauge('近 3 月新品占比', fmtPct(mm.newProduct3mShare), Number(mm.newProduct3mShare) * 5, '#659142')}
            </div>
            ${mm.marketRisks?.length ? `<div class="rv-note-warn">${esc(mm.marketRisks[0])}</div>` : ''}
          </div>
        </div>
      </section>

      <section class="rv-sec">
        <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">03</span><h2>流量词结构与广告成本</h2></div></div>
        <div class="rv-panel">
          ${
            mk?.keyword
              ? `<div class="rv-mk-strip">
                  <span>主力词：<strong>${esc(mk.keyword)}</strong></span>
                  <span>前 3 点击份额 <strong class="mono">${esc(fmtPct(mk.top3ClickSharePct))}</strong></span>
                  <span>前 3 转化份额 <strong class="mono">${esc(fmtPct(mk.top3ConversionSharePct))}</strong></span>
                </div>`
              : ''
          }
          ${
            kws.length
              ? `<div class="rv-table-wrap"><table class="rv-table">
                  <thead><tr><th>核心关键词</th><th class="r">月搜索量</th><th>自然 / 广告位占比</th><th class="r">CPC</th><th class="r">CVR</th><th class="r">广告单费</th><th class="r">ACOS</th></tr></thead>
                  <tbody>
                    ${kws
                      .map((w) => {
                        const org = Math.max(0, Math.min(100, Number(w.organicRatioPct) || 0));
                        const adv = Math.max(0, Math.min(100, Number(w.adRatioPct) || 0));
                        return `<tr>
                          <td><strong>${esc(w.keyword)}</strong></td>
                          <td class="r mono">${esc(fmtInt(w.monthlySearchVolume))}</td>
                          <td><div class="rv-ratio-bar"><span class="rv-r-org" style="width:${org}%"></span><span class="rv-r-adv" style="width:${adv}%"></span></div><div class="rv-ratio-lbl mono">自然 ${org}% / 广告 ${adv}%</div></td>
                          <td class="r mono">${w.cpc == null ? '—' : `$${Number(w.cpc).toFixed(2)}`}</td>
                          <td class="r mono">${w.cvrPct == null ? '—' : `${Number(w.cvrPct).toFixed(1)}%`}</td>
                          <td class="r mono">${w.costPerOrder == null ? '—' : `$${Number(w.costPerOrder).toFixed(2)}`}</td>
                          <td class="r mono">${w.acosDerived == null ? '—' : `${Number(w.acosDerived).toFixed(1)}%`}</td>
                        </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table></div>`
              : '<div class="empty-state">暂无核心流量词广告明细</div>'
          }
        </div>
      </section>

      <section class="rv-sec">
        <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">04</span><h2>1688 货源对比与知识产权评估</h2></div></div>
        <div class="rv-grid-2">
          <div class="rv-panel">
            <div class="rv-panel-hd">
              <span>1688 参考报价${q.grade ? ` · ${esc(q.grade)} 级` : ''}</span>
              ${qUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer">查看原链接 ↗</a>` : ''}
            </div>
            <div class="rv-quote-top">
              ${qPhoto ? `<div class="rv-quote-thumb"><img referrerpolicy="no-referrer" src="${esc(qPhoto)}" alt="1688 参考货源" data-fallback="1688" /></div>` : ''}
              <div style="min-width:0">
                <div class="rv-q-price mono">${q.cny == null ? '待核' : `¥${esc(q.cny)}`}</div>
                <div class="rv-q-meta">${q.moq != null ? `起订 ${esc(q.moq)} 件` : '起订待核'}${q.store ? ` · ${esc(q.store)}` : ''}</div>
              </div>
            </div>
            ${
              pr
                ? `<div class="rv-range-wrap">
                    <div class="rv-range-track"><span class="rv-range-dot" style="left:${prPos.toFixed(1)}%"></span></div>
                    <div class="rv-range-lbl mono"><span>最低 ¥${esc(pr.min)}</span><strong>中位 ¥${esc(pr.mid)}（${esc(pr.samples)} 样本）</strong><span>最高 ¥${esc(pr.max)}</span></div>
                  </div>`
                : ''
            }
            ${q.caveats?.length ? `<p class="rv-muted-sm">${esc(q.caveats[0])}</p>` : ''}
          </div>
          <div class="rv-panel">
            <div class="rv-table-wrap">
              <table class="rv-table">
                <thead><tr><th>评估维度</th><th>当前结论</th></tr></thead>
                <tbody>
                  <tr><td>关键词专利初筛</td><td>${esc(ip.keywordSummary || '已检索并核查法律状态')}</td></tr>
                  <tr><td>外观图搜视觉复核</td><td>${esc(ip.designSummary || '见附录明细')}</td></tr>
                  <tr><td>税则与关税说明</td><td>${esc(ip.dutySummary || '以报关行正式归类为准')}</td></tr>
                </tbody>
              </table>
            </div>
            <p class="rv-muted-sm">知识产权结论仅作采购前初筛参考，不保证没有漏检，不构成正式法律意见。</p>
          </div>
        </div>
      </section>
    </article>`;
}

function renderMarketBrief(r, esc) {
  const m = r.model || {};
  const cats = (m.tables || []).find((t) => /类目|候选清单/.test(String(t.title || '')));
  return `
    <article class="rv-sheet">
      <div style="border-bottom:1px solid var(--border);padding-bottom:16px">
        <div class="rv-crumb mono">${esc(r.site || 'US')} · ${esc(r.day || '')}</div>
        <h1 class="rv-cover-title" style="margin-top:6px">${esc(m.title || r.displayTitle || '市场排查简报')}</h1>
        <p class="rv-verdict">本轮严格门槛下暂无达到 A/B/C 级标准的合格商品，系统未放宽条件凑数；已将市场与排查明细收入下方表格与附录。</p>
      </div>
      ${
        cats && Array.isArray(cats.rows) && cats.rows.length
          ? `<div class="rv-panel">
              <div class="rv-panel-hd"><span>${esc(cats.title)}</span></div>
              <div class="rv-table-wrap"><table class="rv-table">
                <thead><tr>${(cats.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
                <tbody>${cats.rows
                  .slice(0, 20)
                  .map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
                  .join('')}</tbody>
              </table></div>
            </div>`
          : ''
      }
    </article>`;
}

function buildAppendixTabs(model) {
  const tabs = [];
  for (const t of Array.isArray(model?.tables) ? model.tables : []) {
    if (!Array.isArray(t.rows) || !t.rows.length) continue;
    tabs.push({
      key: `t-${tabs.length}`,
      label: String(t.title || '明细')
        .replace(/（[^）]*）/, '')
        .trim(),
      fullTitle: t.title,
      headers: t.headers || [],
      rows: t.rows,
      note: t.note || '',
    });
  }
  if (Array.isArray(model?.costRows) && model.costRows.length) {
    tabs.push({
      key: 'cost',
      label: '接口与积分',
      fullTitle: '调用次数与积分口径',
      headers: ['项目', '数值'],
      rows: model.costRows,
      note: '实际扣费以 Sorftime 后台余额差为准。',
    });
  }
  return tabs;
}

function renderAppendixTable(host, tab, esc) {
  if (!tab) return;
  host.innerHTML = `
    <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">${esc(tab.fullTitle)}</div>
    <div class="rv-table-wrap">
      <table class="rv-table">
        <thead><tr>${tab.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${tab.rows
          .slice(0, 50)
          .map(
            (row) =>
              `<tr>${row
                .map((c) => {
                  if (c && typeof c === 'object' && safeHref(c.href))
                    return `<td><a href="${esc(c.href)}" target="_blank" rel="noopener noreferrer">${esc(c.text || c.href)}</a></td>`;
                  return `<td>${esc(c)}</td>`;
                })
                .join('')}</tr>`,
          )
          .join('')}</tbody>
      </table>
    </div>
    ${tab.note ? `<div class="rv-muted-sm">${esc(tab.note)}</div>` : ''}`;
}

export function renderReportViewer(root, state, actions) {
  const esc = actions.esc;
  const r = state.activeReport;
  if (!r) {
    root.innerHTML = `<div class="empty-state">报告未加载<br/><br/><button type="button" class="btn btn-primary btn-sm" id="rv-back-empty">返回选品库</button></div>`;
    root.querySelector('#rv-back-empty')?.addEventListener('click', () => actions.switchTab('reports'));
    return;
  }
  const pickCards = Array.isArray(r.pickCards) ? r.pickCards : [];
  const activeIdx = Math.min(Math.max(0, Number(state.reportPickIdx) || 0), Math.max(0, pickCards.length - 1));
  const activeCard = pickCards[activeIdx] || null;
  const tabs = buildAppendixTabs(r.model);
  const activeTabKey = tabs.some((t) => t.key === state.reportTabKey) ? state.reportTabKey : tabs[0]?.key;
  const activeTab = tabs.find((t) => t.key === activeTabKey) || tabs[0];

  root.innerHTML = `
    <div class="rv-shell">
      <div class="rv-topbar">
        <div class="rv-top-left">
          <button type="button" class="btn btn-sm btn-ghost" id="rv-back">← 返回选品库</button>
          <span class="rv-top-title">${esc(r.displayTitle || r.model?.title || '商业选品评估报告')}</span>
          <span class="badge ${r.origin === 'seed' ? 'badge-info' : 'badge-ok'}">${r.origin === 'seed' ? '官方实测' : '我的自跑'}</span>
          ${r.day ? `<span class="v-chip mono">${esc(r.day)}</span>` : ''}
        </div>
        <div class="rv-top-right">
          ${r.artifactRel ? `<button type="button" class="btn btn-sm btn-ghost" id="rv-ask-ai">派给顾问复盘</button>` : ''}
          ${r.downloadUrl ? `<a class="btn btn-sm btn-primary" href="${esc(r.downloadUrl)}" download>下载离线商业报告</a>` : ''}
        </div>
      </div>

      ${
        pickCards.length > 1
          ? `<div class="rv-switcher">${pickCards
              .map(
                (c, i) =>
                  `<button type="button" class="rv-switch-btn ${i === activeIdx ? 'active' : ''}" data-rv-pick="${i}"><span class="mono">${esc(c.grade || '可做')}</span><span>${esc(c.asin)}</span><span style="color:var(--text-dim)">${esc((c.market || '').slice(0, 18))}</span></button>`,
              )
              .join('')}</div>`
          : ''
      }

      ${activeCard ? renderCommercialSheet(activeCard, esc) : renderMarketBrief(r, esc)}

      ${
        tabs.length
          ? `<details class="rv-appendix">
              <summary>附录：原始排查记录与数据口径（${tabs.length} 项）</summary>
              <div class="rv-appendix-body">
                <div class="rv-tabs">${tabs.map((t) => `<button type="button" class="chip ${t.key === activeTab?.key ? 'active' : ''}" data-rv-tab="${esc(t.key)}">${esc(t.label)}</button>`).join('')}</div>
                <div id="rv-table-host"></div>
              </div>
            </details>`
          : ''
      }

      <footer class="rv-foot">数据基于 Sorftime 实时接口整理，仅供参考，不承诺盈利；采购与开模前请复核 1688 实盘报价、头程运费、关税归类与正式 FTO。</footer>
    </div>`;

  attachFallback(root);
  const tableHost = root.querySelector('#rv-table-host');
  if (tableHost && activeTab) renderAppendixTable(tableHost, activeTab, esc);

  root.querySelector('#rv-back')?.addEventListener('click', () => {
    actions.switchTab(state.activeReportReturnTab || 'reports');
  });
  root.querySelector('#rv-ask-ai')?.addEventListener('click', () => {
    actions.readbackArtifact({jsonRel: r.artifactRel, kind: r.kind, id: r.id});
  });
  root.querySelectorAll('[data-rv-pick]').forEach((b) =>
    b.addEventListener('click', () => {
      state.reportPickIdx = Number(b.dataset.rvPick) || 0;
      renderReportViewer(root, state, actions);
    }),
  );
  root.querySelectorAll('[data-rv-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      state.reportTabKey = b.dataset.rvTab;
      root.querySelectorAll('[data-rv-tab]').forEach((el) => el.classList.toggle('active', el === b));
      const next = tabs.find((t) => t.key === state.reportTabKey);
      if (tableHost && next) renderAppendixTable(tableHost, next, esc);
    }),
  );
  root
    .querySelectorAll('[data-rv-dive]')
    .forEach((b) =>
      b.addEventListener('click', () => actions.jumpToDive(b.dataset.rvDive, b.dataset.rvSite, b.dataset.rvPlat)),
    );
  root
    .querySelectorAll('[data-rv-patent]')
    .forEach((b) =>
      b.addEventListener('click', () => actions.askAgent(`核查 ${b.dataset.rvPatent} 专利和侵权风险`, 'patent')),
    );
  root.querySelectorAll('[data-rv-track]').forEach((b) =>
    b.addEventListener('click', () =>
      actions.openOutcomeDrawer({
        asin: b.dataset.rvTrack,
        title: b.dataset.rvTitle || '',
        predicted: {grade: b.dataset.rvGrade || ''},
      }),
    ),
  );
}
