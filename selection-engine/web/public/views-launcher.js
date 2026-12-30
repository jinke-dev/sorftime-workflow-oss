// views-launcher.js — 零学习成本纯中文 3 步工作流画布（彻底消除英文内部 key；专家工具默认折叠保留全能力）

const ICONS = {
  blueocean:
    '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M12 12 19 7.5M12 12v8.5M12 12 5 7.5" stroke="currentColor" stroke-width="1.35" opacity="0.72"/>',
  dive: '<circle cx="11" cy="11" r="6" stroke="currentColor" stroke-width="1.65"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
  market:
    '<path d="M5 18V10M10 18V6M15 18v-5M20 18V8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  ai: '<path d="M12 2.5C13 8 16 11 21.5 12C16 13 13 16 12 21.5C11 16 8 13 2.5 12C8 11 11 8 12 2.5Z" fill="currentColor"/>',
  supply:
    '<path d="M4 9h16M5 9l1.5 9h11L19 9M8 9V6.5a4 4 0 0 1 8 0V9" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
  design:
    '<path d="m12 3 2.6 5.4L20 10l-4 3.9 1 5.6-5-2.6-5 2.6 1-5.6L4 10l5.4-1.6L12 3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  content:
    '<rect x="3.5" y="5.5" width="17" height="13" rx="3" stroke="currentColor" stroke-width="1.55"/><circle cx="9" cy="10.5" r="1.5" fill="currentColor"/><path d="m4.5 16.5 4.8-4.2 4 3.5 3.2-2.6 3.5 3" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>',
  cert: '<path d="M12 3.5 18.5 6v5.2c0 4.2-2.8 7.6-6.5 9.3-3.7-1.7-6.5-5.1-6.5-9.3V6L12 3.5Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/><path d="m9.2 12 2 2 3.8-4" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
  globe:
    '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.55"/><path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.4 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.4-3.5-8.5s1.1-6 3.5-8.5Z" stroke="currentColor" stroke-width="1.35"/>',
  chat: '<path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H11l-4 4v-4H7.5A2.5 2.5 0 0 1 5 12.5v-6Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/>',
  shop: '<path d="M4 9.5 5.8 4.5h12.4L20 9.5M5 9.5v9.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5M9.5 20v-5.5h5V20" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/>',
};

