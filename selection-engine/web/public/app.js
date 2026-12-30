// app.js — 黑曜石极光指挥舱主控制器（极简可视化状态胶囊 / 6 节点能量管线 / 零干扰 SSE 联动）
import {
  animateNumber,
  bindWorldMapHover,
  drawWorldDotMap,
  initAuroraFx,
  playPhaseChime,
  playTick,
  setFxState,
  triggerFxPulse,
} from './fx-canvas.js';
import {
  DEMO_STREAM_SCRIPT,
  PIPELINE_NODES,
  buildOverviewHtml,
  classifyStreamLine,
  createTypewriterStream,
  getNodeFocusRatio,
  renderPipelineHtml,
  renderVisualStatusBar,
} from './stage-stream.js';
import {renderLauncherView} from './views-launcher.js';
import {renderConfigView, renderOutcomeDrawerForm} from './views-data.js';
import {renderProductDossierModal, renderProductHubView} from './views-products.js';
import {renderReportViewer} from './views-report-viewer.js';
import {renderProfileModal} from './views-profile-modal.js';
import {createInlineAgent} from './views-agent.js';

const TOKEN = document.querySelector('meta[name="sorftime-token"]')?.content || '';
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const state = {
  tab: 'overview',
  launcherTab: 'blueocean',
  reportFilter: 'all',
  selectedReportId: null,
  audio: false,
  status: null,
  catalog: null,
  reports: [],
  products: [],
  artifacts: [],
  artifactKind: 'all',
  profileInfo: null,
  hubMode: 'gallery',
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
  askUtterance: '预算10万元帮我选亚马逊美国站蓝海品',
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
  streamBadges: [],
  streamPlan: null,
  streamOutputReady: false,
  demoRunner: null,
};

const toast = (msg) => {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.getElementById('toast-stack').appendChild(el);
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

function updateTelemetry() {
  const st = state.status;
  if (!st) return;
  const beacon = document.getElementById('system-beacon');
  const text = document.getElementById('tele-system');
  if (!beacon || !text) return;
  beacon.dataset.state = st.mcp?.configured ? 'ok' : 'warn';
  text.textContent = st.mcp?.configured ? '系统在线' : '待配密钥';
}

function updateProfileBadge() {
  const el = document.getElementById('tele-profile');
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

function readinessInfo() {
  const st = state.status || {};
  const checks = [
    Boolean(st.node?.ok),
    Boolean(st.deps),
    Boolean(st.mcp?.configured),
    Boolean(st.cli?.configured),
    Boolean((st.local?.available && st.local?.modelInstalled) || st.cloud?.configured),
  ];
  return {ready: checks.filter(Boolean).length, total: checks.length};
}

function pushBadges(newBadges = [], severity = 'info') {
  for (const b of newBadges) {
    if (!state.streamBadges.some((x) => x.text === b.text)) {
      state.streamBadges.push(b);
    }
  }
  if (state.streamBadges.length > 4) state.streamBadges = state.streamBadges.slice(-4);
  if (severity === 'alert' || severity === 'warn' || severity === 'pass') state.streamTone = severity;
  syncStatusBarDom();
}

function syncPipelineDom() {
  const slot = document.getElementById('pipeline-slot');
  if (!slot) return;
  slot.innerHTML = renderPipelineHtml({
    activeIndex: state.activeNode,
    completedMax: state.completedMax,
    nodeStates: state.nodeStates,
    running: state.jobRunning || state.streamMode === 'demo',
  });
  slot.querySelectorAll('[data-node-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.nodeIdx);
      state.activeNode = idx;
      setFxState({...getNodeFocusRatio(idx)});
      tick();
      if (!state.jobRunning && state.streamMode !== 'demo') {
        state.streamMode = 'idle';
        state.streamTitle = '';
        state.streamTone = 'info';
        state.streamBadges = [];
        state.streamPlan = null;
        syncStatusBarDom();
      }
      syncPipelineDom();
    });
  });
}

