// @ts-check
// web/agent-chat.mjs — AI 选品顾问后端引擎（0 积分工具层 + 本机 qwen4 / 云端 AI 流式直连 + 规则优雅降级）
import {join} from 'node:path';
import {repoRoot} from '../platforms/core/mcp.mjs';
import {LOCAL_ENDPOINT, LOCAL_MODEL, probeLocal} from '../platforms/core/local.mjs';
import {cloudAiConfig} from '../platforms/core/cloud-ai.mjs';
import {aiConfigPath} from '../programs/setup.mjs';
import {plan as routePlan} from '../programs/route.mjs';
import {SELECT_PRESETS} from '../programs/select/presets.mjs';
import {estimateWantCredits} from '../programs/blueocean/credit-estimate.mjs';
import {ensureFx} from '../economics/fx-live.mjs';
import {SENSITIVE_VAL_RE} from '../runtime/trace.mjs';
import {defaultOutcomesPath, readOutcomes, summarizeOutcomes} from '../audit/scoreboard-outcomes.mjs';
import {readJson, readJsonl, watchItemsOf} from '../audit/pick-scoreboard.mjs';
import {readRedactedConfigStatus, testMcpBalance} from './config-store.mjs';
import {scanProducts} from './reports-index.mjs';

const SITE_MAP = Object.freeze({
  US: '美国站',
  GB: '英国站',
  DE: '德国站',
  JP: '日本站',
  SG: '新加坡站',
});

const MARKET_VIEW_LABELS = Object.freeze({
  category: '类目体检',
  keyword: '关键词热度',
  preference: '各国买家偏好',
  trend: '类目走势',
  compliance: '专利与合规',
  social: '海外买家吐槽',
  seller: '竞品卖家店铺',
});

const SYSTEM_PROMPT = [
  '你是 Sorftime 跨境智能选品顾问，服务零技术背景的跨境电商卖家。',
  '硬规则：',
  '1. 只说大白话短句，每次回答控制在 2 到 4 句；不要输出 Markdown 标题、表格、代码块，也不要输出任何星号 **、井号 # 或列表短横线 -，直接用自然短句说话（实图商品卡、预估积分与执行按钮已经在界面卡片里展示）。',
  '2. 绝对禁止编造上下文里没有的数字、ASIN、销量、利润率或“保证赚钱/爆单”承诺。',
  '3. 若提供了发车确认卡，提醒用户“我不会擅自扣积分，点卡片按钮确认后才开始”。',
  '4. 涉及专利/FTO 时简短提醒“仅作初筛参考，不是法律意见”。',
].join('\n');

const scrub = (s) => String(s ?? '').replace(SENSITIVE_VAL_RE, '[REDACTED]');

function parseSite(text, fallback = 'US') {
  if (/英国|\bGB\b|\bUK\b/i.test(text)) return 'GB';
  if (/德国|\bDE\b/i.test(text)) return 'DE';
  if (/日本|\bJP\b/i.test(text)) return 'JP';
  if (/新加坡|\bSG\b/i.test(text)) return 'SG';
  if (/美国|\bUS\b/i.test(text)) return 'US';
  return fallback;
}

function parsePlatform(text, fallback = 'amazon') {
  if (/tiktok|tk/i.test(text)) return 'tiktok';
  if (/temu/i.test(text)) return 'temu';
  if (/shopee|虾皮/i.test(text)) return 'shopee';
  if (/walmart|沃尔玛/i.test(text)) return 'walmart';
  if (/amazon|亚马逊/i.test(text)) return 'amazon';
  return fallback;
}

function parseWant(text, fallback = 3) {
  const m = text.match(/(\d{1,2})\s*(?:个|款|件|品)/);
  if (!m) return fallback;
  return Math.max(1, Math.min(15, Number(m[1]) || fallback));
}

function parseMode(text) {
  if (/品牌/.test(text)) return '品牌化';
  if (/精品/.test(text)) return '精品';
  if (/精铺/.test(text)) return '精铺';
  if (/铺货/.test(text)) return '铺货';
  return null;
}

