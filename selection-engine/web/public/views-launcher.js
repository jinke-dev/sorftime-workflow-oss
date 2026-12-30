// views-launcher.js — 全自动化三通道流水线（紧凑无空洞 + 卖家画像直连 + 贴链接直达 + CLI 杀手锏 + 1688 独立寻源）
import {
  AGENT_BRIDGE_ITEMS,
  BUDGET_TIERS,
  CLI_DIVE_EXTRAS,
  CP_SCALES,
  CROSS_PLAT_META,
  SITE_LABELS,
} from './launcher-meta.js';

const ICONS = {
  blueocean:
    '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M12 12 19 7.5M12 12v8.5M12 12 5 7.5" stroke="currentColor" stroke-width="1.35" opacity="0.72"/>',
  globe:
    '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 12h17M12 3.5c2.6 2.7 3.8 5.5 3.8 8.5s-1.2 5.8-3.8 8.5M12 3.5C9.4 6.2 8.2 9 8.2 12s1.2 5.8 3.8 8.5" stroke="currentColor" stroke-width="1.4" opacity="0.8"/>',
  dive: '<circle cx="11" cy="11" r="6" stroke="currentColor" stroke-width="1.65"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
  ai: '<path d="M12 2.5C13 8 16 11 21.5 12C16 13 13 16 12 21.5C11 16 8 13 2.5 12C8 11 11 8 12 2.5Z" fill="currentColor"/>',
  supply:
    '<path d="M4 9h16M5 9l1.5 9h11L19 9M8 9V6.5a4 4 0 0 1 8 0V9" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
  design:
    '<path d="m12 3 2.6 5.4L20 10l-4 3.9 1 5.6-5-2.6-5 2.6 1-5.6L4 10l5.4-1.6L12 3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  content:
    '<rect x="3.5" y="5.5" width="17" height="13" rx="3" stroke="currentColor" stroke-width="1.55"/><circle cx="9" cy="10.5" r="1.5" fill="currentColor"/><path d="m4.5 16.5 4.8-4.2 4 3.5 3.2-2.6 3.5 3" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>',
  cert: '<path d="M12 3.5 18.5 6v5.2c0 4.2-2.8 7.6-6.5 9.3-3.7-1.7-6.5-5.1-6.5-9.3V6L12 3.5Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/><path d="m9.2 12 2 2 3.8-4" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
};

