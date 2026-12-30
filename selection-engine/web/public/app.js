// app.js — Sorftime 指挥台主控制器（导航路由 / 右滑抽屉 / 中文确认弹窗 / 实时 SSE 执行流）
import {animateNumber, initAuroraFx, playPhaseChime, playTick, setFxState, triggerFxPulse} from './fx-canvas.js';
import {
  CMD_LABELS,
  PIPELINE_NODES,
  bindOverviewTable,
  buildConfirmPreviewHtml,
  buildOverviewHtml,
  classifyStreamLine,
  getNodeFocusRatio,
  renderVisualStatusBar,
} from './stage-stream.js';
import {openProductDrawer} from './product-drawer.js';
import {renderLauncherView} from './views-launcher.js';
import {renderConfigView, renderOutcomeDrawerForm} from './views-data.js';
import {renderProductHubView} from './views-products.js';
import {renderReportViewer} from './views-report-viewer.js';
import {renderProfileModal} from './views-profile-modal.js';
import {createInlineAgent} from './views-agent.js';

const TOKEN = document.querySelector('meta[name="sorftime-token"]')?.content || '';
const byId = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const state = {
  tab: 'overview',
  lastWorkflowTab: 'agent',
  launcherTab: 'blueocean',
  audio: false,
  status: null,
  catalog: null,
  reports: [],
  products: [],
  artifacts: [],
  artifactKind: 'all',
  reportSubTab: 'batches',
  showZeroBatches: false,
  profileInfo: null,
  hubMode: 'gallery',
  productViewMode: 'gallery',
  productFilter: 'all',
  productPlatform: 'all',
  productQuery: '',
  activeReport: null,
  activeReportReturnTab: 'reports',
  reportTabKey: null,
  pendingDive: null,
  pendingResume: null,
  lastDoneJob: null,
  scoreboard: null,
  balance: null,
  setupMessages: [],
  setupPendingProvider: null,
  askUtterance: '',
  pendingSpec: null,
  activeJobId: null,
  activeStream: null,
  jobRunning: false,
  activeNode: 3,
  completedMax: 2,
  nodeStates: {},
  streamMode: 'idle',
  streamTitle: '',
  streamTone: 'info',
  streamOutputReady: false,
};

const toast = (msg) => {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  byId('toast-stack').appendChild(el);
  window.setTimeout(() => el.remove(), 3200);
};

async function api(path, opts = {}) {
  const method = opts.method || 'GET';
  const headers = {...(method !== 'GET' ? {'Content-Type': 'application/json', 'X-Sorftime-Token': TOKEN} : {})};
  const res = await fetch(path, {...opts, method, headers});
  const data = await res.json().catch(() => ({ok: false, error: `HTTP ${res.status}`}));
  if (!res.ok || data.ok === false) throw new Error(data.error || `请求失败 (${res.status})`);
  return data;
}

const tick = () => playTick(state.audio);

function readinessInfo() {
  const st = state.status || {};
  const checks = [
    Boolean(st.node?.ok),
    Boolean(st.deps),
    Boolean(st.mcp?.configured),
    Boolean(st.cli?.configured),
    Boolean((st.local?.available && st.local?.modelInstalled) || st.cloud?.configured || st.harness?.configured),
  ];
  return {ready: checks.filter(Boolean).length, total: checks.length};
}

function updateTelemetry() {
  const st = state.status;
  if (!st) return;
  const {ready, total} = readinessInfo();
  const beacon = byId('system-beacon');
  if (beacon) {
    beacon.dataset.state = st.mcp?.configured ? 'ok' : 'warn';
    beacon.title = st.mcp?.configured ? `系统在线 (${ready}/${total})` : `待配密钥 (${ready}/${total})`;
  }
  const guideEl = byId('rail-setup-guide');
  if (guideEl) guideEl.hidden = ready === total;
  const guideText = byId('rail-setup-text');
  const guideFill = byId('rail-setup-fill');
  if (guideText)
    guideText.textContent = ready === total ? `${ready}/${total} · 通道已就绪` : `${ready}/${total} · 点击补齐密钥连接`;
  if (guideFill) {
    guideFill.style.width = `${Math.round((ready / Math.max(1, total)) * 100)}%`;
    guideFill.classList.toggle('is-warn', ready < total);
  }
}

