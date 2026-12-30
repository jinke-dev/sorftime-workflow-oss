// views-agent.js — Sorftime 多专属 AI Agent 团队编排台（8 位专属 Agent + 独立对话线程 + 跨 Agent 一键交接）

const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 先全量 HTML 转义保证 0 XSS，再把模型偶发吐出的 **加粗** 和 `- ` 列表项排成圆润易读的排版 */
function formatAgentText(raw) {
  const safe = escHtml(raw);
  return safe
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(?:^|\s)-\s+(?=<strong>|[\u4e00-\u9fa5A-Za-z])/g, '\n• ')
    .replace(/^\n+/, '')
    .replace(/\n{2,}/g, '<br/>')
    .replace(/\n/g, '<br/>');
}

const fmtMoney = (v, u = '$') => (v == null ? '待核' : `${u}${Number(v).toFixed(v >= 100 ? 0 : 2)}`);
const fmtSales = (v) => (v == null ? '待核' : Math.round(Number(v)).toLocaleString('en-US'));
const gradeCls = (g) => (g === 'A' ? 'badge-ok' : g === 'B' ? 'badge-info' : 'badge-warn');

const ICONS = {
  star: '<path d="M12 2.5C13 8 16 11 21.5 12C16 13 13 16 12 21.5C11 16 8 13 2.5 12C8 11 11 8 12 2.5Z" fill="currentColor"/>',
  cube: '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M12 12 19 7.5M12 12v8.5M12 12 5 7.5" stroke="currentColor" stroke-width="1.35" opacity="0.72"/>',
  globe:
    '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 12h17M12 3.5c2.6 2.7 3.8 5.5 3.8 8.5s-1.2 5.8-3.8 8.5M12 3.5C9.4 6.2 8.2 9 8.2 12s1.2 5.8 3.8 8.5" stroke="currentColor" stroke-width="1.4" opacity="0.8"/>',
  search:
    '<circle cx="11" cy="11" r="6" stroke="currentColor" stroke-width="1.65"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
  chart:
    '<path d="M5 18V10M10 18V6M15 18v-5M20 18V8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>',
  tag: '<path d="M4 12.2V5.5a1.5 1.5 0 0 1 1.5-1.5h6.7l7.3 7.3a1.5 1.5 0 0 1 0 2.1l-6.1 6.1a1.5 1.5 0 0 1-2.1 0L4 12.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/>',
  shield:
    '<path d="M12 3.5 18.5 6v5.2c0 4.2-2.8 7.6-6.5 9.3-3.7-1.7-6.5-5.1-6.5-9.3V6L12 3.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m9.2 12 2 2 3.8-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  chat: '<path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H11l-4 4v-4H7.5A2.5 2.5 0 0 1 5 12.5v-6Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
};

const iconSvg = (name, size = 16) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true">${ICONS[name] || ICONS.star}</svg>`;

