// stage-stream.js — Ramp #7/#2 首页「指挥台」骨架、洁净数据表、中文确认弹窗翻译与执行流状态分类器
import {bindInsightsGrid, hasMeasuredNetOf, listingHrefOf, patentBucketOf} from './home-charts.js';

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

export const CMD_LABELS = {
  blueocean: '亚马逊蓝海选品',
  select: '全平台自动选品',
  dive: '单品核价与排雷',
  stage: '单品环节诊断',
  market: '市场与原声体检',
  brief: '日报快照',
  heartbeat: '系统状态体检',
  'ollama-pull': '下载本地模型',
  'install-cli': '安装 Sorftime CLI',
};

const kv = (str) => Object.fromEntries(str.split(',').map((p) => p.split(':')));
const SITE_ZH = kv(
  'US:美国,GB:英国,DE:德国,JP:日本,CA:加拿大,FR:法国,IT:意大利,ES:西班牙,MX:墨西哥,AU:澳洲,IN:印度,BR:巴西,AE:阿联酋,SA:沙特,SG:新加坡,MY:马来,TH:泰国,VN:越南,PH:菲律宾,ID:印尼,TW:台湾,EU:欧洲',
);
const PLAT_ZH = kv('amazon:Amazon,tiktok:TikTok Shop,temu:Temu,shopee:Shopee,walmart:Walmart');
const FLAG_ZH = kv(
  'site:站点,platform:平台,budget-cny:预算,want:目标数量,mode:打法,reuse-days:缓存复用,credit-budget:积分上限,capital-cap:单品上限,markets:扫描类目,max:调用上限,deep:核价深挖,directions:方向词,term:方向词,id:商品编号,preset:选品路线,budget:测款预算,keyword:关键词,source-keyword:1688 关键词,image:以图搜货,review-max:最高评论,sales-min:最低月销,sales-floor:最低月销,price-min:最低售价,price-max:最高售价,resume-run:断点续跑,profile-text:画像补充,assume-weight-kg:预估重量,assume-ad-share:预估广告占比,temu-supply-price:Temu 供货价,no-supply:跳过 1688,no-patent:跳过专利,no-reviews:跳过差评,image-similar:以图找同款,buyer-questions:买家高频提问,sales-history:官方逐日销量,brand-profile:品牌画像,supply-chain:有供应链,design:能改款,content:能拍图,certification:能办认证',
);
const BOOL_FLAGS = new Set(
  'no-supply,no-patent,no-reviews,image-similar,buyer-questions,sales-history,brand-profile,supply-chain,design,content,certification'.split(
    ',',
  ),
);

function fmtFlagVal(k, raw) {
  const v = String(raw ?? '').trim();
  const n = Number(v);
  if (k === 'site') return SITE_ZH[v.toUpperCase()] ? `${SITE_ZH[v.toUpperCase()]} (${v.toUpperCase()})` : v;
  if (k === 'platform') return PLAT_ZH[v.toLowerCase()] || v;
  if (k === 'budget-cny' || k === 'temu-supply-price') return Number.isFinite(n) ? `¥${n.toLocaleString('en-US')}` : v;
  if (k === 'capital-cap' || k === 'budget' || k === 'price-min' || k === 'price-max')
    return Number.isFinite(n) ? `$${n.toLocaleString('en-US')}` : v;
  if (k === 'want') return `${v} 款`;
  if (k === 'reuse-days') return v === '0' ? '不复用' : `${v} 天`;
  if (k === 'credit-budget') return Number.isFinite(n) ? `${n.toLocaleString('en-US')} 积分` : v;
  if (k === 'deep') return v === '0' ? '关闭' : `${v} 款`;
  if (k === 'markets') return `${v} 个类目`;
  if (k === 'max') return `${v} 次`;
  if (k === 'assume-weight-kg') return `${v} kg`;
  if (k === 'assume-ad-share') return `${v}%`;
  return v;
}