function updateProfileBadge() {
  const el = byId('tele-profile');
  if (!el) return;
  const info = state.profileInfo;
  if (!info?.profile) {
    el.textContent = '默认';
    return;
  }
  const usd = Number(info.profile.capitalCapUsd) || 500;
  const cap = usd >= 1000 ? `$${(usd / 1000).toFixed(usd % 1000 ? 1 : 0)}k` : `$${usd}`;
  el.textContent = `${info.tier?.label || '新手'} · ${cap}`;
}

function updateNavCount() {
  const badge = byId('nav-products-count');
  if (!badge) return;
  const n = state.products.length;
  badge.hidden = n <= 0;
  badge.textContent = String(n);
}

function syncStatusBarDom() {
  const slot = byId('stream-strip');
  if (!slot) return;
  const node = PIPELINE_NODES[state.activeNode] || PIPELINE_NODES[0];
  slot.innerHTML = renderVisualStatusBar({
    mode: state.streamMode,
    tone: state.streamTone,
    activeNode: state.activeNode,
    completedMax: state.completedMax,
    nodeStates: state.nodeStates,
    title: state.streamTitle || node.desc,
    canOpenReport: state.streamOutputReady,
  });
  const repBtn = slot.querySelector('#btn-stream-report');
  if (repBtn) repBtn.onclick = () => switchTab('reports');
  const logsBtn = slot.querySelector('#btn-live-logs');
  if (logsBtn) logsBtn.onclick = () => (byId('console-drawer').hidden = false);
}

function renderOverview(root) {
  root.innerHTML = buildOverviewHtml({products: state.products, productsCount: state.products.length});
  syncStatusBarDom();
  bindOverviewTable(root, state.products, actions);
  root.querySelector('#ask-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = root.querySelector('#ask-input')?.value.trim() || '';
    state.askUtterance = val;
    actions.askAgent(val || '按当前画像帮我选 3 个亚马逊美国站蓝海品');
  });
}