export const AGENTS = [
  {
    id: 'orchestrator',
    name: '总控选品 Agent',
    tag: '多智能体编排总控',
    icon: 'star',
    placeholder: '一句话派任务：预算10万选3个美国蓝海品，或直接查库里好品…',
    welcomeTitle: '今天想派哪个',
    welcomeAccent: '智能体干活？',
    welcomeDesc: '总控会自动识别意图、联动本地选品库与积分精算，并一键转交专项 Agent',
    starters: [
      ['💎', '调度 蓝海掘金 Agent', '预算 10 万 · 自动留 500 积分保底', '预算10万帮我选美国站3个蓝海品'],
      ['📦', '查本地高毛利商品', '拉出带实图与 1688 同款的真品', '看看我选品库里毛利率最高的 3 个商品'],
      ['⚡', '查余额与通道状态', '0 积分秒看剩余积分与 AI 状态', '查一下当前余额和系统状态'],
      ['📊', '查看我的实盘胜率', '核对跟进与闭环战绩', '看看我的实盘和记分牌情况'],
    ],
  },
  {
    id: 'blueocean',
    name: '蓝海掘金 Agent',
    tag: '6 关全自动流水线',
    icon: 'cube',
    placeholder: '说站点、预算和数量，例如：德国站 5 个 宠物方向…',
    welcomeTitle: '全自动 6 关',
    welcomeAccent: '蓝海掘金',
    welcomeDesc: '传统专业版做不到的端到端编排：隐赚榜反推 → 1688 核价 → 专利初筛 → 实图画廊',
    starters: [
      ['🇺🇸', '美国站稳健 3 款', '预算 10 万 · 全能力覆盖', '预算10万帮我选美国站3个蓝海品'],
      ['🇬🇧', '英国站轻试水 3 款', '预算 5 万 · 无美国专利', '预算5万帮我选英国站3个蓝海品'],
      ['🇩🇪', '德国站精品 5 款', '预算 20 万 · 多选对比', '预算20万帮我选德国站5个精品蓝海品'],
      ['🐾', '宠物方向专项挖掘', '按方向词反推细分机会', '美国站 3 个 "pet supplies"'],
    ],
  },
  {
    id: 'crossplatform',
    name: '跨平台选品 Agent',
    tag: '5 平台 · 33 站点全覆盖',
    icon: 'globe',
    placeholder: '说平台、站点或产品词，例如：TikTok 美国蓝海达人、Shopee 新加坡、日本亚马逊…',
    welcomeTitle: '5 大平台 · 33 站点',
    welcomeAccent: '全自动跨站选品',
    welcomeDesc: '覆盖 TikTok Shop / Temu / Shopee / Walmart 与 Amazon 日本/加/欧/澳等全部 11 个其余站点',
    starters: [
      ['🎵', 'TikTok 美国站蓝海达人', '畅销榜 + 达人视频证据', 'TikTok 美国站蓝海达人选品'],
      ['🛍️', 'Temu 美国站低评蓝海', '畅销榜高销低评初筛', 'Temu 美国站蓝海选品'],
      ['🧡', 'Shopee 新加坡趋势新品', '东南亚主力站快扫', 'Shopee 新加坡站蓝海选品'],
      ['🇯🇵', 'Amazon 日本站小而美', '非美英德自动切畅销榜', '日本站亚马逊小而美蓝海选品'],
    ],
  },
  {
    id: 'dive',
    name: '单品深挖 Agent',
    tag: '核价 · 利润 · 排雷',
    icon: 'search',
    placeholder: '直接粘贴 ASIN，例如 B0GCDJQZPV，我帮你串完核价排雷…',
    welcomeTitle: '贴一个 ASIN',
    welcomeAccent: '自动全检',
    welcomeDesc: '自动串起 1688 找同款、FBA 官方体积重/头程/关税净利精算与专利初筛',
    starters: [
      ['🔍', '推荐库里可深挖好品', '先看实图候选再一键深挖', '推荐几款库里值得深挖的商品'],
      ['📦', '深挖第一款真品', '直接查核价与利润账本', '__SAMPLE_ASIN__'],
      ['🛡️', '同时查专利与侵权', '核查外观与发明专利初筛', '__SAMPLE_PATENT__'],
      ['💰', '查当前可用积分', '确认余额后再跑单品全检', '查一下当前余额'],
    ],
  },
  {
    id: 'category',
    name: '类目体检 Agent',
    tag: '对话式类目评估',
    icon: 'chart',
    placeholder: '直接发一个产品词，例如：cat litter mat 或 desk organizer…',
    welcomeTitle: '发一个产品词',
    welcomeAccent: '秒出体检',
    welcomeDesc: '不用进传统大报表，直接评估市场体量、垄断度、新品门槛与近 3 月走势',
    starters: [
      ['📈', '体检猫砂垫类目', '看垄断度与低评高销真空', 'cat litter mat'],
      ['🗂️', '体检桌面收纳类目', '看评论门槛与均价带', 'desk organizer'],
      ['🧘', '看瑜伽垫销量走势', '排查近 3 月拐点与波动', 'yoga mat 走势'],
      ['🧺', '体检洗衣篮类目', '核查细分类目体量', 'laundry basket'],
    ],
  },
  {
    id: 'keyword',
    name: '关键词掘词 Agent',
    tag: '热度 · 出价 · 长尾',
    icon: 'tag',
    placeholder: '发一个核心词，例如：silicone baking mat 或 dog car seat…',
    welcomeTitle: '输入核心词',
    welcomeAccent: '自动掘词',
    welcomeDesc: '一键编排月搜索量、建议出价、点击转化率与高潜力长尾词方案',
    starters: [
      ['🔎', '挖烘焙垫关键词', '搜索量与转化率全览', 'silicone baking mat'],
      ['🚗', '挖车载狗垫长尾词', '看建议出价与蓝海词', 'dog car seat'],
      ['☕', '挖旅行马克杯热词', '评估头部流量竞争', 'travel mug'],
      ['🇩🇪', '查德国站猫砂垫词', '跨站点验证关键词热度', '德国站 cat litter mat'],
    ],
  },
  {
    id: 'patent',
    name: '专利排雷 Agent',
    tag: '合规风控初筛',
    icon: 'shield',
    placeholder: '输入产品词或 ASIN 排查外观/发明专利（初筛非法律意见）…',
    welcomeTitle: '开模备货前',
    welcomeAccent: '先排雷',
    welcomeDesc: '按关键词或 ASIN 初筛专利命中与受限类目（仅作底稿，不是正式法律意见）',
    starters: [
      ['🧲', '排查磁吸手机支架', '关键词专利初筛', 'magnetic phone mount'],
      ['💡', '排查 LED 台灯合规', '检查受限类目与专利', 'led desk lamp'],
      ['👶', '排查婴儿牙胶风险', '重点留意认证与外观专利', 'baby teether'],
      ['🔎', '核查库内单品专利', '直连 ASIN 复核风险', '__SAMPLE_PATENT__'],
    ],
  },
  {
    id: 'insight',
    name: '买家洞察 Agent',
    tag: 'Reddit · 跨国偏好',
    icon: 'chat',
    placeholder: '发产品词挖海外真实吐槽，或说「对比美英德偏好 产品词」…',
    welcomeTitle: '专业版没有的',
    welcomeAccent: '海外原声',
    welcomeDesc: '直连 Reddit / Quora 真实买家吐槽与美英德跨国审美偏好证据包',
    starters: [
      ['🗣️', '挖洗衣篮海外吐槽', 'Reddit / Quora 真实痛点', 'laundry basket'],
      ['☕', '挖咖啡磨豆机抱怨', '发现现有产品缺陷线索', 'coffee grinder'],
      ['🌍', '对比美英德雨伞偏好', '跨国审美与卖点差异', '对比美英德三国买家偏好 "umbrella"'],
      ['💺', '挖办公椅差评灵感', '找微创新功能切入点', 'office chair'],
    ],
  },
];

