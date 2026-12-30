// @ts-check
// web/agent-chat.mjs — 5 位高壁垒专属 Agent 编排引擎（真 OpenAI Tool-Calling ReAct 循环 + 持久化记忆 + 结果回流解读）
import {join} from 'node:path';
import {repoRoot} from '../platforms/core/mcp.mjs';
import {probeLocal} from '../platforms/core/local.mjs';
import {readLocalConfig} from '../platforms/core/local-config.mjs';
import {cloudAiConfig} from '../platforms/core/cloud-ai.mjs';
import {aiConfigPath} from '../programs/setup.mjs';
import {SENSITIVE_VAL_RE} from '../runtime/trace.mjs';
import {testMcpBalance} from './config-store.mjs';
import {scanProducts} from './reports-index.mjs';
import {resolveJobArtifact, summarizeArtifactFile} from './artifact-summary.mjs';
import {appendAgentMessages, loadAgentMemory, updateBlackboard} from './agent-memory.mjs';
import {OPENAI_TOOLS, buildProfileSnapshot, executeAgentTool, extractAgentTopic} from './agent-tools.mjs';
import {buildRuleReply, buildSuggestions, planFallbackTools} from './agent-fallback.mjs';

export const AGENT_PROFILES = Object.freeze({
  orchestrator: {
    id: 'orchestrator',
    name: '总控编排 Agent',
    roleFocus:
      '你是 Sorftime 多智能体总控官。先读取共享黑板与卖家画像，自主调用工具查本地选品库/链接/余额/实盘/档案，并按需把任务编排给全平台选品、单品核价寻源、专利排雷或买家原声诊断 Agent。',
  },
  selection: {
    id: 'selection',
    name: '全平台选品 Agent',
    roleFocus:
      '你是 Sorftime 全平台选品 Agent，合并了 Amazon 美/英/德 6 关隐赚蓝海流水线（含 7 天复用省积分与卖家画像门控）与 TikTok Shop / Temu / Shopee / Walmart / Amazon 其余 11 站畅销榜选品。如实说明隐赚指数仅覆盖美/英/德三站。',
  },
  sourcing: {
    id: 'sourcing',
    name: '单品核价与寻源 Agent',
    roleFocus:
      '你是 Sorftime 单品核价与 1688 寻源 Agent，接收 5 平台商品链接/ASIN 或 1688 搜货词，编排 1688 找同款、FBA 2026 官方体积重/头程/关税净利精算，并支持 CLI 独有以图找同款、Alexa 买家提问、官方逐日销量和品牌画像。',
  },
  patent: {
    id: 'patent',
    name: '专利排雷与合规 Agent',
    roleFocus:
      '你是 Sorftime 专利排雷与合规 Agent，负责外观/发明专利初筛、权利要求深审与受限类目检查。必须强调初筛底稿不保证无漏检、不是正式法律意见。',
  },
  insight: {
    id: 'insight',
    name: '买家原声与诊断 Agent',
    roleFocus:
      '你是 Sorftime 买家原声与上架前诊断 Agent，专攻专业版没有的 Reddit/Quora 真实海外吐槽、跨国消费偏好，以及 Listing/差评改款/广告可承受 ACOS/跨平台扩张等上架前诊断。',
  },
});

const AGENT_ALIASES = Object.freeze({
  blueocean: 'selection',
  crossplatform: 'selection',
  dive: 'sourcing',
  category: 'orchestrator',
  keyword: 'orchestrator',
});

const COMMON_RULES = [
  '硬规则：',
  '1. 说大白话短句，每次 2 到 4 句；不要输出 Markdown 标题/表格/代码块/星号 **/井号 #/短横线 -（卡片和按钮已经在界面展示）。',
  '2. 绝对禁止编造上下文里没有的数字、ASIN、销量、利润率或“保证赚钱/爆单”承诺。',
  '3. 有确认卡时提醒“我不会擅自扣积分，点卡片按钮确认后才执行”。',
  '4. 涉及专利/FTO 时提醒“仅作初筛参考，不是法律意见”。',
].join('\n');

const MAX_TOOL_ROUNDS = 2;
const scrub = (s) => String(s ?? '').replace(SENSITIVE_VAL_RE, '[REDACTED]');

export function resolveAgent(rawId) {
  const key = String(rawId ?? 'orchestrator')
    .trim()
    .toLowerCase();
  const mapped = AGENT_ALIASES[key] ?? key;
  return {agent: AGENT_PROFILES[mapped] ?? AGENT_PROFILES.orchestrator, rawKey: key, aliased: mapped !== key};
}