function parseBudgetCny(text) {
  const wan = text.match(/(\d+(?:\.\d+)?)\s*万(?:元|块|人民币)?/);
  if (wan) return Math.round(Number(wan[1]) * 10000);
  const rm = text.match(/(?:预算|本金|资金|¥|￥)\s*(\d{4,7})/);
  if (rm) return Math.round(Number(rm[1]));
  return null;
}

function extractTermHint(text) {
  const quoted = text.match(/["“'`]([^"”'`]{2,40})["”'`]/);
  if (quoted) return quoted[1].trim();
  const enPhrase = text.match(/\b([a-z][a-z0-9]*(?:\s+[a-z0-9]+){1,4})\b/i);
  if (enPhrase && !/^B0[A-Z0-9]{8}$/i.test(enPhrase[1])) {
    const low = enPhrase[1].toLowerCase();
    if (!['amazon us', 'amazon gb', 'amazon de', 'tiktok shop'].includes(low)) {
      return enPhrase[1].trim();
    }
  }
  return null;
}

function defaultPresetForPlatform(platform) {
  for (const [key, p] of Object.entries(SELECT_PRESETS)) {
    if (String(p?.platform ?? 'amazon').toLowerCase() === platform) return key;
  }
  return 'hidden-profit-index';
}

function pickProductsFromLibrary(products, query) {
  if (!products.length) return [];
  const wantsTop = /库里|选品库|已有|最高|利润|毛利|销量|爆款|A\s*级|B\s*级|推荐|对比|看看|历史|商品/i.test(query);
  const tokens = query
    .toLowerCase()
    .split(/[\s,，。？！、；;]+/)
    .filter((t) => t.length >= 2 && !/^(看看|帮我|推荐|库里|选品|最高|利润|毛利|商品|对比|几个|哪些|什么)$/.test(t));

  let list = [...products];
  if (/A\s*级/i.test(query)) {
    const onlyA = list.filter((p) => p.grade === 'A');
    if (onlyA.length) list = onlyA;
  } else if (/B\s*级/i.test(query)) {
    const onlyB = list.filter((p) => p.grade === 'B');
    if (onlyB.length) list = onlyB;
  }

  const keywordMatched = tokens.length
    ? list.filter((p) => {
        const hay = `${p.asin} ${p.title} ${p.market || ''}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      })
    : [];

  if (keywordMatched.length) list = keywordMatched;
  else if (!wantsTop) return [];

  if (/销量|爆款|卖得最好|月销/.test(query)) {
    list.sort((a, b) => (Number(b.sales) || -1) - (Number(a.sales) || -1));
  } else if (/毛利|利润|赚钱/.test(query)) {
    list.sort((a, b) => (Number(b.grossMarginPct) || -1) - (Number(a.grossMarginPct) || -1));
  } else {
    const rank = (g) => (g === 'A' ? 3 : g === 'B' ? 2 : g === 'C' ? 1 : 0);
    list.sort(
      (a, b) => rank(b.grade) - rank(a.grade) || (Number(b.grossMarginPct) || -1) - (Number(a.grossMarginPct) || -1),
    );
  }
  const limitMatch = query.match(/(\d)\s*(?:个|款)/);
  const limit = Math.max(1, Math.min(4, limitMatch ? Number(limitMatch[1]) : 3));
  return list.slice(0, limit);
}

function safePreview(runner, spec) {
  try {
    return runner.previewJob(spec);
  } catch {
    return null;
  }
}

function buildLaunchCard({runner, spec, title, subtitle, launcherTab, estimate = null}) {
  const preview = safePreview(runner, spec);
  if (!preview) return null;
  /** @type {string[]} */
  const pills = [];
  const f = spec.flags ?? {};
  if (f.site) pills.push(SITE_MAP[String(f.site).toUpperCase()] ?? String(f.site).toUpperCase());
  if (f.platform && f.platform !== 'amazon') pills.push(String(f.platform));
  if (f.want) pills.push(`目标 ${f.want} 款`);
  if (f['budget-cny']) pills.push(`预算 ¥${(Number(f['budget-cny']) / 10000).toFixed(1).replace(/\.0$/, '')}万`);
  if (f.mode) pills.push(String(f.mode));
  if (f.id) pills.push(String(f.id));
  if (estimate?.expectedCredits) {
    pills.push(`约 ${Number(estimate.expectedCredits).toLocaleString('en-US')} 积分`);
  }
  return {
    title,
    subtitle,
    spec,
    paid: preview.paid,
    estNote: preview.estNote,
    cliPreview: preview.cliPreview,
    pills,
    estimate: estimate
      ? {
          expectedCredits: estimate.expectedCredits ?? null,
          rounds: estimate.basis?.rounds ?? 0,
        }
      : null,
    launcherTab,
  };
}

