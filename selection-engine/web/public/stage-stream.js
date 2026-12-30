// stage-stream.js — 6 节点发光能量管线、极简可视化状态胶囊与计划链路卡（零文字墙，防 XSS）

const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const PIPELINE_NODES = [
  {
    key: 'market',
    label: '市场体检',
    sub: 'Market',
    tab: 'market',
    desc: '验证类目体量与趋势',
    icon: '<path d="M5 17V9M10 17V5M15 17v-6M19 17V8" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
  },
  {
    key: 'competitor',
    label: '竞品榜源',
    sub: 'Scan',
    tab: 'stage',
    desc: '反推类目与竞品核查',
    icon: '<circle cx="10.5" cy="10.5" r="5.5" stroke="currentColor" stroke-width="1.65"/><path d="m14.8 14.8 4 4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
  },
  {
    key: 'discovery',
    label: '蓝海发现',
    sub: 'Discovery',
    tab: 'blueocean',
    desc: '画像过闸筛伪蓝海',
    icon: '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M12 12 19 7.5M12 12v8.5M12 12 5 7.5" stroke="currentColor" stroke-width="1.35" opacity="0.72"/>',
  },
  {
    key: 'profit',
    label: '利润 1688',
    sub: 'Profit',
    tab: 'dive',
    desc: '同款核价与净利精算',
    icon: '<path d="M4.5 16 9.5 11l3.5 3 6.5-7M15 7h4.5v4.5" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    key: 'risk',
    label: '专利风控',
    sub: 'Patent',
    tab: 'dive',
    desc: '商标外观与红牌初筛',
    icon: '<path d="M12 3.5 18.5 6v5.2c0 4.2-2.8 7.6-6.5 9.3-3.7-1.7-6.5-5.1-6.5-9.3V6L12 3.5Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="m9.2 12 2 2 3.8-4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    key: 'report',
    label: '报告沉淀',
    sub: 'Report',
    tab: 'reports',
    desc: '可视化报告与记分牌',
    icon: '<path d="M7 3.5h7l4 4v13H7v-17Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M10 11h5M10 14.5h5M10 18h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  },
];

const NODE_COORDS = [
  {x: 84, y: 84},
  {x: 250, y: 98},
  {x: 416, y: 88},
  {x: 582, y: 66},
  {x: 748, y: 78},
  {x: 916, y: 64},
];

function buildWavePath() {
  const pts = NODE_COORDS;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const cx = (a.x + b.x) / 2;
    d += ` C ${cx} ${a.y}, ${cx} ${b.y}, ${b.x} ${b.y}`;
  }
  return d;
}

export function getNodeFocusRatio(index) {
  const idx = Math.max(0, Math.min(PIPELINE_NODES.length - 1, Number(index) || 0));
  return {focusX: 0.16 + idx * 0.142, focusY: idx >= 3 ? 0.54 : 0.59};
}

