// views-report-viewer.js — 商业选品评估报告原生视图（Ramp 精排 + 动态回款预测 + 50/50 专利工作台 + 交互图表）
import {renderPatentWorkbench} from './patent-workbench.js';
import {renderPaybackForecaster} from './payback-forecaster.js';
import {
  bindDonutInteractions,
  bindReportInteractions,
  renderInteractiveDonut,
  renderInteractiveTrend,
} from './report-interactive.js';

const AMAZON_DOMAINS = {
  US: 'amazon.com',
  GB: 'amazon.co.uk',
  UK: 'amazon.co.uk',
  DE: 'amazon.de',
  JP: 'amazon.co.jp',
  CA: 'amazon.ca',
  FR: 'amazon.fr',
  IT: 'amazon.it',
  ES: 'amazon.es',
  MX: 'amazon.com.mx',
  AU: 'amazon.com.au',
  IN: 'amazon.in',
  BR: 'amazon.com.br',
  AE: 'amazon.ae',
  SA: 'amazon.sa',
};

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const fmtMoney = (v, u = '$') => {
  const n = num(v);
  return n === null ? '—' : `${u}${Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)}`;
};
const fmtInt = (v) => (num(v) === null ? '—' : Math.round(Number(v)).toLocaleString('en-US'));
const fmtPct = (v, d = 1) => (num(v) === null ? '—' : `${Number(v).toFixed(d)}%`);
const safeHref = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);

function resolveListingUrl(card) {
  const direct = safeHref(card?.listingUrl || card?.url);
  if (direct) return direct;
  const plat = String(card?.platform || 'amazon').toLowerCase();
  const asin = String(card?.asin || '').trim();
  if ((plat === 'amazon' || !plat) && /^[A-Z0-9]{10}$/i.test(asin)) {
    return `https://www.${AMAZON_DOMAINS[String(card?.site || 'US').toUpperCase()] || 'amazon.com'}/dp/${asin.toUpperCase()}`;
  }
  return null;
}

function attachFallback(scope) {
  scope.querySelectorAll('img[data-fallback]').forEach((img) =>
    img.addEventListener(
      'error',
      () => {
        const box = document.createElement('div');
        box.className = 'photo-fallback';
        box.textContent = img.dataset.fallback || '无图';
        img.replaceWith(box);
      },
      {once: true},
    ),
  );
}

function buildFallbackCashflow(card) {
  const cb = card.costBreakdown || {};
  const cap = card.capitalPlan || {};
  return {
    currencySymbol: card.currencySymbol || '$',
    fxRate: 7.0,
    priceUsd: num(card.price),
    unitGoodsUsd: num(cb.goods),
    quoteCny: num(card.quote?.cny),
    dutyUsd: num(cb.duty) ?? 0,
    freightUsd: num(cb.freight) ?? 0,
    referralUsd: num(cb.referral),
    fulfillmentUsd: num(cb.fulfillment) ?? 0,
    returnsUsd: num(cb.returns),
    adCostPerOrderUsd: num(cb.ad ?? card.adCostPerOrder),
    netProfitPerUnitUsd: num(cb.net ?? card.netAfterAd),
    breakEvenAcosPct: num(card.adSummary?.breakEvenAcosPct ?? card.grossMarginPct),
    firstOrderQty: num(cap.testUnits) ?? 100,
    firstOrderCny: num(cap.firstOrderCny),
    adTestBudgetCny: num(cap.adTestBudgetCny),
    cashRequiredCny: num(cap.cashRequiredCny),
    listingMonthlySales: num(card.sales),
    hasMeasuredNet: num(cb.net ?? card.netAfterAd) !== null && num(cb.ad ?? card.adCostPerOrder) !== null,
    settlementDays: 17,
    settlementConservativeDays: 26,
  };
}