function syncStatusBarDom() {
  const slot = document.getElementById('stream-strip');
  if (!slot) return;
  const node = PIPELINE_NODES[state.activeNode] || PIPELINE_NODES[0];
  slot.innerHTML = renderVisualStatusBar({
    mode: state.streamMode,
    tone: state.streamTone,
    activeNode: state.activeNode,
    completedMax: state.completedMax,
    nodeStates: state.nodeStates,
    badges: state.streamBadges,
    title: state.streamTitle,
    planData: state.streamPlan,
    canOpenReport: state.streamOutputReady,
  });
  const stopBtn = slot.querySelector('#btn-stop-demo');
  if (stopBtn) stopBtn.onclick = stopDemoStream;
  const planBtn = slot.querySelector('#btn-plan-go');
  if (planBtn) {
    planBtn.onclick = () => {
      const firstProg = state.streamPlan?.steps?.[0]?.stage?.program;
      state.launcherTab = ['blueocean', 'dive', 'select', 'stage', 'market'].includes(firstProg)
        ? firstProg
        : 'blueocean';
      switchTab('launcher');
    };
  }
  const repBtn = slot.querySelector('#btn-stream-report');
  if (repBtn) repBtn.onclick = () => switchTab('reports');
  const logsBtn = slot.querySelector('#btn-live-logs');
  if (logsBtn) logsBtn.onclick = () => (document.getElementById('console-drawer').hidden = false);
  const jumpBtn = slot.querySelector('#btn-node-jump');
  if (jumpBtn) {
    jumpBtn.onclick = () => {
      if (node.tab === 'reports') switchTab('reports');
      else {
        state.launcherTab = node.tab;
        switchTab('launcher');
      }
    };
  }
}

function stopDemoStream() {
  state.demoRunner?.stop();
  state.demoRunner = null;
  if (state.streamMode === 'demo') {
    Object.assign(state, {
      streamMode: 'idle',
      streamTitle: '',
      streamTone: 'info',
      streamBadges: [],
      nodeStates: {},
      completedMax: Math.max(0, state.activeNode - 1),
    });
    setFxState({mode: 'idle', ...getNodeFocusRatio(state.activeNode)});
    syncPipelineDom();
    syncStatusBarDom();
  }
}

function startDemoStream() {
  stopDemoStream();
  if (state.jobRunning) return toast('当前有任务运行中');
  Object.assign(state, {
    streamMode: 'demo',
    streamTitle: '准备就绪',
    streamTone: 'info',
    streamBadges: [],
    streamPlan: null,
    nodeStates: {},
    completedMax: -1,
    activeNode: 0,
  });
  setFxState({mode: 'running', ...getNodeFocusRatio(0)});
  syncPipelineDom();
  syncStatusBarDom();

  state.demoRunner = createTypewriterStream(DEMO_STREAM_SCRIPT, {
    onStep(step) {
      state.activeNode = step.stageIdx;
      state.completedMax = Math.max(state.completedMax, step.stageIdx - 1);
      state.streamTitle = step.title;
      if (step.severity === 'warn' || step.severity === 'alert') {
        state.nodeStates[step.stageIdx] = step.severity;
        triggerFxPulse(step.severity);
        playPhaseChime(state.audio, step.severity);
      } else if (step.severity === 'pass') {
        triggerFxPulse('pass');
        playPhaseChime(state.audio, 'pass');
      }
      setFxState({mode: 'running', ...getNodeFocusRatio(step.stageIdx)});
      pushBadges([step.badge], step.severity);
      syncPipelineDom();
    },
    onComplete() {
      state.demoRunner = null;
      state.streamMode = 'idle';
      state.completedMax = 5;
      state.streamTitle = '演示完成';
      setFxState({mode: 'idle', ...getNodeFocusRatio(5)});
      syncPipelineDom();
      syncStatusBarDom();
    },
  });
}

function renderOverview(root) {
  const {ready, total} = readinessInfo();
  root.innerHTML = buildOverviewHtml({
    askUtterance: state.askUtterance,
    balance: state.balance,
    reports: state.reports,
    productsCount: state.products.length,
    jobRunning: state.jobRunning,
    ready,
    total,
    scoreboardSummary: state.scoreboard?.summary,
  });
  syncPipelineDom();
  syncStatusBarDom();

  const mapCanvas = root.querySelector('#world-map-canvas');
  drawWorldDotMap(mapCanvas, {activeSites: ['US', 'GB', 'DE', 'JP', 'SG', 'MX', 'CN']});
  bindWorldMapHover(mapCanvas, root.querySelector('#map-tooltip'), ['US', 'GB', 'DE', 'JP', 'SG', 'MX', 'CN']);

  root.querySelector('#btn-play-demo').addEventListener('click', startDemoStream);
  root.querySelector('#card-balance-check').addEventListener('click', () => actions.refreshBalance());
  root.querySelector('#dock-ops').addEventListener('click', () => {
    if (state.jobRunning) document.getElementById('console-drawer').hidden = false;
    else actions.startDirect({command: 'heartbeat', flags: {}});
  });
  root.querySelector('#ask-form').addEventListener('submit', (e) => {
    e.preventDefault();
    state.askUtterance = root.querySelector('#ask-input').value.trim();
    actions.askAgent(state.askUtterance);
  });
}