async function resolveLlmEndpoint({env, home, fetchImpl}) {
  if (env.SORFTIME_OFFLINE === '1' || env.SORFTIME_LOCAL_DISABLED === '1') return null;
  const localCfg = readLocalConfig({env, home});
  const localInfo = await probeLocal(fetchImpl, 1200, {env, home}).catch(() => ({
    available: false,
    modelInstalled: false,
  }));
  if (localInfo.available && localInfo.modelInstalled) {
    return {
      engine: `local:${localCfg.model}`,
      url: `${localCfg.endpoint}/v1/chat/completions`,
      apiKey: '',
      model: localCfg.model,
    };
  }
  const cfg = cloudAiConfig({env, file: aiConfigPath({env, home: home ?? env.USERPROFILE ?? env.HOME ?? ''})});
  if (cfg.configured) {
    return {engine: `cloud:${cfg.model}`, url: `${cfg.baseUrl}/chat/completions`, apiKey: cfg.apiKey, model: cfg.model};
  }
  return null;
}

async function callJsonChat({endpoint, body, fetchImpl, signal, timeoutMs = 15000}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, {once: true});
  try {
    const headers = {'Content-Type': 'application/json'};
    if (endpoint.apiKey) headers.Authorization = `Bearer ${endpoint.apiKey}`;
    const res = await fetchImpl(endpoint.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function runToolLoopWithLlm({agent, messages, ctx, endpoint, llmToolImpl, fetchImpl, signal}) {
  const trace = [{label: agent.name, kind: 'agent'}];
  /** @type {Record<string, any>} */
  const cards = {};
  /** @type {Record<string, any>} */
  const bbPatch = {};
  const working = messages.slice();
  let toolCallsCount = 0;
  let finalText = '';

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const resp = llmToolImpl
      ? await llmToolImpl({messages: working, tools: OPENAI_TOOLS, round, signal})
      : await callJsonChat({
          endpoint,
          body: {
            model: endpoint.model,
            messages: working,
            tools: OPENAI_TOOLS,
            tool_choice: 'auto',
            stream: false,
            temperature: 0.25,
            max_tokens: 360,
          },
          fetchImpl,
          signal,
        });
    const msg = resp?.choices?.[0]?.message;
    if (!msg) break;
    const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (!calls.length) {
      if (typeof msg.content === 'string' && msg.content.trim()) finalText = scrub(msg.content.trim());
      break;
    }
    working.push(msg);
    for (const tc of calls.slice(0, 4)) {
      let args;
      try {
        args =
          typeof tc.function?.arguments === 'string'
            ? JSON.parse(tc.function.arguments || '{}')
            : (tc.function?.arguments ?? {});
      } catch {
        args = {};
      }
      const exec = await executeAgentTool({name: String(tc.function?.name || ''), args, ctx});
      toolCallsCount += 1;
      Object.assign(cards, exec.cardsPatch);
      Object.assign(bbPatch, exec.blackboardPatch);
      if (exec.traceChip) trace.push(exec.traceChip);
      working.push({
        role: 'tool',
        tool_call_id: tc.id || `call_${toolCallsCount}`,
        content: JSON.stringify(exec.toolResult).slice(0, 2200),
      });
    }
  }
  return {
    engine: llmToolImpl ? 'tool-loop' : endpoint?.engine || 'rules',
    trace,
    cards,
    bbPatch,
    toolCallsCount,
    finalText,
    working,
  };
}

/**
 * 执行一次 0 积分真 Tool-Calling 多智能体对话（优先真工具循环 → 规则兜底 + 线程/黑板持久化）
 */
export async function runAgentChat({
  message,
  agentId = 'orchestrator',
  history = [],
  root = repoRoot,
  outRoot = join(root, 'out'),
  env = process.env,
  home = undefined,
  runner,
  localProbe = null,
  balanceCheck = testMcpBalance,
  llmStreamImpl = null,
  llmToolImpl = null,
  fetchImpl = fetch,
  onEvent = null,
  signal = undefined,
  persist = true,
  includeSeed = false,
}) {
  const {agent, rawKey} = resolveAgent(agentId);
  const cleanMsg = String(message ?? '')
    .trim()
    .slice(0, 1000);
  const mem = loadAgentMemory(outRoot);
  const storedHist = Array.isArray(mem.threads[agent.id]) ? mem.threads[agent.id] : [];
  const srcHist = Array.isArray(history) && history.length ? history : storedHist;
  const safeHistory = srcHist
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof (m.content ?? m.text) === 'string')
    .slice(-6)
    .map((m) => ({role: m.role, content: String(m.content ?? m.text).slice(0, 400)}));

  const lastUser = [...safeHistory].reverse().find((m) => m.role === 'user')?.content ?? '';
  const isFollowUp = /^(换成|改成|再看|改为|那)/.test(cleanMsg) && lastUser.length > 0;
  const effectiveText = isFollowUp ? `${lastUser} ${cleanMsg}` : cleanMsg;

  const products = scanProducts({outRoot, limit: 160, includeSeed});
  const profileSnap = buildProfileSnapshot(root);
  const ctx = {root, outRoot, env, home, runner, localProbe, balanceCheck, products, rawText: effectiveText};

  const baseMessages = [
    {
      role: 'system',
      content: `${agent.roleFocus}\n${COMMON_RULES}\n当前卖家画像：${profileSnap.tier?.label} / $${profileSnap.profile.capitalCapUsd} / ${profileSnap.profile.factory ? '有工厂' : '无工厂'} / ${profileSnap.recommendedMode}。共享黑板：ASIN=${mem.blackboard.activeAsin || '无'}，平台=${mem.blackboard.activePlatform}，站点=${mem.blackboard.activeSite}，主题=${mem.blackboard.activeTopic || '无'}。`,
    },
    ...safeHistory,
    {role: 'user', content: cleanMsg},
  ];

  const endpoint = llmToolImpl ? {engine: 'tool-loop'} : await resolveLlmEndpoint({env, home, fetchImpl});
  let trace = [{label: agent.name, kind: 'agent'}];
  /** @type {Record<string, any>} */
  let cards = {};
  /** @type {Record<string, any>} */
  let bbPatch = {};
  let engine = 'rules';
  let reply = '';
  const streamDelta = (chunk) => {
    const clean = scrub(chunk);
    if (clean) onEvent?.('delta', {text: clean});
  };

  let llmDidToolLoop = false;
  if (llmToolImpl || endpoint) {
    const looped = await runToolLoopWithLlm({
      agent,
      messages: baseMessages,
      ctx,
      endpoint,
      llmToolImpl,
      fetchImpl,
      signal,
    });
    if (looped.toolCallsCount > 0) {
      llmDidToolLoop = true;
      trace = looped.trace;
      cards = looped.cards;
      bbPatch = looped.bbPatch;
      engine = looped.engine;
      if (looped.finalText) {
        reply = looped.finalText;
        streamDelta(reply);
      } else if (endpoint && !llmToolImpl) {
        const synth = await callJsonChat({
          endpoint,
          body: {model: endpoint.model, messages: looped.working, stream: false, temperature: 0.3, max_tokens: 300},
          fetchImpl,
          signal,
        });
        reply = scrub(String(synth?.choices?.[0]?.message?.content ?? '').trim());
        if (reply) streamDelta(reply);
      }
    }
  }

  let fallbackMeta = {
    topic: extractAgentTopic(effectiveText),
    asin: cleanMsg.match(/\b(B0[A-Z0-9]{8})\b/i)?.[1]?.toUpperCase() || null,
  };
  if (!llmDidToolLoop) {
    const fb = await planFallbackTools({rawKey, agent, cleanMsg, effectiveText, blackboard: mem.blackboard, ctx});
    trace = fb.trace;
    cards = fb.cards;
    bbPatch = fb.bbPatch;
    fallbackMeta = {topic: fb.topic, asin: fb.asin};
    onEvent?.('trace', trace);
    onEvent?.('cards', cards);
    if (llmStreamImpl) {
      const res = await llmStreamImpl({
        messages: [
          ...baseMessages.slice(0, -1),
          {role: 'user', content: `工具返回摘要：${JSON.stringify(fb.results).slice(0, 1400)}\n卖家提问：${cleanMsg}`},
        ],
        onDelta: streamDelta,
        signal,
      }).catch(() => null);
      if (res?.text) {
        engine = res.engine || 'custom';
        reply = scrub(res.text);
      }
    } else if (endpoint && !llmToolImpl) {
      const synth = await callJsonChat({
        endpoint,
        body: {
          model: endpoint.model,
          messages: [
            ...baseMessages.slice(0, -1),
            {
              role: 'user',
              content: `工具返回摘要：${JSON.stringify(fb.results).slice(0, 1400)}\n请用 2 到 4 句大白话回复卖家提问：${cleanMsg}`,
            },
          ],
          stream: false,
          temperature: 0.3,
          max_tokens: 300,
        },
        fetchImpl,
        signal,
      });
      const text = scrub(String(synth?.choices?.[0]?.message?.content ?? '').trim());
      if (text) {
        engine = endpoint.engine;
        reply = text;
        streamDelta(reply);
      }
    }
  } else {
    onEvent?.('trace', trace);
    onEvent?.('cards', cards);
  }

  if (!reply) {
    engine = llmDidToolLoop ? engine : 'rules';
    reply = scrub(buildRuleReply({agent, cards, productsCount: products.length, message: cleanMsg}));
    streamDelta(reply);
  }

  const finalTrace = [
    ...trace,
    {
      label: llmDidToolLoop
        ? `真工具循环 · ${engine.startsWith('local:') ? engine.slice(6) : engine}`
        : engine.startsWith('local:')
          ? `本地 AI · ${engine.slice(6)}`
          : engine.startsWith('cloud:')
            ? '云端 AI'
            : '智能编排引擎',
      kind: 'ai',
    },
  ];
  const suggestions = buildSuggestions({agentId: agent.id, cards, asin: fallbackMeta.asin, topic: fallbackMeta.topic});
  const result = {
    ok: true,
    agentId: agent.id,
    engine,
    toolLoop: llmDidToolLoop,
    reply,
    trace: finalTrace,
    cards,
    suggestions,
  };
  if (persist) {
    try {
      appendAgentMessages(outRoot, agent.id, [
        {role: 'user', text: cleanMsg},
        {role: 'assistant', text: reply, trace: finalTrace, cards, suggestions},
      ]);
      if (Object.keys(bbPatch).length) updateBlackboard(outRoot, bbPatch);
    } catch {
      /* 忽略 */
    }
  }
  onEvent?.('trace', finalTrace);
  onEvent?.('done', result);
  return result;
}