function buildFallbackPatent(card) {
  const plat = String(card.platform || 'amazon').toLowerCase();
  const site = String(card.site || 'US').toUpperCase();
  return {
    usPatentAvailable: plat === 'amazon' && site === 'US',
    status: card.patentStatus || 'unknown',
    productImage: card.image || null,
    supplierPhoto: card.quote?.photo || card.supplierPhoto || null,
    supplierUrl: card.quote?.url || card.supplierUrl || null,
    keyword: {summary: card.ipSummary?.keywordSummary || ''},
    design: {totalHits: 0, blockingCount: 0, items: []},
    gaps: card.gaps || [],
    openQuestions: [],
    nextSteps: [],
    troEvidence: [],
  };
}

function renderLedgerRows(card, esc) {
  const sym = card.currencySymbol || '$';
  const cb = card.costBreakdown || {};
  const price = num(card.price) || 0;
  const pctOf = (v) => (num(v) === null || !price ? '—' : `${((Number(v) / price) * 100).toFixed(1)}%`);
  const rows = [
    ['price', '销售单价', fmtMoney(card.price, sym), '100.0%'],
    ['goods', '头货采购', fmtMoney(cb.goods, sym), pctOf(cb.goods)],
    ['duty', '预估关税', fmtMoney(cb.duty, sym), pctOf(cb.duty)],
    ['freight', '头程运费', fmtMoney(cb.freight, sym), pctOf(cb.freight)],
    ['referral', '平台佣金', fmtMoney(cb.referral, sym), pctOf(cb.referral)],
    ['fulfillment', 'FBA 履约', fmtMoney(cb.fulfillment, sym), pctOf(cb.fulfillment)],
    ['returns', '退货预提', fmtMoney(cb.returns, sym), pctOf(cb.returns)],
    ['ad', '广告获客 / 单', fmtMoney(cb.ad, sym), pctOf(cb.ad)],
  ];
  return (
    rows
      .map(
        ([k, l, v, p]) =>
          `<tr class="${k === 'price' ? '' : 'rv-ledger-row'}" ${k === 'price' ? '' : `data-seg-key="${k}"`}><td>${esc(l)}</td><td class="r mono">${esc(v)}</td><td class="r mono" style="color:var(--text-dim)">${esc(p)}</td></tr>`,
      )
      .join('') +
    `<tr class="is-sum rv-ledger-row" data-seg-key="net"><td>扣广单件净利</td><td class="r mono">${esc(fmtMoney(cb.net, sym))}</td><td class="r mono">${esc(pctOf(cb.net))}</td></tr>`
  );
}

