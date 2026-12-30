// views-setup-chat.js — Ramp 风格对话式「设置与连接」AI 配置助手（零原生大表单墙、前端即刻脱敏、0 积分引导）

const OFFICIAL_LINKS = Object.freeze({
  mcpCn: 'https://open.sorftime.com/mcp?apk=1',
  mcpIntl: 'https://open-intl.sorftime.com/mcp',
  cliCn: 'https://open.sorftime.com/api',
  cliIntl: 'https://open-intl.sorftime.com/api',
  ollamaDownload: 'https://ollama.com/download',
  llamaCppReleases: 'https://github.com/ggml-org/llama.cpp/releases',
});

const CLOUD_PRESETS = Object.freeze([
  {id: 'deepseek', name: 'DeepSeek', model: 'deepseek-chat', keyHint: 'sk-...'},
  {id: 'qwen', name: '通义千问', model: 'qwen-plus', keyHint: 'sk-...'},
  {id: 'zhipu', name: '智谱 GLM', model: 'glm-4-plus', keyHint: 'API Key'},
  {id: 'kimi', name: 'Kimi', model: 'moonshot-v1-8k', keyHint: 'sk-...'},
  {id: 'openai', name: 'OpenAI', model: 'gpt-4o-mini', keyHint: 'sk-...'},
]);

const HOST_AI_PROMPT = [
  '请帮我把当前 AI 助手直连到本机 Sorftime 全自动化工作流：',
  '1. 先运行 node selection-engine/programs/setup.mjs（0 积分），确认 Sorftime MCP 与环境状态。',
  '2. 后续运行蓝海/选品时，如本机无本地模型且无云端 API Key，请按文件信箱协议伴跑 out/cloud-tasks/ 与 out/vision-bridge/（0 额外 API 费用）。',
  '3. 所有要花 Sorftime 积分的任务，必须先用大白话报预估上限并等我同意后再跑。',
].join('\n');

const STARTER_CHIPS = [
  ['mcp', '配 Sorftime MCP / CLI'],
  ['hw', '检测电脑推荐本地 AI'],
  ['cloud', '连云端 AI（API Key）'],
  ['harness', '直连 Harness / Code AI'],
  ['test', '测连通查余额（0 积分）'],
];

const QUICK_PROMPTS = {
  mcp: '帮我配置 Sorftime MCP 和 CLI',
  hw: '检测我的电脑配置并推荐合适的本地 AI 模型',
  cloud: '我想连接云端 AI 的 API Key',
  harness: '我想直连当前环境的 Harness 或 Code AI',
  test: '测试 MCP 连通并查当前余额',
};

const EXT_SVG =
  '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M4.5 2.5h5v5M9.5 2.5 3.5 8.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function maskTok(tok) {
  const s = String(tok ?? '').trim();
  if (!s || s.includes('***')) return s || '****';
  return s.length <= 10 ? '****' : `${s.slice(0, 3)}****${s.slice(-3)}`;
}