function attachConsole(job, onComplete = null) {
  const body = byId('console-body');
  const cancelBtn = byId('btn-cancel-job');
  const outBtn = byId('btn-open-output');
  const b1 = byId('console-beacon');
  const b2 = byId('drawer-beacon');
  if (state.activeStream) state.activeStream.close();
  const cmdTitle = CMD_LABELS[job.command] || job.command;
  Object.assign(state, {
    activeJobId: job.id,
    jobRunning: true,
    streamMode: 'live',
    streamTitle: `${cmdTitle}执行中`,
    streamTone: 'info',
    streamOutputReady: false,
    nodeStates: {},
    completedMax: -1,
    activeNode: job.command === 'dive' ? 3 : 0,
  });
  byId('console-job-label').textContent = `${cmdTitle} · ${job.id}`;
  body.textContent = `$ ${job.cliPreview}\n`;
  cancelBtn.hidden = false;
  outBtn.hidden = true;
  b1.dataset.state = 'running';
  b2.dataset.state = 'running';
  setFxState({mode: 'running', ...getNodeFocusRatio(state.activeNode)});
  agent.syncJobEvent({command: job.command, status: 'running', activeNode: state.activeNode, title: state.streamTitle});
  syncStatusBarDom();

  let lineCount = 0;
  const es = new EventSource(`/api/jobs/${encodeURIComponent(job.id)}/stream`);
  state.activeStream = es;
  es.addEventListener('line', (e) => {
    const line = JSON.parse(e.data);
    byId('console-count').textContent = String(++lineCount);
    body.textContent += `${line.text}\n`;
    body.scrollTop = body.scrollHeight;
    const info = classifyStreamLine(line.text, job.command);
    if (info.stageIdx != null) {
      state.activeNode = info.stageIdx;
      state.completedMax = Math.max(state.completedMax, info.stageIdx - 1);
      if (info.severity === 'warn' || info.severity === 'alert') state.nodeStates[info.stageIdx] = info.severity;
      setFxState({mode: 'running', ...getNodeFocusRatio(info.stageIdx)});
      agent.syncJobEvent({
        command: job.command,
        status: 'running',
        activeNode: state.activeNode,
        title: state.streamTitle,
      });
      syncStatusBarDom();
    }
    if (info.severity === 'alert' || info.severity === 'warn') {
      triggerFxPulse(info.severity);
      playPhaseChime(state.audio, info.severity);
    }
  });
  es.addEventListener('done', async (e) => {
    const done = JSON.parse(e.data);
    es.close();
    state.jobRunning = false;
    state.streamMode = 'done';
    cancelBtn.hidden = true;
    const ok = done.status === 'completed';
    const doneLabel = CMD_LABELS[done.command] || done.command;
    b1.dataset.state = ok ? 'ok' : 'bad';
    b2.dataset.state = ok ? 'ok' : 'bad';
    body.textContent += `\n[${done.status}] exit=${done.exitCode ?? '-'}\n`;
    state.streamTitle = `${doneLabel}${ok ? '已完成' : '已中止'}`;
    state.streamTone = ok ? 'pass' : 'alert';
    if (ok) {
      state.activeNode = 5;
      state.completedMax = 5;
    }
    triggerFxPulse(ok ? 'pass' : 'alert');
    playPhaseChime(state.audio, ok ? 'pass' : 'alert');
    setFxState({mode: 'idle', ...getNodeFocusRatio(state.activeNode)});
    state.streamOutputReady = Boolean(done.output?.htmlPath || done.output?.mdPath || done.output?.jsonPath || ok);
    state.lastDoneJob = done;
    toast(ok ? `${doneLabel}已完成，正在汇总结果` : `${doneLabel}已结束`);
    await Promise.all([actions.reloadReports(), actions.reloadScoreboard()]);
    if (done.output?.htmlPath || done.output?.jsonPath) {
      const rawOut = String(done.output?.jsonPath || done.output?.htmlPath || '').replace(/\\/g, '/');
      const idx = rawOut.lastIndexOf('/out/');
      const relOut = idx >= 0 ? rawOut.slice(idx + 5) : rawOut.replace(/^out\//, '');
      outBtn.hidden = false;
      outBtn.onclick = () => actions.openReportViewer({path: relOut});
    }
    syncStatusBarDom();
    if (state.tab === 'launcher') renderCurrent();
    agent.syncJobEvent({
      command: done.command,
      status: ok ? 'completed' : 'failed',
      activeNode: ok ? 5 : state.activeNode,
      title: state.streamTitle,
    });
    if (typeof onComplete === 'function') {
      await onComplete(ok, done);
      return;
    }
    if (ok && agent.hasLiveTarget?.()) agent.triggerReadback({job: done});
  });
}

const confirmModal = byId('confirm-modal');
const outcomeDrawer = byId('outcome-drawer');
const profileModal = byId('profile-modal');

const actions = {
  esc,
  tick,
  toast,
  async setupChat(message, pendingProvider = null) {
    tick();
    try {
      const res = await api('/api/setup/chat', {
        method: 'POST',
        body: JSON.stringify({message, pendingProvider}),
      });
      if (res.status) {
        state.status = res.status;
        updateTelemetry();
      }
      if (res.balance != null) actions.setBalance(res.balance);
      return res;
    } catch (err) {
      toast(err.message);
      return null;
    }
  },
  async probeHardware() {
    try {
      return await api('/api/setup/hardware');
    } catch (err) {
      toast(err.message);
      return null;
    }
  },
  async saveLocalAi(payload) {
    tick();
    try {
      const res = await api('/api/config/local', {method: 'POST', body: JSON.stringify(payload)});
      if (res.status) {
        state.status = res.status;
        updateTelemetry();
      }
      toast(`已连接本地模型 ${payload?.model || ''}`);
      return res;
    } catch (err) {
      toast(err.message);
      return null;
    }
  },
  async saveHarnessMode(payload) {
    tick();
    try {
      const res = await api('/api/config/harness', {method: 'POST', body: JSON.stringify(payload)});
      if (res.status) {
        state.status = res.status;
        updateTelemetry();
      }
      toast('已启用直连 Harness / Code AI');
      return res;
    } catch (err) {
      toast(err.message);
      return null;
    }
  },
  async syncMcpToCli() {
    tick();
    try {
      const res = await api('/api/config/sync-mcp-to-cli', {method: 'POST', body: JSON.stringify({})});
      if (res.status) {
        state.status = res.status;
        updateTelemetry();
      }
      toast('已同步 MCP 密钥到 CLI');
      return res;
    } catch (err) {
      toast(err.message);
      return null;
    }
  },
  async startSetupJob(spec, onComplete = null) {
    tick();
    try {
      const res = await api('/api/jobs/start', {method: 'POST', body: JSON.stringify(spec)});
      byId('console-drawer').hidden = false;
      attachConsole(res.job, onComplete);
    } catch (err) {
      toast(err.message);
    }
  },
  async refreshBalance() {
    tick();
    try {
      const res = await api('/api/balance');
      state.balance = res.creditLeft;
      animateNumber(byId('tele-balance'), res.creditLeft);
      toast(`当前余额 ${res.creditLeft.toLocaleString('en-US')} 积分`);
    } catch (err) {
      toast(`查余额失败：${err.message}`);
    }
  },
  async reloadStatus() {
    state.status = await api('/api/status');
    updateTelemetry();
    if (state.tab === 'config' || state.tab === 'overview') renderCurrent();
  },
  async reloadReports() {
    const [repRes, prodRes, artRes] = await Promise.all([
      api('/api/reports'),
      api('/api/products'),
      api('/api/artifacts'),
    ]);
    state.reports = repRes.reports || [];
    state.products = prodRes.products || [];
    state.artifacts = artRes.artifacts || [];
    updateNavCount();
    if (state.tab === 'reports' || state.tab === 'overview') renderCurrent();
  },
  setProfileInfo(info) {
    state.profileInfo = info;
    updateProfileBadge();
    agent.refreshMeta?.();
  },
  openProfileModal() {
    tick();
    renderProfileModal(profileModal, state.profileInfo, esc, {
      onSave: async (payload) => {
        try {
          const res = await api('/api/profile', {method: 'POST', body: JSON.stringify(payload)});
          actions.setProfileInfo(res);
          toast(`已保存卖家画像：${res.tier?.label || ''}`);
          if (state.tab === 'launcher' || state.tab === 'agent') renderCurrent();
        } catch (err) {
          toast(`保存失败：${err.message}`);
        }
      },
      onReset: async () => {
        try {
          const res = await api('/api/profile', {method: 'DELETE'});
          actions.setProfileInfo(res);
          toast('已恢复默认卖家画像');
          if (state.tab === 'launcher' || state.tab === 'agent') renderCurrent();
        } catch (err) {
          toast(`重置失败：${err.message}`);
        }
      },
    });
  },
  async parseLink(input) {
    try {
      return (await api('/api/link-parse', {method: 'POST', body: JSON.stringify({input})})).parsed;
    } catch {
      return null;
    }
  },
  readbackArtifact(art) {
    tick();
    switchTab('agent');
    agent.triggerReadback({
      artifactRel: art.jsonRel || art.mdRel || art.id,
      agentId: art.kind === 'dive' ? 'sourcing' : art.kind === 'stage' ? 'insight' : 'orchestrator',
    });
  },
  readbackLastJob() {
    tick();
    switchTab('agent');
    if (state.lastDoneJob) agent.triggerReadback({job: state.lastDoneJob});
  },
  async openReportViewer({path = '', seedId = ''} = {}) {
    tick();
    const qs = seedId ? `seedId=${encodeURIComponent(seedId)}` : `path=${encodeURIComponent(path)}`;
    try {
      const res = await api(`/api/reports/detail?${qs}`);
      if (state.tab !== 'report-viewer') state.activeReportReturnTab = state.tab;
      Object.assign(state, {activeReport: res.report, reportTabKey: null, tab: 'report-viewer'});
      document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === 'reports'));
      syncSubNavActive();
      renderCurrent();
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch (err) {
      toast(`打开报告失败：${err.message}`);
    }
  },
  openProductModal(item, initialTab = 'overview') {
    tick();
    openProductDrawer(item, {esc, actions, initialTab});
  },
  jumpToDive(asin, site = 'US', platform = 'amazon') {
    state.pendingDive = {asin, site, platform};
    state.launcherTab = 'dive';
    switchTab('launcher');
  },
  resumeBlueocean(dirRel) {
    state.pendingResume = dirRel;
    state.launcherTab = 'blueocean';
    switchTab('launcher');
  },
  syncNavSub: (agentId = null) => syncSubNavActive(agentId),
  switchTab: (tab) => switchTab(tab),
  askAgent(text = '', agentId = null) {
    tick();
    if (agentId) agent.selectAgent(agentId);
    switchTab('agent');
    syncSubNavActive(agentId || null);
    if (text && String(text).trim()) agent.send(text, agentId || null);
    else agent.focusInput();
  },
  setBalance(creditLeft) {
    if (creditLeft == null || !Number.isFinite(Number(creditLeft))) return;
    state.balance = Number(creditLeft);
    const el = byId('tele-balance');
    if (el) animateNumber(el, state.balance);
  },
  async reloadScoreboard() {
    state.scoreboard = await api('/api/scoreboard');
    if ((state.tab === 'reports' && state.hubMode === 'live') || state.tab === 'overview') renderCurrent();
  },
  async saveConfig(url, payload) {
    tick();
    try {
      await api(url, {method: 'POST', body: JSON.stringify(payload)});
      toast('已安全保存（0600）');
      await actions.reloadStatus();
    } catch (err) {
      toast(err.message);
    }
  },
  async testMcp() {
    tick();
    try {
      const res = await api('/api/config/test-mcp', {method: 'POST', body: '{}'});
      state.balance = res.creditLeft;
      animateNumber(byId('tele-balance'), res.creditLeft);
      triggerFxPulse('pass');
      toast(`MCP 正常 · 余额 ${res.creditLeft.toLocaleString('en-US')}`);
    } catch (err) {
      triggerFxPulse('alert');
      toast(`测试失败：${err.message}`);
    }
  },
  async generateHtml(dirRel) {
    try {
      attachConsole((await api('/api/reports/generate-html', {method: 'POST', body: JSON.stringify({dirRel})})).job);
    } catch (err) {
      toast(err.message);
    }
  },
  async scoreboardAction(action) {
    try {
      attachConsole((await api(`/api/scoreboard/${action}`, {method: 'POST', body: '{}'})).job);
    } catch (err) {
      toast(err.message);
    }
  },
  async startDirect(spec) {
    tick();
    try {
      attachConsole((await api('/api/jobs/start', {method: 'POST', body: JSON.stringify(spec)})).job);
    } catch (err) {
      toast(err.message);
    }
  },
  async requestLaunch(spec) {
    tick();
    try {
      const res = await api('/api/jobs/preview', {method: 'POST', body: JSON.stringify(spec)});
      state.pendingSpec = spec;
      byId('confirm-body').innerHTML = buildConfirmPreviewHtml(res.preview, esc);
      confirmModal.showModal();
    } catch (err) {
      toast(err.message);
    }
  },
  openOutcomeDrawer(rec = {}) {
    const form = byId('outcome-form');
    renderOutcomeDrawerForm(form, rec, state.catalog?.outcomeStages || [], esc, {
      onCancel: () => outcomeDrawer.close(),
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          const res = await api('/api/scoreboard/outcome', {
            method: 'POST',
            body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
          });
          state.scoreboard = {...(state.scoreboard || {}), summary: res.summary};
          outcomeDrawer.close();
          toast(`已保存 ${res.entry.asin}`);
          await actions.reloadScoreboard();
        } catch (err) {
          toast(err.message);
        }
      },
    });
    outcomeDrawer.showModal();
  },
};