function attachImgFallback(container) {
  container.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener(
      'error',
      () => {
        const box = document.createElement('div');
        box.className = 'photo-fallback';
        box.style.fontSize = '10px';
        box.textContent = img.dataset.fallback || '无图';
        img.replaceWith(box);
      },
      {once: true},
    );
  });
}

function renderTrace(trace = []) {
  if (!trace.length) return '';
  return `<div class="ag-trace-row">${trace
    .map((t) => {
      const cls = t.kind === 'ai' ? 'is-ai' : t.kind === 'agent' ? 'is-agent' : '';
      const prefix = t.kind === 'ai' ? '✦' : t.kind === 'agent' ? '◈' : '✓';
      return `<span class="ag-trace-chip ${cls}">${prefix} ${escHtml(t.label)}</span>`;
    })
    .join('')}</div>`;
}

function renderProductCards(products = []) {
  if (!products.length) return '';
  return `<div class="ag-prod-grid">${products
    .map(
      (p) => `
      <div class="ag-prod-card" data-ag-prod="${escHtml(p.asin)}" role="button" tabindex="0">
        <div class="ag-prod-thumb">
          ${p.image ? `<img loading="lazy" referrerpolicy="no-referrer" src="${escHtml(p.image)}" alt="${escHtml(p.title)}" data-fallback="${escHtml(p.asin)}" />` : `<div class="photo-fallback" style="font-size:10px">${escHtml(p.asin)}</div>`}
          ${p.supplierPhoto ? `<span class="ag-prod-pip" title="1688 参考同款"><img loading="lazy" referrerpolicy="no-referrer" src="${escHtml(p.supplierPhoto)}" alt="1688" data-fallback="1688" /></span>` : ''}
        </div>
        <div class="ag-prod-info">
          <div class="ag-prod-top">
            <span class="ag-prod-title">${escHtml(p.title)}</span>
            <span class="badge ${gradeCls(p.grade)}" style="flex:none">${escHtml(p.grade ? `${p.grade}级` : p.site)}</span>
          </div>
          <div class="ag-prod-stats">
            <span>售价 <strong>${fmtMoney(p.price)}</strong></span>
            <span>月销 <strong>${fmtSales(p.sales)}</strong></span>
            <span>毛利 <strong class="is-accent">${p.grossMarginPct == null ? '待核' : `${p.grossMarginPct}%`}</strong></span>
          </div>
          <div class="ag-prod-actions">
            <button type="button" class="btn btn-sm btn-ghost" data-ag-detail="${escHtml(p.asin)}">详情</button>
            <button type="button" class="btn btn-sm btn-ghost" data-ag-dive="${escHtml(p.asin)}" data-ag-site="${escHtml(p.site)}">深挖</button>
            <button type="button" class="btn btn-sm btn-primary" data-ag-track="${escHtml(p.asin)}">跟进</button>
          </div>
        </div>
      </div>`,
    )
    .join('')}</div>`;
}

