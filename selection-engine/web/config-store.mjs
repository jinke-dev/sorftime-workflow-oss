// @ts-check
// web/config-store.mjs — 本地 Web 控制台凭证与环境状态读写（绝不返回、绝不打印任何原始秘钥）
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {collectStatus, aiConfigPath, writeAiConfig} from '../programs/setup.mjs';
import {mcpConfigPaths, readMcpAuth, repoRoot, writeMcpConfig} from '../platforms/core/mcp.mjs';
import {readLocalConfig, writeLocalConfig} from '../platforms/core/local-config.mjs';
import {resetLocalStatusCache} from '../platforms/core/local.mjs';
import {fetchCreditLeft} from '../platforms/core/usage.mjs';
import {SENSITIVE_VAL_RE} from '../runtime/trace.mjs';

const PROFILE_NAME_RE = /^[A-Za-z0-9._-]{1,40}$/;

const resolveHome = (env = process.env, home = undefined) => home ?? env.USERPROFILE ?? env.HOME ?? '';

export function cliConfigPath({env = process.env, home = undefined} = {}) {
  return env.SORFTIME_CLI_CONFIG || join(resolveHome(env, home), '.sorftime', 'config.json');
}

export function codexConfigPath({env = process.env, home = undefined} = {}) {
  return env.SORFTIME_CODEX_CONFIG || join(resolveHome(env, home), '.codex', 'config.toml');
}

function scrubError(err) {
  return String(err?.message ?? err)
    .replace(SENSITIVE_VAL_RE, '[REDACTED]')
    .slice(0, 240);
}

function readCliProfilesRedacted({env = process.env, home = undefined} = {}) {
  const file = cliConfigPath({env, home});
  if (!existsSync(file)) return {configured: false, currentProfile: null, profiles: [], file};
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    const rawList = Array.isArray(parsed?.profiles) ? parsed.profiles : [];
    const profiles = rawList
      .filter((p) => p && typeof p.name === 'string')
      .map((p) => ({
        name: p.name,
        hasKey: typeof p.accountSK === 'string' && p.accountSK.trim().length > 0,
        updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : null,
      }));
    const current = typeof parsed?.currentProfile === 'string' ? parsed.currentProfile : null;
    const configured = profiles.some((p) => p.name === current && p.hasKey) || profiles.some((p) => p.hasKey);
    return {configured, currentProfile: current, profiles, file};
  } catch {
    return {configured: false, currentProfile: null, profiles: [], file};
  }
}

function readCodexHasMcp({env = process.env, home = undefined} = {}) {
  const file = codexConfigPath({env, home});
  if (!existsSync(file)) return {exists: false, configured: false, file};
  try {
    const text = readFileSync(file, 'utf8');
    const configured = /\[mcp_servers\.sorftime\.http_headers\][^[]*Authorization\s*=\s*"([^"]+)"/.test(text);
    return {exists: true, configured, file};
  } catch {
    return {exists: true, configured: false, file};
  }
}

function readAiMetaRedacted({env = process.env, home = undefined} = {}) {
  const file = aiConfigPath({env, home: resolveHome(env, home)});
  if (!existsSync(file)) return {mode: null, harnessHost: null, file};
  try {
    const body = JSON.parse(readFileSync(file, 'utf8'));
    const mode = typeof body?.mode === 'string' ? body.mode : null;
    const harnessHost = typeof body?.harness_host === 'string' ? body.harness_host : null;
    return {mode, harnessHost, file};
  } catch {
    return {mode: null, harnessHost: null, file};
  }
}