function renderCommercialSheet(
  card,
  esc,
  {appendixTabs = [], activeTab = null, activeSec = 'profit', showAll = false} = {},
) {
  const sym = card.currencySymbol || '$';
  const cb = card.costBreakdown || {};
  const mm = card.marketMetrics || {};
  const cap = card.capitalPlan || {};
  const ad = card.adSummary || {};
  const q = card.quote || {};
  const kws = Array.isArray(card.adKeywords) ? card.adKeywords : [];
  const mk = card.mainKeyword || null;
  const cf = card.cashflowModel || null;
  const pd = card.patentDossier || null;
  const gradeCls = card.grade === 'A' ? 'badge-ok' : card.grade === 'B' ? 'badge-info' : 'badge-warn';
  const listingUrl = resolveListingUrl(card);
  const qUrl = safeHref(q.url || card.supplierUrl);
  const qPhoto = safeHref(q.photo || card.supplierPhoto);
  const pr = q.priceRangeCny || null;
  const prPos =
    pr && num(pr.max) > num(pr.min)
      ? Math.max(4, Math.min(96, ((Number(pr.mid) - Number(pr.min)) / (Number(pr.max) - Number(pr.min))) * 100))
      : 50;
  const pbPill =
    cf?.hasMeasuredNet && num(cf?.paybackMonthsStatic) !== null
      ? {text: `约 ${Math.round(Number(cf.paybackMonthsStatic) * 30)} 天`, cls: ''}
      : {text: '待核', cls: ''};
  const mktPill =
    mm.yoy != null
      ? {
          text: `${Number(mm.yoy) >= 0 ? '+' : ''}${Number(mm.yoy).toFixed(1)}%`,
          cls: Number(mm.yoy) >= 0 ? 'is-ok' : '',
        }
      : null;
  const patPill =
    pd?.ftoLevel === 'RED'
      ? {text: 'RED', cls: 'is-red'}
      : pd?.usPatentAvailable === false
        ? {text: '待核', cls: ''}
        : Number(pd?.design?.blockingCount) > 0
          ? {text: `${pd.design.blockingCount} 件在权`, cls: ''}
          : card.patentStatus === 'cleared'
            ? {text: '已清', cls: 'is-ok'}
            : {text: '待核', cls: ''};
  const secTabs = [
    {key: 'profit', label: '利润与资金', pill: null},
    {key: 'payback', label: '回款周期', pill: pbPill},
    {key: 'market', label: '市场趋势', pill: mktPill},
    {key: 'keywords', label: '流量与广告', pill: {text: String(kws.length), cls: ''}},
    {key: 'patent', label: '专利与货源', pill: patPill},
    ...(appendixTabs.length
      ? [{key: 'appendix', label: '原始附录', pill: {text: String(appendixTabs.length), cls: ''}}]
      : []),
  ];
  const paneHidden = (key) => (!showAll && activeSec !== key ? ' hidden' : '');
  const gauge = (label, valStr, pct, color = '#3b66b3') =>
    `<div><div class="rv-bm-head"><span>${esc(label)}</span><strong class="mono">${esc(valStr)}</strong></div><div class="rv-bm-track"><span style="width:${Math.max(2, Math.min(100, Number(pct) || 0)).toFixed(1)}%;background:${color}"></span></div></div>`;

  return `<article class="rv-sheet">
    <section class="rv-cover">
      <div class="rv-photo-frame">${card.image ? `<img class="rv-main-img" referrerpolicy="no-referrer" src="${esc(card.image)}" alt="${esc(card.title)}" data-fallback="${esc(card.asin)}" />` : `<div class="photo-fallback">${esc(card.asin)}</div>`}</div>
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
          ${listingUrl ? `<a class="btn btn-sm btn-ink" href="${esc(listingUrl)}" target="_blank" rel="noopener noreferrer">打开亚马逊原页 ↗</a>` : ''}
          <button type="button" class="btn btn-sm btn-ghost" data-rv-dive="${esc(card.asin)}" data-rv-site="${esc(card.site || 'US')}" data-rv-plat="${esc(card.platform || 'amazon')}">单品深挖</button>
          <button type="button" class="btn btn-sm btn-ghost" data-rv-patent="${esc(card.asin)}">专利复核</button>
          <button type="button" class="btn btn-sm btn-ghost" data-rv-track="${esc(card.asin)}" data-rv-title="${esc(card.title)}" data-rv-grade="${esc(card.grade || '')}">加入实盘</button>
          ${qUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer">1688 货源 ↗</a>` : ''}
        </div>
      </div>
      <div class="rv-kpi-matrix">
        <div class="rv-k-cell"><span>目标售价</span><strong class="mono" data-rv-kpi="price">${esc(fmtMoney(card.price, sym))}</strong><em>月销 ${esc(fmtInt(card.sales))} 件</em></div>
        <div class="rv-k-cell"><span>预估月销额</span><strong class="mono" data-rv-kpi="revenue">${esc(fmtMoney(card.revenue, sym))}</strong><em>当前价 × 月销</em></div>
        <div class="rv-k-cell"><span>参考毛利率</span><strong class="mono is-accent" data-rv-kpi="margin">${esc(fmtPct(card.grossMarginPct))}</strong><em>盈亏平衡 ACOS ${esc(fmtPct(ad.breakEvenAcosPct))}</em></div>
        <div class="rv-k-cell"><span>扣广单件净利</span><strong class="mono is-ok" data-rv-kpi="net">${esc(fmtMoney(cb.net, sym))}</strong><em data-rv-kpi="ad">每单广告 ${esc(fmtMoney(cb.ad, sym))}</em></div>
      </div>
    </section>

    <nav class="rv-subnav" role="tablist" aria-label="报告章节导航">
      <div class="rv-subnav-tabs">
        ${secTabs
          .map(
            (t) =>
              `<button type="button" role="tab" aria-selected="${!showAll && activeSec === t.key}" class="rv-subnav-btn${!showAll && activeSec === t.key ? ' active' : ''}" data-rv-sec="${t.key}">${esc(t.label)}${t.pill ? `<span class="rv-subnav-pill${t.pill.cls ? ` ${t.pill.cls}` : ''}">${esc(t.pill.text)}</span>` : ''}</button>`,
          )
          .join('')}
      </div>
      <button type="button" class="rv-all-toggle${showAll ? ' active' : ''}" data-rv-all="1">${showAll ? '分栏查看' : '展开全部'}</button>
    </nav>

    <section class="rv-sec rv-sec-pane" data-rv-pane="profit"${paneHidden('profit')}>
      <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">01</span><h2>利润模型与首单资金测算</h2></div><span class="rv-sec-hint" id="rv-sim-flag">悬浮/点击饼图与表格双向联动</span></div>
      <div class="rv-grid-2">
        <div class="rv-panel" id="rv-donut-panel">${renderInteractiveDonut(card, esc)}</div>
        <div class="rv-panel">
          <div class="rv-table-wrap"><table class="rv-table"><thead><tr><th>核算科目</th><th class="r">单件金额</th><th class="r">占售价</th></tr></thead><tbody id="rv-ledger-body">${renderLedgerRows(card, esc)}</tbody></table></div>
          ${cap.cashRequiredCny != null || cap.firstOrderCny != null ? `<div class="rv-cap-grid" id="rv-cap-strip"><div><span>首单到岸货款</span><strong class="mono" data-rv-cap="first">¥${esc(fmtInt(cap.firstOrderCny))}</strong></div><div><span>测款广告预算</span><strong class="mono" data-rv-cap="ad">¥${esc(fmtInt(cap.adTestBudgetCny))}</strong></div><div><span>总需启动资金</span><strong class="mono" data-rv-cap="total">¥${esc(fmtInt(cap.cashRequiredCny))}</strong></div><div><span>预算余量</span><strong class="mono is-ok">¥${esc(fmtInt(cap.headroomCny))}</strong></div></div>` : ''}
        </div>
      </div>
    </section>

    <section class="rv-sec rv-sec-pane" data-rv-pane="payback"${paneHidden('payback')}>
      <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">02</span><h2>动态回款周期与现金流预测</h2></div><span class="rv-sec-hint">拖动滑块同步更新封面指标与「利润与资金」单件成本</span></div>
      <div class="rv-panel" id="rv-payback-host"><div class="empty-state">正在加载现金流推演模型…</div></div>
    </section>

    <section class="rv-sec rv-sec-pane" data-rv-pane="market"${paneHidden('market')}>
      <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">03</span><h2>细分市场趋势与竞争格局</h2></div></div>
      <div class="rv-grid-2">
        <div class="rv-panel">
          <div class="rv-panel-hd">
            <span>${esc(mm.name || card.market || '细分市场')} · 近 24 月销量趋势</span>
            <div class="rv-panel-tools">
              <div class="rh-seg-toggle" role="group" aria-label="趋势图视图切换"><button type="button" class="rh-seg-btn active" data-tr-mode="line">月度曲线</button><button type="button" class="rh-seg-btn" data-tr-mode="quarter">季度柱状</button></div>
              ${mm.yoy != null ? `<span class="badge ${Number(mm.yoy) >= 0 ? 'badge-ok' : 'badge-warn'}">同比 ${Number(mm.yoy) >= 0 ? '+' : ''}${Number(mm.yoy).toFixed(1)}%</span>` : ''}
              ${mm.seasonal?.ratio != null ? `<span class="v-chip">峰谷比 ${esc(mm.seasonal.ratio)}x</span>` : ''}
            </div>
          </div>
          <div id="rv-trend-slot">${renderInteractiveTrend(mm.trendSeries, {mode: 'line', esc})}</div>
        </div>
        <div class="rv-panel">
          <div class="rv-bm-list">
            ${gauge('细分市场月销额', mm.monthlyAmount != null ? `${sym}${Math.round(Number(mm.monthlyAmount)).toLocaleString('en-US')}` : '—', mm.monthlyAmount ? 84 : 0)}
            ${gauge('前三品牌集中度', fmtPct(mm.top3BrandShare), mm.top3BrandShare, '#204282')}
            ${gauge('前三卖家集中度', fmtPct(mm.top3SellerShare), mm.top3SellerShare, '#4d74bd')}
            ${gauge('新卖家进入空间', fmtPct(mm.headroomPct), mm.headroomPct, '#2e7a4e')}
            ${gauge('类目平均退货率', fmtPct(mm.returnRate), Number(mm.returnRate) * 4, Number(mm.returnRate) > 8 ? '#c2410c' : '#7a7870')}
            ${gauge('近 3 月新品占比', fmtPct(mm.newProduct3mShare), Number(mm.newProduct3mShare) * 5, '#2e7a4e')}
          </div>
          ${mm.marketRisks?.length ? `<div class="rv-note-warn">${esc(mm.marketRisks[0])}</div>` : ''}
        </div>
      </div>
    </section>

    <section class="rv-sec rv-sec-pane" data-rv-pane="keywords"${paneHidden('keywords')}>
      <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">04</span><h2>流量词结构与广告成本</h2></div><span class="rv-sec-hint">点击表头可升降序排列</span></div>
      <div class="rv-panel">
        ${mk?.keyword ? `<div class="rv-mk-strip"><span>主力词：<strong>${esc(mk.keyword)}</strong></span><span>前 3 点击份额 <strong class="mono">${esc(fmtPct(mk.top3ClickSharePct))}</strong></span><span>前 3 转化份额 <strong class="mono">${esc(fmtPct(mk.top3ConversionSharePct))}</strong></span></div>` : ''}
        ${
          kws.length
            ? `<div class="rv-table-wrap"><table class="rv-table" data-kw-table="1"><thead><tr><th class="is-sortable" data-kw-sort="keyword">核心关键词<span class="sort-ind"></span></th><th class="r is-sortable" data-kw-sort="volume">月搜索量<span class="sort-ind"></span></th><th class="is-sortable" data-kw-sort="organic">自然 / 广告位占比<span class="sort-ind"></span></th><th class="r is-sortable" data-kw-sort="cpc">CPC<span class="sort-ind"></span></th><th class="r is-sortable" data-kw-sort="cvr">CVR<span class="sort-ind"></span></th><th class="r is-sortable" data-kw-sort="cpo">广告单费<span class="sort-ind"></span></th><th class="r is-sortable" data-kw-sort="acos">ACOS<span class="sort-ind"></span></th></tr></thead><tbody>${kws
                .map((w) => {
                  const org = Math.max(0, Math.min(100, Number(w.organicRatioPct) || 0));
                  const adv = Math.max(0, Math.min(100, Number(w.adRatioPct) || 0));
                  return `<tr data-sort-keyword="${esc(w.keyword)}" data-sort-volume="${w.monthlySearchVolume ?? ''}" data-sort-organic="${org}" data-sort-cpc="${w.cpc ?? ''}" data-sort-cvr="${w.cvrPct ?? ''}" data-sort-cpo="${w.costPerOrder ?? ''}" data-sort-acos="${w.acosDerived ?? ''}"><td><strong>${esc(w.keyword)}</strong></td><td class="r mono">${esc(fmtInt(w.monthlySearchVolume))}</td><td><div class="rv-ratio-bar"><span class="rv-r-org" style="width:${org}%"></span><span class="rv-r-adv" style="width:${adv}%"></span></div><div class="rv-ratio-lbl mono">自然 ${org}% / 广告 ${adv}%</div></td><td class="r mono">${w.cpc == null ? '—' : `$${Number(w.cpc).toFixed(2)}`}</td><td class="r mono">${w.cvrPct == null ? '—' : `${Number(w.cvrPct).toFixed(1)}%`}</td><td class="r mono">${w.costPerOrder == null ? '—' : `$${Number(w.costPerOrder).toFixed(2)}`}</td><td class="r mono">${w.acosDerived == null ? '—' : `${Number(w.acosDerived).toFixed(1)}%`}</td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : '<div class="empty-state">暂无核心流量词广告明细</div>'
        }
      </div>
    </section>

    <section class="rv-sec rv-sec-pane" data-rv-pane="patent"${paneHidden('patent')}>
      <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">05</span><h2>专利附图、FTO 证据与 1688 货源区间</h2></div></div>
      <div id="rv-patent-host"></div>
      <div class="rv-panel">
        <div class="rv-panel-hd"><span>1688 参考报价区间${q.grade ? ` · ${esc(q.grade)} 级` : ''}</span>${qUrl ? `<a class="btn btn-sm btn-ink" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer">查看 1688 原链接 ↗</a>` : ''}</div>
        <div class="rv-quote-row">
          <div class="rv-quote-top">${qPhoto ? `<div class="rv-quote-thumb"><img referrerpolicy="no-referrer" src="${esc(qPhoto)}" alt="1688 参考货源" data-fallback="1688" /></div>` : ''}<div style="min-width:0"><div class="rv-q-price mono">${q.cny == null ? '待核' : `¥${esc(q.cny)}`}</div><div class="rv-q-meta">${q.moq != null ? `起订 ${esc(q.moq)} 件` : '起订待核'}${q.store ? ` · ${esc(q.store)}` : ''}</div></div></div>
          ${pr ? `<div class="rv-range-wrap" style="flex:1;margin-top:0"><div class="rv-range-track"><span class="rv-range-dot" style="left:${prPos.toFixed(1)}%"></span></div><div class="rv-range-lbl mono"><span>最低 ¥${esc(pr.min)}</span><strong>中位 ¥${esc(pr.mid)}（${esc(pr.samples)} 样本）</strong><span>最高 ¥${esc(pr.max)}</span></div></div>` : ''}
        </div>
        ${q.caveats?.length ? `<p class="rv-muted-sm">${esc(q.caveats[0])}</p>` : ''}
      </div>
    </section>

    ${
      appendixTabs.length
        ? `<section class="rv-sec rv-sec-pane" data-rv-pane="appendix"${paneHidden('appendix')}>
            <div class="rv-sec-hd"><div class="rv-sec-title"><span class="rv-sec-no">06</span><h2>原始排查记录与数据口径</h2></div></div>
            <div class="rv-panel">
              <div class="rv-tabs" style="margin-bottom:12px">${appendixTabs.map((t) => `<button type="button" class="chip ${t.key === activeTab?.key ? 'active' : ''}" data-rv-tab="${esc(t.key)}">${esc(t.label)}</button>`).join('')}</div>
              <div id="rv-table-host"></div>
            </div>
          </section>`
        : ''
    }
  </article>`;
}

function renderMarketBrief(r, esc) {
  const m = r.model || {};
  const cats = (m.tables || []).find((t) => /类目|候选清单/.test(String(t.title || '')));
  return `<article class="rv-sheet">
    <div style="border-bottom:1px solid var(--border);padding-bottom:16px"><div class="rv-crumb mono">${esc(r.site || 'US')} · ${esc(r.day || '')}</div><h1 class="rv-cover-title" style="margin-top:6px">${esc(m.title || r.displayTitle || '市场排查简报')}</h1><p class="rv-verdict">本轮严格门槛下暂无达到 A/B/C 级标准的合格商品，系统未放宽条件凑数；已将市场与排查明细收入下方表格与附录。</p></div>
    ${
      cats?.rows?.length
        ? `<div class="rv-panel"><div class="rv-panel-hd"><span>${esc(cats.title)}</span></div><div class="rv-table-wrap"><table class="rv-table"><thead><tr>${(cats.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${cats.rows
            .slice(0, 20)
            .map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div></div>`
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
  host.innerHTML = `<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">${esc(tab.fullTitle)}</div><div class="rv-table-wrap"><table class="rv-table"><thead><tr>${tab.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${tab.rows
    .slice(0, 50)
    .map(
      (row) =>
        `<tr>${row.map((c) => (c && typeof c === 'object' && safeHref(c.href) ? `<td><a href="${esc(c.href)}" target="_blank" rel="noopener noreferrer">${esc(c.text || c.href)}</a></td>` : `<td>${esc(c)}</td>`)).join('')}</tr>`,
    )
    .join('')}</tbody></table></div>${tab.note ? `<div class="rv-muted-sm">${esc(tab.note)}</div>` : ''}`;
}

