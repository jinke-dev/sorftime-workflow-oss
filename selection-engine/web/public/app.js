// app.js — 本地指挥舱主控制器（状态管理 / API / SSE / 2 步预算确认弹窗 / 记分牌抽屉）
import {animateNumber, playTick} from './fx-canvas.js';
import {renderLauncherView} from './views-launcher.js';
import {renderConfigView, renderReportsView, renderScoreboardView} from './views-data.js';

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
  scoreboard: null,
  balance: null,
  askMarkdown: '',
  askUtterance: '预算10万元帮我选亚马逊美国站蓝海品',
  pendingSpec: null,
  activeJobId: null,
  activeStream: null,
};

const toast = (msg) => {
  const stack = document.getElementById('toast-stack');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  stack.appendChild(el);
  window.setTimeout(() => el.remove(), 3400);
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
  const setPill = (id, stateName, text) => {
    const el = document.getElementById(id);
    if (!el) return;
    const beacon = el.querySelector('.beacon');
    if (beacon) beacon.dataset.state = stateName;
    const strong = el.querySelector('strong');
    if (strong) strong.textContent = text;
  };
  setPill('pill-mcp', st.mcp?.configured ? 'ok' : 'warn', st.mcp?.configured ? '已配置' : '待配置');
  setPill(
    'pill-cli',
    st.cli?.configured ? 'ok' : st.cli?.installed ? 'warn' : 'unknown',
    st.cli?.configured ? '就绪' : st.cli?.installed ? '缺SK' : '可选',
  );
  const aiReady = (st.local?.available && st.local?.modelInstalled) || st.cloud?.configured;
  setPill(
    'pill-ai',
    aiReady ? 'ok' : 'unknown',
    st.local?.available && st.local?.modelInstalled ? st.local.model : st.cloud?.configured ? '云端AI' : '桥接',
  );
}