/** 将确认弹窗中的原始 CLI 命令与参数翻译为卖家可读的中文键值徽章 */
export function buildConfirmPreviewHtml(p, esc = escHtml) {
  const argv = p?.argv || [];
  const badges = [];
  for (let i = 0; i < argv.length; i += 1) {
    const tok = String(argv[i] || '');
    if (!tok.startsWith('--')) continue;
    const eq = tok.indexOf('=');
    const key = eq >= 0 ? tok.slice(2, eq) : tok.slice(2);
    let val = eq >= 0 ? tok.slice(eq + 1) : null;
    if (eq < 0 && argv[i + 1] != null && !String(argv[i + 1]).startsWith('--') && !BOOL_FLAGS.has(key)) {
      val = String(argv[++i]);
    }
    const label = FLAG_ZH[key] || key;
    if (BOOL_FLAGS.has(key) && (val == null || val === '1' || val === 'true')) {
      badges.push(`<span class="confirm-kv"><span class="ck-solo">${esc(label)}</span></span>`);
    } else if (val != null && val !== '') {
      badges.push(
        `<span class="confirm-kv"><span class="ck-k">${esc(label)}</span><span class="ck-v">${esc(fmtFlagVal(key, val))}</span></span>`,
      );
    } else {
      badges.push(`<span class="confirm-kv"><span class="ck-solo">${esc(label)}</span></span>`);
    }
  }
  const cmdZh = CMD_LABELS[p?.command] || p?.command || '执行任务';
  return `
    <div class="confirm-summary-bar">
      <span class="badge ${p?.paid ? 'badge-warn' : 'badge-ok'}">${p?.paid ? '确认后扣积分' : '0 积分'}</span>
      <strong class="confirm-cmd">${esc(cmdZh)}</strong>
    </div>
    <div class="confirm-est">${esc(p?.estNote || '')}</div>
    ${badges.length ? `<div class="confirm-params">${badges.join('')}</div>` : ''}
    <details class="details-cmd"><summary>查看原始命令行</summary><pre class="md-view" style="max-height:96px;margin:6px 0 0">${esc(p?.cliPreview || '')}</pre></details>`;
}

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
  if (/report\.html|蓝海\.md|写入[：:]|记分牌|产物[：:]|汇总[：:]|completed|已完成/i.test(s)) stageIdx = 5;
  else if (/专利|FTO|外观|商标|权利要求|patent|USPTO|红牌/i.test(s)) stageIdx = 4;
  else if (/1688|到岸|成本|利润|算账|预算|供货价|offer|dive/i.test(s)) stageIdx = 3;
  else if (/入口|候选|蓝海|过闸|探索抽查|批次[：:]|筛选|pick/i.test(s)) stageIdx = 2;
  else if (/隐赚|竞品|评论|榜单|potential|同款|review/i.test(s)) stageIdx = 1;
  else if (/方向词|类目|市场|preflight|余额|目标反推|category|基线|知识库/i.test(s) || command === 'market')
    stageIdx = 0;

  let severity = 'info';
  if (/红牌|淘汰品|高度相似|专利拦截|冲突|失败|错误|error|fatal|exception|exit=[1-9]/i.test(s)) severity = 'alert';
  else if (/提醒|待核|缺口|疑似错配|未返回|警告|warn|insufficient|跳过|暂停/i.test(s)) severity = 'warn';
  else if (/通过|合格|完成|cleared|A 级|GRADE A|已登记|ready/i.test(s)) severity = 'pass';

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
    const c =
      sev === 'alert'
        ? 'is-alert'
        : sev === 'warn'
          ? 'is-warn'
          : i === activeNode && mode === 'live'
            ? 'is-active'
            : i <= completedMax || mode === 'done'
              ? 'is-done'
              : '';
    return `<span class="seg-bar ${c}"></span>`;
  }).join('');
  const action =
    canOpenReport && mode === 'done'
      ? '<button class="btn btn-sm btn-ink" type="button" id="btn-stream-report">查看报告</button>'
      : mode === 'live'
        ? '<button class="btn btn-sm btn-ghost" type="button" id="btn-live-logs">查看日志</button>'
        : '';
  return `<div class="visual-pulse-bar is-active-mode tone-${escHtml(tone)}" aria-live="polite"><div class="pulse-left"><span class="pulse-status-pill">${escHtml(label)}</span><span class="pulse-title">${escHtml(title || node.desc)}</span></div><div class="pulse-center"><div class="seg-meter">${segs}</div></div><div class="pulse-right">${action}</div></div>`;
}

