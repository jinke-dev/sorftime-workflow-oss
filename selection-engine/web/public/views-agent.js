// views-agent.js — 主界面原生内嵌 AI 选品对话舞台（零悬浮窗 + 安全 Markdown 净化 + 实图富卡片 + SSE 流式）
import {buildHeroBalanceCardHtml, buildTelemetryDockHtml} from './stage-stream.js';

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
    .map(
      (t) =>
        `<span class="ag-trace-chip ${t.kind === 'ai' ? 'is-ai' : ''}">${t.kind === 'ai' ? '✦' : '✓'} ${escHtml(t.label)}</span>`,
    )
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
        <button type="button" class="btn btn-sm btn-ghost" data-ag-tune="${escHtml(launch.launcherTab || 'blueocean')}">去快捷页微调</button>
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

function renderMessageInner(m) {
  if (m.role === 'user') return `<div class="ag-msg-user">${escHtml(m.text)}</div>`;
  const bubbleContent = m.text
    ? `${formatAgentText(m.text)}${m.streaming ? '<span class="ag-cursor" aria-hidden="true"></span>' : ''}`
    : m.streaming
      ? '<span class="ag-thinking"><i></i><i></i><i></i> 正在调取本地数据…</span>'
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
      ${m.suggestions?.length && !m.streaming ? `<div class="ag-suggestions">${m.suggestions.map((s) => `<button type="button" class="ag-sugg-btn" data-ag-sugg="${escHtml(s)}">${escHtml(s)}</button>`).join('')}</div>` : ''}
    </div>`;
}

const SEND_ICON =
  '<svg viewBox="0 0 20 20" width="17" height="17" fill="none"><path d="m10 15.5V4.5m0 0L5.5 9M10 4.5 14.5 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STOP_ICON =
  '<svg viewBox="0 0 20 20" width="13" height="13" fill="currentColor"><rect x="5" y="5" width="10" height="10" rx="2"/></svg>';

export function createInlineAgent({state, actions, token}) {
  let rootEl = null;
  let welcomeHooks = null;
  let engineLabel = '对话即操作 · 聊天 0 积分';
  let busy = false;
  let abortCtrl = null;
  let seq = 0;
  let messages = [];
  let liveMsgId = null;

  function engineTextFromId(id) {
    if (!id) return '对话即操作 · 聊天 0 积分';
    if (id.startsWith('local:')) return '本地 AI 在线 · 聊天 0 积分';
    if (id.startsWith('cloud:')) return '云端 AI 在线 · 聊天 0 积分';
    return '智能规则顾问 · 聊天 0 积分';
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
        if (!busy) send(input.value);
      }
    });
    sendBtn.addEventListener('click', () => {
      if (busy) abortCtrl?.abort();
      else send(input.value);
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

  function bindInteractions(scope, msgObj = null) {
    attachImgFallback(scope);
    scope
      .querySelectorAll('[data-ag-starter]')
      .forEach((b) => b.addEventListener('click', () => send(b.dataset.agStarter)));
    scope.querySelectorAll('[data-ag-sugg]').forEach((b) => b.addEventListener('click', () => send(b.dataset.agSugg)));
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
    scope
      .querySelectorAll('[data-ag-dive]')
      .forEach((b) =>
        b.addEventListener('click', () => actions.jumpToDive(b.dataset.agDive, b.dataset.agSite || 'US')),
      );
    scope.querySelectorAll('[data-ag-track]').forEach((b) =>
      b.addEventListener('click', () => {
        const p = findProd(b.dataset.agTrack);
        actions.openOutcomeDrawer({asin: b.dataset.agTrack, title: p?.title || '', predicted: {grade: p?.grade || ''}});
      }),
    );
    scope.querySelectorAll('[data-ag-launch]').forEach((b) =>
      b.addEventListener('click', () => {
        const target = messages.find((x) => x.id === b.dataset.agLaunch);
        const launch = target?.cards?.launch;
        if (!launch?.spec) return;
        liveMsgId = target.id;
        if (launch.paid) actions.requestLaunch(launch.spec);
        else actions.startDirect(launch.spec);
      }),
    );
  }

  function renderWelcomeStage() {
    const sampleAsin = state.products?.[0]?.asin || 'B0GCDJQZPV';
    const starters = [
      ['💎', '帮我选美国蓝海品', '预算 10 万 · 自动留保底', '预算10万帮我选美国站3个蓝海品'],
      ['📦', '看库里高毛利真品', '直接出实图与 1688 同款', '看看我选品库里毛利率最高的 3 个商品'],
      ['🔍', '体检一款商品', `核查 ${sampleAsin} 利润与专利`, `帮我深挖 ${sampleAsin}`],
      ['⚡', '查余额与通道状态', '0 积分秒看余额与 AI 状态', '查一下当前余额和系统状态'],
    ];
    const ready = welcomeHooks?.ready ?? 0;
    const total = welcomeHooks?.total ?? 5;
    const aiReady = Boolean(
      (state.status?.local?.available && state.status?.local?.modelInstalled) || state.status?.cloud?.configured,
    );

    rootEl.innerHTML = `
      <div class="agent-home">
        <section class="agent-hero-grid">
          <div class="agent-hero-left">
            <h1 class="agent-hero-title">直接说想找什么品，<span>AI 帮你办妥。</span></h1>
            <div class="agent-hero-composer">
              <textarea class="ag-input" id="ag-input" rows="1" placeholder="例如：预算10万帮我选美国站3个蓝海品，或贴一个 ASIN…"></textarea>
              <button type="button" class="ag-send-btn" id="ag-send" aria-label="发送消息">${SEND_ICON}</button>
            </div>
            <div class="agent-hero-sub-row">
              <span class="badge ${aiReady ? 'badge-ok' : 'badge-info'}">${aiReady ? 'AI 顾问在线 · 聊天 0 积分' : '规则顾问就绪 · 聊天 0 积分'}</span>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-play-demo">0 积分管线演示</button>
              <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="launcher">快捷任务</button>
            </div>
          </div>
          ${buildHeroBalanceCardHtml({balance: state.balance, reports: state.reports, ready, total})}
        </section>

        <div class="ag-starters-4">
          ${starters
            .map(
              ([ic, title, sub, prompt]) => `
            <button type="button" class="ag-starter" data-ag-starter="${escHtml(prompt)}">
              <div class="ag-starter-top"><span class="ag-starter-icon" aria-hidden="true">${ic}</span><span>${escHtml(title)}</span></div>
              <span class="ag-starter-sub">${escHtml(sub)}</span>
            </button>`,
            )
            .join('')}
        </div>

        <div id="pipeline-slot"></div>
        <div id="stream-strip"></div>

        ${buildTelemetryDockHtml({
          reports: state.reports,
          productsCount: state.products.length,
          jobRunning: state.jobRunning,
          ready,
          total,
          scoreboardSummary: state.scoreboard?.summary,
        })}
      </div>
    `;
    bindComposer(rootEl);
    bindInteractions(rootEl);
    welcomeHooks?.onWelcomeMounted?.();
  }

  function renderChatStage() {
    rootEl.innerHTML = `
      <div class="agent-chat-stage">
        <div class="ag-stage-head">
          <div class="ag-head-brand">
            <div class="ag-orb" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M12 2.5C13 8 16 11 21.5 12C16 13 13 16 12 21.5C11 16 8 13 2.5 12C8 11 11 8 12 2.5Z" fill="currentColor"/></svg>
            </div>
            <div style="min-width:0">
              <div class="ag-title">AI 选品</div>
              <div class="ag-subtitle" id="ag-engine-label">${escHtml(engineLabel)}</div>
            </div>
          </div>
          <div class="ask-row" style="gap:8px">
            <button type="button" class="btn btn-sm btn-ghost" data-ag-goto="launcher">快捷任务</button>
            <button type="button" class="btn btn-sm btn-ghost" id="ag-new-chat">新对话</button>
          </div>
        </div>
        <div class="ag-stream" id="ag-scroll">
          <div class="ag-stream-inner" id="ag-body"></div>
        </div>
        <div class="ag-composer-bar">
          <div class="ag-composer-inner">
            <div class="ag-composer">
              <textarea class="ag-input" id="ag-input" rows="1" placeholder="继续追问，比如：换成德国站 5 个，或帮我深挖第一款…"></textarea>
              <button type="button" class="ag-send-btn" id="ag-send" aria-label="发送消息">${SEND_ICON}</button>
            </div>
            <div class="ag-disclaimer">对话全程 0 积分 · 付费任务须你点击确认才会扣分 · 结果仅供参考，专利初筛非法律意见</div>
          </div>
        </div>
      </div>
    `;
    rootEl.querySelector('#ag-new-chat').addEventListener('click', reset);
    bindComposer(rootEl);
    renderMessagesList();
  }

  function renderMessagesList() {
    const body = rootEl?.querySelector('#ag-body');
    const scroller = rootEl?.querySelector('#ag-scroll');
    if (!body) return;
    body.innerHTML = messages
      .map((m) => `<div class="ag-msg" id="ag-msg-${escHtml(m.id)}">${renderMessageInner(m)}</div>`)
      .join('');
    messages.forEach((m) => {
      const node = body.querySelector(`#ag-msg-${m.id}`);
      if (node) bindInteractions(node, m);
    });
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function patchMessage(m) {
    if (state.tab !== 'overview' || !rootEl) return;
    const body = rootEl.querySelector('#ag-body');
    const scroller = rootEl.querySelector('#ag-scroll');
    const node = body?.querySelector(`#ag-msg-${m.id}`);
    if (!node) {
      renderMessagesList();
      return;
    }
    node.innerHTML = renderMessageInner(m);
    bindInteractions(node, m);
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function patchTextOnly(m) {
    if (state.tab !== 'overview' || !rootEl) return;
    const node = rootEl.querySelector(`#ag-msg-${m.id}`);
    const scroller = rootEl.querySelector('#ag-scroll');
    const bubble = node?.querySelector('.ag-bubble-ai');
    if (!bubble) {
      patchMessage(m);
      return;
    }
    bubble.innerHTML = `${formatAgentText(m.text)}${m.streaming ? '<span class="ag-cursor" aria-hidden="true"></span>' : ''}`;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  function mount(root, hooks = {}) {
    rootEl = root;
    welcomeHooks = hooks;
    if (!messages.length) renderWelcomeStage();
    else renderChatStage();
  }

  function focusInput() {
    window.setTimeout(() => rootEl?.querySelector('#ag-input')?.focus(), 30);
  }

  function reset() {
    if (busy) abortCtrl?.abort();
    messages = [];
    liveMsgId = null;
    if (state.tab === 'overview' && rootEl) renderWelcomeStage();
  }

  async function send(rawText) {
    const text = String(rawText ?? '').trim();
    if (!text) {
      focusInput();
      return;
    }
    const history = messages
      .filter((m) => !m.streaming && m.text)
      .slice(-6)
      .map((m) => ({role: m.role, content: m.text}));

    const wasEmpty = messages.length === 0;
    messages.push({id: `m${++seq}`, role: 'user', text});
    const aiMsg = {
      id: `m${++seq}`,
      role: 'assistant',
      text: '',
      streaming: true,
      trace: [],
      cards: {},
      suggestions: [],
    };
    messages.push(aiMsg);

    if (state.tab === 'overview' && rootEl) {
      if (wasEmpty || !rootEl.querySelector('#ag-body')) renderChatStage();
      else renderMessagesList();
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
        body: JSON.stringify({message: text, history, stream: true}),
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
        patchMessage(aiMsg);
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
            patchMessage(aiMsg);
          } else if (ev === 'cards') {
            aiMsg.cards = payload || {};
            if (payload?.balance?.ok && payload.balance.creditLeft != null) {
              actions.setBalance?.(payload.balance.creditLeft);
            }
            patchMessage(aiMsg);
          } else if (ev === 'delta') {
            aiMsg.text += String(payload?.text ?? '');
            patchTextOnly(aiMsg);
          } else if (ev === 'done') {
            doneSeen = true;
            aiMsg.streaming = false;
            if (!aiMsg.text && payload?.reply) aiMsg.text = payload.reply;
            aiMsg.trace = payload?.trace || aiMsg.trace;
            aiMsg.cards = payload?.cards || aiMsg.cards;
            aiMsg.suggestions = payload?.suggestions || [];
            engineLabel = engineTextFromId(payload?.engine);
            const engineEl = rootEl?.querySelector('#ag-engine-label');
            if (engineEl) engineEl.textContent = engineLabel;
            patchMessage(aiMsg);
          } else if (ev === 'error') {
            aiMsg.streaming = false;
            aiMsg.text = aiMsg.text || `对话出了点状况：${payload?.error || '请稍后重试'}`;
            patchMessage(aiMsg);
          }
        }
      }
      if (!doneSeen && aiMsg.streaming) {
        aiMsg.streaming = false;
        patchMessage(aiMsg);
      }
    } catch (err) {
      aiMsg.streaming = false;
      aiMsg.text =
        err?.name === 'AbortError'
          ? aiMsg.text || '已停止回答。'
          : `暂时没连上顾问服务：${err?.message || '请稍后重试'}`;
      patchMessage(aiMsg);
    } finally {
      busy = false;
      abortCtrl = null;
      updateSendBtn();
      focusInput();
    }
  }

  function syncJobEvent(snap) {
    if (!liveMsgId) return;
    const msg = messages.find((m) => m.id === liveMsgId);
    if (!msg) return;
    msg.live = snap;
    patchMessage(msg);
  }

  return {mount, send, reset, focusInput, syncJobEvent};
}