function renderMiniMarkdown(md) {
  const safe = esc(md);
  const inline = (s) => s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const out = [];
  let inList = false;
  for (const rawLine of safe.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (/^[-•]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inline(line.replace(/^[-•]\s+/, ''))}</li>`);
      continue;
    }
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
    if (/^#{1,4}\s+/.test(line)) {
      out.push(`<h4>${inline(line.replace(/^#{1,4}\s+/, ''))}</h4>`);
    } else {
      out.push(`<p style="margin:4px 0">${inline(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('');
}

function renderOverview(root) {
  const st = state.status || {};
  const checks = [
    ['Node 运行环境', Boolean(st.node?.ok)],
    ['项目依赖', Boolean(st.deps)],
    ['Sorftime MCP', Boolean(st.mcp?.configured)],
    ['Sorftime CLI', Boolean(st.cli?.configured)],
    ['AI 辅助通道', Boolean((st.local?.available && st.local?.modelInstalled) || st.cloud?.configured)],
  ];
  const ready = checks.filter(([, ok]) => ok).length;
  const circ = 2 * Math.PI * 38;
  const offset = circ - (circ * ready) / checks.length;
  const recent = (state.reports || []).slice(0, 6);

  root.innerHTML = `
    <div class="hero-bento">
      <section class="spotlight-card" style="--i:0">
        <div class="hero-kicker">Autonomous Sourcing &amp; Risk Command Deck</div>
        <h1 class="hero-title">跨境选品，一步到位看清账与雷</h1>
        <p class="hero-desc">所有数字只认 Sorftime 实时接口返回，缺数据直说「缺 / 待核」。先用大白话出 0 积分计划，确认预算上限后再真正开跑。</p>
        <form id="ask-form" class="ask-row">
          <input class="input" id="ask-input" value="${esc(state.askUtterance)}" placeholder="例：预算10万帮我选亚马逊美国站蓝海品" />
          <button class="btn btn-primary" type="submit">0 积分出计划</button>
          <button class="btn btn-ghost" type="button" data-goto="launcher">打开启动台</button>
        </form>
        ${state.askMarkdown ? `<div class="ask-rendered">${renderMiniMarkdown(state.askMarkdown)}</div>` : ''}
      </section>

      <section class="spotlight-card" style="--i:1">
        <div class="section-head"><div><h3>环境就绪度</h3><p>本地只读服务 · 零运行时依赖</p></div></div>
        <div class="ring-wrap">
          <svg class="progress-ring" viewBox="0 0 96 96" aria-label="就绪度 ${ready}/${checks.length}">
            <circle class="ring-track" cx="48" cy="48" r="38"></circle>
            <circle class="ring-fill" cx="48" cy="48" r="38" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
            <text x="48" y="53" text-anchor="middle" fill="currentColor" font-size="18" font-family="Cascadia Code,monospace" font-weight="700">${ready}/${checks.length}</text>
          </svg>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:12px">
            ${checks.map(([label, ok]) => `<div><span style="color:${ok ? 'var(--ok)' : 'var(--text-dim)'}">●</span> ${esc(label)}</div>`).join('')}
          </div>
        </div>
        <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm btn-ghost" type="button" data-goto="config">一键配密钥</button>
          <button class="btn btn-sm btn-ghost" id="btn-ov-hb" type="button">跑每日心跳 (0 积分)</button>
        </div>
      </section>
    </div>

    <div class="kpi-grid">
      <div class="spotlight-card" style="--i:2"><div class="kpi-label">工作流规模</div><div class="kpi-value">14 + 57 + 38</div><div class="kpi-hint">环节 · 数据面 · 预设</div></div>
      <div class="spotlight-card" style="--i:3"><div class="kpi-label">历史报告</div><div class="kpi-value" id="ov-reports">${(state.reports || []).length}</div><div class="kpi-hint">点击下方直接预览 report.html</div></div>
      <div class="spotlight-card" style="--i:4"><div class="kpi-label">真实跟踪结果</div><div class="kpi-value">${state.scoreboard?.summary?.trackedCount ?? 0}</div><div class="kpi-hint">闭环 ${state.scoreboard?.summary?.closedCount ?? 0} 条（满 5 条算胜率）</div></div>
      <div class="spotlight-card" style="--i:5"><div class="kpi-label">账户积分</div><div class="kpi-value" id="ov-balance">${state.balance == null ? '—' : state.balance.toLocaleString('en-US')}</div><div class="kpi-hint">点右上角「余额」0 积分刷新</div></div>
    </div>

    <section class="spotlight-card" style="--i:4">
      <div class="section-head"><div><h2>最近生成的报告</h2><p>点击任意卡片跳转到报告中心预览</p></div><button class="btn btn-sm btn-ghost" type="button" data-goto="reports">查看全部</button></div>
      ${
        recent.length
          ? `<div class="two-col">${recent
              .map(
                (r) => `
            <button type="button" class="report-item" data-open-report="${esc(r.id)}">
              <div style="display:flex;justify-content:space-between;align-items:center"><span class="badge badge-info">${esc(r.kind)}</span><span class="mono" style="font-size:11px;color:var(--text-dim)">${esc(r.day || '')}</span></div>
              <div style="margin-top:6px;font-weight:600">${esc(r.title)}</div>
              <div style="margin-top:3px;font-size:12px;color:var(--text-muted)">${esc(r.summary || '')}</div>
            </button>`,
              )
              .join('')}</div>`
          : '<div class="empty-state">还没有本地报告。先在启动台跑一次心跳或蓝海选品吧。</div>'
      }
    </section>
  `;

  root.querySelector('#ask-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.askUtterance = root.querySelector('#ask-input').value.trim();
    if (!state.askUtterance) return;
    tick();
    try {
      const res = await api('/api/ask', {method: 'POST', body: JSON.stringify({utterance: state.askUtterance})});
      state.askMarkdown = res.markdown;
      renderOverview(root);
      toast('已生成 0 积分计划');
    } catch (err) {
      toast(err.message);
    }
  });
  root
    .querySelector('#btn-ov-hb')
    .addEventListener('click', () => actions.startDirect({command: 'heartbeat', flags: {}}));
  root.querySelectorAll('[data-open-report]').forEach((b) => {
    b.addEventListener('click', () => {
      state.selectedReportId = b.dataset.openReport;
      switchTab('reports');
    });
  });
}

function attachConsole(job) {
  const drawer = document.getElementById('console-drawer');
  const body = document.getElementById('console-body');
  const label = document.getElementById('console-job-label');
  const cancelBtn = document.getElementById('btn-cancel-job');
  const outBtn = document.getElementById('btn-open-output');
  const b1 = document.getElementById('console-beacon');
  const b2 = document.getElementById('drawer-beacon');
  if (state.activeStream) state.activeStream.close();
  state.activeJobId = job.id;
  drawer.hidden = false;
  label.textContent = `${job.command} · ${job.id}`;
  body.textContent = `$ ${job.cliPreview}\n`;
  cancelBtn.hidden = false;
  outBtn.hidden = true;
  b1.dataset.state = 'running';
  b2.dataset.state = 'running';
  let lineCount = 0;

  const es = new EventSource(`/api/jobs/${encodeURIComponent(job.id)}/stream`);
  state.activeStream = es;
  es.addEventListener('line', (e) => {
    const line = JSON.parse(e.data);
    lineCount += 1;
    document.getElementById('console-count').textContent = String(lineCount);
    body.textContent += `${line.text}\n`;
    body.scrollTop = body.scrollHeight;
  });
  es.addEventListener('done', async (e) => {
    const done = JSON.parse(e.data);
    es.close();
    cancelBtn.hidden = true;
    const ok = done.status === 'completed';
    b1.dataset.state = ok ? 'ok' : 'bad';
    b2.dataset.state = ok ? 'ok' : 'bad';
    body.textContent += `\n[${done.status}] exit=${done.exitCode ?? '-'}\n`;
    toast(ok ? `${done.command} 执行完成` : `${done.command} 已结束（${done.status}）`);
    await Promise.all([actions.reloadReports(), actions.reloadScoreboard()]);
    if (done.output?.htmlPath) {
      outBtn.hidden = false;
      outBtn.onclick = () => switchTab('reports');
    }
  });
}

const confirmModal = document.getElementById('confirm-modal');
const outcomeDrawer = document.getElementById('outcome-drawer');

const actions = {
  esc,
  tick,
  async reloadStatus() {
    state.status = await api('/api/status');
    updateTelemetry();
    if (state.tab === 'config' || state.tab === 'overview') renderCurrent();
  },
  async reloadReports() {
    const res = await api('/api/reports');
    state.reports = res.reports || [];
    if (state.tab === 'reports' || state.tab === 'overview') renderCurrent();
  },
  async reloadScoreboard() {
    state.scoreboard = await api('/api/scoreboard');
    if (state.tab === 'scoreboard' || state.tab === 'overview') renderCurrent();
  },
  async saveConfig(url, payload) {
    tick();
    try {
      await api(url, {method: 'POST', body: JSON.stringify(payload)});
      toast('配置已安全保存到本机（0600 权限）');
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
      toast(`MCP 连通正常，当前余额 ${res.creditLeft.toLocaleString('en-US')} 积分`);
    } catch (err) {
      toast(`连通测试失败：${err.message}`);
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
      document.getElementById('confirm-body').innerHTML = `
        <div class="banner ${p.paid ? 'banner-warn' : 'banner-ok'}">${p.paid ? '即将发起真实接口调用（会扣 Sorftime 积分）' : '0 积分只读任务'}：${esc(p.estNote)}</div>
        <div class="field"><label>将执行的命令（已做参数白名单校验）</label><pre class="md-view" style="max-height:110px;margin:0">${esc(p.cliPreview)}</pre></div>
        <div style="font-size:12px;color:var(--text-muted)">${esc(p.disclaimer)}</div>
      `;
      confirmModal.showModal();
    } catch (err) {
      toast(err.message);
    }
  },
  openOutcomeDrawer(rec = {}) {
    const stages = state.catalog?.outcomeStages || [];
    const form = document.getElementById('outcome-form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="field"><label for="oc-asin">ASIN / 商品编号</label><input class="input mono" id="oc-asin" name="asin" required value="${esc(rec.asin || '')}" /></div>
        <div class="field"><label for="oc-stage">当前阶段</label><select class="select" id="oc-stage" name="stage">${stages.map((st) => `<option value="${esc(st.key)}" ${rec.stage === st.key ? 'selected' : ''}>${esc(st.label)}</option>`).join('')}</select></div>
        <div class="field"><label for="oc-grade">初筛等级</label><select class="select" id="oc-grade" name="grade"><option value="">未分级</option><option value="A" ${rec.predicted?.grade === 'A' ? 'selected' : ''}>A</option><option value="B" ${rec.predicted?.grade === 'B' ? 'selected' : ''}>B</option><option value="C" ${rec.predicted?.grade === 'C' ? 'selected' : ''}>C</option></select></div>
        <div class="field"><label for="oc-title">品名</label><input class="input" id="oc-title" name="title" value="${esc(rec.title || '')}" /></div>
        <div class="field"><label for="oc-landed">真实到岸成本 (USD)</label><input class="input mono" id="oc-landed" name="realLandedUsd" type="number" step="0.01" value="${rec.actual?.realLandedUsd ?? ''}" placeholder="留空表示缺" /></div>
        <div class="field"><label for="oc-price">实际售价 (USD)</label><input class="input mono" id="oc-price" name="realPriceUsd" type="number" step="0.01" value="${rec.actual?.realPriceUsd ?? ''}" /></div>
        <div class="field"><label for="oc-acos">实际 ACOS (%)</label><input class="input mono" id="oc-acos" name="actualAcosPct" type="number" step="0.1" value="${rec.actual?.actualAcosPct ?? ''}" /></div>
        <div class="field"><label for="oc-units">实测月销 (件)</label><input class="input mono" id="oc-units" name="monthlyUnits" type="number" value="${rec.actual?.monthlyUnits ?? ''}" /></div>
        <div class="field"><label for="oc-profit">实测月净利 (USD)</label><input class="input mono" id="oc-profit" name="monthlyNetProfitUsd" type="number" step="0.01" value="${rec.actual?.monthlyNetProfitUsd ?? ''}" /></div>
        <div class="field"><label for="oc-inv">实际投入 (USD)</label><input class="input mono" id="oc-inv" name="investmentUsd" type="number" step="0.01" value="${rec.actual?.investmentUsd ?? ''}" /></div>
      </div>
      <div class="field"><label for="oc-note">备注</label><textarea class="textarea" id="oc-note" name="note" rows="2">${esc(rec.note || '')}</textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:8px">
        <button class="btn btn-ghost" type="button" id="oc-cancel">取消</button>
        <button class="btn btn-primary" type="submit">保存到本地记分牌</button>
      </div>
    `;
    form.querySelector('#oc-cancel').onclick = () => outcomeDrawer.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const body = Object.fromEntries(fd.entries());
      try {
        const res = await api('/api/scoreboard/outcome', {method: 'POST', body: JSON.stringify(body)});
        state.scoreboard = {...(state.scoreboard || {}), summary: res.summary};
        outcomeDrawer.close();
        toast(`已保存 ${res.entry.asin}`);
        renderCurrent();
      } catch (err) {
        toast(err.message);
      }
    };
    outcomeDrawer.showModal();
  },
};

function renderCurrent() {
  const root = document.getElementById('view-root');
  if (state.tab === 'overview') renderOverview(root);
  else if (state.tab === 'launcher') renderLauncherView(root, state, actions);
  else if (state.tab === 'reports') renderReportsView(root, state, actions);
  else if (state.tab === 'scoreboard') renderScoreboardView(root, state, actions);
  else if (state.tab === 'config') renderConfigView(root, state, actions);
  root.querySelectorAll('[data-goto]').forEach((el) => {
    el.addEventListener('click', () => switchTab(el.dataset.goto));
  });
}

function switchTab(tab) {
  state.tab = tab;
  tick();
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === tab));
  renderCurrent();
}

document
  .querySelectorAll('.nav-item')
  .forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
document
  .querySelectorAll('[data-goto]')
  .forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.goto)));
