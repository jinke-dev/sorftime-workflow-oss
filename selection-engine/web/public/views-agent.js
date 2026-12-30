// views-agent.js — 专属选品顾问工作台（Linear/Cherry Studio 极简排版，零表情符、居中空态、本地记忆持久化）
import {escHtml, formatAgentText, renderMessageInner} from './agent-cards.js';

const ICONS = {
  star: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="1.6"/>',
  globe:
    '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.55"/><path d="M3.5 12h17M12 3.5c2.6 2.7 3.8 5.5 3.8 8.5s-1.2 5.8-3.8 8.5M12 3.5C9.4 6.2 8.2 9 8.2 12s1.2 5.8 3.8 8.5" stroke="currentColor" stroke-width="1.35" opacity="0.8"/>',
  search:
    '<circle cx="11" cy="11" r="6" stroke="currentColor" stroke-width="1.6"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  shield:
    '<path d="M12 3.5 18.5 6v5.2c0 4.2-2.8 7.6-6.5 9.3-3.7-1.7-6.5-5.1-6.5-9.3V6L12 3.5Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/><path d="m9.2 12 2 2 3.8-4" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
  chat: '<path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H11l-4 4v-4H7.5A2.5 2.5 0 0 1 5 12.5v-6Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/>',
  compass:
    '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.5"/><path d="m15.2 8.8-1.9 4.5-4.5 1.9 1.9-4.5 4.5-1.9Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  box: '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 12 19 7.5M12 12v8.5M12 12 5 7.5" stroke="currentColor" stroke-width="1.35" opacity="0.72"/>',
  activity:
    '<path d="M3.5 12h4l2.2-5 4.2 10 2.6-5h4" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
  link: '<path d="M9.5 14.5 14.5 9.5M8.2 11.3l-1.8 1.8a3.2 3.2 0 1 0 4.5 4.5l1.8-1.8M15.8 12.7l1.8-1.8a3.2 3.2 0 1 0-4.5-4.5l-1.8 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  file: '<path d="M7 3.5h7l4 4v13H7v-17Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 11h5M10 14.5h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  camera:
    '<path d="M4.5 8.5A2 2 0 0 1 6.5 6.5h2l1.4-2h4.2l1.4 2h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12.5" r="3" stroke="currentColor" stroke-width="1.5"/>',
};

const iconSvg = (name, size = 15) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true">${ICONS[name] || ICONS.star}</svg>`;