let viewerRenderSeq = 0;

function mountWorkbenches(root, card, esc, actions, renderSeq) {
  const paybackHost = root.querySelector('#rv-payback-host');
  const patentHost = root.querySelector('#rv-patent-host');
  const sym = card.currencySymbol || '$';
  const onSimulate = (sim, opts = {}) => {
    const ue = sim?.unitEconomics;
    if (!ue) return;
    const simCard = opts.reset ? card : {...card, price: ue.price, costBreakdown: ue};
    const donutPanel = root.querySelector('#rv-donut-panel');
    const ledgerBody = root.querySelector('#rv-ledger-body');
    if (donutPanel) donutPanel.innerHTML = renderInteractiveDonut(simCard, esc);
    if (ledgerBody) ledgerBody.innerHTML = renderLedgerRows(simCard, esc);
    bindDonutInteractions(root);
    const setK = (k, v) => {
      const el = root.querySelector(`[data-rv-kpi="${k}"]`);
      if (el) el.textContent = v;
    };
    const src = opts.reset ? card : ue;
    setK('price', fmtMoney(src.price, sym));
    setK('revenue', fmtMoney(src.revenue, sym));
    setK('margin', fmtPct(src.grossMarginPct));
    setK('net', fmtMoney(opts.reset ? card.costBreakdown?.net : ue.net, sym));
    setK('ad', `每单广告 ${fmtMoney(opts.reset ? card.costBreakdown?.ad : ue.ad, sym)}`);
    const setC = (k, v) => {
      const el = root.querySelector(`[data-rv-cap="${k}"]`);
      if (el) el.textContent = v;
    };
    setC('first', `¥${fmtInt(opts.reset ? card.capitalPlan?.firstOrderCny : sim.firstOrderCny)}`);
    setC('ad', `¥${fmtInt(opts.reset ? card.capitalPlan?.adTestBudgetCny : sim.adTestCny)}`);
    setC('total', `¥${fmtInt(opts.reset ? card.capitalPlan?.cashRequiredCny : sim.totalOutlayCny)}`);
    const flag = root.querySelector('#rv-sim-flag');
    if (flag) flag.textContent = opts.reset ? '悬浮/点击饼图与表格双向联动' : '已按第 02 节滑块实时推演（含手动假设）';
  };
  const mountWith = (pd, cf) => {
    if (renderSeq !== viewerRenderSeq) return;
    if (paybackHost) renderPaybackForecaster(paybackHost, cf || buildFallbackCashflow(card), {esc, onSimulate});
    if (patentHost)
      renderPatentWorkbench(patentHost, {...card, patentDossier: pd || buildFallbackPatent(card)}, {esc, actions});
  };
  mountWith(card.patentDossier, card.cashflowModel);
  if ((!card.patentDossier || !card.cashflowModel) && card.asin) {
    fetch(
      `/api/products/dossier?asin=${encodeURIComponent(card.asin)}&site=${encodeURIComponent(card.site || 'US')}&platform=${encodeURIComponent(card.platform || 'amazon')}`,
    )
      .then((res) => res.json())
      .then((data) => {
        if (renderSeq !== viewerRenderSeq || !data?.ok || !data.dossier) return;
        mountWith(card.patentDossier || data.dossier.patentDossier, card.cashflowModel || data.dossier.cashflowModel);
      })
      .catch(() => {});
  }
}