export function fmtSplitNum(num, {prefix = '', suffix = '', decimals = 1} = {}) {
  const n = Number(num);
  if (!Number.isFinite(n)) return '—';
  const [intRaw, dec] = Math.abs(n).toFixed(decimals).split('.');
  const body = `${n < 0 ? '-' : ''}${escHtml(prefix)}${Number(intRaw).toLocaleString('en-US')}`;
  return decimals > 0 ? `${body}<span class="num-dec">.${dec}${escHtml(suffix)}</span>` : `${body}${escHtml(suffix)}`;
}

const PATENT_LABELS = {cleared: '已清', notes: '有提醒', pending: '待核'};
const CHECK_SVG =
  '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.2"/><path d="m5.5 8.1 1.7 1.7 3.4-3.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ALERT_SVG =
  '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.2"/><path d="M8 5.2v3.3M8 10.9h.01" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
const CHEV_SVG =
  '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.75 4.5 3.25 3.25 3.25-3.25" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderPatentCellHtml(p) {
  const isRed = String(p.ftoLevel || '').toUpperCase() === 'RED';
  const bucket = patentBucketOf(p);
  const [cls, ico, txt] = isRed
    ? ['is-bad', ALERT_SVG, '高警示']
    : bucket === 'cleared'
      ? ['is-ok', CHECK_SVG, '已清']
      : bucket === 'notes'
        ? ['is-warn', ALERT_SVG, '有提醒']
        : ['is-muted', ALERT_SVG, '待核'];
  return `<button type="button" class="rh-patent-btn ${cls}" data-open-patent="${escHtml(p.asin)}" title="点击查看专利附图与 FTO">${ico}${txt}</button>`;
}

function renderPickRowHtml(p) {
  const grade = String(p.grade || 'C').toUpperCase();
  const title = String(p.title || p.asin || '未命名商品');
  const margin = Number(p.grossMarginPct);
  const hasMargin = Number.isFinite(margin) && margin > 0;
  const sym = p.currencySymbol || '$';
  const priceText = Number.isFinite(Number(p.price)) ? `${escHtml(sym)}${Number(p.price).toFixed(2)}` : '待核';
  const salesText = Number.isFinite(Number(p.sales)) ? Math.round(Number(p.sales)).toLocaleString('en-US') : '—';
  const netHtml = hasMeasuredNetOf(p)
    ? `<span class="rh-num mono">${escHtml(sym)}${Number(p.netAfterAd).toFixed(2)}</span>`
    : '<span class="rh-muted">待核</span>';
  const thumb = p.image
    ? `<img class="rh-thumb" src="${escHtml(p.image)}" alt="${escHtml(title.slice(0, 40))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
    : `<span class="rh-thumb rh-thumb-empty">${escHtml(String(p.site || 'US'))}</span>`;
  const href = listingHrefOf(p);
  const extLbl = String(p.platform || 'amazon').toLowerCase() === 'amazon' ? 'Amazon ↗' : '原页 ↗';
  const link = href
    ? `<a class="rh-ext-link" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer" data-ext-link="1">${extLbl}</a>`
    : '<span class="rh-muted">—</span>';

  return `
    <tr class="rh-row" data-asin="${escHtml(p.asin)}" tabindex="0" role="button" aria-label="查看 ${escHtml(p.asin)} 详情">
      <td class="rh-cell-prod">${thumb}<div class="rh-prod-text"><div class="rh-prod-title">${escHtml(title)}</div><div class="rh-prod-meta">${escHtml([p.asin, p.site || 'US', p.market || ''].filter(Boolean).join(' · '))}</div></div></td>
      <td><span class="rh-grade grade-${escHtml(grade.toLowerCase())}">${escHtml(grade)}</span></td>
      <td><div class="rh-margin-val mono">${hasMargin ? `${margin.toFixed(1)}%` : '待核'}</div><div class="rh-bar-track"><span class="rh-bar-fill" style="width:${(hasMargin ? Math.max(4, Math.min(100, margin)) : 0).toFixed(1)}%"></span></div></td>
      <td class="is-right rh-num mono">${priceText}</td>
      <td class="is-right rh-num mono">${escHtml(salesText)}</td>
      <td class="is-right">${netHtml}</td>
      <td class="is-right">${renderPatentCellHtml(p)}</td>
      <td class="rh-cell-link">${link}</td>
    </tr>`;
}