document.getElementById('btn-refresh-balance').addEventListener('click', async () => {
  tick();
  try {
    const res = await api('/api/balance');
    state.balance = res.creditLeft;
    animateNumber(document.getElementById('tele-balance'), res.creditLeft);
    const ov = document.getElementById('ov-balance');
    if (ov) animateNumber(ov, res.creditLeft);
    toast('余额已刷新（0 积分）');
  } catch (err) {
    toast(`查询余额失败：${err.message}`);
  }
});
document.getElementById('btn-theme').addEventListener('click', () => {
  tick();
  document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  window.__sorftimeRedrawFx?.();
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
  toast(state.audio ? '微交互音效已开启' : '微交互音效已静音');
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

async function boot() {
  try {
    const [status, catalog, reportsRes, scoreboard] = await Promise.all([
      api('/api/status'),
      api('/api/catalog'),
      api('/api/reports'),
      api('/api/scoreboard'),
    ]);
    state.status = status;
    state.catalog = catalog;
    state.reports = reportsRes.reports || [];
    state.scoreboard = scoreboard;
    updateTelemetry();
    renderCurrent();
  } catch (err) {
    document.getElementById('view-root').innerHTML =
      `<div class="banner banner-warn">加载失败：${esc(err.message)}</div>`;
  }
}

boot();