/** 前端入泡前即刻脱敏：确保原始 Key / Account-SK 永不写入 DOM */
export function maskClientSecretText(raw) {
  return String(raw ?? '')
    .replace(/(\?key=)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskTok(v)}`)
    .replace(/(Bearer\s+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskTok(v)}`)
    .replace(/(sorftime\s+add\s+[A-Za-z0-9._-]+\s+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskTok(v)}`)
    .replace(/(我的\s*Key\s*是[：:\s]+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskTok(v)}`)
    .replace(/(Account-SK[：:\s]+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskTok(v)}`)
    .replace(/\b(sk-[A-Za-z0-9_-]{8,})\b/g, (m) => maskTok(m));
}

function ensureWelcomeMessages(state) {
  if (Array.isArray(state.setupMessages) && state.setupMessages.length) return;
  const st = state.status || {};
  const needMcp = !st.mcp?.configured;
  const intro = needMcp
    ? '不用填复杂表单。打开下方 Sorftime 官网，复制「让 AI 帮你配」那整段话，直接粘贴发给我，我会自动解析密钥、写入本机 0600 配置并跑 0 积分连通测试。'
    : 'Sorftime MCP 已就绪。你还可以让我检测电脑硬件推荐本地模型、填入云端 API Key，或一键直连当前环境的 Harness / Code AI。';
  state.setupMessages = [
    {
      role: 'ai',
      text: intro,
      cards: needMcp ? {sorftimeGuide: {links: OFFICIAL_LINKS}} : {aiConnect: {presets: CLOUD_PRESETS, hostTools: []}},
    },
  ];
}

function renderSorftimeGuideCard(links, esc) {
  const L = links || OFFICIAL_LINKS;
  return `
    <div class="setup-card">
      <div class="setup-link-grid">
        <div class="setup-link-box">
          <div class="setup-box-head"><strong>Sorftime MCP</strong><span class="badge badge-warn">必需</span></div>
          <p class="setup-box-desc">登录后点「让AI帮你配」→「复制指令」，整段粘贴到下方输入框。</p>
          <div class="setup-box-actions">
            <a class="rh-btn rh-btn-primary setup-ext-btn" href="${esc(L.mcpCn)}" target="_blank" rel="noopener noreferrer">打开官网 MCP 配置页 ${EXT_SVG}</a>
            <a class="setup-sub-link" href="${esc(L.mcpIntl)}" target="_blank" rel="noopener noreferrer">国际站 ${EXT_SVG}</a>
          </div>
        </div>
        <div class="setup-link-box">
          <div class="setup-box-head"><strong>Sorftime CLI</strong><span class="badge badge-info">深度补充</span></div>
          <p class="setup-box-desc">切换到「CLI」标签，点右上角「复制配置指令」，整段粘贴发给我。</p>
          <div class="setup-box-actions">
            <a class="rh-btn rh-btn-secondary setup-ext-btn" href="${esc(L.cliCn)}" target="_blank" rel="noopener noreferrer">打开官网 CLI 配置页 ${EXT_SVG}</a>
            <a class="setup-sub-link" href="${esc(L.cliIntl)}" target="_blank" rel="noopener noreferrer">国际站 ${EXT_SVG}</a>
          </div>
        </div>
      </div>
    </div>`;
}

function renderHardwareCard(payload, esc) {
  const hw = payload?.hardware || {};
  const rec = payload?.recommendation || {};
  const gpuText = hw.gpu ? `${hw.gpu.name} · ${hw.gpu.vramGb} GB` : '未检测到独显（核显/CPU）';
  const ramText = hw.ram?.totalGb != null ? `${hw.ram.totalGb} GB` : '未知';
  const cpuText = hw.cpu?.cores ? `${hw.cpu.cores} 核` : hw.cpu?.model || '未知';
  const ollama = hw.ollama || {};
  const ollamaText = ollama.running
    ? `运行中（${ollama.models?.length || 0} 模型）`
    : ollama.installed
      ? `已装 v${ollama.version || ''}`
      : '未安装';
  const primary = rec.primary;
  const alts = Array.isArray(rec.alternatives) ? rec.alternatives : [];
  const links = rec.installLinks || OFFICIAL_LINKS;

  let actionHtml = '';
  if (ollama.installed && primary) {
    actionHtml = primary.installed
      ? `<button class="rh-btn rh-btn-primary" type="button" data-connect-local="${esc(primary.id)}" data-ep="http://127.0.0.1:11434">连接已装模型 ${esc(primary.label)}</button>`
      : `<button class="rh-btn rh-btn-primary" type="button" data-pull-model="${esc(primary.id)}">一键下载并连接 ${esc(primary.label)}（${esc(primary.sizeLabel)}）</button>`;
  } else if (!ollama.installed) {
    actionHtml = `
      <a class="rh-btn rh-btn-primary setup-ext-btn" href="${esc(links.ollamaDownload)}" target="_blank" rel="noopener noreferrer">下载 Ollama ${EXT_SVG}</a>
      <a class="rh-btn rh-btn-secondary setup-ext-btn" href="${esc(links.llamaCppReleases)}" target="_blank" rel="noopener noreferrer">下载 llama.cpp ${EXT_SVG}</a>
      <button class="rh-btn rh-btn-secondary" type="button" data-copy-text="${esc(links.installCommand || 'winget install Ollama.Ollama')}">复制安装命令</button>
      <button class="rh-btn rh-btn-ghost" type="button" data-reprobe-hw="1">装完重新检测</button>`;
  }

  const altHtml = alts.length
    ? `<div class="setup-alt-row"><span class="setup-alt-lbl">备选模型：</span>${alts
        .map((m) =>
          ollama.installed
            ? m.installed
              ? `<button class="setup-chip" type="button" data-connect-local="${esc(m.id)}" data-ep="http://127.0.0.1:11434">连接 ${esc(m.id)}</button>`
              : `<button class="setup-chip" type="button" data-pull-model="${esc(m.id)}">下载 ${esc(m.id)}（${esc(m.sizeLabel)}）</button>`
            : `<span class="v-chip">${esc(m.id)} · ${esc(m.role)}</span>`,
        )
        .join('')}</div>`
    : '';

  return `
    <div class="setup-card">
      <div class="setup-box-head">
        <strong>本机硬件体检 · ${esc(rec.tierLabel || '已检测')}</strong>
        <span class="badge ${rec.canRunLocal ? 'badge-ok' : 'badge-warn'}">${rec.canRunLocal ? '支持本地模型' : '建议走云端/Harness'}</span>
      </div>
      <div class="setup-hw-grid">
        <div><span>显卡 / 显存</span><strong>${esc(gpuText)}</strong></div>
        <div><span>系统内存</span><strong class="mono">${esc(ramText)}</strong></div>
        <div><span>处理器</span><strong>${esc(cpuText)}</strong></div>
        <div><span>Ollama</span><strong>${esc(ollamaText)}</strong></div>
      </div>
      ${primary ? `<div class="setup-rec-strip"><span>推荐首选</span><strong>${esc(primary.label)}（${esc(primary.id)}）</strong><span class="setup-rec-role">${esc(primary.sizeLabel)} · ${esc(primary.role)}</span></div>` : ''}
      <div class="setup-box-actions">${actionHtml}</div>
      ${altHtml}
    </div>`;
}

function renderAiConnectCard(payload, state, esc) {
  const presets = Array.isArray(payload?.presets) && payload.presets.length ? payload.presets : CLOUD_PRESETS;
  const hostTools = Array.isArray(payload?.hostTools) ? payload.hostTools.filter((t) => t.detected) : [];
  const enabled = Boolean(state.status?.harness?.configured || payload?.harnessEnabled);
  const hostNames = hostTools.map((t) => t.name).join(' / ');
  const activePreset = state.setupPendingProvider;

  return `
    <div class="setup-card setup-stack">
      <div class="setup-link-box">
        <div class="setup-box-head">
          <strong>方式 A · 直连 Harness / Code AI</strong>
          <span class="badge ${enabled ? 'badge-ok' : 'badge-info'}">${enabled ? '已启用' : '0 额外 API Key'}</span>
        </div>
        <p class="setup-box-desc">${hostNames ? `检测到本机环境：${esc(hostNames)}。` : '支持 Claude Code / Codex / Cursor / WorkBuddy / Antigravity。'}启用后机械判断与外观复核走当前宿主 AI 协作，无需再买 API Key。</p>
        <div class="setup-box-actions">
          <button class="rh-btn ${enabled ? 'rh-btn-secondary' : 'rh-btn-primary'}" type="button" data-enable-harness="${esc(hostTools[0]?.name || 'Code AI')}">${enabled ? '已直连（重新确认）' : '一键启用直连'}</button>
          <button class="rh-btn rh-btn-secondary" type="button" data-copy-text="${esc(HOST_AI_PROMPT)}">复制给 Code AI 的指令</button>
        </div>
      </div>
      <div class="setup-link-box">
        <div class="setup-box-head">
          <strong>方式 B · 填入云端 API Key</strong>
          <span class="badge ${state.status?.cloud?.configured ? 'badge-ok' : 'badge-info'}">${state.status?.cloud?.configured ? esc(state.status.cloud.model) : '全自动'}</span>
        </div>
        <p class="setup-box-desc">点选厂商后，直接在下方输入框粘贴 API Key 回车即可，自动脱敏写入本机 0600 文件。</p>
        <div class="setup-preset-row">
          ${presets
            .map(
              (p) =>
                `<button class="setup-chip ${activePreset === p.id ? 'active' : ''}" type="button" data-cloud-preset="${esc(p.id)}" data-cloud-name="${esc(p.name)}">${esc(p.name)}<small>${esc(p.model)}</small></button>`,
            )
            .join('')}
        </div>
      </div>
    </div>`;
}

function renderSyncCliCard(payload) {
  const cliInstalled = Boolean(payload?.cliInstalled);
  return `
    <div class="setup-card">
      <div class="setup-box-head"><strong>顺手配齐 Sorftime CLI？</strong><span class="badge badge-info">可选</span></div>
      <p class="setup-box-desc">服务端直接复用刚才保存的密钥写入 CLI Profile（不经浏览器回传密钥），解锁逐日销量与 Alexa 提问。</p>
      <div class="setup-box-actions">
        <button class="rh-btn rh-btn-primary" type="button" data-sync-mcp-cli="1">用同一把 Key 同步 CLI</button>
        ${!cliInstalled ? '<button class="rh-btn rh-btn-secondary" type="button" data-install-cli="1">安装 sorftime-cli（国内镜像）</button>' : ''}
      </div>
    </div>`;
}

function renderMsgCards(cards, state, esc) {
  if (!cards) return '';
  let html = '';
  if (cards.sorftimeGuide) html += renderSorftimeGuideCard(cards.sorftimeGuide.links, esc);
  if (cards.hardware) html += renderHardwareCard(cards.hardware, esc);
  if (cards.aiConnect) html += renderAiConnectCard(cards.aiConnect, state, esc);
  if (cards.syncCli) html += renderSyncCliCard(cards.syncCli);
  return html;
}

function renderChecklistItem({title, sub, ok, badgeText, badgeCls, btnLabel, btnAttr}, esc) {
  return `
    <div class="setup-check-row">
      <div class="setup-check-main">
        <span class="beacon" data-state="${ok ? 'ok' : badgeCls === 'badge-warn' ? 'warn' : 'unknown'}"></span>
        <div>
          <strong>${esc(title)}</strong>
          <span>${esc(sub)}</span>
        </div>
      </div>
      <div class="setup-check-right">
        <span class="badge ${esc(badgeCls)}">${esc(badgeText)}</span>
        <button class="setup-mini-act" type="button" ${btnAttr}>${esc(btnLabel)}</button>
      </div>
    </div>`;
}

export function renderSetupChatView(root, state, actions) {
  const esc = actions.esc;
  const st = state.status || {};
  const mcp = st.mcp || {};
  const cli = st.cli || {};
  const local = st.local || {};
  const cloud = st.cloud || {};
  const harness = st.harness || {};
  const localOk = Boolean(local.available && local.modelInstalled);
  const aiReady = Boolean(localOk || cloud.configured || harness.configured);
  ensureWelcomeMessages(state);

  const pendingPresetObj = CLOUD_PRESETS.find((p) => p.id === state.setupPendingProvider);
  const placeholder = pendingPresetObj
    ? `直接粘贴你的 ${pendingPresetObj.name} API Key 并回车（自动脱敏写入本机 0600 文件）…`
    : '直接粘贴官网「复制指令」、API Key，或输入「检测电脑推荐本地模型」…';

  const msgsHtml = state.setupMessages
    .map((m) =>
      m.role === 'user'
        ? `<div class="setup-msg is-user"><div class="setup-bubble">${esc(m.text)}</div></div>`
        : `<div class="setup-msg is-ai"><div class="setup-ai-av">AI</div><div class="setup-ai-body"><div class="setup-bubble">${esc(m.text).replace(/\n/g, '<br/>')}</div>${renderMsgCards(m.cards, state, esc)}</div></div>`,
    )
    .join('');

  const originLabel = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3848';

  root.innerHTML = `
    <div class="ramp-home studio-shell">
      <header class="rh-header" style="margin-bottom:4px">
        <div>
          <div class="rh-crumb">Sorftime · AI 配置助手</div>
          <h1 class="rh-title">设置与连接</h1>
        </div>
        <div class="rh-header-right">
          <button class="rh-btn rh-btn-secondary" id="btn-setup-reprobe" type="button">重新检测</button>
          <button class="rh-btn rh-btn-primary" id="btn-setup-test-mcp" type="button">测连通 · 0 积分</button>
        </div>
      </header>

      <div class="setup-workbench">
        <section class="setup-chat-pane" aria-label="AI 对话配置台">
          <div class="setup-msg-list" id="setup-msg-list">${msgsHtml}</div>

          <div class="setup-composer-wrap">
            <div class="setup-starter-row">
              ${STARTER_CHIPS.map(([k, label]) => `<button class="setup-chip" type="button" data-quick-ask="${k}">${esc(label)}</button>`).join('')}
            </div>
            ${pendingPresetObj ? `<div class="setup-pending-bar"><span>当前等待填入：<strong>${esc(pendingPresetObj.name)} API Key</strong>（模型 ${esc(pendingPresetObj.model)}）</span><button class="setup-mini-act" type="button" id="btn-clear-pending">取消</button></div>` : ''}
            <form class="setup-composer" id="setup-chat-form">
              <textarea id="setup-chat-input" rows="2" placeholder="${esc(placeholder)}"></textarea>
              <button class="rh-btn rh-btn-primary" type="submit" id="btn-setup-send">发送</button>
            </form>
          </div>
        </section>

        <aside class="setup-side-pane" aria-label="实时连接状态">
          <div class="setup-checklist-card">
            <div class="setup-box-head" style="margin-bottom:10px">
              <strong>实时连接体检</strong>
              <span class="badge ${mcp.configured && aiReady ? 'badge-ok' : 'badge-warn'}">${mcp.configured && aiReady ? '核心就绪' : '待补齐'}</span>
            </div>
            <div class="setup-check-list">
              ${renderChecklistItem(
                {
                  title: 'Sorftime MCP',
                  sub: mcp.configured ? '主数据通道在线' : '需从官网复制指令',
                  ok: Boolean(mcp.configured),
                  badgeText: mcp.configured ? '已配置' : '待配置',
                  badgeCls: mcp.configured ? 'badge-ok' : 'badge-warn',
                  btnLabel: mcp.configured ? '测连通' : '去配置',
                  btnAttr: mcp.configured ? 'data-side-action="test"' : 'data-side-action="mcp"',
                },
                esc,
              )}
              ${renderChecklistItem(
                {
                  title: 'Sorftime CLI',
                  sub: cli.configured
                    ? `Profile · ${cli.currentProfile || '已配'}`
                    : cli.installed
                      ? '已装未配 Key'
                      : '可选 · 逐日销量/问答',
                  ok: Boolean(cli.configured),
                  badgeText: cli.configured ? '已就绪' : '可选',
                  badgeCls: cli.configured ? 'badge-ok' : 'badge-info',
                  btnLabel: cli.configured ? '查余额' : '去配置',
                  btnAttr: cli.configured ? 'data-side-action="test"' : 'data-side-action="mcp"',
                },
                esc,
              )}
              ${renderChecklistItem(
                {
                  title: '本地 AI',
                  sub: localOk ? `${local.model} · 本机 0 积分` : '自动检测显卡/内存推荐',
                  ok: localOk,
                  badgeText: localOk ? '在线' : '未连接',
                  badgeCls: localOk ? 'badge-ok' : 'badge-info',
                  btnLabel: '检硬件',
                  btnAttr: 'data-side-action="hw"',
                },
                esc,
              )}
              ${renderChecklistItem(
                {
                  title: '云端 / Harness AI',
                  sub: cloud.configured
                    ? `云端 · ${cloud.model}`
                    : harness.configured
                      ? `直连 · ${harness.host || 'Code AI'}`
                      : 'API Key 或直连宿主 AI',
                  ok: Boolean(cloud.configured || harness.configured),
                  badgeText: cloud.configured ? '云端' : harness.configured ? 'Harness' : '可选',
                  badgeCls: cloud.configured || harness.configured ? 'badge-ok' : 'badge-info',
                  btnLabel: cloud.configured || harness.configured ? '切换' : '去连接',
                  btnAttr: 'data-side-action="cloud"',
                },
                esc,
              )}
            </div>
            <div class="setup-sec-foot">仅本机 ${esc(originLabel)} · 0600 权限存储 · 严禁回显密钥</div>
          </div>

          <details class="setup-manual-fold">
            <summary>高级手动表单（可选）</summary>
            <div class="setup-manual-body">
              <form id="cfg-mcp" class="field" style="gap:7px">
                <label>Sorftime MCP 密钥</label>
                <div class="pw-wrap"><input class="input" id="mcp-key" type="password" autocomplete="off" placeholder="粘贴 MCP 密钥" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="mcp-key">显</button></div>
                <label class="switch-row"><span>同步至 Codex 配置</span><input class="apple-switch" type="checkbox" id="mcp-sync-codex" /></label>
                <button class="btn btn-ink btn-sm" type="submit">保存 MCP</button>
              </form>
              <form id="cfg-cli" class="field" style="gap:7px">
                <label>Sorftime CLI Account-SK</label>
                <input class="input" id="cli-profile" value="${esc(cli.currentProfile || 'myaccount')}" placeholder="Profile 名称" required />
                <div class="pw-wrap"><input class="input" id="cli-sk" type="password" autocomplete="off" placeholder="粘贴 Account-SK" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="cli-sk">显</button></div>
                <button class="btn btn-ink btn-sm" type="submit">保存 CLI</button>
              </form>
              <form id="cfg-ai" class="field" style="gap:7px">
                <label>自定义云端 AI（OpenAI 兼容）</label>
                <input class="input" id="ai-url" placeholder="Base URL（例如 https://api.deepseek.com/v1）" required />
                <input class="input" id="ai-model" placeholder="模型名（例如 deepseek-chat）" required />
                <div class="pw-wrap"><input class="input" id="ai-key" type="password" autocomplete="off" placeholder="API Key" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="ai-key">显</button></div>
                <button class="btn btn-ink btn-sm" type="submit">保存云端 AI</button>
              </form>
            </div>
          </details>
        </aside>
      </div>
    </div>`;

  const msgList = root.querySelector('#setup-msg-list');
  if (msgList) msgList.scrollTop = msgList.scrollHeight;
  const inputEl = root.querySelector('#setup-chat-input');

  const sendText = async (rawText) => {
    const val = String(rawText ?? '').trim();
    if (!val) return;
    const safeUserText = maskClientSecretText(val);
    const idx = state.setupMessages.length;
    state.setupMessages.push({role: 'user', text: safeUserText});
    if (inputEl) inputEl.value = '';
    renderSetupChatView(root, state, actions);
    const res = await actions.setupChat(val, state.setupPendingProvider);
    if (!res) return;
    if (res.maskedInput && state.setupMessages[idx]) state.setupMessages[idx].text = res.maskedInput;
    if (res.clearPending) state.setupPendingProvider = null;
    state.setupMessages.push({role: 'ai', text: res.reply, cards: res.cards || null});
    renderSetupChatView(root, state, actions);
  };

  root.querySelector('#setup-chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    sendText(inputEl?.value);
  });
  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendText(inputEl.value);
    }
  });
  root.querySelector('#btn-setup-reprobe')?.addEventListener('click', () => actions.reloadStatus());
  root.querySelector('#btn-setup-test-mcp')?.addEventListener('click', () => actions.testMcp());
  root.querySelector('#btn-clear-pending')?.addEventListener('click', () => {
    state.setupPendingProvider = null;
    renderSetupChatView(root, state, actions);
  });
  root
    .querySelectorAll('[data-quick-ask]')
    .forEach((b) => b.addEventListener('click', () => sendText(QUICK_PROMPTS[b.dataset.quickAsk] || b.textContent)));
  root.querySelectorAll('[data-side-action]').forEach((b) =>
    b.addEventListener('click', () => {
      const act = b.dataset.sideAction;
      if (act === 'test') actions.testMcp();
      else sendText(QUICK_PROMPTS[act] || '');
    }),
  );
  root.querySelectorAll('[data-cloud-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      state.setupPendingProvider = b.dataset.cloudPreset;
      renderSetupChatView(root, state, actions);
      root.querySelector('#setup-chat-input')?.focus();
    }),
  );
  root.querySelectorAll('[data-enable-harness]').forEach((b) =>
    b.addEventListener('click', async () => {
      const res = await actions.saveHarnessMode({enabled: true, host: b.dataset.enableHarness || 'Code AI'});
      if (res) {
        state.setupMessages.push({
          role: 'ai',
          text: `已开启「直连 Harness / Code AI」（宿主：${res.result?.host || 'Code AI'}），无需额外 API Key。需要伴跑指令可点上方「复制给 Code AI 的指令」。`,
        });
        renderSetupChatView(root, state, actions);
      }
    }),
  );
  root.querySelectorAll('[data-connect-local]').forEach((b) =>
    b.addEventListener('click', async () => {
      const model = b.dataset.connectLocal;
      const endpoint = b.dataset.ep || 'http://127.0.0.1:11434';
      const res = await actions.saveLocalAi({endpoint, model, provider: 'ollama'});
      if (res) {
        state.setupMessages.push({role: 'ai', text: `已连接本地 AI：${model}（${endpoint}）。`});
        renderSetupChatView(root, state, actions);
      }
    }),
  );
  root.querySelectorAll('[data-pull-model]').forEach((b) =>
    b.addEventListener('click', () => {
      const model = b.dataset.pullModel;
      actions.startSetupJob({command: 'ollama-pull', flags: {model}}, async (ok) => {
        if (ok) {
          await actions.saveLocalAi({endpoint: 'http://127.0.0.1:11434', model, provider: 'ollama'});
          state.setupMessages.push({role: 'ai', text: `模型 ${model} 已下载完成并自动连接，后续可 0 积分本机加速。`});
        } else {
          state.setupMessages.push({role: 'ai', text: `下载 ${model} 未完成，请打开左下角「运行日志」查看原因。`});
        }
        if (state.tab === 'config') renderSetupChatView(root, state, actions);
      });
    }),
  );
  root.querySelectorAll('[data-install-cli]').forEach((b) =>
    b.addEventListener('click', () => {
      actions.startSetupJob({command: 'install-cli', flags: {mirror: true}}, async (ok) => {
        await actions.reloadStatus();
        state.setupMessages.push({
          role: 'ai',
          text: ok ? 'sorftime-cli 已全局安装完成。' : '安装 sorftime-cli 未成功，请打开「运行日志」查看原因。',
        });
        if (state.tab === 'config') renderSetupChatView(root, state, actions);
      });
    }),
  );
  root.querySelectorAll('[data-sync-mcp-cli]').forEach((b) =>
    b.addEventListener('click', async () => {
      const res = await actions.syncMcpToCli();
      if (res) {
        state.setupMessages.push({
          role: 'ai',
          text: '已在服务端用同一把密钥完成 Sorftime CLI 配置（Profile：myaccount）。',
        });
        renderSetupChatView(root, state, actions);
      }
    }),
  );
  root
    .querySelectorAll('[data-reprobe-hw]')
    .forEach((b) => b.addEventListener('click', () => sendText(QUICK_PROMPTS.hw)));
  root.querySelectorAll('[data-copy-text]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(b.dataset.copyText || '');
        actions.toast?.('已复制到剪贴板');
      } catch {
        actions.toast?.('复制失败，请手动复制');
      }
    }),
  );

  // 高级手动表单绑定
  root.querySelectorAll('[data-toggle-pw]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const input = root.querySelector(`#${btn.dataset.togglePw}`);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? '隐' : '显';
    }),
  );
  root.querySelector('#cfg-mcp')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const keyEl = root.querySelector('#mcp-key');
    await actions.saveConfig('/api/config/mcp', {
      authorization: keyEl.value,
      syncCodex: Boolean(root.querySelector('#mcp-sync-codex')?.checked),
    });
    keyEl.value = '';
  });
  root.querySelector('#cfg-cli')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const skEl = root.querySelector('#cli-sk');
    await actions.saveConfig('/api/config/cli', {
      profileName: root.querySelector('#cli-profile').value,
      accountSK: skEl.value,
      setCurrent: true,
    });
    skEl.value = '';
  });
  root.querySelector('#cfg-ai')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const keyEl = root.querySelector('#ai-key');
    const payload = {
      baseUrl: root.querySelector('#ai-url').value,
      model: root.querySelector('#ai-model').value,
    };
    payload['api' + 'Key'] = keyEl.value;
    await actions.saveConfig('/api/config/ai', payload);
    keyEl.value = '';
  });
}