function renderLaunchCard(launch, msgId) {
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

function renderBalanceCard(balance) {
  if (!balance) return '';
  return `
    <div class="ag-status-card">
      <div class="ag-card-head">
        <span class="ag-card-title">Sorftime 账户余额</span>
        <span class="badge ${balance.ok ? 'badge-ok' : 'badge-warn'}">${balance.ok ? '0 积分实时' : '暂未获取'}</span>
      </div>
      <div style="font-size:28px;font-weight:600;color:var(--accent-hi);line-height:1.15" class="mono">
        ${balance.ok && balance.creditLeft != null ? Number(balance.creditLeft).toLocaleString('en-US') : '—'}
        <span style="font-size:12.5px;font-weight:400;color:var(--text-muted)"> 积分</span>
      </div>
      ${balance.error ? `<div class="ag-card-sub">${escHtml(balance.error)}</div>` : ''}
    </div>`;
}

function renderSetupCard(setup) {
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

function renderScoreboardCard(sb) {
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

function renderLiveCard(live) {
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
        ${live.status === 'completed' ? '<button type="button" class="btn btn-sm btn-primary" data-ag-goto="reports">打开选品库</button>' : ''}
      </div>
    </div>`;
}

function renderSuggestions(suggestions = []) {
  if (!suggestions.length) return '';
  return `<div class="ag-suggestions">${suggestions
    .map((raw) => {
      const s = typeof raw === 'string' ? {label: raw, prompt: raw} : raw;
      const handoff = Boolean(s.targetAgent);
      return `<button type="button" class="ag-sugg-btn ${handoff ? 'is-handoff' : ''}" data-ag-sugg="${escHtml(s.prompt)}" data-ag-target="${escHtml(s.targetAgent || '')}">${escHtml(s.label)}</button>`;
    })
    .join('')}</div>`;
}

function renderMessageInner(m) {
  if (m.role === 'user') return `<div class="ag-msg-user">${escHtml(m.text)}</div>`;
  const bubbleContent = m.text
    ? `${formatAgentText(m.text)}${m.streaming ? '<span class="ag-cursor" aria-hidden="true"></span>' : ''}`
    : m.streaming
      ? '<span class="ag-thinking"><i></i><i></i><i></i> 正在编排工具并调用本地数据…</span>'
      : '';
  const cards = m.cards || {};
  return `
    <div class="ag-msg-ai">
      ${renderTrace(m.trace)}
      ${bubbleContent ? `<div class="ag-bubble-ai">${bubbleContent}</div>` : ''}
      ${renderBalanceCard(cards.balance)}
      ${renderSetupCard(cards.setup)}
      ${renderScoreboardCard(cards.scoreboard)}
      ${renderProductCards(cards.products)}
      ${renderLaunchCard(cards.launch, m.id)}
      ${renderLiveCard(m.live)}
      ${!m.streaming ? renderSuggestions(m.suggestions) : ''}
    </div>`;
}

const SEND_ICON =
  '<svg viewBox="0 0 20 20" width="17" height="17" fill="none"><path d="m10 15.5V4.5m0 0L5.5 9M10 4.5 14.5 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STOP_ICON =
  '<svg viewBox="0 0 20 20" width="13" height="13" fill="currentColor"><rect x="5" y="5" width="10" height="10" rx="2"/></svg>';

export function createInlineAgent({state, actions, token}) {
  let rootEl = null;
  let activeAgentId = 'orchestrator';
  let engineLabel = '多智能体编排 · 聊天 0 积分';
  let busy = false;
  let abortCtrl = null;
  let seq = 0;
  /** @type {Record<string, any[]>} */
  const threads = Object.fromEntries(AGENTS.map((a) => [a.id, []]));
  let liveTarget = null;

  const getAgent = (id = activeAgentId) => AGENTS.find((a) => a.id === id) || AGENTS[0];
  const getThread = (id = activeAgentId) => (threads[id] ??= []);

  function engineTextFromId(id) {
    if (!id) return '多智能体编排 · 聊天 0 积分';
    if (id.startsWith('local:')) return '本地 AI · qwen4 在线 · 聊天 0 积分';
    if (id.startsWith('cloud:')) return '云端 AI 在线 · 聊天 0 积分';
    return '智能编排引擎 · 聊天 0 积分';
  }

  function resolvePrompt(raw) {
    const sampleAsin = state.products?.[0]?.asin || 'B0GCDJQZPV';
    if (raw === '__SAMPLE_ASIN__') return `帮我深挖 ${sampleAsin}`;
    if (raw === '__SAMPLE_PATENT__') return `核查 ${sampleAsin} 专利和侵权风险`;
    return raw;
  }

  function bindComposer(scope) {
    const input = scope.querySelector('#ag-input');
    const sendBtn = scope.querySelector('#ag-send');
    if (!input || !sendBtn) return;
    const autoGrow = () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(112, input.scrollHeight)}px`;
    };
    input.addEventListener('input', autoGrow);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!busy) send(input.value, activeAgentId);
      }
    });
    sendBtn.addEventListener('click', () => {
      if (busy) abortCtrl?.abort();
      else send(input.value, activeAgentId);
    });
    updateSendBtn();
  }

  function updateSendBtn() {
    const btn = rootEl?.querySelector('#ag-send');
    if (!btn) return;
    btn.classList.toggle('is-stop', busy);
    btn.setAttribute('aria-label', busy ? '停止生成' : '发送消息');
    btn.innerHTML = busy ? STOP_ICON : SEND_ICON;
  }

  function bindInteractions(scope, msgObj = null, threadAgentId = activeAgentId) {
    attachImgFallback(scope);
    scope
      .querySelectorAll('[data-ag-starter]')
      .forEach((b) => b.addEventListener('click', () => send(resolvePrompt(b.dataset.agStarter), activeAgentId)));
    scope.querySelectorAll('[data-ag-sugg]').forEach((b) =>
      b.addEventListener('click', () => {
        const target = b.dataset.agTarget || activeAgentId;
        const prompt = b.dataset.agSugg;
        if (target && target !== activeAgentId) selectAgent(target);
        send(prompt, target || activeAgentId);
      }),
    );
    scope
      .querySelectorAll('[data-ag-goto]')
      .forEach((b) => b.addEventListener('click', () => actions.switchTab(b.dataset.agGoto)));
    scope.querySelectorAll('[data-ag-tune]').forEach((b) =>
      b.addEventListener('click', () => {
        state.launcherTab = b.dataset.agTune;
        actions.switchTab('launcher');
      }),
    );
    scope.querySelectorAll('[data-ag-console]').forEach((b) =>
      b.addEventListener('click', () => {
        document.getElementById('console-drawer').hidden = false;
      }),
    );
    const findProd = (asin) =>
      msgObj?.cards?.products?.find((x) => x.asin === asin) || (state.products || []).find((x) => x.asin === asin);
    scope.querySelectorAll('[data-ag-prod]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const p = findProd(card.dataset.agProd);
        if (p) actions.openProductModal(p);
      });
    });
    scope.querySelectorAll('[data-ag-detail]').forEach((b) =>
      b.addEventListener('click', () => {
        const p = findProd(b.dataset.agDetail);
        if (p) actions.openProductModal(p);
      }),
    );
    scope.querySelectorAll('[data-ag-dive]').forEach((b) =>
      b.addEventListener('click', () => {
        selectAgent('dive');
        send(`帮我深挖 ${b.dataset.agDive}`, 'dive');
      }),
    );
    scope.querySelectorAll('[data-ag-track]').forEach((b) =>
      b.addEventListener('click', () => {
        const p = findProd(b.dataset.agTrack);
        actions.openOutcomeDrawer({asin: b.dataset.agTrack, title: p?.title || '', predicted: {grade: p?.grade || ''}});
      }),
    );
    scope.querySelectorAll('[data-ag-launch]').forEach((b) =>
      b.addEventListener('click', () => {
        const target = getThread(threadAgentId).find((x) => x.id === b.dataset.agLaunch);
        const launch = target?.cards?.launch;
        if (!launch?.spec) return;
        liveTarget = {agentId: threadAgentId, msgId: target.id};
        if (launch.paid) actions.requestLaunch(launch.spec);
        else actions.startDirect(launch.spec);
      }),
    );
  }

  function renderEmptyWelcome(body, ag) {
    body.innerHTML = `
      <div class="ag-empty-center">
        <div class="ag-empty-head">
          <h2>${escHtml(ag.welcomeTitle)} <span>${escHtml(ag.welcomeAccent)}</span></h2>
          <p>${escHtml(ag.welcomeDesc)}</p>
        </div>
        <div class="ag-starters-2">
          ${ag.starters
            .map(
              ([ic, title, sub, prompt]) => `
            <button type="button" class="ag-starter" data-ag-starter="${escHtml(prompt)}">
              <div class="ag-starter-top"><span class="ag-starter-icon" aria-hidden="true">${ic}</span><span>${escHtml(title)}</span></div>
              <span class="ag-starter-sub">${escHtml(sub)}</span>
            </button>`,
            )
            .join('')}
        </div>
      </div>
    `;
    bindInteractions(body, null, ag.id);
  }

  function renderRoster() {
    const roster = rootEl?.querySelector('#ag-roster');
    if (!roster) return;
    roster.innerHTML = `
      <div class="ag-roster-title">多 Agent 协同编排</div>
      <div class="ag-roster-list">
        ${AGENTS.map((a) => {
          const hasMsg = getThread(a.id).length > 0;
          const isActive = a.id === activeAgentId;
          return `
            <button type="button" class="ag-roster-item ${isActive ? 'active' : ''}" data-pick-agent="${a.id}" aria-pressed="${isActive}">
              <span class="ag-roster-icon">${iconSvg(a.icon, 16)}</span>
              <span class="ag-roster-meta">
                <strong>${escHtml(a.name)}</strong>
                <span>${escHtml(a.tag)}</span>
              </span>
              ${hasMsg ? '<span class="ag-roster-dot" title="有进行中的对话"></span>' : ''}
            </button>`;
        }).join('')}
      </div>
    `;
    roster.querySelectorAll('[data-pick-agent]').forEach((b) =>
      b.addEventListener('click', () => {
        actions.tick?.();
        selectAgent(b.dataset.pickAgent);
      }),
    );
  }

  function renderStudio() {
    if (!rootEl) return;
    const ag = getAgent();
    rootEl.innerHTML = `
      <div class="agent-studio">
        <aside class="ag-roster" id="ag-roster" aria-label="专属 AI Agent 团队"></aside>
        <section class="ag-main">
          <div class="ag-stage-head">
            <div class="ag-head-brand">
              <div class="ag-orb" aria-hidden="true">${iconSvg(ag.icon, 16)}</div>
              <div style="min-width:0">
                <div class="ag-title">${escHtml(ag.name)}</div>
                <div class="ag-subtitle" id="ag-engine-label">${escHtml(ag.tag)} · ${escHtml(engineLabel)}</div>
              </div>
            </div>
            <div class="ask-row" style="gap:8px">
              <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="overview">指挥台</button>
              <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="launcher">自动流水线</button>
              <button type="button" class="btn btn-sm btn-ghost" id="ag-new-chat">清空当前</button>
            </div>
          </div>
          <div class="ag-stream" id="ag-scroll">
            <div class="ag-stream-inner" id="ag-body"></div>
          </div>
          <div class="ag-composer-bar">
            <div class="ag-composer-inner">
              <div class="ag-composer">
                <textarea class="ag-input" id="ag-input" rows="1" placeholder="${escHtml(ag.placeholder)}"></textarea>
                <button type="button" class="ag-send-btn" id="ag-send" aria-label="发送消息">${SEND_ICON}</button>
              </div>
              <div class="ag-disclaimer">多 Agent 对话全程 0 积分 · 付费任务须你点击确认才会扣分 · 专利初筛底稿非法律意见</div>
            </div>
          </div>
        </section>
      </div>
    `;
    rootEl.querySelector('#ag-new-chat').addEventListener('click', reset);
    rootEl
      .querySelectorAll('[data-ag-goto]')
      .forEach((b) => b.addEventListener('click', () => actions.switchTab(b.dataset.agGoto)));
    renderRoster();
    bindComposer(rootEl);
    renderMessagesList();
  }

  function renderMessagesList() {
    const body = rootEl?.querySelector('#ag-body');
    const scroller = rootEl?.querySelector('#ag-scroll');
    if (!body) return;
    const ag = getAgent();
    const list = getThread(ag.id);
    if (!list.length) {
      renderEmptyWelcome(body, ag);
      return;
    }
    body.innerHTML = list
      .map((m) => `<div class="ag-msg" id="ag-msg-${escHtml(m.id)}">${renderMessageInner(m)}</div>`)
      .join('');
    list.forEach((m) => {
      const node = body.querySelector(`#ag-msg-${m.id}`);
      if (node) bindInteractions(node, m, ag.id);
    });
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function patchMessage(m, targetAgentId) {
    if (state.tab !== 'agent' || !rootEl || targetAgentId !== activeAgentId) return;
    const body = rootEl.querySelector('#ag-body');
    const scroller = rootEl.querySelector('#ag-scroll');
    const node = body?.querySelector(`#ag-msg-${m.id}`);
    if (!node) {
      renderMessagesList();
      return;
    }
    node.innerHTML = renderMessageInner(m);
    bindInteractions(node, m, targetAgentId);
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function patchTextOnly(m, targetAgentId) {
    if (state.tab !== 'agent' || !rootEl || targetAgentId !== activeAgentId) return;
    const node = rootEl.querySelector(`#ag-msg-${m.id}`);
    const scroller = rootEl.querySelector('#ag-scroll');
    const bubble = node?.querySelector('.ag-bubble-ai');
    if (!bubble) {
      patchMessage(m, targetAgentId);
      return;
    }
    bubble.innerHTML = `${formatAgentText(m.text)}${m.streaming ? '<span class="ag-cursor" aria-hidden="true"></span>' : ''}`;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function mount(root) {
    rootEl = root;
    renderStudio();
  }

  function selectAgent(agentId) {
    const next = getAgent(agentId).id;
    activeAgentId = next;
    if (state.tab === 'agent' && rootEl) renderStudio();
  }

  function focusInput() {
    window.setTimeout(() => rootEl?.querySelector('#ag-input')?.focus(), 30);
  }

  function reset() {
    if (busy) abortCtrl?.abort();
    threads[activeAgentId] = [];
    if (liveTarget?.agentId === activeAgentId) liveTarget = null;
    if (state.tab === 'agent' && rootEl) {
      renderRoster();
      renderMessagesList();
    }
  }

  async function send(rawText, agentIdOverride = null) {
    const text = String(rawText ?? '').trim();
    const targetAgentId = getAgent(agentIdOverride || activeAgentId).id;
    activeAgentId = targetAgentId;
    if (!text) {
      focusInput();
      return;
    }
    const list = getThread(targetAgentId);
    const history = list
      .filter((m) => !m.streaming && m.text)
      .slice(-6)
      .map((m) => ({role: m.role, content: m.text}));

    list.push({id: `m${++seq}`, role: 'user', text});
    const aiMsg = {
      id: `m${++seq}`,
      role: 'assistant',
      text: '',
      streaming: true,
      trace: [],
      cards: {},
      suggestions: [],
    };
    list.push(aiMsg);

    if (state.tab === 'agent' && rootEl) {
      if (!rootEl.querySelector('#ag-body')) renderStudio();
      else {
        renderRoster();
        renderMessagesList();
      }
      const input = rootEl.querySelector('#ag-input');
      if (input) {
        input.value = '';
        input.style.height = 'auto';
      }
    }

    busy = true;
    abortCtrl = new AbortController();
    updateSendBtn();

    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          'X-Sorftime-Token': token,
        },
        body: JSON.stringify({message: text, agentId: targetAgentId, history, stream: true}),
        signal: abortCtrl.signal,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `请求失败 (${res.status})`);
      }
      const ctype = String(res.headers.get('content-type') || '');
      if (!ctype.includes('text/event-stream') || !res.body) {
        const data = await res.json();
        Object.assign(aiMsg, {
          text: data.reply || '',
          trace: data.trace || [],
          cards: data.cards || {},
          suggestions: data.suggestions || [],
          streaming: false,
        });
        if (data.cards?.balance?.ok && data.cards.balance.creditLeft != null) {
          actions.setBalance?.(data.cards.balance.creditLeft);
        }
        patchMessage(aiMsg, targetAgentId);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let doneSeen = false;
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        buf += decoder.decode(value, {stream: true});
        const frames = buf.split('\n\n');
        buf = frames.pop() ?? '';
        for (const frame of frames) {
          let ev = 'message';
          let dataRaw = '';
          for (const line of frame.split(/\r?\n/)) {
            if (line.startsWith('event:')) ev = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          let payload;
          try {
            payload = JSON.parse(dataRaw);
          } catch {
            continue;
          }
          if (ev === 'trace') {
            aiMsg.trace = payload || [];
            patchMessage(aiMsg, targetAgentId);
          } else if (ev === 'cards') {
            aiMsg.cards = payload || {};
            if (payload?.balance?.ok && payload.balance.creditLeft != null) {
              actions.setBalance?.(payload.balance.creditLeft);
            }
            patchMessage(aiMsg, targetAgentId);
          } else if (ev === 'delta') {
            aiMsg.text += String(payload?.text ?? '');
            patchTextOnly(aiMsg, targetAgentId);
          } else if (ev === 'done') {
            doneSeen = true;
            aiMsg.streaming = false;
            if (!aiMsg.text && payload?.reply) aiMsg.text = payload.reply;
            aiMsg.trace = payload?.trace || aiMsg.trace;
            aiMsg.cards = payload?.cards || aiMsg.cards;
            aiMsg.suggestions = payload?.suggestions || [];
            engineLabel = engineTextFromId(payload?.engine);
            const engineEl = rootEl?.querySelector('#ag-engine-label');
            if (engineEl) engineEl.textContent = `${getAgent(activeAgentId).tag} · ${engineLabel}`;
            patchMessage(aiMsg, targetAgentId);
          } else if (ev === 'error') {
            aiMsg.streaming = false;
            aiMsg.text = aiMsg.text || `对话出了点状况：${payload?.error || '请稍后重试'}`;
            patchMessage(aiMsg, targetAgentId);
          }
        }
      }
      if (!doneSeen && aiMsg.streaming) {
        aiMsg.streaming = false;
        patchMessage(aiMsg, targetAgentId);
      }
    } catch (err) {
      aiMsg.streaming = false;
      aiMsg.text =
        err?.name === 'AbortError'
          ? aiMsg.text || '已停止回答。'
          : `暂时没连上编排服务：${err?.message || '请稍后重试'}`;
      patchMessage(aiMsg, targetAgentId);
    } finally {
      busy = false;
      abortCtrl = null;
      updateSendBtn();
      focusInput();
    }
  }

  function syncJobEvent(snap) {
    if (!liveTarget) return;
    const msg = getThread(liveTarget.agentId).find((m) => m.id === liveTarget.msgId);
    if (!msg) return;
    msg.live = snap;
    patchMessage(msg, liveTarget.agentId);
  }

  return {mount, selectAgent, send, reset, focusInput, syncJobEvent};
}
