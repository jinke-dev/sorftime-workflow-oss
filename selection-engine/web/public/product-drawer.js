// product-drawer.js — 全高右侧滑出商品检验抽屉（Ramp #1/#3/#4/#5，3 页签 + 后台预取 Dossier）
import {renderPatentWorkbench} from './patent-workbench.js';
import {renderPaybackForecaster} from './payback-forecaster.js';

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
const CLOSE_SVG =
  '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

const safeHref = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);
const fmtMoney = (v, u = '$') => (v == null || !Number.isFinite(Number(v)) ? '待核' : `${u}${Number(v).toFixed(2)}`);
const fmtInt = (v) =>
  v == null || !Number.isFinite(Number(v)) ? '待核' : Math.round(Number(v)).toLocaleString('en-US');
const defaultEsc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function resolveListingUrl(item, dossier) {
  const direct = safeHref(dossier?.listingUrl || item?.listingUrl || item?.url);
  if (direct) return direct;
  const plat = String(item?.platform || 'amazon').toLowerCase();
  const asin = String(item?.asin || '').trim();
  if ((plat === 'amazon' || !plat) && /^[A-Z0-9]{10}$/i.test(asin)) {
    return `https://www.${AMAZON_DOMAINS[String(item?.site || 'US').toUpperCase()] || 'amazon.com'}/dp/${asin.toUpperCase()}`;
  }
  return null;
}

function reportDownloadUrl(item) {
  if (item?.seedReportId) return `/api/reports/download?seedId=${encodeURIComponent(item.seedReportId)}`;
  const rel = item?.jsonRel || item?.htmlRel;
  return rel ? `/api/reports/download?path=${encodeURIComponent(rel)}` : null;
}

function patentTabBadge(item, dossier) {
  const pd = dossier?.patentDossier;
  const fto = String(pd?.ftoLevel || item?.ftoLevel || '').toUpperCase();
  if (pd?.usPatentAvailable === false || pd?.status === 'not_applicable') return {cls: 'v-chip', text: '待核'};
  if (fto === 'RED') return {cls: 'badge-bad', text: 'RED'};
  const blk = pd?.design?.blockingCount ?? item?.designBlockingCount;
  if (blk != null && Number(blk) > 0) return {cls: 'badge-warn', text: `${blk} 件在权`};
  if ((pd?.status || item?.patentStatus) === 'cleared') return {cls: 'badge-ok', text: '已清'};
  return {cls: 'v-chip', text: '待核'};
}

function paybackTabBadge(item, dossier) {
  const cf = dossier?.cashflowModel;
  const hasNet = cf?.hasMeasuredNet ?? item?.hasMeasuredNet ?? item?.netAfterAd != null;
  if (!hasNet) return {cls: 'badge-warn', text: '待核'};
  const pm = cf?.paybackMonthsStatic ?? item?.paybackMonthsStatic;
  if (pm != null && Number.isFinite(Number(pm))) {
    const days = Math.round(Number(pm) * 30);
    return {cls: 'badge-ok', text: days <= 45 ? `约 ${days} 天` : `约 ${Number(pm).toFixed(1)} 月`};
  }
  return {cls: 'v-chip', text: '可推演'};
}