export const AGENTS = [
  {
    id: 'orchestrator',
    name: '总控顾问',
    tag: '调度 · 链接识别 · 查库',
    icon: 'star',
    placeholder: '粘贴商品链接、输入预算，或说明你想推进的选品任务…',
    welcomeTitle: '今天想推进哪项选品工作？',
    welcomeDesc: '支持跨平台链接识别、预算条件匹配、本地选品库检索与分析报告复盘',
    starters: [
      ['compass', '查看卖家画像', '读取当前资金、供应链与筛品门槛', '看看我现在的卖家画像'],
      ['globe', '按画像选 3 个蓝海品', '自动带入资金与 7 天复用省积分', '预算10万帮我选美国站3个蓝海品'],
      ['box', '检索选品库 A/B/C 品', '按毛利率排序查看已过闸商品', '看看选品库里毛利率最高的 3 个商品'],
      ['activity', '运行 0 积分健康体检', '检查本地知识库、快照与备份状态', '跑一次每日心跳体检'],
    ],
  },
  {
    id: 'selection',
    name: '全平台选品',
    tag: '5 平台 33 站',
    icon: 'globe',
    placeholder: '输入平台、站点或预算，例如：美国 3 款、TikTok 达人、Shopee 新加坡…',
    welcomeTitle: '全平台自动选品',
    welcomeDesc: 'Amazon 美/英/德走完整蓝海 6 关，其余站点与平台走真实畅销榜筛选',
    starters: [
      ['globe', 'Amazon 美国站 3 款', '隐赚榜反推 + 1688 比价 + 专利初筛', '预算10万帮我选美国站3个蓝海品'],
      ['activity', 'TikTok 美国达人选品', '畅销榜结合达人带货证据', 'TikTok 美国站蓝海达人选品'],
      ['box', 'Shopee 新加坡选品', '非美元币种自动切换口径', 'Shopee 新加坡站蓝海选品'],
      ['compass', 'Amazon 日本站选品', '基于畅销榜与竞争度筛选', '日本站亚马逊小而美蓝海选品'],
    ],
  },
  {
    id: 'sourcing',
    name: '核价与寻源',
    tag: '1688 比价 · 净利精算',
    icon: 'search',
    placeholder: '粘贴商品链接 / ASIN，或输入「1688 搜 关键词」…',
    welcomeTitle: '单品核价与 1688 寻源',
    welcomeDesc: '完成 1688 找同款、FBA 体积重 / 头程 / 关税净利精算，以及逐日销量与买家提问',
    starters: [
      ['link', '粘贴链接测算净利', '自动识别平台、站点与商品 ID', '__SAMPLE_ASIN__'],
      ['camera', '以图搜同款核查', '比按关键词搜索更精准匹配货源', '__SAMPLE_IMG__'],
      ['search', '1688 关键词寻源', '直接对比货源阶梯报价', '1688 搜货源 "silicone cat litter mat"'],
      ['box', '推荐可深挖候选', '从当前选品库挑选待测商品', '推荐几款库里值得深挖的商品'],
    ],
  },
  {
    id: 'patent',
    name: '专利与合规',
    tag: '外观图搜 · 权利要求',
    icon: 'shield',
    placeholder: '输入产品词或 ASIN 排查外观 / 发明专利（仅作初筛参考）…',
    welcomeTitle: '专利与合规初筛',
    welcomeDesc: '关键词检索、法律状态核查、外观图搜与受限类目提示（不构成法律意见）',
    starters: [
      ['shield', '排查磁吸手机支架', '检索相关关键词专利与状态', 'magnetic phone mount'],
      ['shield', '排查 LED 台灯合规', '受限类目与外观风险检查', 'led desk lamp'],
      ['shield', '排查婴儿牙胶风险', '认证要求与专利双项核查', 'baby teether'],
      ['search', '复核库内单品专利', '直连 ASIN 复核在权命中', '__SAMPLE_PATENT__'],
    ],
  },
  {
    id: 'insight',
    name: '原声与诊断',
    tag: '海外痛点 · Listing 诊断',
    icon: 'chat',
    placeholder: '输入产品词查看海外评价痛点，或发 ASIN 做 Listing / 广告诊断…',
    welcomeTitle: '买家原声与上架诊断',
    welcomeDesc: '汇总 Reddit / Quora 海外讨论、跨国偏好差异与 Listing / 差评 / 广告诊断',
    starters: [
      ['chat', '洗衣篮海外吐槽', '汇总 Reddit / Quora 真实痛点', 'laundry basket'],
      ['globe', '对比美英德雨伞偏好', '跨国审美与核心卖点差异', '对比美英德三国买家偏好 "umbrella"'],
      ['file', '诊断 Listing 与差评', '输出改造清单与止损信号', '__SAMPLE_DIAG__'],
      ['activity', '查看最新分析档案', '调出最近已完成的报告摘要', '看看最近的分析档案'],
    ],
  },
];

const AGENT_ALIAS = {
  blueocean: 'selection',
  crossplatform: 'selection',
  dive: 'sourcing',
  category: 'orchestrator',
  keyword: 'orchestrator',
};

const canonAgent = (id) => AGENT_ALIAS[id] || id || 'orchestrator';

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

const SEND_ICON =
  '<svg viewBox="0 0 20 20" width="16" height="16" fill="none"><path d="m10 15.5V4.5m0 0L5.5 9M10 4.5 14.5 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STOP_ICON =
  '<svg viewBox="0 0 20 20" width="12" height="12" fill="currentColor"><rect x="5" y="5" width="10" height="10" rx="2"/></svg>';