function renderCurrent() {
  const root = byId('view-root');
  if (state.tab === 'overview') renderOverview(root);
  else if (state.tab === 'agent') agent.mount(root);
  else if (state.tab === 'launcher') renderLauncherView(root, state, actions);
  else if (state.tab === 'reports') renderProductHubView(root, state, actions);
  else if (state.tab === 'report-viewer') renderReportViewer(root, state, actions);
  else if (state.tab === 'config') renderConfigView(root, state, actions);
  root.querySelectorAll('[data-goto]').forEach((el) => el.addEventListener('click', () => switchTab(el.dataset.goto)));
}

let lastAgentPick = 'orchestrator';
function syncSubNavActive(agentId = null) {
  if (agentId) lastAgentPick = agentId;
  const inWf = state.tab === 'agent' || state.tab === 'launcher';
  const inRep = state.tab === 'reports' || state.tab === 'report-viewer';
  const launcherKey =
    state.launcherTab === 'dive'
      ? 'dive'
      : state.launcherTab === 'crossplatform' || state.launcherTab === 'select'
        ? 'crossplatform'
        : 'blueocean';
  document.querySelectorAll('.nav-item').forEach((n) => {
    const t = n.dataset.tab;
    n.classList.toggle('active', t === 'workflow' ? inWf : (t === 'reports' && inRep) || t === state.tab);
  });
  document.querySelectorAll('.nav-group').forEach((g) => {
    g.classList.toggle('is-open', (g.dataset.group === 'workflow' && inWf) || (g.dataset.group === 'reports' && inRep));
  });
  document.querySelectorAll('[data-wf-sub]').forEach((el) => {
    const sub = el.dataset.wfSub;
    el.classList.toggle(
      'active',
      (sub === 'chat' && state.tab === 'agent') || (state.tab === 'launcher' && sub === launcherKey),
    );
  });
  document.querySelectorAll('[data-agent-pick]').forEach((el) => {
    el.classList.toggle('active', state.tab === 'agent' && el.dataset.agentPick === lastAgentPick);
  });
  document.querySelectorAll('[data-hub-mode]').forEach((el) => {
    const m = state.hubMode === 'artifacts' ? 'batches' : state.hubMode;
    el.classList.toggle('active', state.tab === 'reports' && el.dataset.hubMode === m);
  });
}