/** 返回脱敏后的环境与凭证配置状态（绝不含任何 key/token/accountSK 原文） */
export async function readRedactedConfigStatus({
  env = process.env,
  home = undefined,
  root = repoRoot,
  localProbe = null,
} = {}) {
  const base = await collectStatus({env, home, root, localProbe});
  const mcpPaths = mcpConfigPaths({env, home: resolveHome(env, home)});
  const cliInfo = readCliProfilesRedacted({env, home});
  const codexInfo = readCodexHasMcp({env, home});
  const aiMeta = readAiMetaRedacted({env, home});
  const localCfg = readLocalConfig({env, home});
  return {
    node: base.node,
    deps: base.deps,
    mcp: {
      configured: base.mcp.configured,
      source: base.mcp.source,
      file: mcpPaths.file,
      codexFile: codexInfo.file,
      codexConfigured: codexInfo.configured,
    },
    cli: {
      installed: base.cli.installed,
      configured: cliInfo.configured,
      currentProfile: cliInfo.currentProfile,
      profiles: cliInfo.profiles,
      file: cliInfo.file,
      error: base.cli.error,
    },
    local: {
      ...base.local,
      endpoint: base.local?.endpoint ?? localCfg.endpoint,
      provider: base.local?.provider ?? localCfg.provider,
    },
    cloud: {
      configured: base.cloud.configured,
      model: base.cloud.model,
      source: base.cloud.source,
      off: base.cloud.off,
      file: aiMeta.file,
    },
    harness: {
      configured: Boolean(aiMeta.mode === 'harness' && base.bridge?.enabled !== false),
      host: aiMeta.harnessHost || (base.workbuddy ? 'WorkBuddy' : null),
      bridgeEnabled: Boolean(base.bridge?.enabled),
    },
    bridge: base.bridge,
    pdfPython: base.pdfPython
      ? {ok: Boolean(base.pdfPython.ok), python: base.pdfPython.ok ? base.pdfPython.python : null}
      : null,
    workbuddy: base.workbuddy,
  };
}

function escapeTomlString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function upsertCodexMcpToml(existingText, authValue) {
  const escaped = escapeTomlString(authValue);
  const headerRe = /(\[mcp_servers\.sorftime\.http_headers\])([\s\S]*?)(?=\n\[|$)/;
  if (headerRe.test(existingText)) {
    return existingText.replace(headerRe, (_match, head, body) => {
      if (/Authorization\s*=/.test(body)) {
        return `${head}${body.replace(/Authorization\s*=\s*"[^"]*"/, `Authorization = "${escaped}"`)}`;
      }
      const trimmed = body.endsWith('\n') ? body : `${body}\n`;
      return `${head}${trimmed}Authorization = "${escaped}"\n`;
    });
  }
  const hasServer = /\[mcp_servers\.sorftime\]/.test(existingText);
  const prefix = existingText && !existingText.endsWith('\n') ? `${existingText}\n` : existingText;
  const sep = prefix.trim().length > 0 ? '\n' : '';
  const serverBlock = hasServer ? '' : '[mcp_servers.sorftime]\nurl = "https://mcp.sorftime.com/"\n\n';
  return `${prefix}${sep}${serverBlock}[mcp_servers.sorftime.http_headers]\nAuthorization = "${escaped}"\n`;
}

/** 保存 Sorftime MCP 秘钥到 ~/.sorftime/mcp.json，可选同步到 ~/.codex/config.toml */
export function saveMcpKey({authorization, syncCodex = false, env = process.env, home = undefined} = {}) {
  const raw = String(authorization ?? '').trim();
  if (!raw) throw new Error('MCP 秘钥不能为空');
  if (/[\r\n]/.test(raw)) throw new Error('MCP 秘钥不能包含换行');
  const file = writeMcpConfig({authorization: raw, env, home: resolveHome(env, home)});
  let codexFile = null;
  if (syncCodex) {
    codexFile = codexConfigPath({env, home});
    const prev = existsSync(codexFile) ? readFileSync(codexFile, 'utf8') : '';
    const next = upsertCodexMcpToml(prev, raw);
    mkdirSync(dirname(codexFile), {recursive: true});
    writeFileSync(codexFile, next, {encoding: 'utf8', mode: 0o600});
  }
  return {ok: true, file, codexSynced: Boolean(codexFile), codexFile};
}

/** 保存 sorftime-cli 的 Account-SK 到 ~/.sorftime/config.json（完全兼容 sorftime-cli store.js 结构） */
export function saveCliKey({
  profileName = 'myaccount',
  accountSK,
  setCurrent = true,
  env = process.env,
  home = undefined,
} = {}) {
  const name = String(profileName ?? 'myaccount').trim();
  if (!PROFILE_NAME_RE.test(name)) {
    throw new Error('Profile 名称仅支持字母、数字、点、下划线和连字符（1-40 位）');
  }
  const sk = String(accountSK ?? '').trim();
  if (!sk) throw new Error('Account-SK 不能为空');
  if (/[\r\n]/.test(sk)) throw new Error('Account-SK 不能包含换行');
  const file = cliConfigPath({env, home});
  let cfg = {profiles: [], currentProfile: null};
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        cfg = {
          ...parsed,
          profiles: Array.isArray(parsed.profiles) ? [...parsed.profiles] : [],
          currentProfile: typeof parsed.currentProfile === 'string' ? parsed.currentProfile : null,
        };
      }
    } catch {
      cfg = {profiles: [], currentProfile: null};
    }
  }
  const now = new Date().toISOString();
  const idx = cfg.profiles.findIndex((p) => p && p.name === name);
  const record = {
    name,
    accountSK: sk,
    createdAt: idx >= 0 && typeof cfg.profiles[idx]?.createdAt === 'string' ? cfg.profiles[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) cfg.profiles[idx] = record;
  else cfg.profiles.push(record);
  if (setCurrent || !cfg.currentProfile) cfg.currentProfile = name;
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(file, `${JSON.stringify(cfg, null, 2)}\n`, {encoding: 'utf8', mode: 0o600});
  return {
    ok: true,
    file,
    profileName: name,
    currentProfile: cfg.currentProfile,
    profileCount: cfg.profiles.length,
  };
}

