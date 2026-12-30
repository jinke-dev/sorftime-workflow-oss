// views-launcher.js — 全自动化双流水线工作台（只保留专业版做不到的 2 条自动化流水线；单项分析全部升级为专属 AI Agent）

const ICONS = {
  blueocean:
    '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M12 12 19 7.5M12 12v8.5M12 12 5 7.5" stroke="currentColor" stroke-width="1.35" opacity="0.72"/>',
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

const BUDGET_TIERS = [
  {cny: 30000, mode: '铺货', title: '小资金试水', sub: '约 3 万 · 轻测试'},
  {cny: 100000, mode: '精铺', title: '稳健选品', sub: '约 10 万 · 推荐'},
  {cny: 300000, mode: '精品', title: '大预算深耕', sub: '约 30 万 · 品质'},
];

const AGENT_BRIDGE_ITEMS = [
  ['category', '类目体检 Agent'],
  ['keyword', '关键词掘词 Agent'],
  ['patent', '专利排雷 Agent'],
  ['insight', '买家洞察 Agent'],
];

const wf = {
  bo: {
    site: 'US',
    mode: '精铺',
    budgetCny: 100000,
    want: 3,
    customCapOn: false,
    customCap: 3500,
    est: null,
    estSeq: 0,
    caps: {},
    directions: '',
    resumeRun: '',
  },
  dive: {plat: 'amazon', site: 'US', id: '', temuPrice: '', supply: true, patent: true, reviews: true},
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
    ? `按近 ${c.rounds} 次实跑估算 · 运行前可随时取消`
    : '暂无同站历史样本 · 自动按「余额 − 500」安全封顶';
  const badge = c.underFunded
    ? '<span class="v-chip v-chip-warn">低于预估可能提前停</span>'
    : c.activeCap
      ? `<span class="v-chip v-chip-pass">封顶 ${c.activeCap.toLocaleString('en-US')}</span>`
      : '<span class="v-chip v-chip-pass">留 500 护栏</span>';
  box.innerHTML = `<div class="coupled-main"><strong>${esc(mainText)}</strong>${badge}</div><div class="coupled-sub">${esc(subText)}</div>`;
  if (pill) {
    pill.textContent = c.activeCap ? `上限 ${c.activeCap.toLocaleString('en-US')} 积分` : '留 500 保底';
  }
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

export function renderLauncherView(root, state, actions) {
  const esc = actions.esc;
  if (state.pendingResume) {
    wf.bo.resumeRun = state.pendingResume;
    state.pendingResume = null;
  }
  if (state.pendingDive) {
    wf.dive.plat = 'amazon';
    wf.dive.id = state.pendingDive.asin || '';
    wf.dive.site = state.pendingDive.site || 'US';
    state.pendingDive = null;
  }
  if (state.launcherTab === 'market') {
    state.launcherTab = 'blueocean';
    actions.askAgent?.('', 'category');
    return;
  }
  if (state.launcherTab === 'select' || state.launcherTab === 'stage' || state.launcherTab === 'ops') {
    state.launcherTab = 'blueocean';
  }
  const active = state.launcherTab === 'dive' ? 'dive' : 'blueocean';
  const resumable = (state.reports || []).filter((r) => r.resumable);
  const redraw = () => renderLauncherView(root, state, actions);

  root.innerHTML = `
    <div class="studio-shell studio-full">
      <div class="wf-dock wf-dock-3" role="tablist" aria-label="选择全自动化流水线">
        <button type="button" role="tab" aria-selected="${active === 'blueocean'}" class="wf-tab-card ${active === 'blueocean' ? 'active' : ''}" data-ltab="blueocean">
          <span class="wf-tab-icon">${svgIcon('blueocean')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">全自动蓝海流水线</div><div class="wf-tab-tag">6 关自动筛品 · 核价 · 排雷</div></span>
        </button>
        <button type="button" role="tab" aria-selected="${active === 'dive'}" class="wf-tab-card ${active === 'dive' ? 'active' : ''}" data-ltab="dive">
          <span class="wf-tab-icon">${svgIcon('dive')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">全自动单品深挖流水线</div><div class="wf-tab-tag">1688 · FBA 精算 · 专利 · 差评</div></span>
        </button>
        <button type="button" class="wf-tab-card wf-tab-ai" id="btn-wf-ask-ai">
          <span class="wf-tab-icon">${svgIcon('ai')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">✦ 召唤专属 AI Agent</div><div class="wf-tab-tag">多智能体协同 · 对话即执行</div></span>
        </button>
      </div>
      <div class="node-canvas" id="node-canvas"></div>
      <div class="agent-bridge-bar">
        <div class="ab-left">
          <span class="ab-label">专项洞察已升级为专属 AI Agent：</span>
          ${AGENT_BRIDGE_ITEMS.map(([id, label]) => `<button type="button" class="hero-chip" data-ab-agent="${id}">${label}</button>`).join('')}
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-ab-heartbeat">0 积分系统体检</button>
      </div>
    </div>
  `;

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
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>卖到哪 · 投多少钱</span></div>
          <div class="tile-row-3">
            ${sites.map(([code, name, sub]) => `<button type="button" class="site-tile ${wf.bo.site === code ? 'active' : ''}" data-bo-site="${code}"><span class="site-code">${name}</span><span class="site-sub">${sub}</span></button>`).join('')}
          </div>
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
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">3</span>想找啥类目（可不填）</span></div>
          <input class="input" id="bo-dirs" value="${esc(wf.bo.directions)}" placeholder="留空自动挑蓝海，也可填：pet, kitchen" />
          <div class="sample-chips">
            ${[
              ['', '自动盲挑（推荐）'],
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
            <div class="op-title">专业版做不到的自动化交付</div>
            <div class="op-item">✓ 隐赚榜反推类目 + 1688 自动核价</div>
            <div class="op-item">✓ 扣完运费广告后的参考毛利测算</div>
            <div class="op-item">✓ 专利雷区初筛 + 实图商品画廊</div>
          </div>
        </div>
      </div>

      <details class="details-cmd">
        <summary>进阶选项（自身优势 / 手动积分封顶 / 断点续跑）</summary>
        <div class="adv-grid">
          <div class="tile-row-2">
            ${capItems.map(([key, lbl, ic]) => `<button type="button" class="cap-tile ${wf.bo.caps[key] ? 'active' : ''}" data-bo-cap="${key}">${svgIcon(ic)}<span>${lbl}</span></button>`).join('')}
          </div>
          <div class="field" style="gap:10px">
            <label class="switch-row"><span>手动设定积分封顶</span><input class="apple-switch" type="checkbox" id="bo-custom-sw" ${wf.bo.customCapOn ? 'checked' : ''} /></label>
            ${wf.bo.customCapOn ? `<div class="dial-group"><div class="dial-head"><span>封顶值</span><strong class="dial-val" id="val-cap">${wf.bo.customCap.toLocaleString('en-US')}</strong></div><input class="aurora-slider" id="sl-cap" type="range" min="500" max="20000" step="100" value="${wf.bo.customCap}" /></div>` : ''}
            <select class="select" id="bo-resume"><option value="">全新开始一轮</option>${resumable.map((r) => `<option value="${esc(r.dirRel)}" ${wf.bo.resumeRun === r.dirRel ? 'selected' : ''}>续跑：${esc(r.displayTitle || r.title)}</option>`).join('')}</select>
          </div>
        </div>
      </details>

      ${blueprintStrip([
        {label: `${wf.bo.site === 'US' ? '美国站' : wf.bo.site === 'GB' ? '英国站' : '德国站'}蓝海扫描`},
        {label: '1688 自动核价'},
        {label: wf.bo.site === 'US' ? '专利初筛排雷' : '无美国专利', cls: wf.bo.site === 'US' ? '' : 'is-warn'},
        {label: '生成实图商品卡'},
      ])}

      <div class="launch-dock">
        <div class="launch-pills">
          <span class="v-chip v-chip-pass">${wf.bo.site === 'US' ? '美国站' : wf.bo.site === 'GB' ? '英国站' : '德国站'}</span>
          <span class="v-chip">预算约 ${(wf.bo.budgetCny / 10000).toFixed(0)} 万</span>
          <span class="v-chip">目标 ${wf.bo.want} 个</span>
          <span class="v-chip v-chip-warn" id="bo-cap-pill">留 500 保底</span>
        </div>
        <button class="btn-aurora" type="button" id="btn-bo-launch"><span>预览积分并启动流水线</span><span class="cta-chev">›</span></button>
      </div>
    `;

    updateCoupledBox(canvas, esc);
    refreshBlueoceanEstimate(canvas, esc);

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
      };
      if (c.activeCap) flags['credit-budget'] = String(c.activeCap);
      if (wf.bo.mode) flags.mode = wf.bo.mode;
      for (const k of Object.keys(wf.bo.caps)) if (wf.bo.caps[k]) flags[k] = '1';
      const dirs = (canvas.querySelector('#bo-dirs')?.value || '').trim();
      const resume = (canvas.querySelector('#bo-resume')?.value || '').trim();
      wf.bo.directions = dirs;
      wf.bo.resumeRun = resume;
      if (dirs) flags.directions = dirs;
      if (resume) flags['resume-run'] = resume;
      actions.requestLaunch({command: 'blueocean', flags});
    });
  } else {
    const plats = [
      ['amazon', 'Amazon'],
      ['tiktok', 'TikTok'],
      ['temu', 'Temu'],
      ['shopee', 'Shopee'],
      ['walmart', 'Walmart'],
    ];
    const quickPicks = (state.products || []).slice(0, 2);
    canvas.innerHTML = `
      <div class="node-chain-2 node-chain-even">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>贴上你要深挖的商品</span></div>
          <div class="seg-control">${plats.map(([k, l]) => `<button type="button" class="seg-pill ${wf.dive.plat === k ? 'active' : ''}" data-dv-p="${k}">${l}</button>`).join('')}</div>
          <label class="simple-label">商品编号（ASIN 或 ID）<input class="input" id="dv-id" value="${esc(wf.dive.id)}" placeholder="例如：B0GCDJQZPV" /></label>
          ${
            quickPicks.length
              ? `<div class="sample-chips"><span style="font-size:11.5px;color:var(--text-dim);align-self:center">快速填入：</span>${quickPicks.map((p) => `<button type="button" class="hero-chip" data-dv-pick="${esc(p.asin)}" data-dv-psite="${esc(p.site)}">${esc(p.asin)}</button>`).join('')}</div>`
              : ''
          }
          <label class="simple-label">站点（一般美国 US）<input class="input" id="dv-site" value="${esc(wf.dive.site)}" placeholder="US / GB / DE / SG" /></label>
          ${wf.dive.plat === 'temu' ? `<label class="simple-label">Temu 供货价（人民币元）<input class="input" id="dv-temu" value="${esc(wf.dive.temuPrice)}" placeholder="例如：28" /></label>` : ''}
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>勾选要串起的自动步骤</span></div>
          <div class="check-card-list">
            <button type="button" class="check-card ${wf.dive.supply ? 'active' : ''}" data-dv-sw="supply"><span class="cc-icon">${svgIcon('supply')}</span><span class="cc-meta"><strong>找 1688 同款算净利</strong><span>自动合算采购、头程、关税与平台费</span></span><span class="cc-dot">${wf.dive.supply ? '✓' : ''}</span></button>
            <button type="button" class="check-card ${wf.dive.patent ? 'active' : ''}" data-dv-sw="patent"><span class="cc-icon">${svgIcon('cert')}</span><span class="cc-meta"><strong>查外观与发明专利</strong><span>风险初筛底稿，不构成法律意见</span></span><span class="cc-dot">${wf.dive.patent ? '✓' : ''}</span></button>
            <button type="button" class="check-card ${wf.dive.reviews ? 'active' : ''}" data-dv-sw="reviews"><span class="cc-icon">${svgIcon('content')}</span><span class="cc-meta"><strong>读买家差评挖痛点</strong><span>总结差评原因和差异化改进点</span></span><span class="cc-dot">${wf.dive.reviews ? '✓' : ''}</span></button>
          </div>
          <div class="outcome-preview">
            <div class="op-title">单品流水线省积分贴士</div>
            <div class="op-item">初筛先只开「找 1688 同款算净利」；决定下单打样前，再勾上专利初筛一起跑。</div>
          </div>
        </div>
      </div>
      ${blueprintStrip([
        {label: '拉取商品详情'},
        {label: '1688 核价', cls: wf.dive.supply ? '' : 'is-off'},
        {label: '专利初筛', cls: wf.dive.patent ? '' : 'is-off'},
        {label: '差评洞察', cls: wf.dive.reviews ? '' : 'is-off'},
        {label: '输出结论卡'},
      ])}
      <div class="launch-dock">
        <div class="launch-pills"><span class="v-chip v-chip-pass">${esc(wf.dive.plat)} · ${esc(wf.dive.site)}</span><span class="v-chip">${wf.dive.id ? esc(wf.dive.id) : '待填商品编号'}</span></div>
        <button class="btn-aurora" type="button" id="btn-dv-launch"><span>预览并启动深挖流水线</span><span class="cta-chev">›</span></button>
      </div>
    `;
    canvas.querySelectorAll('[data-dv-p]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.dive.plat = b.dataset.dvP;
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-dv-pick]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.dive.plat = 'amazon';
        wf.dive.id = b.dataset.dvPick;
        wf.dive.site = b.dataset.dvPsite || 'US';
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
      wf.dive.id = canvas.querySelector('#dv-id').value.trim();
      wf.dive.site = canvas.querySelector('#dv-site').value.trim() || 'US';
      if (!wf.dive.id) return canvas.querySelector('#dv-id').focus();
      const flags = {platform: wf.dive.plat, site: wf.dive.site, id: wf.dive.id};
      if (!wf.dive.supply) flags['no-supply'] = true;
      if (!wf.dive.patent) flags['no-patent'] = true;
      if (!wf.dive.reviews) flags['no-reviews'] = true;
      if (wf.dive.plat === 'temu') {
        const tp = (canvas.querySelector('#dv-temu')?.value || '').trim();
        wf.dive.temuPrice = tp;
        if (tp) flags['temu-supply-price'] = tp;
      }
      actions.requestLaunch({command: 'dive', flags});
    });
  }
}