export function createInlineAgent({state, actions, token}) {
  let rootEl = null;
  let activeAgentId = 'orchestrator';
  let engineLabel = '已接入本地选品库与画像 · 对话 0 积分';
  let busy = false;
  let abortCtrl = null;
  let seq = 0;
  let threadsLoaded = false;
  /** @type {Record<string, any[]>} */
  const threads = Object.fromEntries(AGENTS.map((a) => [a.id, []]));
  let blackboard = {
    activeAsin: null,
    activePlatform: 'amazon',
    activeSite: 'US',
    activeTopic: null,
    lastArtifact: null,
  };
  let liveTarget = null;

  const getAgent = (id = activeAgentId) => {
    const cid = canonAgent(id);
    return AGENTS.find((a) => a.id === cid) || AGENTS[0];
  };
  const getThread = (id = activeAgentId) => (threads[canonAgent(id)] ??= []);

  function engineTextFromId(id, toolLoop) {
    if (toolLoop) return id?.startsWith('local:') ? '本地模型在线 · 对话 0 积分' : '顾问在线 · 对话 0 积分';
    if (!id) return '已接入本地选品库与画像 · 对话 0 积分';
    if (id.startsWith('local:')) return '本地模型在线 · 对话 0 积分';
    if (id.startsWith('cloud:')) return '云端模型在线 · 对话 0 积分';
    return '已接入本地选品库与画像 · 对话 0 积分';
  }

  function resolvePrompt(raw) {
    const sample = state.products?.[0]?.asin || 'B0GL1VH8S3';
    if (raw === '__SAMPLE_ASIN__') return `帮我深挖 ${sample}`;
    if (raw === '__SAMPLE_IMG__') return `帮我深挖 ${sample} 并开启以图找同款`;
    if (raw === '__SAMPLE_PATENT__') return `核查 ${sample} 专利和侵权风险`;
    if (raw === '__SAMPLE_DIAG__') return `帮我诊断 ${sample} 的 Listing 和差评`;
    return raw;
  }

  async function hydrateMemory() {
    if (threadsLoaded) return;
    threadsLoaded = true;
    try {
      const res = await fetch('/api/agent/threads');
      const data = await res.json();
      if (!data?.ok) return;
      for (const a of AGENTS) {
        if (Array.isArray(data.threads?.[a.id]) && data.threads[a.id].length && !threads[a.id].length) {
          threads[a.id] = data.threads[a.id].map((m) => ({...m, id: m.id || `h${++seq}`, streaming: false}));
        }
      }
      if (data.blackboard) blackboard = {...blackboard, ...data.blackboard};
      if (state.tab === 'agent' && rootEl) renderStudio();
    } catch {
      /* 离线忽略 */
    }
  }

  function syncEmptyLayout() {
    const main = rootEl?.querySelector('#ag-main');
    if (!main) return;
    main.classList.toggle('is-empty', getThread(activeAgentId).length === 0);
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
        const target = canonAgent(b.dataset.agTarget || activeAgentId);
        if (target !== activeAgentId) selectAgent(target);
        send(b.dataset.agSugg, target);
      }),
    );
    scope
      .querySelectorAll('[data-ag-open-profile]')
      .forEach((b) => b.addEventListener('click', () => actions.openProfileModal?.()));
    scope
      .querySelectorAll('[data-ag-goto]')
      .forEach((b) => b.addEventListener('click', () => actions.switchTab(b.dataset.agGoto)));
    scope
      .querySelectorAll('[data-ag-open-report]')
      .forEach((b) => b.addEventListener('click', () => actions.openReportViewer?.({path: b.dataset.agOpenReport})));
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
        selectAgent('sourcing');
        send(`帮我深挖 ${b.dataset.agPlat || 'amazon'} ${b.dataset.agSite || 'US'} ${b.dataset.agDive}`, 'sourcing');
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
        liveTarget = {agentId: canonAgent(threadAgentId), msgId: target.id};
        if (launch.paid) actions.requestLaunch(launch.spec);
        else actions.startDirect(launch.spec);
      }),
    );
  }

  function renderRoster() {
    const roster = rootEl?.querySelector('#ag-roster');
    if (!roster) return;
    const p = state.profileInfo;
    const profLabel = p?.profile
      ? `${p.tier?.label || '新手'} · $${Number(p.profile.capitalCapUsd || 500).toLocaleString('en-US')}`
      : '点此配置画像';
    roster.innerHTML = `
      <div class="ag-roster-title">专属顾问</div>
      <div class="ag-roster-list">
        ${AGENTS.map((a) => {
          const hasMsg = getThread(a.id).length > 0;
          const isActive = a.id === activeAgentId;
          return `
            <button type="button" class="ag-roster-item ${isActive ? 'active' : ''}" data-pick-agent="${a.id}" aria-pressed="${isActive}">
              <span class="ag-roster-icon">${iconSvg(a.icon, 15)}</span>
              <span class="ag-roster-meta">
                <strong>${escHtml(a.name)}</strong>
                <span>${escHtml(a.tag)}</span>
              </span>
              ${hasMsg ? '<span class="ag-roster-dot" title="有会话记录"></span>' : ''}
            </button>`;
        }).join('')}
      </div>
      <button type="button" class="ag-blackboard-mini" id="ag-open-profile-side" title="点击编辑全局卖家画像">
        <div class="abm-head"><span>卖家画像</span><span class="abm-edit">编辑</span></div>
        <div class="abm-val">${escHtml(profLabel)}</div>
        <div class="abm-sub">${blackboard.activeAsin ? `当前关注 ${escHtml(blackboard.activeAsin)}` : `默认 ${escHtml(blackboard.activePlatform || 'amazon')} ${escHtml(blackboard.activeSite || 'US')}`}</div>
      </button>
    `;
    roster.querySelectorAll('[data-pick-agent]').forEach((b) =>
      b.addEventListener('click', () => {
        actions.tick?.();
        selectAgent(b.dataset.pickAgent);
      }),
    );
    roster.querySelector('#ag-open-profile-side')?.addEventListener('click', () => actions.openProfileModal?.());
  }

  function renderMessagesList() {
    const body = rootEl?.querySelector('#ag-body');
    const startersSlot = rootEl?.querySelector('#ag-starters-slot');
    const scroller = rootEl?.querySelector('#ag-scroll');
    if (!body) return;
    const ag = getAgent();
    const list = getThread(ag.id);
    syncEmptyLayout();
    if (!list.length) {
      body.innerHTML = `
        <div class="ag-empty-head">
          <h2>${escHtml(ag.welcomeTitle)}</h2>
          <p>${escHtml(ag.welcomeDesc)}</p>
        </div>`;
      if (startersSlot) {
        startersSlot.innerHTML = `
          <div class="ag-starters-2">
            ${ag.starters
              .map(
                ([ic, title, sub, prompt]) => `
              <button type="button" class="ag-starter" data-ag-starter="${escHtml(prompt)}">
                <span class="ag-starter-icon-box" aria-hidden="true">${iconSvg(ic, 15)}</span>
                <span class="ag-starter-copy">
                  <strong>${escHtml(title)}</strong>
                  <span>${escHtml(sub)}</span>
                </span>
              </button>`,
              )
              .join('')}
          </div>`;
        bindInteractions(startersSlot, null, ag.id);
      }
      return;
    }
    if (startersSlot) startersSlot.innerHTML = '';
    body.innerHTML = list
      .map((m) => `<div class="ag-msg" id="ag-msg-${escHtml(m.id)}">${renderMessageInner(m)}</div>`)
      .join('');
    list.forEach((m) => {
      const node = body.querySelector(`#ag-msg-${m.id}`);
      if (node) bindInteractions(node, m, ag.id);
    });
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function renderStudio() {
    if (!rootEl) return;
    const ag = getAgent();
    const isEmpty = getThread(ag.id).length === 0;
    rootEl.innerHTML = `
      <div class="agent-studio">
        <aside class="ag-roster" id="ag-roster" aria-label="专属选品顾问"></aside>
        <section class="ag-main ${isEmpty ? 'is-empty' : ''}" id="ag-main">
          <div class="ag-stage-head">
            <div class="ag-head-brand">
              <div class="ag-orb" aria-hidden="true">${iconSvg(ag.icon, 15)}</div>
              <div style="min-width:0">
                <div class="ag-title">${escHtml(ag.name)}</div>
                <div class="ag-subtitle" id="ag-engine-label">${escHtml(engineLabel)}</div>
              </div>
            </div>
            <div class="ask-row" style="gap:6px">
              <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="overview">指挥台</button>
              <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="launcher">自动流水线</button>
              <button type="button" class="btn btn-sm btn-ghost" id="ag-new-chat">清空会话</button>
            </div>
          </div>
          <div class="ag-content-wrap">
            <div class="ag-stream" id="ag-scroll"><div class="ag-stream-inner" id="ag-body"></div></div>
            <div class="ag-composer-bar">
              <div class="ag-composer-inner">
                <div class="ag-composer">
                  <textarea class="ag-input" id="ag-input" rows="1" placeholder="${escHtml(ag.placeholder)}"></textarea>
                  <button type="button" class="ag-send-btn" id="ag-send" aria-label="发送消息">${SEND_ICON}</button>
                </div>
                <div class="ag-disclaimer">对话 0 积分 · 本地会话持久化 · 付费任务须确认才扣分 · 专利结果非法律意见</div>
              </div>
            </div>
            <div class="ag-starters-slot" id="ag-starters-slot"></div>
          </div>
        </section>
      </div>`;
    rootEl.querySelector('#ag-new-chat').addEventListener('click', reset);
    rootEl
      .querySelectorAll('[data-ag-goto]')
      .forEach((b) => b.addEventListener('click', () => actions.switchTab(b.dataset.agGoto)));
    renderRoster();
    bindComposer(rootEl);
    renderMessagesList();
  }

  function patchMessage(m, targetAgentId) {
    if (state.tab !== 'agent' || !rootEl || canonAgent(targetAgentId) !== activeAgentId) return;
    const node = rootEl.querySelector(`#ag-msg-${m.id}`);
    const scroller = rootEl.querySelector('#ag-scroll');
    if (!node) return renderMessagesList();
    node.innerHTML = renderMessageInner(m);
    bindInteractions(node, m, targetAgentId);
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function patchTextOnly(m, targetAgentId) {
    if (state.tab !== 'agent' || !rootEl || canonAgent(targetAgentId) !== activeAgentId) return;
    const bubble = rootEl.querySelector(`#ag-msg-${m.id} .ag-bubble-ai`);
    const scroller = rootEl.querySelector('#ag-scroll');
    if (!bubble) return patchMessage(m, targetAgentId);
    bubble.innerHTML = `${formatAgentText(m.text)}${m.streaming ? '<span class="ag-cursor" aria-hidden="true"></span>' : ''}`;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  async function consumeSse(url, body, aiMsg, targetAgentId) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'text/event-stream', 'X-Sorftime-Token': token},
      body: JSON.stringify({...body, stream: true}),
      signal: abortCtrl?.signal,
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `请求失败 (${res.status})`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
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
          if (payload?.balance?.ok && payload.balance.creditLeft != null)
            actions.setBalance?.(payload.balance.creditLeft);
          if (payload?.profile) actions.setProfileInfo?.(payload.profile);
          if (payload?.artifact) blackboard.lastArtifact = payload.artifact;
          patchMessage(aiMsg, targetAgentId);
        } else if (ev === 'delta') {
          aiMsg.text += String(payload?.text ?? '');
          patchTextOnly(aiMsg, targetAgentId);
        } else if (ev === 'done') {
          aiMsg.streaming = false;
          if (!aiMsg.text && payload?.reply) aiMsg.text = payload.reply;
          aiMsg.trace = payload?.trace || aiMsg.trace;
          aiMsg.cards = payload?.cards || aiMsg.cards;
          aiMsg.suggestions = payload?.suggestions || [];
          engineLabel = engineTextFromId(payload?.engine, payload?.toolLoop);
          const el = rootEl?.querySelector('#ag-engine-label');
          if (el) el.textContent = engineLabel;
          patchMessage(aiMsg, targetAgentId);
          renderRoster();
        } else if (ev === 'error') {
          aiMsg.streaming = false;
          aiMsg.text = aiMsg.text || `对话出了点状况：${payload?.error || '请稍后重试'}`;
          patchMessage(aiMsg, targetAgentId);
        }
      }
    }
    if (aiMsg.streaming) {
      aiMsg.streaming = false;
      patchMessage(aiMsg, targetAgentId);
    }
  }

  async function send(rawText, agentIdOverride = null) {
    const text = String(rawText ?? '').trim();
    const targetAgentId = getAgent(agentIdOverride || activeAgentId).id;
    activeAgentId = targetAgentId;
    if (!text) return focusInput();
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
      const inp = rootEl.querySelector('#ag-input');
      if (inp) {
        inp.value = '';
        inp.style.height = 'auto';
      }
    }
    busy = true;
    abortCtrl = new AbortController();
    updateSendBtn();
    try {
      await consumeSse('/api/agent/chat', {message: text, agentId: targetAgentId, history}, aiMsg, targetAgentId);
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

  async function triggerReadback({job = null, artifactRel = null, agentId = null} = {}) {
    const targetAgentId = getAgent(agentId || liveTarget?.agentId || activeAgentId).id;
    const list = getThread(targetAgentId);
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
    activeAgentId = targetAgentId;
    if (state.tab === 'agent' && rootEl) {
      renderRoster();
      renderMessagesList();
    }
    busy = true;
    abortCtrl = new AbortController();
    updateSendBtn();
    try {
      await consumeSse(
        '/api/agent/readback',
        {agentId: targetAgentId, jobId: job?.id || null, job, artifactRel},
        aiMsg,
        targetAgentId,
      );
    } catch (err) {
      aiMsg.streaming = false;
      aiMsg.text = `回流解读失败：${err?.message || '请去选品库→分析档案查看'}`;
      patchMessage(aiMsg, targetAgentId);
    } finally {
      busy = false;
      abortCtrl = null;
      liveTarget = null;
      updateSendBtn();
    }
  }

  function mount(root) {
    rootEl = root;
    renderStudio();
    hydrateMemory();
  }
  function selectAgent(id) {
    activeAgentId = getAgent(id).id;
    if (state.tab === 'agent' && rootEl) renderStudio();
  }
  function refreshMeta() {
    if (state.tab === 'agent' && rootEl) renderRoster();
  }
  function focusInput() {
    window.setTimeout(() => rootEl?.querySelector('#ag-input')?.focus(), 30);
  }
  async function reset() {
    if (busy) abortCtrl?.abort();
    threads[activeAgentId] = [];
    if (liveTarget?.agentId === activeAgentId) liveTarget = null;
    await fetch('/api/agent/threads/clear', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': token},
      body: JSON.stringify({agentId: activeAgentId}),
    }).catch(() => {});
    if (state.tab === 'agent' && rootEl) renderStudio();
  }
  function syncJobEvent(snap) {
    if (!liveTarget) return;
    const msg = getThread(liveTarget.agentId).find((m) => m.id === liveTarget.msgId);
    if (!msg) return;
    msg.live = snap;
    patchMessage(msg, liveTarget.agentId);
  }

  return {
    mount,
    selectAgent,
    send,
    reset,
    focusInput,
    syncJobEvent,
    triggerReadback,
    refreshMeta,
    hasLiveTarget: () => Boolean(liveTarget),
  };
}