export function bindOverviewTable(root, products, actions) {
  const list = Array.isArray(products) ? products : [];
  const uiState = {grade: 'all', site: 'all', patent: 'all', query: '', chartMode: 'line'};
  const q = (sel) => root.querySelector(sel);
  const [tbody, chipsEl, countEl, searchEl, gradeSel, siteSel, patentSel] = [
    '#hp-tbody',
    '#rh-active-chips',
    '#hp-count-label',
    '#hp-search',
    '#hp-grade-select',
    '#hp-site-select',
    '#hp-patent-select',
  ].map(q);

  const getFiltered = () => {
    const kw = uiState.query.trim().toLowerCase();
    return list.filter((p) => {
      if (uiState.grade !== 'all' && String(p.grade || '').toUpperCase() !== uiState.grade) return false;
      if (uiState.site !== 'all' && String(p.site || '').toUpperCase() !== uiState.site) return false;
      if (uiState.patent !== 'all' && patentBucketOf(p) !== uiState.patent) return false;
      if (kw && !`${p.asin || ''} ${p.title || ''} ${p.market || ''} ${p.site || ''}`.toLowerCase().includes(kw))
        return false;
      return true;
    });
  };

  const syncSel = (sel, val) => {
    if (!sel) return;
    if (sel.value !== val) sel.value = val;
    const lbl = sel.closest('.rh-slice-field')?.querySelector('.rh-sel-text');
    if (lbl && sel.selectedOptions?.[0]) lbl.textContent = sel.selectedOptions[0].textContent;
  };

  let insightsCtrl = {refresh() {}};

  const renderChips = () => {
    if (!chipsEl) return;
    const pills = [
      uiState.grade !== 'all' && ['grade', '等级', `${uiState.grade} 级`],
      uiState.site !== 'all' && ['site', '站点', uiState.site],
      uiState.patent !== 'all' && ['patent', '专利', PATENT_LABELS[uiState.patent] || uiState.patent],
      uiState.query.trim() && ['query', '关键词', uiState.query.trim()],
    ].filter(Boolean);
    chipsEl.hidden = !pills.length;
    chipsEl.innerHTML = `${pills.map(([k, l, v]) => `<button class="ramp-dual-pill" type="button" data-clear="${k}"><span class="rdp-k">${escHtml(l)}</span><span class="rdp-v">${escHtml(v)}</span><span class="rdp-x" aria-hidden="true">×</span></button>`).join('')}${pills.length > 1 ? '<button class="rdp-clear-all" type="button" data-clear="all">清空筛选</button>' : ''}`;
    chipsEl.querySelectorAll('[data-clear]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.clear;
        if (k === 'all' || k === 'grade') uiState.grade = 'all';
        if (k === 'all' || k === 'site') uiState.site = 'all';
        if (k === 'all' || k === 'patent') uiState.patent = 'all';
        if (k === 'all' || k === 'query') {
          uiState.query = '';
          if (searchEl) searchEl.value = '';
        }
        syncAll();
      }),
    );
  };

  const bindRows = () => {
    tbody?.querySelectorAll('[data-ext-link]').forEach((a) => a.addEventListener('click', (e) => e.stopPropagation()));
    tbody?.querySelectorAll('[data-open-patent]').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = list.find((x) => x.asin === btn.dataset.openPatent);
        if (item) actions.openProductModal(item, 'patent');
      }),
    );
    tbody?.querySelectorAll('.rh-row').forEach((row) => {
      const open = () => {
        const item = list.find((x) => x.asin === row.dataset.asin);
        if (item) actions.openProductModal(item, 'overview');
      };
      row.addEventListener('click', (e) => !e.target.closest('a, button') && open());
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  };

  const syncAll = () => {
    const items = getFiltered();
    if (tbody)
      tbody.innerHTML = items.length
        ? items.map(renderPickRowHtml).join('')
        : '<tr><td colspan="8" class="rh-empty">没有符合当前筛选条件的精选商品</td></tr>';
    if (countEl) countEl.textContent = `${items.length} / ${list.length} 款`;
    syncSel(gradeSel, uiState.grade);
    syncSel(siteSel, uiState.site);
    syncSel(patentSel, uiState.patent);
    renderChips();
    bindRows();
    insightsCtrl.refresh();
  };

  insightsCtrl = bindInsightsGrid(root, list, getFiltered, uiState, actions, syncAll);
  searchEl?.addEventListener('input', () => {
    uiState.query = searchEl.value;
    syncAll();
  });
  gradeSel?.addEventListener('change', () => {
    uiState.grade = gradeSel.value || 'all';
    syncAll();
  });
  siteSel?.addEventListener('change', () => {
    uiState.site = siteSel.value || 'all';
    syncAll();
  });
  patentSel?.addEventListener('change', () => {
    uiState.patent = patentSel.value || 'all';
    syncAll();
  });
  bindRows();
}