function renderOverviewTab(item, dossier, esc) {
  const sym = item.currencySymbol || '$';
  const pk = String(item.platform || 'amazon').toLowerCase();
  const qUrl = safeHref(dossier?.patentDossier?.supplierUrl || item.supplierUrl);
  const qPhoto = safeHref(dossier?.patentDossier?.supplierPhoto || item.supplierPhoto);
  const pct = Math.max(0, Math.min(100, Number(item.grossMarginPct) || 0));
  const cashCny = dossier?.cashflowModel?.cashRequiredCny ?? item.cashRequiredCny;
  const patLabel =
    dossier?.patentDossier?.usPatentAvailable === false
      ? '未调用美国专利接口 · 待核'
      : item.patentStatus === 'cleared'
        ? '初筛已清（非法律意见）'
        : item.patentStatus === 'cleared_with_notes'
          ? '有复核提醒（非法律意见）'
          : '待核（采购前建议复核）';
  return `<div class="pd-overview-grid">
    <div class="pd-ov-left wb-col">
      <div class="pd-photo-stage">${item.image ? `<img referrerpolicy="no-referrer" src="${esc(item.image)}" alt="${esc(item.title)}" data-pd-fb="${esc(item.asin)}" />` : `<div class="photo-fallback">${esc(item.asin)}</div>`}</div>
      <div class="wb-card pd-supplier-card">
        ${qPhoto ? `<img referrerpolicy="no-referrer" src="${esc(qPhoto)}" alt="1688 货源" data-pd-fb="1688" />` : `<div class="photo-fallback" style="width:40px;height:40px;flex:none">1688</div>`}
        <div class="wb-col wb-flex1" style="gap:1px"><strong>1688 参考同款${item.quoteGrade ? ` · ${esc(item.quoteGrade)} 级` : ''}</strong><span class="pw-dim">${item.quoteCny != null ? `¥${item.quoteCny}` : '价格待核'}${item.moq != null ? ` · 起订 ${item.moq} 件` : ''}</span></div>
        ${qUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(qUrl)}" target="_blank" rel="noopener noreferrer">1688 ↗</a>` : ''}
      </div>
    </div>
    <div class="wb-col">
      <h3 class="pd-prod-title">${esc(item.title || item.asin)}</h3>
      <div class="wb-grid-2 pd-kpi-pair">
        <div class="pd-kpi-box"><span class="wb-dim">扣广单件净利</span><strong class="mono">${esc(fmtMoney(item.netAfterAd, sym))}</strong></div>
        <div class="pd-kpi-box"><span class="wb-dim">预估毛利率</span><strong class="mono">${item.grossMarginPct != null ? `${Number(item.grossMarginPct).toFixed(1)}%` : '待核'}</strong><div class="rh-bar-track"><span class="rh-bar-fill" style="width:${pct}%"></span></div></div>
      </div>
      <div class="wb-col" style="gap:0">
        <div class="pd-kv wb-between"><span>ASIN / 站点</span><strong class="mono">${esc(item.asin)} · ${esc(pk.toUpperCase())} ${esc(item.site || 'US')}</strong></div>
        <div class="pd-kv wb-between"><span>目标售价 / 月销</span><strong class="mono">${esc(fmtMoney(item.price, sym))} · ${esc(fmtInt(item.sales))} 件/月</strong></div>
        <div class="pd-kv wb-between"><span>评分与评论</span><strong class="mono">${item.star ?? '—'} ★ · ${esc(fmtInt(item.reviews))} 条</strong></div>
        <div class="pd-kv wb-between"><span>专利初筛</span><strong>${esc(patLabel)}</strong></div>
        <div class="pd-kv wb-between"><span>首批预估启动资金</span><strong class="mono">${cashCny != null ? `¥${Math.round(Number(cashCny)).toLocaleString('en-US')}` : '待核'}</strong></div>
        <div class="pd-kv wb-between"><span>1688 参考报价</span><strong class="mono">${item.quoteCny != null ? `¥${item.quoteCny}${item.moq != null ? ` · 起订 ${item.moq}` : ''}` : '待核'}</strong></div>
      </div>
    </div>
  </div>`;
}

let activeCleanup = null;
let openSeq = 0;

export function closeProductDrawer() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}

export function openProductDrawer(item, {esc, actions = {}, initialTab = 'overview'} = {}) {
  if (!item) return;
  closeProductDrawer();
  const safeEsc = esc || actions.esc || defaultEsc;
  let host = document.getElementById('product-drawer-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'product-drawer-host';
    document.body.appendChild(host);
  }
  const reqId = ++openSeq;
  const pk = String(item.platform || 'amazon').toLowerCase();
  const site = String(item.site || 'US').toUpperCase();
  let activeTab = ['overview', 'patent', 'payback'].includes(initialTab) ? initialTab : 'overview';
  let dossier =
    item.patentDossier || item.cashflowModel
      ? {
          asin: item.asin,
          site,
          platform: pk,
          listingUrl: item.listingUrl || null,
          patentDossier: item.patentDossier || null,
          cashflowModel: item.cashflowModel || null,
        }
      : null;
  let loading = !dossier;
  let fetchErr = null;
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  const onKeydown = (e) => {
    if (e.key === 'Escape') closeProductDrawer();
  };
  window.addEventListener('keydown', onKeydown);
  activeCleanup = () => {
    window.removeEventListener('keydown', onKeydown);
    document.body.style.overflow = prevOverflow;
    host.innerHTML = '';
  };

  function renderBody() {
    const bodyHost = host.querySelector('#pd-tab-host');
    if (!bodyHost) return;
    if (activeTab === 'overview') {
      bodyHost.innerHTML = renderOverviewTab(item, dossier, safeEsc);
      bodyHost.querySelectorAll('img[data-pd-fb]').forEach((img) =>
        img.addEventListener(
          'error',
          () => {
            const fb = document.createElement('div');
            fb.className = 'photo-fallback';
            fb.textContent = img.dataset.pdFb || '无图';
            img.replaceWith(fb);
          },
          {once: true},
        ),
      );
      return;
    }
    if (loading) {
      bodyHost.innerHTML = `<div class="skeleton-card">正在加载 ${safeEsc(item.asin)} 完整专利证据与回款模型…</div>`;
      return;
    }
    if (activeTab === 'patent') {
      renderPatentWorkbench(
        bodyHost,
        {
          ...item,
          ...(dossier || {}),
          patentDossier: dossier?.patentDossier || {
            usPatentAvailable: pk === 'amazon' && site === 'US',
            status: item.patentStatus || 'unknown',
            productImage: item.image,
            supplierPhoto: item.supplierPhoto,
            supplierUrl: item.supplierUrl,
            design: {items: []},
            keyword: {},
          },
        },
        {esc: safeEsc, actions, compact: true},
      );
      return;
    }
    renderPaybackForecaster(
      bodyHost,
      dossier?.cashflowModel || {
        currencySymbol: item.currencySymbol || '$',
        priceUsd: item.price,
        quoteCny: item.quoteCny,
        netProfitPerUnitUsd: item.netAfterAd,
        hasMeasuredNet: item.netAfterAd != null,
        listingMonthlySales: item.sales,
        cashRequiredCny: item.cashRequiredCny,
        firstOrderQty: item.firstOrderQty,
        paybackMonthsStatic: item.paybackMonthsStatic,
      },
      {esc: safeEsc, compact: true},
    );
    if (fetchErr) {
      const note = document.createElement('div');
      note.className = 'rv-muted-sm';
      note.textContent = `注：未拉取到扩展档案（${fetchErr}），已按当前卡片实测口径展示。`;
      bodyHost.appendChild(note);
    }
  }

  function updateTabPills() {
    const pb = patentTabBadge(item, dossier);
    const cb = paybackTabBadge(item, dossier);
    const pEl = host.querySelector('#pd-badge-patent');
    const cEl = host.querySelector('#pd-badge-payback');
    if (pEl) {
      pEl.className = `badge ${pb.cls}`;
      pEl.textContent = pb.text;
    }
    if (cEl) {
      cEl.className = `badge ${cb.cls}`;
      cEl.textContent = cb.text;
    }
    host.querySelectorAll('[data-pd-tab]').forEach((b) => {
      const on = b.dataset.pdTab === activeTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
  }

  const listingUrl = resolveListingUrl(item, dossier);
  const dlUrl = reportDownloadUrl(item);
  const canOpenReport = Boolean(item.seedReportId || item.jsonRel || item.htmlRel);
  const gradeCls = item.grade === 'A' ? 'grade-a' : item.grade === 'B' ? 'grade-b' : 'grade-c';
  host.innerHTML = `<div class="pd-backdrop" data-pd-close="1" role="presentation">
    <aside class="pd-sheet" role="dialog" aria-modal="true" aria-label="${safeEsc(item.asin)} 商品详情抽屉">
      <header class="pd-header wb-between">
        <div class="wb-row wb-flex1" style="flex-wrap:nowrap;gap:10px">
          <span class="rh-grade ${gradeCls}">${safeEsc(item.grade || '可做')}</span>
          <div class="wb-flex1"><div class="wb-dim wb-trunc mono">${safeEsc(item.asin)} · ${safeEsc(pk.toUpperCase())} ${safeEsc(site)}${item.market ? ` · ${safeEsc(item.market)}` : ''}</div><h2 class="pd-head-title wb-trunc">${safeEsc(item.title || item.asin)}</h2></div>
        </div>
        <div class="wb-row" style="flex:none">${listingUrl ? `<a class="btn btn-sm btn-ink" href="${safeEsc(listingUrl)}" target="_blank" rel="noopener noreferrer">Amazon 详情页 ↗</a>` : ''}<button type="button" class="icon-btn" data-pd-close="1" aria-label="关闭抽屉">${CLOSE_SVG}</button></div>
      </header>
      <nav class="rh-tabs pd-tabs" role="tablist" aria-label="商品检验页签">
        <button type="button" role="tab" class="rh-tab" data-pd-tab="overview">商品与货源</button>
        <button type="button" role="tab" class="rh-tab" data-pd-tab="patent">专利附图与 FTO <span id="pd-badge-patent" class="badge v-chip"></span></button>
        <button type="button" role="tab" class="rh-tab" data-pd-tab="payback">回款周期预测 <span id="pd-badge-payback" class="badge v-chip"></span></button>
      </nav>
      <div class="pd-body" id="pd-tab-host"></div>
      <footer class="pd-footer wb-between">
        <div class="wb-row">${dlUrl ? `<a class="btn btn-sm btn-link-quiet" href="${safeEsc(dlUrl)}" download>下载 HTML</a>` : ''}<button type="button" class="btn btn-sm btn-link-quiet" id="pd-act-track">实盘跟进</button></div>
        <div class="wb-row"><button type="button" class="btn btn-sm btn-ghost" id="pd-act-dive">核价 Agent</button><button type="button" class="btn btn-sm btn-ghost" id="pd-act-patent">专利 Agent</button>${canOpenReport ? `<button type="button" class="btn btn-sm btn-primary" id="pd-act-report">查看完整商业报告 →</button>` : ''}</div>
      </footer>
    </aside>
  </div>`;

  updateTabPills();
  renderBody();
  host.querySelector('.pd-backdrop')?.addEventListener('click', (e) => {
    if (e.target.classList.contains('pd-backdrop') || e.target.closest('button[data-pd-close="1"]'))
      closeProductDrawer();
  });
  host.querySelectorAll('[data-pd-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      activeTab = b.dataset.pdTab;
      updateTabPills();
      renderBody();
    }),
  );
  host.querySelector('#pd-act-track')?.addEventListener('click', () => {
    closeProductDrawer();
    actions.openOutcomeDrawer?.({asin: item.asin, title: item.title, predicted: {grade: item.grade || ''}});
  });
  host.querySelector('#pd-act-dive')?.addEventListener('click', () => {
    closeProductDrawer();
    actions.askAgent?.(`帮我深挖 ${pk} ${site} ${item.asin}`, 'sourcing');
  });
  host.querySelector('#pd-act-patent')?.addEventListener('click', () => {
    closeProductDrawer();
    actions.askAgent?.(`核查 ${item.asin} 专利和侵权风险`, 'patent');
  });
  host.querySelector('#pd-act-report')?.addEventListener('click', () => {
    closeProductDrawer();
    actions.openReportViewer?.({path: item.jsonRel || item.htmlRel || '', seedId: item.seedReportId || ''});
  });

  if (loading && item.asin) {
    fetch(
      `/api/products/dossier?asin=${encodeURIComponent(item.asin)}&site=${encodeURIComponent(site)}&platform=${encodeURIComponent(pk)}`,
    )
      .then((r) => r.json())
      .then((res) => {
        if (reqId !== openSeq) return;
        if (res?.ok && res.dossier) dossier = res.dossier;
        else fetchErr = res?.error || '无扩展档案';
        loading = false;
        updateTabPills();
        renderBody();
      })
      .catch((err) => {
        if (reqId !== openSeq) return;
        fetchErr = err?.message || '网络异常';
        loading = false;
        updateTabPills();
        renderBody();
      });
  }
}
