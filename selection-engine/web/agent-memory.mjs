// @ts-check
// web/agent-memory.mjs — 多智能体持久化线程与共享工作黑板（仅写 out/web-agent/，默认已 gitignore，写盘前脱敏）
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {SENSITIVE_VAL_RE} from '../runtime/trace.mjs';

const MAX_MESSAGES_PER_AGENT = 24;
const scrub = (s) => String(s ?? '').replace(SENSITIVE_VAL_RE, '[REDACTED]');

function sanitizeValue(v, depth = 0) {
  if (depth > 5 || v === null || v === undefined) return v;
  if (typeof v === 'string') return scrub(v).slice(0, 1200);
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => sanitizeValue(x, depth + 1));
  if (typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (k === 'raw' || k === 'cliPreview' || k === 'html') continue;
      if (/key|token|secret|auth/i.test(k)) continue;
      out[k] = sanitizeValue(val, depth + 1);
    }
    return out;
  }
  return null;
}

function defaultState() {
  return {
    version: 2,
    threads: {},
    blackboard: {
      activeAsin: null,
      activePlatform: 'amazon',
      activeSite: 'US',
      activeTopic: null,
      lastArtifact: null,
      updatedAt: null,
    },
  };
}

function memoryFile(outRoot) {
  return join(outRoot, 'web-agent', 'state.json');
}

function persist(outRoot, state) {
  const dir = join(outRoot, 'web-agent');
  mkdirSync(dir, {recursive: true});
  writeFileSync(memoryFile(outRoot), `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

/** 读取全部 Agent 持久化线程与共享黑板记忆 */
export function loadAgentMemory(outRoot) {
  try {
    const f = memoryFile(outRoot);
    if (!existsSync(f)) return defaultState();
    const raw = JSON.parse(readFileSync(f, 'utf8'));
    if (!raw || typeof raw !== 'object') return defaultState();
    const base = defaultState();
    return {
      version: 2,
      threads: raw.threads && typeof raw.threads === 'object' ? raw.threads : base.threads,
      blackboard: {
        ...base.blackboard,
        ...(raw.blackboard && typeof raw.blackboard === 'object' ? raw.blackboard : {}),
      },
    };
  } catch {
    return defaultState();
  }
}

/** 追加一条安全脱敏后的消息到指定 Agent 持久化线程 */
export function appendAgentMessages(outRoot, agentId, msgs = []) {
  const state = loadAgentMemory(outRoot);
  const key = String(agentId || 'orchestrator');
  const existing = Array.isArray(state.threads[key]) ? state.threads[key] : [];
  const cleaned = (Array.isArray(msgs) ? msgs : []).filter(Boolean).map((m) => ({
    id: String(m.id ?? `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`),
    role: m.role === 'user' ? 'user' : 'assistant',
    text: scrub(m.text ?? '').slice(0, 1200),
    trace: Array.isArray(m.trace) ? sanitizeValue(m.trace) : [],
    cards: m.cards && typeof m.cards === 'object' ? sanitizeValue(m.cards) : {},
    suggestions: Array.isArray(m.suggestions) ? sanitizeValue(m.suggestions) : [],
    createdAt: m.createdAt || new Date().toISOString(),
  }));
  state.threads[key] = [...existing, ...cleaned].slice(-MAX_MESSAGES_PER_AGENT);
  persist(outRoot, state);
  return state;
}

/** 更新多智能体共享黑板（当前关注 ASIN / 平台 / 站点 / 主题 / 最近完成产物摘要） */
export function updateBlackboard(outRoot, patch = {}) {
  const state = loadAgentMemory(outRoot);
  const next = {...state.blackboard};
  for (const k of ['activeAsin', 'activePlatform', 'activeSite', 'activeTopic']) {
    if (patch[k] !== undefined && patch[k] !== null && patch[k] !== '') next[k] = scrub(patch[k]).slice(0, 80);
  }
  if (patch.lastArtifact !== undefined) {
    next.lastArtifact = patch.lastArtifact ? sanitizeValue(patch.lastArtifact) : null;
  }
  next.updatedAt = new Date().toISOString();
  state.blackboard = next;
  persist(outRoot, state);
  return next;
}

/** 清空单个或全部 Agent 持久化线程 */
export function clearAgentThread(outRoot, agentId = null) {
  const state = loadAgentMemory(outRoot);
  if (agentId) {
    delete state.threads[String(agentId)];
  } else {
    state.threads = {};
    state.blackboard = defaultState().blackboard;
  }
  persist(outRoot, state);
  return state;
}