export function buildOverviewHtml({products = [], productsCount = 0}) {
  const list = Array.isArray(products) ? products : [];
  const totalCount = productsCount || list.length;
  const sites = [...new Set(list.map((p) => String(p.site || '').toUpperCase()).filter(Boolean))];
  const sel = (id, label, opts) =>
    `<div class="rh-slice-field"><label for="${id}">${label}</label><div class="rh-sel-display"><span class="rh-sel-text">${opts[0][1]}</span>${CHEV_SVG}</div><select class="rh-sel-native" id="${id}">${opts.map(([v, t]) => `<option value="${escHtml(v)}">${escHtml(t)}</option>`).join('')}</select></div>`;

  return `
    <div class="ramp-home">
      <header class="rh-header">
        <div><div class="rh-crumb">Sorftime</div><h1 class="rh-title">指挥台</h1></div>
        <div class="rh-header-right">
          <form id="ask-form" class="rh-ask-bar" role="search">
            <span class="rh-ask-spark" aria-hidden="true">✳</span>
            <input id="ask-input" type="text" autocomplete="off" aria-label="问 AI 选品、查专利或测算回款" placeholder="问 AI 选品、查专利或测算回款…" />
            <button class="rh-ask-go" type="submit" aria-label="发送给 AI">→</button>
          </form>
          <button class="rh-btn rh-btn-primary" type="button" data-goto="launcher">新建选品</button>
        </div>
      </header>
      <div id="stream-strip" class="rh-stream-host"></div>
      <section id="rh-bento-host" class="rh-bento-section" aria-label="核心洞察概览"></section>
      <section class="rh-table-section" aria-label="严选可做商品">
        <div class="rh-table-head rh-table-toolbar">
          <div class="rh-filter-left">
            <div class="rh-search-inline">
              <svg class="ico" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.25" /><path d="m13.2 13.2 3.3 3.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" /></svg>
              <input id="hp-search" type="search" aria-label="筛选 ASIN、品名或类目" placeholder="筛选 ASIN / 品名 / 类目…" />
            </div>
            ${sel('hp-grade-select', '等级', [
              ['all', '全部等级'],
              ['A', 'A 级'],
              ['B', 'B 级'],
              ['C', 'C 级'],
            ])}
            ${sel('hp-site-select', '站点', [['all', '全部站点'], ...sites.map((s) => [s, s])])}
            ${sel('hp-patent-select', '专利', [
              ['all', '全部状态'],
              ['cleared', '已清'],
              ['notes', '有提醒'],
              ['pending', '待核'],
            ])}
          </div>
          <div class="rh-table-right">
            <span class="rh-count-pill mono" id="hp-count-label">${totalCount} / ${totalCount} 款</span>
            <button class="rh-more-link" type="button" data-goto="reports">进入完整选品库 →</button>
          </div>
        </div>
        <div class="rh-active-chips" id="rh-active-chips" hidden></div>
        <div class="rh-table-wrap">
          <table class="rh-table rh-home-table">
            <thead><tr><th>商品</th><th>等级</th><th>毛利率</th><th class="is-right">售价</th><th class="is-right">月销</th><th class="is-right">单件净利</th><th class="is-right">专利初筛</th><th class="is-right">原页</th></tr></thead>
            <tbody id="hp-tbody">${list.length ? list.map(renderPickRowHtml).join('') : '<tr><td colspan="8" class="rh-empty">暂无过闸商品</td></tr>'}</tbody>
          </table>
        </div>
      </section>
    </div>`;
}