export function renderPipelineHtml({activeIndex = 3, completedMax = 2, nodeStates = {}, running = false} = {}) {
  const fullPath = buildWavePath();
  const safeActive = Math.max(0, Math.min(PIPELINE_NODES.length - 1, activeIndex));
  const fillRatio = safeActive / (PIPELINE_NODES.length - 1);

  return `
    <div class="aurora-pipeline ${running ? 'is-running' : ''}" role="region" aria-label="六阶段智能选品管线">
      <svg class="pipeline-rail" viewBox="0 0 1000 176" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="rail-glow-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="rgba(83, 187, 219, 0.2)" />
            <stop offset="${Math.max(12, Math.round(fillRatio * 100))}%" stop-color="rgba(160, 220, 234, 0.94)" />
            <stop offset="100%" stop-color="rgba(83, 187, 219, 0.18)" />
          </linearGradient>
        </defs>
        <path class="rail-base" d="${fullPath}" />
        <path class="rail-charge" d="${fullPath}" pathLength="100" stroke-dasharray="${Math.max(4, Math.round(fillRatio * 100))} 100" />
        <path class="rail-pulse" d="${fullPath}" pathLength="100" />
      </svg>
      <div class="pipeline-nodes">
        ${PIPELINE_NODES.map((n, i) => {
          const isActive = i === safeActive;
          const isDone = i <= completedMax && !isActive;
          const sev = nodeStates[i] || '';
          const cls = [
            'pipe-node',
            isActive ? 'is-active' : '',
            isDone ? 'is-done' : '',
            sev === 'warn' ? 'is-warn' : '',
            sev === 'alert' ? 'is-alert' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return `
            <button
              type="button"
              class="${cls}"
              data-node-idx="${i}"
              aria-pressed="${isActive ? 'true' : 'false'}"
              title="${escHtml(n.desc)}"
              style="--ny:${NODE_COORDS[i].y - 76}px"
            >
              <span class="pipe-orb">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${n.icon}</svg>
              </span>
              <span class="pipe-label">${escHtml(n.label)}</span>
              <span class="pipe-sub">${escHtml(n.sub)}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

/** 解析真实 SSE 日志行，映射管线阶段、语义色与精简视觉徽章（不输出原始日志段落） */
export function classifyStreamLine(text, command = '') {
  const s = String(text ?? '');
  let stageIdx = null;
  if (/report\.html|蓝海\.md|写入[：:]|记分牌|产物[：:]|汇总[：:]|completed|已完成|心跳正常|心跳日报/i.test(s)) {
    stageIdx = 5;
  } else if (/专利|FTO|外观|商标|权利要求|patent|USPTO|红牌/i.test(s)) {
    stageIdx = 4;
  } else if (/1688|到岸|成本|利润|算账|预算|供货价|offer|dive/i.test(s)) {
    stageIdx = 3;
  } else if (/入口|候选|蓝海|过闸|探索抽查|批次[：:]|筛选|pick/i.test(s)) {
    stageIdx = 2;
  } else if (/隐赚|竞品|评论|榜单|potential|同款|review/i.test(s)) {
    stageIdx = 1;
  } else if (/方向词|类目|市场|preflight|余额|目标反推|category|心跳|基线|知识库/i.test(s)) {
    stageIdx = 0;
  } else if (command === 'market') {
    stageIdx = 0;
  }

  let severity = 'info';
  if (/红牌|淘汰品|高度相似|专利拦截|冲突|失败|错误|error|fatal|exception|exit=[1-9]/i.test(s)) {
    severity = 'alert';
  } else if (/提醒|待核|缺口|疑似错配|未返回|警告|warn|insufficient|跳过|暂停/i.test(s)) {
    severity = 'warn';
  } else if (/通过|合格|完成|cleared|A 级|GRADE A|心跳正常|已登记|ready|✅/i.test(s)) {
    severity = 'pass';
  }

  const badges = [];
  const asins = s.match(/\bB0[A-Z0-9]{8}\b/g);
  if (asins) {
    for (const a of [...new Set(asins)].slice(0, 1)) badges.push({text: a, kind: 'asin'});
  }
  if (/知识库/.test(s)) badges.push({text: '知识库 ✓', kind: 'pass'});
  if (/快照/.test(s)) badges.push({text: '快照 ✓', kind: 'pass'});
  if (/备份/.test(s)) badges.push({text: '备份 ✓', kind: 'pass'});
  if (/记分牌/.test(s)) badges.push({text: '记分牌 ✓', kind: 'pass'});
  if (/1688/.test(s) && severity === 'warn') badges.push({text: '1688 待核', kind: 'warn'});
  if (/专利|红牌/.test(s) && severity === 'alert') badges.push({text: '专利红牌', kind: 'alert'});
  else if (severity === 'alert') badges.push({text: '告警拦截', kind: 'alert'});
  else if (severity === 'warn' && badges.length === 0) badges.push({text: '待核提醒', kind: 'warn'});
  else if (severity === 'pass' && badges.length === 0) badges.push({text: '已通过', kind: 'pass'});

  return {stageIdx, severity, badges: badges.slice(0, 4)};
}

/** 渲染极简可视化状态胶囊条（彻底取代多行终端文本墙） */
export function renderVisualStatusBar({
  mode = 'idle',
  tone = 'info',
  activeNode = 3,
  completedMax = 2,
  nodeStates = {},
  badges = [],
  title = '',
  planData = null,
  canOpenReport = false,
} = {}) {
  const node = PIPELINE_NODES[activeNode] || PIPELINE_NODES[0];
  const modeMeta = {
    idle: {text: node.label, cls: ''},
    demo: {text: '动效演示 · 0积分', cls: 'demo'},
    plan: {text: '已规划 · 0积分', cls: ''},
    live: {text: '实时执行中', cls: ''},
    done: {text: tone === 'alert' ? '已中止' : '已完成', cls: tone === 'alert' ? 'alert' : ''},
  };
  const meta = modeMeta[mode] || modeMeta.idle;

  const segs = PIPELINE_NODES.map((_, i) => {
    const sev = nodeStates[i];
    const cls = [
      'seg-bar',
      sev === 'alert'
        ? 'is-alert'
        : sev === 'warn'
          ? 'is-warn'
          : i === activeNode && (mode === 'live' || mode === 'demo' || mode === 'plan')
            ? 'is-active'
            : i <= completedMax || mode === 'done'
              ? 'is-done'
              : '',
    ]
      .filter(Boolean)
      .join(' ');
    return `<span class="${cls}"></span>`;
  }).join('');

  let centerHtml = `<div class="seg-meter" aria-label="阶段进度 ${Math.min(6, Math.max(0, activeNode + 1))}/6">${segs}</div>`;
  if (mode === 'plan' && planData) {
    const chips = [];
    const plat = String(planData.profile?.platform ?? 'amazon').toUpperCase();
    const site = String(planData.profile?.site ?? 'US').toUpperCase();
    chips.push(`${plat} · ${site}`);
    if (planData.playbook?.picked) chips.push(planData.playbook.picked);
    const stepNames = (planData.steps || [])
      .slice(0, 3)
      .map((st) => String(st.stage?.name || st.stage?.program || '').replace(/（.*）/, ''));
    for (const name of stepNames) if (name) chips.push(name);
    centerHtml = `<div class="plan-flow-chain">${chips
      .map((c) => `<span class="plan-node-pill">${escHtml(c)}</span>`)
      .join('<span class="plan-arrow">→</span>')}</div>`;
  } else if (badges.length) {
    centerHtml += `<div class="pulse-chips">${badges
      .slice(-4)
      .map((b) => `<span class="v-chip v-chip-${escHtml(b.kind)}">${escHtml(b.text)}</span>`)
      .join('')}</div>`;
  }

  let actionHtml = `<button class="btn btn-sm btn-ghost" type="button" id="btn-node-jump">打开${escHtml(node.label)}</button>`;
  if (mode === 'demo') {
    actionHtml = '<button class="btn btn-sm btn-ghost" type="button" id="btn-stop-demo">停止</button>';
  } else if (mode === 'plan') {
    actionHtml = '<button class="btn btn-sm btn-primary" type="button" id="btn-plan-go">去启动台</button>';
  } else if (canOpenReport && mode === 'done') {
    actionHtml = '<button class="btn btn-sm btn-primary" type="button" id="btn-stream-report">查看报告</button>';
  } else if (mode === 'live') {
    actionHtml = '<button class="btn btn-sm btn-ghost" type="button" id="btn-live-logs">详情日志</button>';
  }

  return `
    <div class="visual-pulse-bar tone-${escHtml(tone)}" aria-live="polite">
      <div class="pulse-left">
        <span class="pulse-status-pill ${meta.cls}">${escHtml(meta.text)}</span>
        <span class="pulse-title">${escHtml(title || node.desc)}</span>
      </div>
      <div class="pulse-center">${centerHtml}</div>
      <div class="pulse-right">${actionHtml}</div>
    </div>
  `;
}

export function createTypewriterStream(lines, {onStep, onComplete, lineDelayMs = 680} = {}) {
  let cancelled = false;
  let timer = 0;
  let idx = 0;
  const stop = () => {
    cancelled = true;
    if (timer) window.clearTimeout(timer);
  };
  const next = () => {
    if (cancelled) return;
    if (idx >= lines.length) {
      onComplete?.();
      return;
    }
    const item = lines[idx];
    idx += 1;
    onStep?.(item, idx - 1, lines.length);
    timer = window.setTimeout(next, item.delayMs ?? lineDelayMs);
  };
  timer = window.setTimeout(next, 120);
  return {stop};
}

export const DEMO_STREAM_SCRIPT = [
  {stageIdx: 0, severity: 'info', title: '锁定站点与类目', badge: {text: 'US 类目', kind: 'asin'}, delayMs: 650},
  {stageIdx: 1, severity: 'info', title: '扫描隐赚榜竞品', badge: {text: '隐赚榜', kind: 'asin'}, delayMs: 700},
  {stageIdx: 2, severity: 'pass', title: '画像初筛通过', badge: {text: '候选过闸', kind: 'pass'}, delayMs: 720},
  {stageIdx: 3, severity: 'warn', title: '1688 件数待核', badge: {text: '1688 待核', kind: 'warn'}, delayMs: 820},
  {stageIdx: 4, severity: 'alert', title: '专利红牌示例', badge: {text: '红牌拦截', kind: 'alert'}, delayMs: 840},
  {stageIdx: 5, severity: 'pass', title: '报告归档演示完成', badge: {text: '演示结束', kind: 'pass'}, delayMs: 660},
];

export function buildSparkPath(values) {
  const nums = values.length >= 2 ? values : [1, 1.4, 1.2, 2, 1.8, 2.6, 2.4];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = Math.max(1, max - min);
  const pts = nums.map((v, i) => ({
    x: (i / (nums.length - 1)) * 120,
    y: 38 - ((v - min) / span) * 28,
  }));
  let line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    line += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return {line, area: `${line} L 120 44 L 0 44 Z`};
}

export function reportDailySeries(reports) {
  const byDay = new Map();
  for (const r of reports || []) {
    if (!r.day) continue;
    byDay.set(r.day, (byDay.get(r.day) || 0) + 1);
  }
  const days = [...byDay.keys()].sort().slice(-7);
  return days.length >= 2 ? days.map((d) => byDay.get(d)) : [];
}

export function renderSparkSvg(values, gradId = 'spark-grad') {
  const {line, area} = buildSparkPath(values);
  return `
    <svg class="spark-svg" viewBox="0 0 120 44" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="rgba(83, 187, 219, 0.72)" />
          <stop offset="100%" stop-color="rgba(83, 187, 219, 0)" />
        </linearGradient>
      </defs>
      <path class="spark-area" d="${area}" style="fill:url(#${gradId})" />
      <path class="spark-line" d="${line}" />
    </svg>
  `;
}

export function buildOverviewHtml({
  askUtterance,
  balance,
  reports,
  productsCount = 0,
  jobRunning,
  ready,
  total,
  scoreboardSummary,
}) {
  const reportsSeries = reportDailySeries(reports);
  const sb = scoreboardSummary || {};
  const ringPct =
    sb.calibrationReady && sb.winRatePct != null ? Number(sb.winRatePct) : Math.round((ready / total) * 100);
  const ringLabel = sb.calibrationReady && sb.winRatePct != null ? '实盘胜率' : '环境就绪度';
  const ringValue = sb.calibrationReady && sb.winRatePct != null ? `${sb.winRatePct}%` : `${ready}/${total}`;
  const ringHint =
    sb.calibrationReady && Array.isArray(sb.winInterval)
      ? `${sb.winInterval[0]}–${sb.winInterval[1]}% 置信`
      : `实盘 ${sb.trackedCount ?? 0} 款`;
  const thirdTarget = (sb.trackedCount ?? 0) > 0 ? 'scoreboard' : 'config';
  const circ = 2 * Math.PI * 23;
  const offset = circ - (circ * Math.max(0, Math.min(100, ringPct))) / 100;
  const balValue = balance == null ? `${ready}/${total}` : balance.toLocaleString('en-US');
  const balLabel = balance == null ? '通道就绪态' : '可用积分';
  const balHint = balance == null ? '点击查余额 · 0积分' : '0 积分实时';

  return `
    <div class="aurora-stage">
      <section class="hero-top">
        <div>
          <div class="hero-kicker">Sorftime · Multi-Agent Selection Workflow</div>
          <h1 class="hero-display">洞察全球市场，<span>全景解码蓝海。</span></h1>
          <p class="hero-desc">多 Agent 协同编排 · 全自动算账排雷 · 实盘闭环</p>
          <div class="hero-cta-row">
            <button class="btn-aurora" type="button" data-goto="agent">
              <span>✦ 召唤 AI Agent 团队</span>
              <span class="cta-chev" aria-hidden="true">›</span>
            </button>
            <button class="btn btn-ghost" type="button" data-goto="launcher">自动流水线</button>
            <button class="btn btn-ghost" type="button" id="btn-play-demo">0 积分演示</button>
          </div>
          <form id="ask-form" class="ask-compact">
            <input id="ask-input" value="${escHtml(askUtterance)}" aria-label="一句话派发给 AI Agent" placeholder="预算10万选3个美国蓝海品，或直接召唤类目/专利 Agent…" />
            <button class="btn btn-primary btn-sm" type="submit">派给 Agent ›</button>
          </form>
        </div>

        <button class="trend-float" type="button" id="card-balance-check" title="0 积分查询 Sorftime 余额与连通性">
          <div class="trend-float-title">
            <span>${escHtml(balLabel)}</span>
            <span style="color:var(--accent-hi)">↗</span>
          </div>
          <div class="trend-float-body">
            ${renderSparkSvg(reportsSeries, 'spark-hero')}
            <div class="trend-metric">
              <div class="trend-num mono" id="ov-balance">${escHtml(balValue)}</div>
              <div class="trend-sub">${escHtml(balHint)}</div>
            </div>
          </div>
        </button>
      </section>

      <div id="pipeline-slot"></div>
      <div id="stream-strip"></div>

      <section class="telemetry-dock" aria-label="系统实时遥测底座">
        <button class="dock-card" type="button" id="dock-ops">
          <div class="dock-label">运行任务</div>
          <div class="dock-row">
            <div>
              <div class="dock-num">${jobRunning ? 1 : 0}</div>
              <div class="dock-hint">${jobRunning ? '运行中' : '点我心跳 · 0积分'}</div>
            </div>
            ${renderSparkSvg([1, 1.5, 1.1, 2.2, 1.9, 2.8, jobRunning ? 3.5 : 2.1], 'spark-ops')}
          </div>
        </button>

        <button class="dock-card" type="button" data-goto="reports">
          <div class="dock-label">精选商品</div>
          <div class="dock-row">
            <div>
              <div class="dock-num">${productsCount}</div>
              <div class="dock-hint">A/B/C 级实测库</div>
            </div>
            ${renderSparkSvg(reportsSeries, 'spark-rep')}
          </div>
        </button>

        <button class="dock-card" type="button" data-goto="${thirdTarget}">
          <div class="dock-label">${escHtml(ringLabel)}</div>
          <div class="dock-row">
            <div>
              <div class="dock-num">${escHtml(ringValue)}</div>
              <div class="dock-hint">${escHtml(ringHint)}</div>
            </div>
            <svg class="ring-mini" viewBox="0 0 58 58" aria-label="${escHtml(ringLabel)} ${escHtml(ringValue)}">
              <defs>
                <linearGradient id="ring-mint-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#1183bc" />
                  <stop offset="55%" stop-color="#53bbdb" />
                  <stop offset="100%" stop-color="#8ebb69" />
                </linearGradient>
              </defs>
              <circle class="ring-track" cx="29" cy="29" r="23"></circle>
              <circle class="ring-fill" cx="29" cy="29" r="23" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
            </svg>
          </div>
        </button>

        <div class="dock-map-card" title="Sorftime 核心站点与 1688 航线">
          <canvas id="world-map-canvas" aria-label="全球跨境站点星点图"></canvas>
          <div class="map-tooltip" id="map-tooltip" hidden></div>
        </div>
      </section>
    </div>
  `;
}