function switchTab(tab) {
  if (tab === 'workflow') state.tab = state.lastWorkflowTab === 'launcher' ? 'launcher' : 'agent';
  else if (tab === 'scoreboard') Object.assign(state, {hubMode: 'live', tab: 'reports'});
  else if (tab === 'artifacts') Object.assign(state, {hubMode: 'batches', reportSubTab: 'artifacts', tab: 'reports'});
  else state.tab = tab;
  if (state.tab === 'agent' || state.tab === 'launcher') state.lastWorkflowTab = state.tab;
  tick();
  document.body.dataset.view = state.tab;
  syncSubNavActive();
  renderCurrent();
}

document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.goto)));
byId('btn-refresh-balance')?.addEventListener('click', () => actions.refreshBalance());
byId('btn-seller-profile')?.addEventListener('click', () => actions.openProfileModal());
byId('btn-toggle-rail')?.addEventListener('click', () => byId('workspace-frame')?.classList.toggle('rail-collapsed'));
byId('btn-cmd-search')?.addEventListener('click', () => {
  tick();
  switchTab('agent');
  agent.focusInput();
});
document.querySelectorAll('[data-wf-sub]').forEach((b) =>
  b.addEventListener('click', () => {
    if (b.dataset.wfSub === 'chat') switchTab('agent');
    else {
      state.launcherTab = b.dataset.wfSub;
      switchTab('launcher');
    }
  }),
);
document.querySelectorAll('[data-hub-mode]').forEach((b) =>
  b.addEventListener('click', () => {
    state.hubMode = b.dataset.hubMode;
    if (b.dataset.hubMode === 'batches') state.reportSubTab = 'batches';
    switchTab('reports');
  }),
);
byId('btn-toggle-console').addEventListener(
  'click',
  () => (byId('console-drawer').hidden = !byId('console-drawer').hidden),
);
byId('btn-close-console').addEventListener('click', () => (byId('console-drawer').hidden = true));
byId('btn-cancel-job').addEventListener('click', async () => {
  if (state.activeJobId)
    await api(`/api/jobs/${encodeURIComponent(state.activeJobId)}/cancel`, {method: 'POST', body: '{}'}).catch(
      () => {},
    );
});
byId('confirm-close').addEventListener('click', () => confirmModal.close());
byId('confirm-cancel').addEventListener('click', () => confirmModal.close());
byId('confirm-go').addEventListener('click', async () => {
  const spec = state.pendingSpec;
  confirmModal.close();
  if (spec) await actions.startDirect(spec);
});
byId('outcome-close').addEventListener('click', () => outcomeDrawer.close());
byId('profile-modal-close').addEventListener('click', () => profileModal.close());
const agent = createInlineAgent({state, actions, token: TOKEN});
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    tick();
    switchTab('agent');
    agent.focusInput();
  }
});

async function boot() {
  initAuroraFx();
  setFxState({mode: 'idle', ...getNodeFocusRatio(state.activeNode)});
  try {
    const [status, catalog, reportsRes, productsRes, artifactsRes, scoreboard, profileInfo] = await Promise.all([
      api('/api/status'),
      api('/api/catalog'),
      api('/api/reports'),
      api('/api/products'),
      api('/api/artifacts'),
      api('/api/scoreboard'),
      api('/api/profile'),
    ]);
    Object.assign(state, {
      status,
      catalog,
      reports: reportsRes.reports || [],
      products: productsRes.products || [],
      artifacts: artifactsRes.artifacts || [],
      scoreboard,
      profileInfo,
    });
    updateTelemetry();
    updateProfileBadge();
    updateNavCount();
    document.body.dataset.view = state.tab;
    syncSubNavActive();
    renderCurrent();
  } catch (err) {
    byId('view-root').innerHTML = `<div class="banner banner-warn">加载失败：${esc(err.message)}</div>`;
  }
}

boot();