function attachConsole(job) {
  stopDemoStream();
  const body = document.getElementById('console-body');
  const cancelBtn = document.getElementById('btn-cancel-job');
  const outBtn = document.getElementById('btn-open-output');
  const b1 = document.getElementById('console-beacon');
  const b2 = document.getElementById('drawer-beacon');
  if (state.activeStream) state.activeStream.close();
  Object.assign(state, {
    activeJobId: job.id,
    jobRunning: true,
    streamMode: 'live',
    streamTitle: `${job.command} 执行中`,
    streamTone: 'info',
    streamBadges: [],
    streamPlan: null,
    streamOutputReady: false,
    nodeStates: {},
    completedMax: -1,
    activeNode: job.command === 'dive' ? 3 : 0,
  });
  // 默认不强弹黑框终端抽屉，保持主视觉纯净；顶栏 >_ 点亮脉冲，用户可随时点击查看详情
  document.getElementById('console-job-label').textContent = `${job.command} · ${job.id}`;
  body.textContent = `$ ${job.cliPreview}\n`;
  cancelBtn.hidden = false;
  outBtn.hidden = true;
  b1.dataset.state = 'running';
  b2.dataset.state = 'running';
  setFxState({mode: 'running', ...getNodeFocusRatio(state.activeNode)});
  agent.syncJobEvent({
    command: job.command,
    status: 'running',
    activeNode: state.activeNode,
    title: `${job.command} 执行中`,
  });
  syncPipelineDom();
  syncStatusBarDom();

  let lineCount = 0;
  const es = new EventSource(`/api/jobs/${encodeURIComponent(job.id)}/stream`);
  state.activeStream = es;
  es.addEventListener('line', (e) => {
    const line = JSON.parse(e.data);
    lineCount += 1;
    document.getElementById('console-count').textContent = String(lineCount);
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
        title: `${job.command} 执行中`,
      });
      syncPipelineDom();
    }
    if (info.severity === 'alert' || info.severity === 'warn') {
      triggerFxPulse(info.severity);
      playPhaseChime(state.audio, info.severity);
    }
    if (info.badges.length) pushBadges(info.badges, info.severity);
  });
  es.addEventListener('done', async (e) => {
    const done = JSON.parse(e.data);
    es.close();
    state.jobRunning = false;
    state.streamMode = 'done';
    cancelBtn.hidden = true;
    const ok = done.status === 'completed';
    b1.dataset.state = ok ? 'ok' : 'bad';
    b2.dataset.state = ok ? 'ok' : 'bad';
    body.textContent += `\n[${done.status}] exit=${done.exitCode ?? '-'}\n`;
    state.streamTitle = `${done.command} ${ok ? '已完成' : '已中止'}`;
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
    toast(ok ? `${done.command} 执行完成，正在汇总结果` : `${done.command} 已结束`);
    await Promise.all([actions.reloadReports(), actions.reloadScoreboard()]);
    if (done.output?.htmlPath || done.output?.jsonPath) {
      const rawOut = String(done.output?.jsonPath || done.output?.htmlPath || '').replace(/\\/g, '/');
      const idx = rawOut.lastIndexOf('/out/');
      const relOut = idx >= 0 ? rawOut.slice(idx + 5) : rawOut.replace(/^out\//, '');
      outBtn.hidden = false;
      outBtn.onclick = () => actions.openReportViewer({path: relOut});
    }
    syncPipelineDom();
    syncStatusBarDom();
    if (state.tab === 'launcher') renderCurrent();
    agent.syncJobEvent({
      command: done.command,
      status: ok ? 'completed' : 'failed',
      activeNode: ok ? 5 : state.activeNode,
      title: state.streamTitle,
    });
    if (ok && agent.hasLiveTarget?.()) {
      agent.triggerReadback({job: done});
    }
  });
}