/**
 * 结果回流闭环：任务跑完后把结构化 JSON/MD 摘要喂回对应 Agent，直接输出结论卡与下一步建议（0 积分）
 */
export async function runAgentReadback({
  agentId = 'orchestrator',
  job = null,
  artifactRel = null,
  root = repoRoot,
  outRoot = join(root, 'out'),
  env = process.env,
  home = undefined,
  fetchImpl = fetch,
  llmStreamImpl = null,
  onEvent = null,
  signal = undefined,
  persist = true,
}) {
  const {agent} = resolveAgent(agentId);
  const artifact = artifactRel
    ? summarizeArtifactFile({outRoot, relPath: artifactRel})
    : resolveJobArtifact({outRoot, job});
  const trace = [
    {label: agent.name, kind: 'agent'},
    {label: '结果已回流解读', kind: 'tool'},
  ];
  const cards = artifact ? {artifact} : {};
  onEvent?.('trace', trace);
  onEvent?.('cards', cards);

  let reply = artifact
    ? `任务已完成并自动回流「${artifact.title}」，结论为「${artifact.verdict}」。${artifact.highlights[0] || ''}${artifact.warnings[0] ? ` 注意：${artifact.warnings[0]}` : ''}`
    : `任务已经执行结束，但暂未在 out/ 目录匹配到结构化 JSON 产物；可打开「选品库」或右上角实时终端核对明细。`;
  let engine = 'rules';
  const streamDelta = (chunk) => {
    const clean = scrub(chunk);
    if (clean) onEvent?.('delta', {text: clean});
  };
  if (artifact) {
    const endpoint = await resolveLlmEndpoint({env, home, fetchImpl});
    const promptMsg = `请用 2 到 3 句大白话总结这份刚跑完的结果摘要，给卖家一句明确的下一步建议，不要输出任何星号或列表：\n${JSON.stringify({title: artifact.title, verdict: artifact.verdict, metrics: artifact.metrics, highlights: artifact.highlights, warnings: artifact.warnings})}`;
    if (llmStreamImpl) {
      const res = await llmStreamImpl({
        messages: [
          {role: 'system', content: `${agent.roleFocus}\n${COMMON_RULES}`},
          {role: 'user', content: promptMsg},
        ],
        onDelta: streamDelta,
        signal,
      }).catch(() => null);
      if (res?.text) {
        reply = scrub(res.text);
        engine = res.engine || 'custom';
      }
    } else if (endpoint) {
      const resp = await callJsonChat({
        endpoint,
        body: {
          model: endpoint.model,
          messages: [
            {role: 'system', content: `${agent.roleFocus}\n${COMMON_RULES}`},
            {role: 'user', content: promptMsg},
          ],
          stream: false,
          temperature: 0.3,
          max_tokens: 240,
        },
        fetchImpl,
        signal,
      });
      const text = scrub(String(resp?.choices?.[0]?.message?.content ?? '').trim());
      if (text) {
        reply = text;
        engine = endpoint.engine;
      }
    }
  }
  if (engine === 'rules') streamDelta(reply);
  const suggestions = buildSuggestions({agentId: agent.id, cards, asin: null, topic: null});
  const finalTrace = [...trace, {label: engine === 'rules' ? '结构化解读' : 'AI 结论解读', kind: 'ai'}];
  const result = {ok: true, agentId: agent.id, engine, reply, trace: finalTrace, cards, suggestions};
  if (persist) {
    try {
      appendAgentMessages(outRoot, agent.id, [{role: 'assistant', text: reply, trace: finalTrace, cards, suggestions}]);
      if (artifact)
        updateBlackboard(outRoot, {
          lastArtifact: {title: artifact.title, verdict: artifact.verdict, kind: artifact.kind},
        });
    } catch {
      /* 忽略 */
    }
  }
  onEvent?.('trace', finalTrace);
  onEvent?.('done', result);
  return result;
}