const svgIcon = (name) => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${ICONS[name] || ICONS.ai}</svg>`;
const connector = () =>
  `<div class="flow-connector" aria-hidden="true"><svg viewBox="0 0 36 24"><line x1="0" y1="12" x2="36" y2="12"/></svg></div>`;
const blueprintStrip = (steps) =>
  `<div class="live-blueprint-strip" aria-label="自动执行链路预览">${steps
    .map(
      (s, i) =>
        `${i > 0 ? '<span class="bp-line" aria-hidden="true"></span>' : ''}<span class="bp-node ${s.cls || ''}"><span class="bp-dot" aria-hidden="true"></span>${s.label}</span>`,
    )
    .join('')}</div>`;

const wf = {
  bo: {
    site: 'US',
    mode: '精铺',
    budgetCny: 100000,
    want: 3,
    reuse7: true,
    customCapOn: false,
    customCap: 3500,
    profileText: '',
    est: null,
    estSeq: 0,
    caps: {},
    directions: '',
    resumeRun: '',
    profileSeeded: false,
  },
  cp: {plat: 'tiktok', site: 'US', preset: 'tiktok-blue-ocean-creator', scale: 'std', term: ''},
  dive: {
    mode: 'asin',
    plat: 'amazon',
    site: 'US',
    id: '',
    linkNote: '',
    temuPrice: '',
    sourceKw: '',
    sourceImg: '',
    supply: true,
    patent: true,
    reviews: true,
    imageSimilar: false,
    buyerQuestions: false,
    salesHistory: false,
    brandProfile: false,
  },
};

const roundedCap = (n) => Math.max(500, Math.ceil(Number(n) / 100) * 100);

function computeBlueoceanCreditState() {
  const estCredits = Number(wf.bo.est?.expectedCredits) || null;
  const rounds = Number(wf.bo.est?.basis?.rounds) || 0;
  const autoCap = estCredits ? roundedCap(estCredits) : null;
  const activeCap = wf.bo.customCapOn ? wf.bo.customCap : autoCap;
  const underFunded = Boolean(wf.bo.customCapOn && estCredits && wf.bo.customCap < estCredits);
  return {estCredits, rounds, autoCap, activeCap, underFunded};
}

function updateCoupledBox(canvas, esc) {
  const box = canvas.querySelector('#bo-coupled-box');
  const pill = canvas.querySelector('#bo-cap-pill');
  if (!box) return;
  const c = computeBlueoceanCreditState();
  const mainText = c.estCredits ? `约消耗 ${c.estCredits.toLocaleString('en-US')} 积分` : '自动留 500 积分保底';
  const subText = c.estCredits
    ? `按近 ${c.rounds} 次实跑估算 · 运行前可取消`
    : '无同站历史样本 · 自动按「余额 − 500」封顶';
  const badge = c.underFunded
    ? '<span class="v-chip v-chip-warn">低于预估</span>'
    : c.activeCap
      ? `<span class="v-chip v-chip-pass">封顶 ${c.activeCap.toLocaleString('en-US')}</span>`
      : '<span class="v-chip v-chip-pass">留 500 护栏</span>';
  box.innerHTML = `<div class="coupled-main"><strong>${esc(mainText)}</strong>${badge}</div><div class="coupled-sub">${esc(subText)}</div>`;
  if (pill) pill.textContent = c.activeCap ? `上限 ${c.activeCap.toLocaleString('en-US')} 积分` : '留 500 保底';
}

async function refreshBlueoceanEstimate(canvas, esc) {
  wf.bo.estSeq += 1;
  const seq = wf.bo.estSeq;
  try {
    const res = await fetch(
      `/api/blueocean-estimate?site=${encodeURIComponent(wf.bo.site)}&want=${encodeURIComponent(wf.bo.want)}`,
    );
    const data = await res.json().catch(() => null);
    if (seq !== wf.bo.estSeq) return;
    wf.bo.est = data?.ok ? data.estimate : null;
    if (wf.bo.est?.expectedCredits && !wf.bo.customCapOn) {
      wf.bo.customCap = Math.min(20000, roundedCap(wf.bo.est.expectedCredits));
    }
  } catch {
    if (seq !== wf.bo.estSeq) return;
    wf.bo.est = null;
  }
  updateCoupledBox(canvas, esc);
}

function renderLiveRibbon(state, esc) {
  if (!state.jobRunning && state.streamMode !== 'done') return '';
  const dots = Array.from({length: 6}, (_, i) => {
    const cls = i < state.activeNode ? 'is-done' : i === state.activeNode ? 'is-active' : '';
    return `<span class="${cls}"></span>`;
  }).join('');
  return `
    <div class="live-ribbon ${state.jobRunning ? 'is-running' : ''}">
      <div class="lr-left">
        <span class="badge ${state.jobRunning ? 'badge-info' : state.streamTone === 'alert' ? 'badge-bad' : 'badge-ok'}">${state.jobRunning ? '运行中' : '已结束'}</span>
        <strong>${esc(state.streamTitle || '任务执行中')}</strong>
        <div class="ag-live-dots" style="width:120px">${dots}</div>
      </div>
      <div class="ask-row" style="gap:8px">
        ${state.streamMode === 'done' ? '<button type="button" class="btn btn-sm btn-primary" id="btn-lr-readback">✦ 让 Agent 解读结果</button><button type="button" class="btn btn-sm btn-ghost" id="btn-lr-artifacts">打开分析档案</button>' : '<button type="button" class="btn btn-sm btn-ghost" id="btn-lr-console">查看实时日志</button>'}
      </div>
    </div>`;
}

export function renderLauncherView(root, state, actions) {
  const esc = actions.esc;
  if (!wf.bo.profileSeeded && state.profileInfo?.profile) {
    wf.bo.profileSeeded = true;
    const usd = Number(state.profileInfo.profile.capitalCapUsd) || 500;
    wf.bo.budgetCny = usd <= 800 ? 30000 : usd >= 10000 ? 300000 : 100000;
    wf.bo.mode = state.profileInfo.profile.mode || wf.bo.mode;
    if (state.profileInfo.profile.factory) wf.bo.caps['supply-chain'] = true;
  }
  if (state.pendingResume) {
    wf.bo.resumeRun = state.pendingResume;
    state.pendingResume = null;
  }
  if (state.pendingDive) {
    wf.dive.mode = 'asin';
    wf.dive.plat = state.pendingDive.platform || 'amazon';
    wf.dive.id = state.pendingDive.asin || '';
    wf.dive.site = state.pendingDive.site || 'US';
    state.pendingDive = null;
  }
  if (state.launcherTab === 'market') {
    state.launcherTab = 'blueocean';
    actions.askAgent?.('', 'insight');
    return;
  }
  if (state.launcherTab === 'select') state.launcherTab = 'crossplatform';
  if (state.launcherTab === 'stage' || state.launcherTab === 'ops') state.launcherTab = 'blueocean';
  const active =
    state.launcherTab === 'dive' ? 'dive' : state.launcherTab === 'crossplatform' ? 'crossplatform' : 'blueocean';
  const resumable = (state.reports || []).filter((r) => r.resumable);
  const redraw = () => renderLauncherView(root, state, actions);

  root.innerHTML = `
    <div class="studio-shell">
      ${renderLiveRibbon(state, esc)}
      <div class="wf-dock wf-dock-simple" role="tablist" aria-label="选择全自动化流水线">
        <button type="button" role="tab" aria-selected="${active === 'blueocean'}" class="wf-tab-card ${active === 'blueocean' ? 'active' : ''}" data-ltab="blueocean">
          <span class="wf-tab-icon">${svgIcon('blueocean')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">全自动蓝海流水线</div><div class="wf-tab-tag">Amazon 美/英/德 · 隐赚 6 关</div></span>
        </button>
        <button type="button" role="tab" aria-selected="${active === 'crossplatform'}" class="wf-tab-card ${active === 'crossplatform' ? 'active' : ''}" data-ltab="crossplatform">
          <span class="wf-tab-icon">${svgIcon('globe')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">跨平台自动选品</div><div class="wf-tab-tag">5 平台 · 33 站点全覆盖</div></span>
        </button>
        <button type="button" role="tab" aria-selected="${active === 'dive'}" class="wf-tab-card ${active === 'dive' ? 'active' : ''}" data-ltab="dive">
          <span class="wf-tab-icon">${svgIcon('dive')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">单品深挖与 1688 寻源</div><div class="wf-tab-tag">贴链接 · CLI 杀手锏 · 净利</div></span>
        </button>
        <button type="button" class="wf-tab-card wf-tab-ai" id="btn-wf-ask-ai">
          <span class="wf-tab-icon">${svgIcon('ai')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">✦ 召唤 5 位专属 Agent</div><div class="wf-tab-tag">真 Tool-Calling · 记忆共享</div></span>
        </button>
      </div>
      <div class="node-canvas" id="node-canvas"></div>
      <div class="agent-bridge-bar">
        <div class="ab-left">
          <span class="ab-label">专属 AI Agent 快捷召唤：</span>
          ${AGENT_BRIDGE_ITEMS.map(([id, label]) => `<button type="button" class="hero-chip" data-ab-agent="${id}">${label}</button>`).join('')}
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-ab-heartbeat">0 积分系统体检</button>
      </div>
    </div>`;

  root.querySelector('#btn-lr-readback')?.addEventListener('click', () => actions.readbackLastJob?.());
  root.querySelector('#btn-lr-artifacts')?.addEventListener('click', () => actions.switchTab('artifacts'));
  root.querySelector('#btn-lr-console')?.addEventListener('click', () => {
    document.getElementById('console-drawer').hidden = false;
  });
  root.querySelectorAll('[data-ltab]').forEach((b) =>
    b.addEventListener('click', () => {
      state.launcherTab = b.dataset.ltab;
      actions.tick();
      redraw();
    }),
  );
  root.querySelector('#btn-wf-ask-ai').addEventListener('click', () => actions.askAgent?.('', 'orchestrator'));
  root
    .querySelectorAll('[data-ab-agent]')
    .forEach((b) => b.addEventListener('click', () => actions.askAgent?.('', b.dataset.abAgent)));
  root
    .querySelector('#btn-ab-heartbeat')
    .addEventListener('click', () => actions.startDirect({command: 'heartbeat', flags: {}}));

  const canvas = root.querySelector('#node-canvas');

  if (active === 'blueocean') {
    const sites = [
      ['US', '美国站', '全能力支持'],
      ['GB', '英国站', '无美国专利'],
      ['DE', '德国站', '无美国专利'],
    ];
    const capItems = [
      ['supply-chain', '有供应链', 'supply'],
      ['design', '能改款', 'design'],
      ['content', '能拍图', 'content'],
      ['certification', '能办认证', 'cert'],
    ];
    canvas.innerHTML = `
      <div class="node-chain">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>卖到哪 · 投多少钱</span><button type="button" class="hero-chip" id="btn-bo-profile">同步画像</button></div>
          <div class="tile-row-3">
            ${sites.map(([code, name, sub]) => `<button type="button" class="site-tile ${wf.bo.site === code ? 'active' : ''}" data-bo-site="${code}"><span class="site-code">${name}</span><span class="site-sub">${sub}</span></button>`).join('')}
          </div>
          <button type="button" class="bo-cross-hint" id="btn-bo-to-cross">隐赚榜仅覆盖美/英/德 · 查日本/欧洲或其他平台点此切换 ›</button>
          <div class="tier-stack">
            ${BUDGET_TIERS.map(
              (t) =>
                `<button type="button" class="tier-card ${wf.bo.budgetCny === t.cny ? 'active' : ''}" data-bo-tier="${t.cny}" data-bo-tmode="${t.mode}"><strong>${t.title}</strong><span>${t.sub}</span></button>`,
            ).join('')}
          </div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>你想挑出几个好品</span></div>
          <div class="want-grid">
            ${[1, 3, 5, 10]
              .map(
                (n) =>
                  `<button type="button" class="want-tile ${wf.bo.want === n ? 'active' : ''}" data-bo-want="${n}"><strong>${n} 个</strong><span>${n === 3 ? '推荐起步' : n === 1 ? '快速试水' : n === 5 ? '多选对比' : '批量挖矿'}</span></button>`,
              )
              .join('')}
          </div>
          <div class="coupled-box" id="bo-coupled-box"></div>
          <label class="switch-row"><span>7 天跨轮复用省积分</span><input class="apple-switch" type="checkbox" id="bo-reuse-sw" ${wf.bo.reuse7 ? 'checked' : ''} /></label>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">3</span>方向词（可不填）</span></div>
          <input class="input" id="bo-dirs" value="${esc(wf.bo.directions)}" placeholder="留空自动挑蓝海，也可填：pet, kitchen" />
          <div class="sample-chips">
            ${[
              ['', '自动盲挑'],
              ['pet supplies', '宠物用品'],
              ['kitchen organizer', '厨房收纳'],
            ]
              .map(
                ([val, lbl]) =>
                  `<button type="button" class="hero-chip" data-bo-dir="${esc(val)}">${esc(lbl)}</button>`,
              )
              .join('')}
          </div>
          <div class="outcome-preview">
            <div class="op-title">端到端自动交付</div>
            <div class="op-item">✓ 隐赚榜反推类目 + 1688 自动核价</div>
            <div class="op-item">✓ 专利初筛 + 实图画廊 + 自动回流解读</div>
          </div>
        </div>
      </div>

      <details class="details-cmd">
        <summary>进阶选项（自身优势 / 一句话画像 / 手动积分封顶 / 断点续跑）</summary>
        <div class="adv-grid">
          <div class="field" style="gap:10px">
            <div class="tile-row-2">
              ${capItems.map(([key, lbl, ic]) => `<button type="button" class="cap-tile ${wf.bo.caps[key] ? 'active' : ''}" data-bo-cap="${key}">${svgIcon(ic)}<span>${lbl}</span></button>`).join('')}
            </div>
            <input class="input" id="bo-profile-text" value="${esc(wf.bo.profileText)}" placeholder="补充自述，如：无工厂不做带电大件" />
          </div>
          <div class="field" style="gap:10px">
            <label class="switch-row"><span>手动设定积分封顶</span><input class="apple-switch" type="checkbox" id="bo-custom-sw" ${wf.bo.customCapOn ? 'checked' : ''} /></label>
            ${wf.bo.customCapOn ? `<div class="dial-group"><div class="dial-head"><span>封顶值</span><strong class="dial-val" id="val-cap">${wf.bo.customCap.toLocaleString('en-US')}</strong></div><input class="aurora-slider" id="sl-cap" type="range" min="500" max="20000" step="100" value="${wf.bo.customCap}" /></div>` : ''}
            <select class="select" id="bo-resume"><option value="">全新开始一轮</option>${resumable.map((r) => `<option value="${esc(r.dirRel)}" ${wf.bo.resumeRun === r.dirRel ? 'selected' : ''}>续跑：${esc(r.displayTitle || r.title)}</option>`).join('')}</select>
          </div>
        </div>
      </details>

      ${blueprintStrip([
        {label: `${wf.bo.site === 'US' ? '美国站' : wf.bo.site === 'GB' ? '英国站' : '德国站'}隐赚扫描`},
        {label: wf.bo.reuse7 ? '7 天复用省分' : '全量重查', cls: wf.bo.reuse7 ? '' : 'is-warn'},
        {label: '1688 核价'},
        {label: wf.bo.site === 'US' ? '专利初筛' : '无美国专利', cls: wf.bo.site === 'US' ? '' : 'is-warn'},
        {label: '实图库 + 回流'},
      ])}

      <div class="launch-dock">
        <div class="launch-pills">
          <span class="v-chip v-chip-pass">${wf.bo.site === 'US' ? '美国站' : wf.bo.site === 'GB' ? '英国站' : '德国站'}</span>
          <span class="v-chip">约 ${(wf.bo.budgetCny / 10000).toFixed(0)} 万</span>
          <span class="v-chip">目标 ${wf.bo.want} 个</span>
          <span class="v-chip v-chip-warn" id="bo-cap-pill">留 500 保底</span>
        </div>
        <button class="btn-aurora" type="button" id="btn-bo-launch"><span>预览积分并启动流水线</span><span class="cta-chev">›</span></button>
      </div>`;

    updateCoupledBox(canvas, esc);
    refreshBlueoceanEstimate(canvas, esc);
    canvas.querySelector('#btn-bo-profile')?.addEventListener('click', () => actions.openProfileModal?.());
    canvas.querySelector('#btn-bo-to-cross')?.addEventListener('click', () => {
      state.launcherTab = 'crossplatform';
      actions.tick();
      redraw();
    });
    canvas.querySelectorAll('[data-bo-site]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.site = b.dataset.boSite;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-bo-tier]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.budgetCny = Number(b.dataset.boTier);
        wf.bo.mode = b.dataset.boTmode;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-bo-want]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.want = Number(b.dataset.boWant);
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelector('#bo-reuse-sw').addEventListener('change', (e) => {
      wf.bo.reuse7 = Boolean(e.target.checked);
      redraw();
    });
    canvas.querySelectorAll('[data-bo-dir]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.directions = b.dataset.boDir;
        canvas.querySelector('#bo-dirs').value = wf.bo.directions;
        actions.tick();
      }),
    );
    canvas.querySelectorAll('[data-bo-cap]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.caps[b.dataset.boCap] = !wf.bo.caps[b.dataset.boCap];
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelector('#bo-custom-sw').addEventListener('change', (e) => {
      wf.bo.customCapOn = Boolean(e.target.checked);
      redraw();
    });
    const capEl = canvas.querySelector('#sl-cap');
    if (capEl) {
      capEl.addEventListener('input', () => {
        wf.bo.customCap = Number(capEl.value);
        canvas.querySelector('#val-cap').textContent = wf.bo.customCap.toLocaleString('en-US');
        updateCoupledBox(canvas, esc);
      });
    }
    canvas.querySelector('#btn-bo-launch').addEventListener('click', () => {
      const c = computeBlueoceanCreditState();
      const flags = {
        site: wf.bo.site,
        'budget-cny': String(wf.bo.budgetCny),
        want: String(wf.bo.want),
        'reuse-days': wf.bo.reuse7 ? '7' : '0',
      };
      if (c.activeCap) flags['credit-budget'] = String(c.activeCap);
      if (wf.bo.mode) flags.mode = wf.bo.mode;
      for (const k of Object.keys(wf.bo.caps)) if (wf.bo.caps[k]) flags[k] = '1';
      const dirs = (canvas.querySelector('#bo-dirs')?.value || '').trim();
      const ptxt = (canvas.querySelector('#bo-profile-text')?.value || '').trim();
      const resume = (canvas.querySelector('#bo-resume')?.value || '').trim();
      wf.bo.directions = dirs;
      wf.bo.profileText = ptxt;
      wf.bo.resumeRun = resume;
      if (dirs) flags.directions = dirs;
      if (ptxt) flags['profile-text'] = ptxt;
      if (resume) flags['resume-run'] = resume;
      actions.requestLaunch({command: 'blueocean', flags});
    });
  } else if (active === 'crossplatform') {
    const meta = CROSS_PLAT_META[wf.cp.plat] || CROSS_PLAT_META.tiktok;
    if (!meta.sites.includes(wf.cp.site)) wf.cp.site = meta.defaultSite;
    if (!meta.strategies.some((s) => s[0] === wf.cp.preset)) wf.cp.preset = meta.strategies[0][0];
    const activeStrat = meta.strategies.find((s) => s[0] === wf.cp.preset) || meta.strategies[0];
    const needsTerm = Boolean(activeStrat[4]);
    const scaleObj = CP_SCALES.find((x) => x.key === wf.cp.scale) || CP_SCALES[1];
    const platOrder = ['amazon', 'tiktok', 'temu', 'shopee', 'walmart'];

    canvas.innerHTML = `
      <div class="node-chain">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>选平台与国家站点</span></div>
          <div class="plat-pill-grid">${platOrder.map((k) => `<button type="button" class="plat-pill ${wf.cp.plat === k ? 'active' : ''}" data-cp-p="${k}">${esc(CROSS_PLAT_META[k].label)}</button>`).join('')}</div>
          <div class="site-chip-grid" role="group" aria-label="选择目标站点">
            ${meta.sites.map((code) => `<button type="button" class="site-chip ${wf.cp.site === code ? 'active' : ''}" data-cp-site="${code}"><span>${esc(SITE_LABELS[code] || code)}</span><span class="sc-code">${code}</span></button>`).join('')}
          </div>
          <div class="outcome-preview">
            <div class="op-title">当前覆盖范围</div>
            <div class="op-item">已选 <strong>${esc(meta.shortLabel)} · ${esc(SITE_LABELS[wf.cp.site] || wf.cp.site)} ${esc(wf.cp.site)}</strong>（共 ${meta.sites.length} 站）</div>
          </div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>选打法与扫描规模</span></div>
          <div class="scenario-grid">
            ${meta.strategies.map(([key, title, sub, ic]) => `<button type="button" class="scenario-card ${wf.cp.preset === key ? 'active' : ''}" data-cp-preset="${key}"><span class="sc-icon">${svgIcon(ic)}</span><span class="sc-title">${esc(title)}</span><span class="sc-sub">${esc(sub)}</span></button>`).join('')}
          </div>
          <div class="seg-control">${CP_SCALES.map((s) => `<button type="button" class="seg-pill ${wf.cp.scale === s.key ? 'active' : ''}" data-cp-scale="${s.key}">${esc(s.label)}</button>`).join('')}</div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">3</span>方向词（${needsTerm ? '此打法必填' : '可不填'}）</span></div>
          <input class="input" id="cp-term" value="${esc(wf.cp.term)}" placeholder="${needsTerm ? '请输入核心产品词' : '留空自动按榜单/热词发现'}" />
          <div class="sample-chips">${meta.samples.map(([val, lbl]) => `<button type="button" class="hero-chip" data-cp-sample="${esc(val)}">${esc(lbl)}</button>`).join('')}</div>
          <div class="outcome-preview"><div class="op-title">${esc(meta.shortLabel)} · 自动化口径</div>${meta.notes.map((line) => `<div class="op-item">${esc(line)}</div>`).join('')}</div>
        </div>
      </div>

      ${blueprintStrip([
        {label: `${meta.shortLabel} · ${SITE_LABELS[wf.cp.site] || wf.cp.site} ${wf.cp.site}`},
        {label: activeStrat[1]},
        {label: scaleObj.label},
        {label: '统一汇入商品画廊'},
      ])}

      <div class="launch-dock">
        <div class="launch-pills">
          <span class="v-chip v-chip-pass">${esc(meta.shortLabel)} · ${esc(SITE_LABELS[wf.cp.site] || wf.cp.site)} ${esc(wf.cp.site)}</span>
          <span class="v-chip">${esc(activeStrat[1])}</span>
          <span class="v-chip v-chip-warn">上限 ${scaleObj.max} 次调用</span>
        </div>
        <button class="btn-aurora" type="button" id="btn-cp-launch"><span>预览积分并启动跨平台流水线</span><span class="cta-chev">›</span></button>
      </div>`;

    const keepTerm = () => {
      wf.cp.term = (canvas.querySelector('#cp-term')?.value ?? wf.cp.term).trim();
    };
    canvas.querySelectorAll('[data-cp-p]').forEach((b) =>
      b.addEventListener('click', () => {
        keepTerm();
        wf.cp.plat = b.dataset.cpP;
        wf.cp.site = CROSS_PLAT_META[wf.cp.plat].defaultSite;
        wf.cp.preset = CROSS_PLAT_META[wf.cp.plat].strategies[0][0];
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-cp-site]').forEach((b) =>
      b.addEventListener('click', () => {
        keepTerm();
        wf.cp.site = b.dataset.cpSite;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-cp-preset]').forEach((b) =>
      b.addEventListener('click', () => {
        keepTerm();
        wf.cp.preset = b.dataset.cpPreset;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-cp-scale]').forEach((b) =>
      b.addEventListener('click', () => {
        keepTerm();
        wf.cp.scale = b.dataset.cpScale;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-cp-sample]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.cp.term = b.dataset.cpSample;
        const inp = canvas.querySelector('#cp-term');
        if (inp) inp.value = wf.cp.term;
        actions.tick();
      }),
    );
    canvas.querySelector('#btn-cp-launch').addEventListener('click', () => {
      keepTerm();
      if (needsTerm && !wf.cp.term) return canvas.querySelector('#cp-term')?.focus();
      const flags = {
        platform: wf.cp.plat,
        site: wf.cp.site,
        preset: wf.cp.preset,
        markets: String(scaleObj.markets),
        max: String(scaleObj.max),
      };
      if (wf.cp.term) flags.term = wf.cp.term;
      actions.requestLaunch({command: 'select', flags});
    });
  } else {
    const plats = [
      ['amazon', 'Amazon'],
      ['tiktok', 'TikTok'],
      ['temu', 'Temu'],
      ['shopee', 'Shopee'],
      ['walmart', 'Walmart'],
    ];
    const diveMeta = CROSS_PLAT_META[wf.dive.plat] || CROSS_PLAT_META.amazon;
    const diveSites = diveMeta.diveSites || ['US'];
    if (!diveSites.includes(wf.dive.site)) wf.dive.site = wf.dive.plat === 'shopee' ? 'SG' : 'US';
    const quickPicks =
      wf.dive.plat === 'amazon'
        ? (state.products || []).filter((p) => p.platform === 'amazon' || !p.platform).slice(0, 2)
        : [];

    canvas.innerHTML = `
      <div class="hub-toolbar" style="margin-bottom:0">
        <div class="seg-control" style="max-width:300px">
          <button type="button" class="seg-pill ${wf.dive.mode === 'asin' ? 'active' : ''}" data-dm="asin">单品核价深挖</button>
          <button type="button" class="seg-pill ${wf.dive.mode === 'source' ? 'active' : ''}" data-dm="source">1688 独立寻源</button>
        </div>
        ${wf.dive.linkNote ? `<span class="v-chip v-chip-pass">${esc(wf.dive.linkNote)}</span>` : ''}
      </div>
      ${
        wf.dive.mode === 'source'
          ? `
        <div class="node-chain-2 node-chain-even">
          <div class="flow-node">
            <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>输入搜货词或主图链接</span></div>
            <label class="simple-label">1688 关键词搜货<input class="input" id="src-kw" value="${esc(wf.dive.sourceKw)}" placeholder="例如：硅胶猫砂垫 或 桌面收纳架" /></label>
            <label class="simple-label">或：以图搜货源（图片直链）<input class="input" id="src-img" value="${esc(wf.dive.sourceImg)}" placeholder="https://m.media-amazon.com/images/..." /></label>
          </div>
          ${connector()}
          <div class="flow-node">
            <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>寻源交付说明</span></div>
            <div class="outcome-preview">
              <div class="op-title">专业版没有的 1688 阶梯核价</div>
              <div class="op-item">✓ 自动拉取工厂挂牌阶梯价、起订量与比价</div>
              <div class="op-item">✓ 跑完自动归入「选品库 · 分析档案」并可回流解读</div>
            </div>
          </div>
        </div>
        <div class="launch-dock">
          <div class="launch-pills"><span class="v-chip v-chip-pass">1688 独立寻源</span><span class="v-chip">${esc(wf.dive.sourceKw || (wf.dive.sourceImg ? '以图搜货' : '待填词/图'))}</span></div>
          <button class="btn-aurora" type="button" id="btn-src-launch"><span>预览并启动 1688 寻源</span><span class="cta-chev">›</span></button>
        </div>`
          : `
        <div class="node-chain-2 node-chain-even">
          <div class="flow-node">
            <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>粘贴 5 平台链接或编号</span></div>
            <div class="plat-pill-grid">${plats.map(([k, l]) => `<button type="button" class="plat-pill ${wf.dive.plat === k ? 'active' : ''}" data-dv-p="${k}">${l}</button>`).join('')}</div>
            <label class="simple-label">商品链接 / ASIN / ID（粘贴自动识别）<input class="input" id="dv-id" value="${esc(wf.dive.id)}" placeholder="直接粘贴 amazon/tiktok/temu/shopee 链接或 B0..." /></label>
            ${quickPicks.length ? `<div class="sample-chips"><span style="font-size:11.5px;color:var(--text-dim);align-self:center">快速填入：</span>${quickPicks.map((p) => `<button type="button" class="hero-chip" data-dv-pick="${esc(p.asin)}" data-dv-psite="${esc(p.site)}">${esc(p.asin)}</button>`).join('')}</div>` : ''}
            <div class="site-chip-grid" role="group" aria-label="深挖目标站点">
              ${diveSites.map((code) => `<button type="button" class="site-chip ${wf.dive.site === code ? 'active' : ''}" data-dv-site="${code}"><span>${esc(SITE_LABELS[code] || code)}</span><span class="sc-code">${code}</span></button>`).join('')}
            </div>
            ${wf.dive.plat === 'temu' ? `<label class="simple-label">Temu 供货价（人民币元）<input class="input" id="dv-temu" value="${esc(wf.dive.temuPrice)}" placeholder="例如：28" /></label>` : ''}
          </div>
          ${connector()}
          <div class="flow-node">
            <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>勾选要串起的自动步骤</span></div>
            <div class="check-card-list">
              <button type="button" class="check-card ${wf.dive.supply ? 'active' : ''}" data-dv-sw="supply"><span class="cc-icon">${svgIcon('supply')}</span><span class="cc-meta"><strong>找 1688 同款算净利</strong><span>自动合算采购、头程、关税与平台费</span></span><span class="cc-dot">${wf.dive.supply ? '✓' : ''}</span></button>
              <button type="button" class="check-card ${wf.dive.patent ? 'active' : ''}" data-dv-sw="patent"><span class="cc-icon">${svgIcon('cert')}</span><span class="cc-meta"><strong>查外观与发明专利</strong><span>风险初筛底稿，非法律意见</span></span><span class="cc-dot">${wf.dive.patent ? '✓' : ''}</span></button>
              <button type="button" class="check-card ${wf.dive.reviews ? 'active' : ''}" data-dv-sw="reviews"><span class="cc-icon">${svgIcon('content')}</span><span class="cc-meta"><strong>读买家差评挖痛点</strong><span>总结差评原因和差异化改进点</span></span><span class="cc-dot">${wf.dive.reviews ? '✓' : ''}</span></button>
            </div>
            ${
              wf.dive.plat === 'amazon'
                ? `<details class="details-cmd"><summary>CLI 独有杀手锏（MCP 做不到的深检口，按需勾）</summary><div class="tile-row-2" style="margin-top:8px">${CLI_DIVE_EXTRAS.map(([key, , label, desc]) => `<button type="button" class="cap-tile ${wf.dive[key] ? 'active' : ''}" data-dv-sw="${key}" title="${esc(desc)}"><span>${esc(label)}</span></button>`).join('')}</div></details>`
                : ''
            }
          </div>
        </div>
        ${blueprintStrip([
          {label: '详情拉取'},
          {label: '1688 核价', cls: wf.dive.supply ? '' : 'is-off'},
          {label: '专利初筛', cls: wf.dive.patent ? '' : 'is-off'},
          ...(wf.dive.plat === 'amazon' &&
          (wf.dive.imageSimilar || wf.dive.buyerQuestions || wf.dive.salesHistory || wf.dive.brandProfile)
            ? [{label: 'CLI 深检口'}]
            : []),
          {label: '分析档案 + 回流'},
        ])}
        <div class="launch-dock">
          <div class="launch-pills"><span class="v-chip v-chip-pass">${esc(diveMeta.shortLabel)} · ${esc(SITE_LABELS[wf.dive.site] || wf.dive.site)} ${esc(wf.dive.site)}</span><span class="v-chip">${wf.dive.id ? esc(wf.dive.id) : '待填商品编号'}</span></div>
          <button class="btn-aurora" type="button" id="btn-dv-launch"><span>预览并启动深挖流水线</span><span class="cta-chev">›</span></button>
        </div>`
      }`;

    canvas.querySelectorAll('[data-dm]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.dive.mode = b.dataset.dm;
        actions.tick();
        redraw();
      }),
    );

    if (wf.dive.mode === 'source') {
      canvas.querySelector('#btn-src-launch').addEventListener('click', () => {
        wf.dive.sourceKw = (canvas.querySelector('#src-kw')?.value || '').trim();
        wf.dive.sourceImg = (canvas.querySelector('#src-img')?.value || '').trim();
        if (!wf.dive.sourceKw && !wf.dive.sourceImg) return canvas.querySelector('#src-kw')?.focus();
        const flags = wf.dive.sourceImg ? {image: wf.dive.sourceImg} : {'source-keyword': wf.dive.sourceKw};
        actions.requestLaunch({command: 'dive', flags});
      });
    } else {
      const idInput = canvas.querySelector('#dv-id');
      const tryParseLink = async () => {
        const val = (idInput?.value || '').trim();
        if (!/^https?:\/\//i.test(val)) return;
        const parsed = await actions.parseLink?.(val);
        if (parsed?.ok && parsed.id) {
          wf.dive.plat = parsed.platform || wf.dive.plat;
          if (parsed.site) wf.dive.site = parsed.site;
          wf.dive.id = parsed.id;
          wf.dive.linkNote = `已识别 ${CROSS_PLAT_META[wf.dive.plat]?.shortLabel || wf.dive.plat} · ${wf.dive.site} · ${wf.dive.id}`;
          redraw();
        } else if (parsed?.note) {
          wf.dive.linkNote = parsed.note;
          redraw();
        }
      };
      idInput?.addEventListener('blur', tryParseLink);
      idInput?.addEventListener('paste', () => window.setTimeout(tryParseLink, 40));

      canvas.querySelectorAll('[data-dv-p]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive.plat = b.dataset.dvP;
          const nextSites = (CROSS_PLAT_META[wf.dive.plat] || CROSS_PLAT_META.amazon).diveSites;
          if (!nextSites.includes(wf.dive.site)) wf.dive.site = wf.dive.plat === 'shopee' ? 'SG' : 'US';
          actions.tick();
          redraw();
        }),
      );
      canvas.querySelectorAll('[data-dv-site]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive.id = (idInput?.value ?? wf.dive.id).trim();
          wf.dive.site = b.dataset.dvSite;
          actions.tick();
          redraw();
        }),
      );
      canvas.querySelectorAll('[data-dv-pick]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive.plat = 'amazon';
          wf.dive.id = b.dataset.dvPick;
          wf.dive.site = b.dataset.dvPsite || 'US';
          wf.dive.linkNote = '';
          actions.tick();
          redraw();
        }),
      );
      canvas.querySelectorAll('[data-dv-sw]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive[b.dataset.dvSw] = !wf.dive[b.dataset.dvSw];
          actions.tick();
          redraw();
        }),
      );
      canvas.querySelector('#btn-dv-launch').addEventListener('click', () => {
        wf.dive.id = (idInput?.value || '').trim();
        if (!wf.dive.id) return idInput?.focus();
        const flags = {platform: wf.dive.plat, site: wf.dive.site, id: wf.dive.id};
        if (!wf.dive.supply) flags['no-supply'] = true;
        if (!wf.dive.patent) flags['no-patent'] = true;
        if (!wf.dive.reviews) flags['no-reviews'] = true;
        if (wf.dive.plat === 'amazon') {
          for (const [key, flagName] of CLI_DIVE_EXTRAS) if (wf.dive[key]) flags[flagName] = true;
        }
        if (wf.dive.plat === 'temu') {
          const tp = (canvas.querySelector('#dv-temu')?.value || '').trim();
          wf.dive.temuPrice = tp;
          if (tp) flags['temu-supply-price'] = tp;
        }
        actions.requestLaunch({command: 'dive', flags});
      });
    }
  }
}