const svgIcon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${ICONS[name] || ICONS.market}</svg>`;
const connector = () =>
  `<div class="flow-connector" aria-hidden="true"><svg viewBox="0 0 36 24"><line x1="0" y1="12" x2="36" y2="12"/></svg></div>`;
const blueprintStrip = (steps) =>
  `<div class="live-blueprint-strip" aria-label="执行步骤预览">${steps
    .map(
      (s, i) =>
        `${i > 0 ? '<span class="bp-line" aria-hidden="true"></span>' : ''}<span class="bp-node ${s.cls || ''}"><span class="bp-dot" aria-hidden="true"></span>${s.label}</span>`,
    )
    .join('')}</div>`;

const MARKET_SCENARIOS = [
  {
    key: 'category',
    icon: 'market',
    title: '查类目能不能进',
    sub: '看市场体量、垄断度与头部销量',
    fieldLabel: '想查的产品词（英文更准）',
    placeholder: '例如：cat litter mat',
    samples: ['cat litter mat', 'desk organizer', 'yoga mat'],
    outputs: ['类目月销规模与供需比', '头部商品垄断度与评论门槛', '是否存在低评高销的真空机会'],
  },
  {
    key: 'keyword',
    icon: 'dive',
    title: '查关键词搜索量',
    sub: '看搜索热度、转化率与长尾词',
    fieldLabel: '要查的搜索关键词',
    placeholder: '例如：silicone baking mat',
    samples: ['silicone baking mat', 'dog car seat', 'travel mug'],
    outputs: ['月搜索量趋势与点击转化率', '广告建议出价区间', '相关高潜力长尾搜索词'],
  },
  {
    key: 'preference',
    icon: 'globe',
    title: '看各国买家偏好',
    sub: '对比美英德日买家审美与卖点',
    fieldLabel: '产品词（英文）',
    placeholder: '例如：umbrella',
    samples: ['umbrella', 'water bottle', 'storage box'],
    needsDef: true,
    outputs: ['多站点头部卖点与价格带对比', '各国买家差评痛点与审美差异', '跨站点差异化切入证据包'],
  },
  {
    key: 'compliance',
    icon: 'cert',
    title: '查专利与合规雷区',
    sub: '按词初筛专利命中与受限类目',
    fieldLabel: '想排查的产品词',
    placeholder: '例如：magnetic phone mount',
    samples: ['magnetic phone mount', 'led desk lamp', 'baby teether'],
    outputs: ['关键词相关专利初筛清单', '常见高危类目与认证提醒', '提示：仅作初筛底稿，非法律意见'],
  },
  {
    key: 'social',
    icon: 'chat',
    title: '看海外买家吐槽',
    sub: '从 Reddit / Quora 挖真实痛点',
    fieldLabel: '想听吐槽的产品词',
    placeholder: '例如：laundry basket',
    samples: ['laundry basket', 'coffee grinder', 'office chair'],
    outputs: ['海外社区高频讨论与抱怨点', '现有产品的典型缺陷总结', '可做微创新的功能灵感线索'],
  },
  {
    key: 'seller',
    icon: 'shop',
    title: '查竞品卖家店铺',
    sub: '看对手店铺主营类目与表现',
    fieldLabel: '卖家名称或店铺名',
    placeholder: '例如：AnkerDirect',
    samples: ['AnkerDirect', 'Simple Modern', 'Utopia Bedding'],
    outputs: ['卖家主营品类与在售结构', '店铺动销与品牌分布特征', '对手强项与潜在薄弱环节'],
  },
];

const SELECT_DEPTH = {
  light: {label: '轻量 · 3 类目', markets: 3, max: 60},
  std: {label: '标准 · 5 类目', markets: 5, max: 100},
  deep: {label: '深度 · 10 类目', markets: 10, max: 200},
};

const BUDGET_TIERS = [
  {cny: 30000, mode: '铺货', title: '小资金试水', sub: '约 3 万 · 轻测试'},
  {cny: 100000, mode: '精铺', title: '稳健选品', sub: '约 10 万 · 推荐'},
  {cny: 300000, mode: '精品', title: '大预算深耕', sub: '约 30 万 · 品质'},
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
  dive: {plat: 'amazon', site: 'US', id: '', kw: '', temuPrice: '', supply: true, patent: true, reviews: true},
  mk: {view: 'category', sites: ['US', 'GB', 'DE'], site: 'US', term: '', def: ''},
  expertOpen: false,
  expertTab: 'select',
  sel: {plat: 'amazon', preset: '', site: 'US', depth: 'std', term: ''},
  st: {stage: '', plat: 'amazon', id: '', kw: ''},
  ops: {plat: 'amazon'},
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

function renderExpertToolbox(host, catalog, esc, actions, redraw) {
  if (!wf.expertOpen) return;
  const et = wf.expertTab || 'select';
  const plats = Object.keys(catalog.presetsByPlatform || {});
  if (!plats.includes(wf.sel.plat) && plats[0]) wf.sel.plat = plats[0];
  const presetList = catalog.presetsByPlatform?.[wf.sel.plat] || [];
  if (!presetList.some((x) => x.key === wf.sel.preset) && presetList[0]) wf.sel.preset = presetList[0].key;
  const stages = catalog.stages || [];
  if (!wf.st.stage && stages[0]) wf.st.stage = stages[0].key;

  let bodyHtml;
  if (et === 'select') {
    const depth = SELECT_DEPTH[wf.sel.depth] || SELECT_DEPTH.std;
    bodyHtml = `
      <div class="node-chain-2">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>平台与范围</span></div>
          <div class="seg-control">${plats.map((p) => `<button type="button" class="seg-pill ${wf.sel.plat === p ? 'active' : ''}" data-sel-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>
          <input class="input" id="sel-term" value="${esc(wf.sel.term)}" placeholder="品类词（可选）" />
          <div class="seg-control">${Object.entries(SELECT_DEPTH)
            .map(
              ([k, v]) =>
                `<button type="button" class="seg-pill ${wf.sel.depth === k ? 'active' : ''}" data-sel-d="${k}">${v.label}</button>`,
            )
            .join('')}</div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>选一种找品思路</span><span class="flow-hint-dot">${presetList.length} 套</span></div>
          <div class="preset-grid">
            ${presetList.map((p) => `<button type="button" class="preset-tile ${wf.sel.preset === p.key ? 'active' : ''}" data-sel-k="${esc(p.key)}"><span style="font-size:12.5px;font-weight:500">${esc(p.name)}</span></button>`).join('')}
          </div>
        </div>
      </div>
      <div class="launch-dock">
        <div class="launch-pills"><span class="v-chip v-chip-pass">${esc(wf.sel.plat)}</span><span class="v-chip">${esc(depth.label)}</span></div>
        <button class="btn-aurora" type="button" id="btn-sel-launch"><span>预览并启动</span><span class="cta-chev">›</span></button>
      </div>`;
  } else if (et === 'stage') {
    bodyHtml = `
      <div class="stage-matrix">
        ${stages.map((s) => `<button type="button" class="stage-tile ${wf.st.stage === s.key ? 'active' : ''}" data-st-k="${esc(s.key)}"><span class="stage-num">${String(s.num).padStart(2, '0')}</span><span class="stage-name">${esc(s.name)}</span></button>`).join('')}
      </div>
      <div class="launch-dock" style="margin-top:12px">
        <div class="launch-pills" style="flex:1">
          <input class="input" style="max-width:200px" id="st-id" value="${esc(wf.st.id)}" placeholder="商品 ASIN / ID" />
          <input class="input" style="max-width:220px" id="st-kw" value="${esc(wf.st.kw)}" placeholder="关键词（可选）" />
        </div>
        <button class="btn-aurora" type="button" id="btn-st-launch"><span>预览并启动</span><span class="cta-chev">›</span></button>
      </div>`;
  } else {
    const allPlats = ['amazon', 'walmart', 'tiktok', 'temu', 'shopee'];
    bodyHtml = `
      <div class="node-chain-2" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">♥</span>每日系统体检</span><span class="v-chip v-chip-pass">0 积分</span></div>
          <div style="font-size:12.5px;color:var(--text-muted)">检查本地知识库、快照新鲜度与数据备份，不消耗任何积分。</div>
          <div class="ask-row">
            <button class="btn btn-primary btn-sm" id="btn-hb-run" type="button">立即体检</button>
            <button class="btn btn-ghost btn-sm" id="btn-hb-dry" type="button">先演练一遍</button>
            <button class="btn btn-danger btn-sm" id="btn-hb-collect" type="button">含采集快照</button>
          </div>
        </div>
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">⚡</span>日常自动初筛</span></div>
          <div class="seg-control">${allPlats.map((p) => `<button type="button" class="seg-pill ${wf.ops.plat === p ? 'active' : ''}" data-op-p="${p}">${p}</button>`).join('')}</div>
          <div class="ask-row">
            <button class="btn btn-ghost btn-sm" id="btn-daily-dry" type="button">0 积分预估</button>
            <button class="btn btn-primary btn-sm" id="btn-daily-run" type="button">开始一轮</button>
          </div>
        </div>
      </div>`;
  }

  host.innerHTML = `
    <div class="expert-body">
      <div class="seg-control" style="max-width:420px;margin-bottom:14px">
        <button type="button" class="seg-pill ${et === 'select' ? 'active' : ''}" data-ex-t="select">跨平台选品 (38套)</button>
        <button type="button" class="seg-pill ${et === 'stage' ? 'active' : ''}" data-ex-t="stage">运营诊断 (14关)</button>
        <button type="button" class="seg-pill ${et === 'ops' ? 'active' : ''}" data-ex-t="ops">每日体检 (0积分)</button>
      </div>
      ${bodyHtml}
    </div>
  `;

  host.querySelectorAll('[data-ex-t]').forEach((b) =>
    b.addEventListener('click', () => {
      wf.expertTab = b.dataset.exT;
      actions.tick();
      redraw();
    }),
  );
  host.querySelectorAll('[data-sel-p]').forEach((b) =>
    b.addEventListener('click', () => {
      wf.sel.plat = b.dataset.selP;
      redraw();
    }),
  );
  host.querySelectorAll('[data-sel-d]').forEach((b) =>
    b.addEventListener('click', () => {
      wf.sel.depth = b.dataset.selD;
      redraw();
    }),
  );
  host.querySelectorAll('[data-sel-k]').forEach((b) =>
    b.addEventListener('click', () => {
      wf.sel.preset = b.dataset.selK;
      redraw();
    }),
  );
  const selLaunch = host.querySelector('#btn-sel-launch');
  if (selLaunch) {
    selLaunch.onclick = () => {
      wf.sel.term = host.querySelector('#sel-term').value.trim();
      const d = SELECT_DEPTH[wf.sel.depth] || SELECT_DEPTH.std;
      const flags = {
        platform: wf.sel.plat,
        preset: wf.sel.preset,
        site: wf.sel.site,
        markets: String(d.markets),
        max: String(d.max),
      };
      if (wf.sel.term) flags.term = wf.sel.term;
      actions.requestLaunch({command: 'select', flags});
    };
  }
  host.querySelectorAll('[data-st-k]').forEach((b) =>
    b.addEventListener('click', () => {
      wf.st.stage = b.dataset.stK;
      redraw();
    }),
  );
  const stLaunch = host.querySelector('#btn-st-launch');
  if (stLaunch) {
    stLaunch.onclick = () => {
      wf.st.id = host.querySelector('#st-id').value.trim();
      wf.st.kw = host.querySelector('#st-kw').value.trim();
      const flags = {stage: wf.st.stage, platform: wf.st.plat};
      if (wf.st.id) flags.id = wf.st.id;
      if (wf.st.kw) flags.keyword = wf.st.kw;
      actions.requestLaunch({command: 'stage', flags});
    };
  }
  host.querySelectorAll('[data-op-p]').forEach((b) =>
    b.addEventListener('click', () => {
      wf.ops.plat = b.dataset.opP;
      redraw();
    }),
  );
  const hbDry = host.querySelector('#btn-hb-dry');
  if (hbDry) hbDry.onclick = () => actions.startDirect({command: 'heartbeat', flags: {dry: true}});
  const hbRun = host.querySelector('#btn-hb-run');
  if (hbRun) hbRun.onclick = () => actions.startDirect({command: 'heartbeat', flags: {}});
  const hbCol = host.querySelector('#btn-hb-collect');
  if (hbCol) hbCol.onclick = () => actions.requestLaunch({command: 'heartbeat', flags: {collect: true}});
  const dDry = host.querySelector('#btn-daily-dry');
  if (dDry) dDry.onclick = () => actions.startDirect({command: 'daily', flags: {platform: wf.ops.plat, dry: true}});
  const dRun = host.querySelector('#btn-daily-run');
  if (dRun) dRun.onclick = () => actions.requestLaunch({command: 'daily', flags: {platform: wf.ops.plat}});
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
  if (['select', 'stage', 'ops'].includes(state.launcherTab)) {
    wf.expertOpen = true;
    wf.expertTab = state.launcherTab;
    state.launcherTab = 'blueocean';
  }
  const active = ['blueocean', 'dive', 'market'].includes(state.launcherTab) ? state.launcherTab : 'blueocean';
  const catalog = state.catalog || {stages: [], presetsByPlatform: {}, marketViews: []};
  const resumable = (state.reports || []).filter((r) => r.resumable);
  const redraw = () => renderLauncherView(root, state, actions);

  root.innerHTML = `
    <div class="studio-shell studio-full">
      <div class="wf-dock wf-dock-simple" role="tablist" aria-label="选择你想做的事">
        <button type="button" role="tab" aria-selected="${active === 'blueocean'}" class="wf-tab-card ${active === 'blueocean' ? 'active' : ''}" data-ltab="blueocean">
          <span class="wf-tab-icon">${svgIcon('blueocean')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">帮我选蓝海品</div><div class="wf-tab-tag">美 / 英 / 德自动挑品</div></span>
        </button>
        <button type="button" role="tab" aria-selected="${active === 'dive'}" class="wf-tab-card ${active === 'dive' ? 'active' : ''}" data-ltab="dive">
          <span class="wf-tab-icon">${svgIcon('dive')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">测一款品能不能做</div><div class="wf-tab-tag">查利润 · 1688 · 专利</div></span>
        </button>
        <button type="button" role="tab" aria-selected="${active === 'market'}" class="wf-tab-card ${active === 'market' ? 'active' : ''}" data-ltab="market">
          <span class="wf-tab-icon">${svgIcon('market')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">看行业趋势与口碑</div><div class="wf-tab-tag">类目 · 搜索词 · 痛点</div></span>
        </button>
        <button type="button" class="wf-tab-card wf-tab-ai" id="btn-wf-ask-ai">
          <span class="wf-tab-icon">${svgIcon('ai')}</span>
          <span class="wf-tab-meta"><div class="wf-tab-name">不懂？直接问 AI</div><div class="wf-tab-tag">一句话帮你配好流程</div></span>
        </button>
      </div>
      <div class="node-canvas" id="node-canvas"></div>
      <div class="expert-drawer">
        <button type="button" class="expert-toggle" id="btn-expert-toggle" aria-expanded="${wf.expertOpen}">
          <span>${wf.expertOpen ? '▾' : '▸'} 专家工具箱（跨平台 38 套策略 · 14 运营环节 · 每日体检）</span>
          <span class="v-chip">${wf.expertOpen ? '点击收起' : '按需展开'}</span>
        </button>
        <div id="expert-host"></div>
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
  root.querySelector('#btn-wf-ask-ai').addEventListener('click', () => actions.askAgent?.(''));
  root.querySelector('#btn-expert-toggle').addEventListener('click', () => {
    wf.expertOpen = !wf.expertOpen;
    actions.tick();
    redraw();
  });
  renderExpertToolbox(root.querySelector('#expert-host'), catalog, esc, actions, redraw);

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
            <div class="op-title">跑完你会直接拿到</div>
            <div class="op-item">✓ 带 Amazon 原图与 1688 同款的商品画廊</div>
            <div class="op-item">✓ 扣完运费广告后的参考毛利测算</div>
            <div class="op-item">✓ 专利雷区初筛标记（非法律意见）</div>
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
        <button class="btn-aurora" type="button" id="btn-bo-launch"><span>预览积分并开始选品</span><span class="cta-chev">›</span></button>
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
  } else if (active === 'dive') {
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
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>贴上你要测的商品</span></div>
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
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>勾选要查的项目</span></div>
          <div class="check-card-list">
            <button type="button" class="check-card ${wf.dive.supply ? 'active' : ''}" data-dv-sw="supply"><span class="cc-icon">${svgIcon('supply')}</span><span class="cc-meta"><strong>找 1688 同款算利润</strong><span>对比采购价、头程与平台费</span></span><span class="cc-dot">${wf.dive.supply ? '✓' : ''}</span></button>
            <button type="button" class="check-card ${wf.dive.patent ? 'active' : ''}" data-dv-sw="patent"><span class="cc-icon">${svgIcon('cert')}</span><span class="cc-meta"><strong>查外观与发明专利</strong><span>风险初筛，不构成法律意见</span></span><span class="cc-dot">${wf.dive.patent ? '✓' : ''}</span></button>
            <button type="button" class="check-card ${wf.dive.reviews ? 'active' : ''}" data-dv-sw="reviews"><span class="cc-icon">${svgIcon('content')}</span><span class="cc-meta"><strong>读买家差评挖痛点</strong><span>总结差评原因和改进点</span></span><span class="cc-dot">${wf.dive.reviews ? '✓' : ''}</span></button>
          </div>
          <div class="outcome-preview">
            <div class="op-title">单品体检小贴士</div>
            <div class="op-item">不确定的话，先只开「找 1688 同款」最省积分；要下单打样前再把专利也勾上。</div>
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
        <button class="btn-aurora" type="button" id="btn-dv-launch"><span>预览并开始体检</span><span class="cta-chev">›</span></button>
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
  } else {
    const scenario = MARKET_SCENARIOS.find((x) => x.key === wf.mk.view) || MARKET_SCENARIOS[0];
    const allSites = [
      ['US', '美国'],
      ['GB', '英国'],
      ['DE', '德国'],
      ['JP', '日本'],
      ['SG', '新加坡'],
    ];
    canvas.innerHTML = `
      <div class="node-chain-2 node-chain-even">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>你想看哪方面？</span><span class="flow-hint-dot">点一张就行</span></div>
          <div class="scenario-grid">
            ${MARKET_SCENARIOS.map(
              (s) => `
              <button type="button" class="scenario-card ${wf.mk.view === s.key ? 'active' : ''}" data-mk-v="${s.key}">
                <span class="sc-icon">${svgIcon(s.icon)}</span>
                <span class="sc-title">${esc(s.title)}</span>
                <span class="sc-sub">${esc(s.sub)}</span>
              </button>`,
            ).join('')}
          </div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>填个词就能查</span></div>
          <label class="simple-label">${esc(scenario.fieldLabel)}
            <input class="input" id="mk-term" value="${esc(wf.mk.term)}" placeholder="${esc(scenario.placeholder)}" />
          </label>
          <div class="sample-chips">
            <span style="font-size:11.5px;color:var(--text-dim);align-self:center">试试点：</span>
            ${scenario.samples.map((w) => `<button type="button" class="hero-chip" data-mk-sample="${esc(w)}">${esc(w)}</button>`).join('')}
          </div>
          ${
            scenario.needsDef
              ? `<label class="simple-label">想重点对比哪些方面？<input class="input" id="mk-def" value="${esc(wf.mk.def)}" placeholder="例如：核心卖点、材质、尺寸与颜色" /></label>`
              : ''
          }
          <div class="simple-label">${scenario.needsDef ? '对比哪些国家（可多选）' : '查哪个国家'}
            <div class="subtabs">
              ${allSites
                .map(([code, name]) => {
                  const on = scenario.needsDef ? wf.mk.sites.includes(code) : wf.mk.site === code;
                  return `<button type="button" class="chip ${on ? 'active' : ''}" data-mk-s="${code}">${name}</button>`;
                })
                .join('')}
            </div>
          </div>
          <div class="outcome-preview">
            <div class="op-title">完成后你会拿到什么</div>
            ${scenario.outputs.map((o) => `<div class="op-item">✓ ${esc(o)}</div>`).join('')}
          </div>
        </div>
      </div>
      <div class="launch-dock">
        <div class="launch-pills">
          <span class="v-chip v-chip-pass">${esc(scenario.title)}</span>
          <span class="v-chip">${scenario.needsDef ? wf.mk.sites.map((c) => allSites.find((x) => x[0] === c)?.[1] || c).join(' / ') : allSites.find((x) => x[0] === wf.mk.site)?.[1] || wf.mk.site}</span>
        </div>
        <button class="btn-aurora" type="button" id="btn-mk-launch"><span>预览并开始分析</span><span class="cta-chev">›</span></button>
      </div>
    `;
    canvas.querySelectorAll('[data-mk-v]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.mk.view = b.dataset.mkV;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-mk-sample]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.mk.term = b.dataset.mkSample;
        canvas.querySelector('#mk-term').value = wf.mk.term;
        actions.tick();
      }),
    );
    canvas.querySelectorAll('[data-mk-s]').forEach((b) =>
      b.addEventListener('click', () => {
        const s = b.dataset.mkS;
        if (scenario.needsDef) {
          wf.mk.sites = wf.mk.sites.includes(s) ? wf.mk.sites.filter((x) => x !== s) : [...wf.mk.sites, s];
          if (!wf.mk.sites.length) wf.mk.sites = ['US'];
        } else {
          wf.mk.site = s;
        }
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelector('#btn-mk-launch').addEventListener('click', () => {
      wf.mk.term = canvas.querySelector('#mk-term').value.trim();
      if (!wf.mk.term) return canvas.querySelector('#mk-term').focus();
      /** @type {Record<string, string>} */
      const flags = {};
      if (scenario.key === 'keyword') {
        flags.keyword = wf.mk.term;
        flags.site = wf.mk.site;
      } else if (scenario.key === 'seller') {
        flags.seller = wf.mk.term;
        flags.site = wf.mk.site;
      } else if (scenario.needsDef) {
        wf.mk.def = (canvas.querySelector('#mk-def')?.value || '').trim() || '核心卖点、材质、尺寸与颜色偏好';
        flags.term = wf.mk.term;
        flags.definition = wf.mk.def;
        flags.sites = wf.mk.sites.join(',');
      } else {
        flags.term = wf.mk.term;
        flags.site = wf.mk.site;
      }
      actions.requestLaunch({command: 'market', view: scenario.key, flags});
    });
  }
}