export function renderReportViewer(root, state, actions) {
  const esc = actions.esc;
  const r = state.activeReport;
  if (!r) {
    root.innerHTML = `<div class="empty-state">报告未加载<br/><br/><button type="button" class="btn btn-primary btn-sm" id="rv-back-empty">返回选品库</button></div>`;
    root.querySelector('#rv-back-empty')?.addEventListener('click', () => actions.switchTab('reports'));
    return;
  }
  if (state.lastReportId !== r.id) {
    state.lastReportId = r.id;
    state.reportSection = 'profit';
    state.reportShowAll = false;
  }
  const renderSeq = ++viewerRenderSeq;
  const pickCards = Array.isArray(r.pickCards) ? r.pickCards : [];
  const activeIdx = Math.min(Math.max(0, Number(state.reportPickIdx) || 0), Math.max(0, pickCards.length - 1));
  const activeCard = pickCards[activeIdx] || null;
  const tabs = buildAppendixTabs(r.model);
  const activeTabKey = tabs.some((t) => t.key === state.reportTabKey) ? state.reportTabKey : tabs[0]?.key;
  const activeTab = tabs.find((t) => t.key === activeTabKey) || tabs[0];
  const validSecs = ['profit', 'payback', 'market', 'keywords', 'patent', ...(tabs.length ? ['appendix'] : [])];
  const activeSec = validSecs.includes(state.reportSection) ? state.reportSection : 'profit';
  const showAll = Boolean(state.reportShowAll);

  root.innerHTML = `<div class="rv-shell">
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
    ${pickCards.length > 1 ? `<div class="rv-switcher">${pickCards.map((c, i) => `<button type="button" class="rv-switch-btn ${i === activeIdx ? 'active' : ''}" data-rv-pick="${i}"><span class="mono">${esc(c.grade || '可做')}</span><span>${esc(c.asin)}</span><span style="color:var(--text-dim)">${esc((c.market || '').slice(0, 18))}</span></button>`).join('')}</div>` : ''}
    ${activeCard ? renderCommercialSheet(activeCard, esc, {appendixTabs: tabs, activeTab, activeSec, showAll}) : renderMarketBrief(r, esc)}
    ${!activeCard && tabs.length ? `<details class="rv-appendix"><summary>附录：原始排查记录与数据口径（${tabs.length} 项）</summary><div class="rv-appendix-body"><div class="rv-tabs">${tabs.map((t) => `<button type="button" class="chip ${t.key === activeTab?.key ? 'active' : ''}" data-rv-tab="${esc(t.key)}">${esc(t.label)}</button>`).join('')}</div><div id="rv-table-host"></div></div></details>` : ''}
    <footer class="rv-foot">数据基于 Sorftime 实时接口整理，仅供参考，不承诺盈利；采购与开模前请复核 1688 实盘报价、头程运费、关税归类与正式 FTO。</footer>
  </div>`;

  attachFallback(root);
  if (activeCard) {
    bindReportInteractions(root, activeCard, esc);
    mountWorkbenches(root, activeCard, esc, actions, renderSeq);
    const applySecView = () => {
      const isAll = Boolean(state.reportShowAll);
      root.querySelectorAll('[data-rv-sec]').forEach((b) => {
        const hit = !isAll && b.dataset.rvSec === state.reportSection;
        b.classList.toggle('active', hit);
        b.setAttribute('aria-selected', String(hit));
      });
      root.querySelectorAll('.rv-sec-pane[data-rv-pane]').forEach((p) => {
        p.hidden = !isAll && p.dataset.rvPane !== state.reportSection;
      });
      const allBtn = root.querySelector('[data-rv-all]');
      if (allBtn) {
        allBtn.classList.toggle('active', isAll);
        allBtn.textContent = isAll ? '分栏查看' : '展开全部';
      }
    };
    root.querySelectorAll('[data-rv-sec]').forEach((b) =>
      b.addEventListener('click', () => {
        state.reportSection = b.dataset.rvSec;
        state.reportShowAll = false;
        applySecView();
      }),
    );
    root.querySelector('[data-rv-all]')?.addEventListener('click', () => {
      state.reportShowAll = !state.reportShowAll;
      applySecView();
    });
  }
  const tableHost = root.querySelector('#rv-table-host');
  if (tableHost && activeTab) renderAppendixTable(tableHost, activeTab, esc);
  root
    .querySelector('#rv-back')
    ?.addEventListener('click', () => actions.switchTab(state.activeReportReturnTab || 'reports'));
  root
    .querySelector('#rv-ask-ai')
    ?.addEventListener('click', () => actions.readbackArtifact({jsonRel: r.artifactRel, kind: r.kind, id: r.id}));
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
