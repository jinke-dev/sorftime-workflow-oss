// agent-cards.js — 多智能体对话流纯视觉卡片渲染器（含自动回流分析档案卡 + 卖家画像卡，全量转义防 XSS）

export const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 先全量 HTML 转义保证 0 XSS，再把模型偶发吐出的 **加粗** 和 `- ` 排成易读短句 */
export function formatAgentText(raw) {
  const safe = escHtml(raw);
  return safe
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(?:^|\s)-\s+(?=<strong>|[\u4e00-\u9fa5A-Za-z])/g, '\n• ')
    .replace(/^\n+/, '')
    .replace(/\n{2,}/g, '<br/>')
    .replace(/\n/g, '<br/>');
}

const safeHttp = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);
const AMZ_DOMAINS = {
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
const listingHrefOf = (p) => {
  const direct = safeHttp(p?.listingUrl || p?.url);
  if (direct) return direct;
  const plat = String(p?.platform || 'amazon').toLowerCase();
  const asin = String(p?.asin || '').trim();
  if ((plat === 'amazon' || !plat) && /^[A-Z0-9]{10}$/i.test(asin)) {
    return `https://www.${AMZ_DOMAINS[String(p?.site || 'US').toUpperCase()] || 'amazon.com'}/dp/${asin.toUpperCase()}`;
  }
  return null;
};

const fmtMoney = (v, u = '$') => (v == null ? '待核' : `${u}${Number(v).toFixed(v >= 100 ? 0 : 2)}`);
const fmtSales = (v) => (v == null ? '待核' : Math.round(Number(v)).toLocaleString('en-US'));
const gradeCls = (g) => (g === 'A' ? 'badge-ok' : g === 'B' ? 'badge-info' : 'badge-warn');
const toneCls = (t) =>
  t === 'ok' ? 'badge-ok' : t === 'alert' ? 'badge-bad' : t === 'warn' ? 'badge-warn' : 'badge-info';

export function renderTrace(trace = []) {
  if (!trace.length) return '';
  return `<div class="ag-trace-row">${trace
    .map((t) => {
      const cls = t.kind === 'ai' ? 'is-ai' : t.kind === 'agent' ? 'is-agent' : '';
      const prefix = t.kind === 'ai' ? '✦' : t.kind === 'agent' ? '◈' : '✓';
      return `<span class="ag-trace-chip ${cls}">${prefix} ${escHtml(t.label)}</span>`;
    })
    .join('')}</div>`;
}

export function renderProductCards(products = []) {
  if (!products.length) return '';
  return `<div class="ag-prod-grid">${products
    .map((p) => {
      const sym = p.currencySymbol || '$';
      const badgeText = p.grade ? `${p.grade}级` : p.platform && p.platform !== 'amazon' ? p.platform : p.site;
      const metric3 =
        p.grossMarginPct != null
          ? `毛利 <strong class="is-accent">${p.grossMarginPct}%</strong>`
          : p.verdict
            ? `判定 <strong>${escHtml(p.verdict)}</strong>`
            : `评论 <strong>${p.reviews ?? '待核'}</strong>`;
      const link = listingHrefOf(p);
      return `
      <div class="ag-prod-card" data-ag-prod="${escHtml(p.asin)}" role="button" tabindex="0">
        <div class="ag-prod-thumb">
          ${p.image ? `<img loading="lazy" referrerpolicy="no-referrer" src="${escHtml(p.image)}" alt="${escHtml(p.title)}" data-fallback="${escHtml(p.asin)}" />` : `<div class="photo-fallback" style="font-size:10px">${escHtml(p.asin)}</div>`}
          ${p.supplierPhoto ? `<span class="ag-prod-pip" title="1688 参考同款"><img loading="lazy" referrerpolicy="no-referrer" src="${escHtml(p.supplierPhoto)}" alt="1688" data-fallback="1688" /></span>` : ''}
        </div>
        <div class="ag-prod-info">
          <div class="ag-prod-top">
            <span class="ag-prod-title">${escHtml(p.title)}</span>
            <span class="badge ${gradeCls(p.grade)}" style="flex:none">${escHtml(badgeText)}</span>
          </div>
          <div class="ag-prod-stats">
            <span>售价 <strong>${fmtMoney(p.price, sym)}</strong></span>
            <span>月销 <strong>${fmtSales(p.sales)}</strong></span>
            <span>${metric3}</span>
          </div>
          <div class="ag-prod-actions">
            ${link ? `<a class="btn btn-sm btn-link-quiet" href="${escHtml(link)}" target="_blank" rel="noopener noreferrer">原页 ↗</a>` : ''}
            <button type="button" class="btn btn-sm btn-ghost" data-ag-detail="${escHtml(p.asin)}">详情</button>
            <button type="button" class="btn btn-sm btn-ghost" data-ag-dive="${escHtml(p.asin)}" data-ag-site="${escHtml(p.site)}" data-ag-plat="${escHtml(p.platform || 'amazon')}">核价</button>
            <button type="button" class="btn btn-sm btn-ink" data-ag-track="${escHtml(p.asin)}">跟进</button>
          </div>
        </div>
      </div>`;
    })
    .join('')}</div>`;
}

export function renderLaunchCard(launch, msgId) {
  if (!launch) return '';
  return `
    <div class="ag-launch-card">
      <div class="ag-card-head">
        <span class="ag-card-title">${escHtml(launch.title)}</span>
        <span class="badge ${launch.paid ? 'badge-warn' : 'badge-ok'}">${launch.paid ? '确认后扣分' : '0 积分'}</span>
      </div>
      <div class="ag-card-sub">${escHtml(launch.subtitle || launch.estNote || '')}</div>
      ${launch.pills?.length ? `<div class="ag-pill-row">${launch.pills.map((x) => `<span class="v-chip">${escHtml(x)}</span>`).join('')}</div>` : ''}
      <div class="ag-card-actions">
        <button type="button" class="btn btn-sm btn-primary" data-ag-launch="${escHtml(msgId)}">${launch.paid ? '确认并执行 ›' : '立即运行 ›'}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-ag-tune="${escHtml(launch.launcherTab || 'blueocean')}">去自动流水线</button>
      </div>
    </div>`;
}

export function renderArtifactCard(art) {
  if (!art) return '';
  const reportRel = art.jsonRel || art.htmlRel || art.mdRel || null;
  const kpis = Array.isArray(art.metrics) ? art.metrics.slice(0, 4) : [];
  const highlights = Array.isArray(art.highlights) ? art.highlights.slice(0, 3) : [];
  const warnings = Array.isArray(art.warnings) ? art.warnings.slice(0, 2) : [];
  return `
    <div class="ag-artifact-card">
      <div class="ag-card-head">
        <span class="ag-card-title">${escHtml(art.title || '任务结果')}</span>
        <span class="badge ${toneCls(art.verdictTone)}">${escHtml(art.verdict || '已完成')}</span>
      </div>
      ${art.subtitle ? `<div class="ag-card-sub">${escHtml(art.subtitle)}</div>` : ''}
      ${
        kpis.length
          ? `<div class="ag-kpi-strip">${kpis
              .map(
                (k) =>
                  `<div class="ag-kpi-cell"><span>${escHtml(k.label)}</span><strong class="${k.tone === 'ok' ? 'is-ok' : k.tone === 'warn' ? 'is-warn' : k.tone === 'alert' ? 'is-bad' : ''}">${escHtml(k.value)}</strong></div>`,
              )
              .join('')}</div>`
          : ''
      }
      ${highlights.length ? `<div class="ag-art-list">${highlights.map((h) => `<div>• ${escHtml(h)}</div>`).join('')}</div>` : ''}
      ${warnings.length ? `<div class="ag-art-warn">${warnings.map((w) => `<div>⚠ ${escHtml(w)}</div>`).join('')}</div>` : ''}
      <div class="ag-card-actions">
        ${reportRel ? `<button type="button" class="btn btn-sm btn-primary" data-ag-open-report="${escHtml(reportRel)}">查看完整报告</button>` : ''}
        <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="artifacts">全部档案</button>
      </div>
    </div>`;
}

export function renderProfileCard(info) {
  if (!info?.profile) return '';
  const p = info.profile;
  const tags = [
    info.tier?.label || '新手',
    `首批 ≤$${Number(p.capitalCapUsd || 500).toLocaleString('en-US')}`,
    p.factory ? '有工厂' : '无工厂',
    p.ownBrand ? '自有品牌' : p.brandAuthorized ? '品牌授权' : '无品牌',
    `推荐 ${info.recommendedMode || p.mode}`,
  ];
  return `
    <div class="ag-status-card">
      <div class="ag-card-head">
        <span class="ag-card-title">我的卖家画像 ${info.saved ? '（已记忆）' : '（默认）'}</span>
        <button type="button" class="btn btn-sm btn-ghost" data-ag-open-profile="1">编辑画像</button>
      </div>
      <div class="ag-pill-row">${tags.map((t) => `<span class="v-chip">${escHtml(t)}</span>`).join('')}</div>
      ${info.reasons?.length ? `<div class="ag-card-sub">${escHtml(info.reasons.slice(0, 2).join('；'))}</div>` : ''}
    </div>`;
}

export function renderBalanceCard(balance) {
  if (!balance) return '';
  return `
    <div class="ag-status-card">
      <div class="ag-card-head">
        <span class="ag-card-title">Sorftime 账户余额</span>
        <span class="badge ${balance.ok ? 'badge-ok' : 'badge-warn'}">${balance.ok ? '0 积分实时' : '暂未获取'}</span>
      </div>
      <div class="ag-balance-num mono">
        ${balance.ok && balance.creditLeft != null ? Number(balance.creditLeft).toLocaleString('en-US') : '—'}
        <span>积分</span>
      </div>
      ${balance.error ? `<div class="ag-card-sub">${escHtml(balance.error)}</div>` : ''}
    </div>`;
}

export function renderSetupCard(setup) {
  if (!setup) return '';
  const row = (label, ok, extra) =>
    `<div class="ag-status-item"><span>${escHtml(label)}</span><span class="badge ${ok ? 'badge-ok' : 'badge-warn'}">${escHtml(ok ? extra || '已就绪' : '待配置')}</span></div>`;
  return `
    <div class="ag-status-card">
      <div class="ag-card-head">
        <span class="ag-card-title">通道健康体检</span>
        <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="config">去设置</button>
      </div>
      <div class="ag-status-grid">
        ${row('MCP 取数', setup.mcpReady, '在线')}
        ${row('CLI 工具', setup.cliReady, '就绪')}
        ${row('AI 顾问', setup.aiReady, setup.localModel || setup.cloudModel || '在线')}
        ${row('本地安全', true, '仅本机')}
      </div>
    </div>`;
}

export function renderScoreboardCard(sb) {
  if (!sb) return '';
  return `
    <div class="ag-status-card">
      <div class="ag-card-head">
        <span class="ag-card-title">我的实盘战绩</span>
        <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="scoreboard">查看实盘</button>
      </div>
      <div class="ag-status-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <div class="ag-status-item"><span>已跟进</span><strong>${sb.trackedCount} 款</strong></div>
        <div class="ag-status-item"><span>已闭环</span><strong>${sb.closedCount} / 5</strong></div>
      </div>
      <div class="ag-card-sub">${sb.calibrationReady && sb.winRatePct != null ? `当前真实胜率 ${sb.winRatePct}%` : '攒够 5 笔真实拿样/上架闭环后，自动计算真实胜率。'}</div>
    </div>`;
}

export function renderLiveCard(live) {
  if (!live) return '';
  const dots = Array.from({length: 6}, (_, i) => {
    const cls = i < live.activeNode ? 'is-done' : i === live.activeNode ? 'is-active' : '';
    return `<span class="${cls}"></span>`;
  }).join('');
  return `
    <div class="ag-live-card">
      <div class="ag-card-head">
        <span class="ag-card-title">${escHtml(live.title || `${live.command} 执行中`)}</span>
        <span class="badge ${live.status === 'completed' ? 'badge-ok' : live.status === 'failed' ? 'badge-warn' : 'badge-info'}">${escHtml(live.status === 'completed' ? '已完成' : live.status === 'failed' ? '已中止' : '运行中')}</span>
      </div>
      <div class="ag-live-dots">${dots}</div>
      <div class="ag-card-actions">
        <button type="button" class="btn btn-sm btn-ghost" data-ag-console="1">查看实时终端</button>
        ${live.status === 'completed' ? '<button type="button" class="btn btn-sm btn-primary" data-ag-goto="artifacts">查看回流档案</button>' : ''}
      </div>
    </div>`;
}

export function renderSuggestions(suggestions = []) {
  if (!suggestions.length) return '';
  return `<div class="ag-suggestions">${suggestions
    .map((raw) => {
      const s = typeof raw === 'string' ? {label: raw, prompt: raw} : raw;
      const handoff = Boolean(s.targetAgent);
      return `<button type="button" class="ag-sugg-btn ${handoff ? 'is-handoff' : ''}" data-ag-sugg="${escHtml(s.prompt)}" data-ag-target="${escHtml(s.targetAgent || '')}">${escHtml(s.label)}</button>`;
    })
    .join('')}</div>`;
}

export function renderMessageInner(m) {
  if (m.role === 'user') return `<div class="ag-msg-user">${escHtml(m.text)}</div>`;
  const bubbleContent = m.text
    ? `${formatAgentText(m.text)}${m.streaming ? '<span class="ag-cursor" aria-hidden="true"></span>' : ''}`
    : m.streaming
      ? '<span class="ag-thinking"><span class="ag-think-mark" aria-hidden="true">✳</span> 正在调用 MCP / CLI 工具并编排…</span>'
      : '';
  const cards = m.cards || {};
  return `
    <div class="ag-msg-ai">
      ${renderTrace(m.trace)}
      ${bubbleContent ? `<div class="ag-bubble-ai">${bubbleContent}</div>` : ''}
      ${renderProfileCard(cards.profile)}
      ${renderBalanceCard(cards.balance)}
      ${renderSetupCard(cards.setup)}
      ${renderScoreboardCard(cards.scoreboard)}
      ${renderArtifactCard(cards.artifact)}
      ${renderProductCards(cards.products)}
      ${renderLaunchCard(cards.launch, m.id)}
      ${renderLiveCard(m.live)}
      ${!m.streaming ? renderSuggestions(m.suggestions) : ''}
    </div>`;
}