/** 保存云端 OpenAI 兼容 AI 接口配置到 ~/.sorftime/ai.json */
export function saveCloudAi({baseUrl, model, apiKey, env = process.env, home = undefined} = {}) {
  const file = writeAiConfig({baseUrl, model, apiKey, env, home: resolveHome(env, home)});
  return {ok: true, file, model: String(model ?? '').trim()};
}

/** 保存本地 AI（Ollama / llama-server）端点与模型到 ~/.sorftime/local.json */
export function saveLocalAi({
  endpoint = 'http://127.0.0.1:11434',
  model,
  provider = 'ollama',
  env = process.env,
  home = undefined,
} = {}) {
  const saved = writeLocalConfig({endpoint, model, provider, env, home});
  resetLocalStatusCache();
  return {ok: true, ...saved};
}

/** 启用或关闭「直连 Harness / Code AI」协作模式（保留原有 cloud key 字段，仅写非敏感标记） */
export function saveHarnessMode({enabled = true, host = 'code-ai', env = process.env, home = undefined} = {}) {
  const file = aiConfigPath({env, home: resolveHome(env, home)});
  let prev = {};
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') prev = parsed;
    } catch {
      prev = {};
    }
  }
  const cleanHost =
    String(host ?? 'code-ai')
      .replace(/[\r\n]/g, '')
      .trim()
      .slice(0, 40) || 'code-ai';
  const next = {
    ...prev,
    mode: enabled ? 'harness' : 'cloud',
    harness_host: cleanHost,
    updatedAt: new Date().toISOString(),
  };
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, {encoding: 'utf8', mode: 0o600});
  return {ok: true, file, enabled: Boolean(enabled), host: cleanHost};
}

/** 服务端安全同步已保存的 MCP Key 到 CLI profile（绝不经浏览器回传原始密钥） */
export function syncMcpKeyToCli({profileName = 'myaccount', env = process.env, home = undefined} = {}) {
  const found = readMcpAuth({env, home});
  if (!found.auth) throw new Error('尚未保存 Sorftime MCP 密钥，无法同步给 CLI');
  const raw = String(found.auth)
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!raw) throw new Error('已保存的 MCP 密钥为空，无法同步给 CLI');
  return saveCliKey({profileName, accountSK: raw, setCurrent: true, env, home});
}

/** 0 积分测试 Sorftime MCP 连通性与当前余额 */
export async function testMcpBalance() {
  try {
    const res = await fetchCreditLeft();
    const creditLeft = Number.isFinite(Number(res?.creditLeft)) ? Number(res.creditLeft) : null;
    if (creditLeft === null) {
      return {ok: false, creditLeft: null, error: '接口已连通，但未返回可用余额字段'};
    }
    return {ok: true, creditLeft, error: null};
  } catch (err) {
    return {ok: false, creditLeft: null, error: scrubError(err)};
  }
}