function buildSuggestions({cards, asin}) {
  const out = [];
  if (cards.products?.length) {
    const first = cards.products[0];
    out.push(`帮我深挖 ${first.asin}`);
    out.push('预算10万选3个美国蓝海品');
    out.push('查一下当前积分余额');
  } else if (cards.launch?.spec?.command === 'blueocean') {
    out.push('换成德国站 5 个');
    out.push('看看库里毛利最高的品');
    out.push('查一下当前积分余额');
  } else if (asin) {
    out.push('看看库里毛利最高的品');
    out.push('预算10万选3个美国蓝海品');
    out.push('查一下系统状态和余额');
  } else {
    out.push('看看库里毛利最高的 3 个商品');
    out.push('预算10万帮我选美国站3个蓝海品');
    out.push('查一下当前积分余额');
  }
  return out.slice(0, 3);
}

function buildRuleReply({cards, productsCount, message}) {
  const parts = [];
  if (cards.balance) {
    if (cards.balance.ok && cards.balance.creditLeft != null) {
      parts.push(`当前账户剩余 ${Number(cards.balance.creditLeft).toLocaleString('en-US')} 积分（本次查询 0 积分）。`);
    } else {
      parts.push(`暂时没查到余额：${cards.balance.error || '请检查 MCP 密钥是否配置好'}。`);
    }
  }
  if (cards.setup) {
    const okCount = [cards.setup.mcpReady, cards.setup.cliReady, cards.setup.aiReady].filter(Boolean).length;
    parts.push(
      `核心通道已就绪 ${okCount}/3（取数通道 ${cards.setup.mcpReady ? '正常' : '待配'}，CLI ${cards.setup.cliReady ? '正常' : '待配'}，AI ${cards.setup.aiReady ? '在线' : '离线规则兜底'}）。`,
    );
  }
  if (cards.scoreboard) {
    const sb = cards.scoreboard;
    parts.push(
      sb.calibrationReady && sb.winRatePct != null
        ? `我的实盘已闭环 ${sb.closedCount} 款，真实胜率 ${sb.winRatePct}%。`
        : `我的实盘已跟进 ${sb.trackedCount} 款，闭环 ${sb.closedCount}/5 款，攒够 5 笔成交后自动算真实胜率。`,
    );
  }
  if (cards.products?.length) {
    const top = cards.products[0];
    const metric =
      top.grossMarginPct != null ? `毛利率 ${top.grossMarginPct}%` : top.sales != null ? `月销 ${top.sales}` : '已归档';
    parts.push(
      `我在本地选品库（共 ${productsCount} 款）里挑出了 ${cards.products.length} 款真品，排在前面的是 ${top.asin}（${metric}），点卡片可看原图和 1688 同款。`,
    );
  }
  if (cards.launch) {
    const est = cards.launch.estimate?.expectedCredits;
    if (cards.launch.paid) {
      parts.push(
        `已经帮你配好「${cards.launch.title}」${est ? `，按历史实跑折算约 ${Number(est).toLocaleString('en-US')} 积分` : '，运行前会自动留 500 积分保底'}。我不会擅自扣积分，确认没问题点卡片按钮再启动。`,
      );
    } else {
      parts.push(`「${cards.launch.title}」全程 0 积分，点下方卡片按钮就能直接跑。`);
    }
  }
  if (!parts.length) {
    const hint = productsCount ? `我已连上你的本地选品库（${productsCount} 款实图商品）。` : '我已连上你的本地工作台。';
    parts.push(
      `${hint}你不用记任何参数，直接说「预算10万选3个美国蓝海品」「看看库里毛利最高的品」或贴一个 ASIN 给我，我就能帮你准备好了（针对：${message.slice(0, 24)}）。`,
    );
  }
  return parts.join('');
}