const confirmModal = document.getElementById('confirm-modal');
const outcomeDrawer = document.getElementById('outcome-drawer');
const productModal = document.getElementById('product-modal');
const profileModal = document.getElementById('profile-modal');

const actions = {
  esc,
  tick,
  async refreshBalance() {
    tick();
    try {
      const res = await api('/api/balance');
      state.balance = res.creditLeft;
      animateNumber(document.getElementById('tele-balance'), res.creditLeft);
      const ov = document.getElementById('ov-balance');
      if (ov) animateNumber(ov, res.creditLeft);
      toast(`当前余额 ${res.creditLeft.toLocaleString('en-US')} 积分`);
      if (state.tab === 'overview') renderCurrent();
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
      const res = await api('/api/link-parse', {method: 'POST', body: JSON.stringify({input})});
      return res.parsed;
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
      state.activeReport = res.report;
      state.reportTabKey = null;
      state.tab = 'report-viewer';
      document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === 'reports'));
      renderCurrent();
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch (err) {
      toast(`打开报告失败：${err.message}`);
    }
  },
  openProductModal(item) {
    tick();
    renderProductDossierModal(productModal, item, esc, actions);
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
  switchTab(tab) {
    switchTab(tab);
  },
  askAgent(text = '', agentId = null) {
    tick();
    stopDemoStream();
    if (agentId) agent.selectAgent(agentId);
    switchTab('agent');
    if (text && String(text).trim()) agent.send(text, agentId || null);
    else agent.focusInput();
  },
  setBalance(creditLeft) {
    if (creditLeft == null || !Number.isFinite(Number(creditLeft))) return;
    state.balance = Number(creditLeft);
    const topEl = document.getElementById('tele-balance');
    if (topEl) animateNumber(topEl, state.balance);
    const ovEl = document.getElementById('ov-balance');
    if (ovEl) animateNumber(ovEl, state.balance);
  },
  async reloadScoreboard() {
    state.scoreboard = await api('/api/scoreboard');
    if (state.tab === 'scoreboard' || state.tab === 'overview') renderCurrent();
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
      animateNumber(document.getElementById('tele-balance'), res.creditLeft);
      triggerFxPulse('pass');
      toast(`MCP 正常 · 余额 ${res.creditLeft.toLocaleString('en-US')}`);
    } catch (err) {
      triggerFxPulse('alert');
      toast(`测试失败：${err.message}`);
    }
  },
  async generateHtml(dirRel) {
    try {
      const res = await api('/api/reports/generate-html', {method: 'POST', body: JSON.stringify({dirRel})});
      attachConsole(res.job);
    } catch (err) {
      toast(err.message);
    }
  },
  async scoreboardAction(action) {
    try {
      const res = await api(`/api/scoreboard/${action}`, {method: 'POST', body: '{}'});
      attachConsole(res.job);
    } catch (err) {
      toast(err.message);
    }
  },
  async startDirect(spec) {
    tick();
    try {
      const res = await api('/api/jobs/start', {method: 'POST', body: JSON.stringify(spec)});
      attachConsole(res.job);
    } catch (err) {
      toast(err.message);
    }
  },
  async requestLaunch(spec) {
    tick();
    try {
      const res = await api('/api/jobs/preview', {method: 'POST', body: JSON.stringify(spec)});
      state.pendingSpec = spec;
      const p = res.preview;
      const pills = (p.argv || [])
        .slice(0, 6)
        .map((a) => `<span class="v-chip">${esc(a.replace(/^--/, ''))}</span>`)
        .join('');
      document.getElementById('confirm-body').innerHTML = `
        <div class="launch-pills">
          <span class="badge ${p.paid ? 'badge-warn' : 'badge-ok'}">${p.paid ? '会扣 Sorftime 积分' : '0 积分'}</span>
          <span class="v-chip">${esc(p.command)}</span>
          ${pills}
        </div>
        <div style="font-size:13px;color:var(--text-muted)">${esc(p.estNote)}</div>
        <details class="details-cmd"><summary>查看完整命令</summary><pre class="md-view" style="max-height:96px;margin:6px 0 0">${esc(p.cliPreview)}</pre></details>
      `;
      confirmModal.showModal();
    } catch (err) {
      toast(err.message);
    }
  },
  openOutcomeDrawer(rec = {}) {
    const form = document.getElementById('outcome-form');
    renderOutcomeDrawerForm(form, rec, state.catalog?.outcomeStages || [], esc, {
      onCancel: () => outcomeDrawer.close(),
      onSubmit: async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(form).entries());
        try {
          const res = await api('/api/scoreboard/outcome', {method: 'POST', body: JSON.stringify(body)});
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
  const root = document.getElementById('view-root');
  if (state.tab === 'overview') renderOverview(root);
  else if (state.tab === 'agent') agent.mount(root);
  else if (state.tab === 'launcher') renderLauncherView(root, state, actions);
  else if (state.tab === 'reports') renderProductHubView(root, state, actions);
  else if (state.tab === 'report-viewer') renderReportViewer(root, state, actions);
  else if (state.tab === 'config') renderConfigView(root, state, actions);
  root.querySelectorAll('[data-goto]').forEach((el) => el.addEventListener('click', () => switchTab(el.dataset.goto)));
}

function switchTab(tab) {
  if (tab === 'scoreboard') {
    state.hubMode = 'live';
    state.tab = 'reports';
  } else if (tab === 'artifacts') {
    state.hubMode = 'artifacts';
    state.tab = 'reports';
  } else {
    state.tab = tab;
  }
  tick();
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === state.tab));
  renderCurrent();
}