async function streamOpenAiSse({url, apiKey, model, messages, fetchImpl, signal, timeoutMs, onDelta}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onParentAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onParentAbort, {once: true});
  let full = '';
  try {
    /** @type {Record<string, string>} */
    const headers = {'Content-Type': 'application/json'};
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        temperature: 0.35,
        max_tokens: 320,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) return '';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      buf += decoder.decode(value, {stream: true});
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const chunk = parsed?.choices?.[0]?.delta?.content;
          if (typeof chunk === 'string' && chunk) {
            full += chunk;
            onDelta(chunk);
          }
        } catch {
          /* 忽略单块残缺 SSE */
        }
      }
    }
    return full.trim();
  } catch {
    return full.trim();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

function summarizeCardsForPrompt(cards, productsCount) {
  const lines = [`本地选品库总数：${productsCount} 款`];
  if (cards.balance) {
    lines.push(
      cards.balance.ok
        ? `当前 Sorftime 余额：${cards.balance.creditLeft} 积分`
        : `查余额失败：${cards.balance.error || '未知'}`,
    );
  }
  if (cards.setup) {
    lines.push(
      `系统状态：MCP=${cards.setup.mcpReady ? '正常' : '未配'} CLI=${cards.setup.cliReady ? '正常' : '未配'} AI=${cards.setup.aiReady ? '在线' : '离线'}`,
    );
  }
  if (cards.scoreboard) {
    lines.push(
      `我的实盘：已跟进 ${cards.scoreboard.trackedCount} 款，闭环 ${cards.scoreboard.closedCount}/5 款，胜率=${cards.scoreboard.calibrationReady ? `${cards.scoreboard.winRatePct}%` : '样本不足'}`,
    );
  }
  if (cards.products?.length) {
    lines.push('已检索到的真实商品（最多4款）：');
    for (const p of cards.products) {
      lines.push(
        `- ${p.asin}｜${p.site}｜${p.grade ? `${p.grade}级` : '历史'}｜售价 ${p.price ?? '缺'}｜月销 ${p.sales ?? '缺'}｜毛利率 ${p.grossMarginPct ?? '缺'}%｜${String(p.title).slice(0, 48)}`,
      );
    }
  }
  if (cards.launch) {
    lines.push(
      `已生成的确认卡：${cards.launch.title}（${cards.launch.paid ? '需用户确认才扣积分' : '0 积分'}，参数：${cards.launch.pills.join(' / ')}${cards.launch.estimate?.expectedCredits ? `，历史折算约 ${cards.launch.estimate.expectedCredits} 积分` : ''}）`,
    );
  }
  return lines.join('\n');
}

function readScoreboardSnapshot(root, outRoot) {
  const watchFile = join(outRoot, 'audit', 'picks-watchlist.json');
  const snapFile = join(outRoot, 'audit', 'picks-watch-snapshots.jsonl');
  const outcomesFile = defaultOutcomesPath(root === repoRoot ? root : join(outRoot, '..'));
  const watchlist = watchItemsOf(readJson(watchFile)) ?? [];
  const snaps = readJsonl(snapFile);
  const outcomes = readOutcomes(outcomesFile);
  const s = summarizeOutcomes(watchlist, snaps, outcomes);
  return {
    trackedCount: s.trackedCount ?? 0,
    closedCount: s.closedCount ?? 0,
    winRatePct: s.winRatePct ?? null,
    calibrationReady: Boolean(s.calibrationReady),
  };
}

/**
 * 执行一次 0 积分 AI 选品顾问对话：先调本地真实工具推 trace + cards，再流式输出结论（本机模型 → 云端 → 规则兜底）。
 * @param {object} options
 * @param {string} options.message
 * @param {Array<{role: string, content: string}>} [options.history]
 * @param {string} [options.root]
 * @param {string} [options.outRoot]
 * @param {Record<string, string | undefined>} [options.env]
 * @param {string} [options.home]
 * @param {{previewJob: (spec: any) => any}} options.runner
 * @param {(() => Promise<any>) | null} [options.localProbe]
 * @param {() => Promise<any>} [options.balanceCheck]
 * @param {((args: {messages: any[], onDelta: (text: string) => void, signal?: AbortSignal}) => Promise<{engine: string, text: string}>) | null} [options.llmStreamImpl]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {((event: string, data: any) => void) | null} [options.onEvent]
 * @param {AbortSignal} [options.signal]
 */
export async function runAgentChat({
  message,
  history = [],
  root = repoRoot,
  outRoot = join(root, 'out'),
  env = process.env,
  home = undefined,
  runner,
  localProbe = null,
  balanceCheck = testMcpBalance,
  llmStreamImpl = null,
  fetchImpl = fetch,
  onEvent = null,
  signal = undefined,
}) {
  const cleanMsg = String(message ?? '')
    .trim()
    .slice(0, 1000);
  const safeHistory = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-6)
    .map((m) => ({role: m.role, content: m.content.slice(0, 400)}));

  const lastUser = [...safeHistory].reverse().find((m) => m.role === 'user')?.content ?? '';
  const isFollowUp = /^(换成|改成|再看|改为|那)/.test(cleanMsg) && lastUser.length > 0;
  const effectiveText = isFollowUp ? `${lastUser} ${cleanMsg}` : cleanMsg;

  /** @type {Array<{label: string, kind: string}>} */
  const trace = [];
  /** @type {Record<string, any>} */
  const cards = {};

  const products = scanProducts({outRoot, limit: 120});
  const asinMatch = cleanMsg.match(/\b(B0[A-Z0-9]{8})\b/i);
  const asin = asinMatch ? asinMatch[1].toUpperCase() : null;

  // A. 指定 ASIN 查库 + 生成深挖确认卡
  if (asin) {
    const found = products.filter((p) => p.asin === asin);
    if (found.length) cards.products = found;
    const site = found[0]?.site || parseSite(effectiveText, 'US');
    const launch = buildLaunchCard({
      runner,
      spec: {command: 'dive', flags: {platform: 'amazon', site, id: asin}},
      title: `单品全维度体检 · ${asin}`,
      subtitle: '拉取详情、找 1688 同款算利润、初筛外观与发明专利（底稿非法律意见）',
      launcherTab: 'dive',
    });
    if (launch) cards.launch = launch;
    trace.push({label: found.length ? `已找到 ${asin}` : `准备深挖 ${asin}`, kind: 'tool'});
  }

  // B. 选品库检索/推荐（仅在没锁死 ASIN 时或同时要求对比时）
  if (!cards.products) {
    const picked = pickProductsFromLibrary(products, cleanMsg);
    if (picked.length) {
      cards.products = picked;
      trace.push({label: `选品库 · ${picked.length} 款`, kind: 'tool'});
    }
  }

  // D. 0 积分余额 / 系统配置 / 实盘 / 心跳
  if (/余额|积分|还能跑|剩多少/.test(cleanMsg)) {
    try {
      const bal = await balanceCheck();
      cards.balance = {
        ok: Boolean(bal?.ok),
        creditLeft: bal?.creditLeft ?? null,
        error: bal?.error ? scrub(bal.error) : null,
      };
    } catch (err) {
      cards.balance = {ok: false, creditLeft: null, error: scrub(String(err))};
    }
    trace.push({label: '余额查询 · 0 积分', kind: 'tool'});
  }

  if (/配置|密钥|key|连不上|MCP|CLI|模型|系统状态|环境/i.test(cleanMsg)) {
    const st = await readRedactedConfigStatus({env, home, root, localProbe});
    cards.setup = {
      mcpReady: Boolean(st.mcp?.configured),
      cliReady: Boolean(st.cli?.configured),
      aiReady: Boolean((st.local?.available && st.local?.modelInstalled) || st.cloud?.configured),
      localModel: st.local?.available && st.local?.modelInstalled ? st.local.model : null,
      cloudModel: st.cloud?.configured ? st.cloud.model : null,
    };
    trace.push({label: '通道体检', kind: 'tool'});
  }

  if (/实盘|记分牌|胜率|拿样|跟进/.test(cleanMsg)) {
    cards.scoreboard = readScoreboardSnapshot(root, outRoot);
    trace.push({label: '我的实盘摘要', kind: 'tool'});
  }

  if (!cards.launch && /心跳|预演|dry|体检系统/i.test(cleanMsg)) {
    const isDry = /预演|dry/i.test(cleanMsg);
    const launch = buildLaunchCard({
      runner,
      spec: isDry ? {command: 'daily', flags: {platform: 'amazon', dry: true}} : {command: 'heartbeat', flags: {}},
      title: isDry ? '日常选品 0 积分预演' : '每日健康心跳检查',
      subtitle: isDry ? '仅估算调用规模，不消耗任何 Sorftime 积分' : '自检知识库、快照新鲜度与本地备份（0 积分）',
      launcherTab: 'ops',
    });
    if (launch) cards.launch = launch;
    trace.push({label: '0 积分任务', kind: 'tool'});
  }

  // C. 选品 / 市场分析发车确认卡（绝不自动扣积分启动！）
  const wantsWorkflow =
    !cards.launch &&
    !(
      /^(看看|查一下|查看|查询)/.test(cleanMsg) &&
      (cards.products || cards.balance || cards.setup || cards.scoreboard)
    ) &&
    /选品|蓝海|预算|找品|市场|类目|竞品|合规|侵权|偏好|吐槽|关键词|tiktok|temu|shopee|walmart|美国站|英国站|德国站|换成|改成/i.test(
      cleanMsg,
    );

  if (wantsWorkflow) {
    if (/[￥¥]|人民币|万元|元|块/.test(effectiveText) && env.SORFTIME_OFFLINE !== '1') {
      await ensureFx().catch(() => null);
    }
    const site = parseSite(effectiveText, 'US');
    const platform = parsePlatform(effectiveText, 'amazon');
    const want = parseWant(effectiveText, 3);
    const mode = parseMode(effectiveText);
    const budgetCny = parseBudgetCny(effectiveText);
    const term = extractTermHint(effectiveText);
    const planned = routePlan(effectiveText, {site, platform, ...(mode ? {mode} : {})});
    const firstStep = planned?.steps?.[0];
    const prog = firstStep?.stage?.program;

    if (platform === 'amazon' && ['US', 'GB', 'DE'].includes(site) && /蓝海|选品|找品|预算/.test(effectiveText)) {
      /** @type {Record<string, string>} */
      const flags = {site, want: String(want)};
      if (budgetCny) flags['budget-cny'] = String(budgetCny);
      if (mode) flags.mode = mode;
      if (term) flags.directions = term;
      const estimate = estimateWantCredits({REPO: root, site, want});
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'blueocean', flags},
        title: `${SITE_MAP[site] ?? site}蓝海选品 · ${want} 款`,
        subtitle: '自动从隐赚榜反推类目、核 1688 成本与专利初筛，未填封顶时自动保留 500 积分保底',
        launcherTab: 'blueocean',
        estimate,
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: estimate?.expectedCredits ? '积分已精算' : '蓝海方案已配好', kind: 'tool'});
      }
    } else if (prog === 'market' || /类目|偏好|走势|合规|吐槽|关键词|卖家/.test(effectiveText)) {
      const view = /偏好/.test(effectiveText)
        ? 'preference'
        : /走势|趋势/.test(effectiveText)
          ? 'trend'
          : /合规|侵权|专利/.test(effectiveText)
            ? 'compliance'
            : /吐槽|reddit|quora/i.test(effectiveText)
              ? 'social'
              : /卖家|店铺/.test(effectiveText)
                ? 'seller'
                : /关键词/.test(effectiveText)
                  ? 'keyword'
                  : 'category';
      const label = MARKET_VIEW_LABELS[view] ?? '市场分析';
      /** @type {Record<string, string>} */
      const flags = view === 'preference' ? {sites: 'US,GB,DE'} : {site};
      if (view === 'keyword') flags.keyword = term || 'cat litter mat';
      else if (view === 'seller') flags.seller = term || 'Amazon';
      else {
        flags.term = term || 'cat litter mat';
        if (view === 'preference') flags.definition = '核心卖点、材质、尺寸与颜色偏好';
      }
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'market', view, flags},
        title: `${label} · ${flags.keyword || flags.seller || flags.term}`,
        subtitle: `只读分析（不直接下盈利结论），确认后按需调用 Sorftime 接口`,
        launcherTab: 'market',
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: `${label}已配好`, kind: 'tool'});
      }
    } else if (prog === 'select' || platform !== 'amazon') {
      const preset = firstStep?.args?.preset || defaultPresetForPlatform(platform);
      /** @type {Record<string, string>} */
      const flags = {platform, site: platform === 'shopee' && site === 'US' ? 'SG' : site, preset};
      if (term) flags.term = term;
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'select', flags},
        title: `${platform} 跨平台选品`,
        subtitle: '已按目标平台匹配默认策略，确认后开始拉取候选线索',
        launcherTab: 'select',
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: '跨平台方案', kind: 'tool'});
      }
    }
  }

  onEvent?.('trace', trace);
  onEvent?.('cards', cards);

  // LLM 流式生成（本机 qwen4 → 云端 AI → 规则兜底）
  const messages = [
    {role: 'system', content: SYSTEM_PROMPT},
    ...safeHistory,
    {
      role: 'user',
      content: `【实时工具上下文】\n${summarizeCardsForPrompt(cards, products.length)}\n\n【卖家提问】\n${cleanMsg}`,
    },
  ];

  let engine = 'rules';
  let reply = '';
  const streamDelta = (chunk) => {
    const clean = scrub(chunk);
    if (clean) onEvent?.('delta', {text: clean});
  };

  if (llmStreamImpl) {
    try {
      const res = await llmStreamImpl({messages, onDelta: streamDelta, signal});
      if (res?.text) {
        engine = res.engine || 'custom';
        reply = scrub(res.text);
      }
    } catch {
      /* 降级规则 */
    }
  } else if (env.SORFTIME_OFFLINE !== '1' && env.SORFTIME_LOCAL_DISABLED !== '1') {
    const localInfo = await probeLocal(fetchImpl, 1200).catch(() => ({available: false, modelInstalled: false}));
    if (localInfo.available && localInfo.modelInstalled) {
      const localText = await streamOpenAiSse({
        url: `${LOCAL_ENDPOINT}/v1/chat/completions`,
        apiKey: '',
        model: LOCAL_MODEL,
        messages,
        fetchImpl,
        signal,
        timeoutMs: 12000,
        onDelta: streamDelta,
      });
      if (localText) {
        engine = `local:${LOCAL_MODEL}`;
        reply = scrub(localText);
      }
    }
    if (!reply) {
      const aiFile = aiConfigPath({env, home: home ?? env.USERPROFILE ?? env.HOME ?? ''});
      const cfg = cloudAiConfig({env, file: aiFile});
      if (cfg.configured) {
        const cloudText = await streamOpenAiSse({
          url: `${cfg.baseUrl}/chat/completions`,
          apiKey: cfg.apiKey,
          model: cfg.model,
          messages,
          fetchImpl,
          signal,
          timeoutMs: 12000,
          onDelta: streamDelta,
        });
        if (cloudText) {
          engine = `cloud:${cfg.model}`;
          reply = scrub(cloudText);
        }
      }
    }
  }

  if (!reply) {
    engine = 'rules';
    reply = scrub(buildRuleReply({cards, productsCount: products.length, message: cleanMsg}));
    streamDelta(reply);
  }

  const finalTrace = [
    ...trace,
    {
      label: engine.startsWith('local:')
        ? `本地 AI · ${engine.slice(6)}`
        : engine.startsWith('cloud:')
          ? '云端 AI'
          : '智能顾问',
      kind: 'ai',
    },
  ];
  const suggestions = buildSuggestions({cards, asin});
  const result = {ok: true, engine, reply, trace: finalTrace, cards, suggestions};
  onEvent?.('trace', finalTrace);
  onEvent?.('done', result);
  return result;
}