document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.goto)));
document.getElementById('btn-refresh-balance').addEventListener('click', () => actions.refreshBalance());
document.getElementById('btn-seller-profile').addEventListener('click', () => actions.openProfileModal());
document.getElementById('btn-theme').addEventListener('click', () => {
  tick();
  document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  window.__sorftimeRedrawFx?.();
  const mapCanvas = document.getElementById('world-map-canvas');
  if (mapCanvas) drawWorldDotMap(mapCanvas, {activeSites: ['US', 'GB', 'DE', 'JP', 'SG', 'MX', 'CN']});
});
document.getElementById('btn-motion').addEventListener('click', (e) => {
  const next = document.documentElement.dataset.motion === 'reduced' ? 'full' : 'reduced';
  document.documentElement.dataset.motion = next;
  e.currentTarget.setAttribute('aria-pressed', String(next === 'reduced'));
  window.__sorftimeRedrawFx?.();
  toast(next === 'reduced' ? '已减弱动效' : '已开启完整动效');
});
document.getElementById('btn-audio').addEventListener('click', (e) => {
  state.audio = !state.audio;
  e.currentTarget.setAttribute('aria-pressed', String(state.audio));
  document.getElementById('audio-wave').setAttribute('opacity', state.audio ? '1' : '0.3');
  tick();
  toast(state.audio ? '音效已开' : '音效已关');
});
document.getElementById('btn-toggle-console').addEventListener('click', () => {
  const d = document.getElementById('console-drawer');
  d.hidden = !d.hidden;
});
document.getElementById('btn-close-console').addEventListener('click', () => {
  document.getElementById('console-drawer').hidden = true;
});
document.getElementById('btn-cancel-job').addEventListener('click', async () => {
  if (!state.activeJobId) return;
  await api(`/api/jobs/${encodeURIComponent(state.activeJobId)}/cancel`, {method: 'POST', body: '{}'}).catch(() => {});
});
document.getElementById('confirm-close').addEventListener('click', () => confirmModal.close());
document.getElementById('confirm-cancel').addEventListener('click', () => confirmModal.close());
document.getElementById('confirm-go').addEventListener('click', async () => {
  const spec = state.pendingSpec;
  confirmModal.close();
  if (spec) await actions.startDirect(spec);
});
document.getElementById('outcome-close').addEventListener('click', () => outcomeDrawer.close());
document.getElementById('product-modal-close').addEventListener('click', () => productModal.close());
document.getElementById('profile-modal-close').addEventListener('click', () => profileModal.close());
const agent = createInlineAgent({state, actions, token: TOKEN});
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    tick();
    switchTab('agent');
    agent.focusInput();
  }
});
window.addEventListener(
  'resize',
  () => {
    const mapCanvas = document.getElementById('world-map-canvas');
    if (mapCanvas) drawWorldDotMap(mapCanvas, {activeSites: ['US', 'GB', 'DE', 'JP', 'SG', 'MX', 'CN']});
  },
  {passive: true},
);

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
    renderCurrent();
  } catch (err) {
    document.getElementById('view-root').innerHTML =
      `<div class="banner banner-warn">加载失败：${esc(err.message)}</div>`;
  }
}

boot();
