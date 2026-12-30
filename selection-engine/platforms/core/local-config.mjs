// @ts-check
// platforms/core/local-config.mjs — 本地 AI 端点与模型持久化配置（~/.sorftime/local.json，仅允许本机回环地址）
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';

export const LOCAL_DEFAULT_ENDPOINT = 'http://127.0.0.1:8081';
export const LOCAL_DEFAULT_MODEL = 'qwen4';

const LOOPBACK_URL_RE = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d{2,5})?(?:\/|$)/i;
const SAFE_MODEL_RE = /^[\w.:/-]{1,80}$/;

const resolveHome = (env = process.env, home = undefined) => home ?? env.USERPROFILE ?? env.HOME ?? '';

export function localConfigPath({env = process.env, home = undefined} = {}) {
  return env.SORFTIME_LOCAL_CONFIG || join(resolveHome(env, home), '.sorftime', 'local.json');
}

/**
 * 读取本地 AI 配置，优先级：环境变量 (SORFTIME_LOCAL_URL / SORFTIME_LOCAL_MODEL) > ~/.sorftime/local.json > 默认值
 * @param {{env?:NodeJS.ProcessEnv, home?:string}} [opts]
 */
export function readLocalConfig({env = process.env, home = undefined} = {}) {
  const file = localConfigPath({env, home});
  let body = null;
  if (file && existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') body = parsed;
    } catch {
      body = null;
    }
  }
  const envUrl = String(env.SORFTIME_LOCAL_URL ?? '').trim();
  const envModel = String(env.SORFTIME_LOCAL_MODEL ?? '').trim();
  const fileUrl = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
  const fileModel = typeof body?.model === 'string' ? body.model.trim() : '';
  const fileProvider = typeof body?.provider === 'string' ? body.provider.trim() : '';

  const endpoint = (envUrl || fileUrl || LOCAL_DEFAULT_ENDPOINT).replace(/\/+$/, '');
  const model = envModel || fileModel || LOCAL_DEFAULT_MODEL;
  const provider = fileProvider && !envUrl ? fileProvider : /:11434\b/.test(endpoint) ? 'ollama' : 'llama-server';
  const source = envUrl || envModel ? 'env' : fileUrl || fileModel ? 'file' : 'default';
  return {endpoint, model, provider, source, file};
}

/**
 * 保存本地 AI 配置到 ~/.sorftime/local.json（仅接受本机回环地址，权限 0600）
 * @param {{endpoint?:string, model?:string, provider?:string, env?:NodeJS.ProcessEnv, home?:string}} [opts]
 */
export function writeLocalConfig({
  endpoint = 'http://127.0.0.1:11434',
  model,
  provider = 'ollama',
  env = process.env,
  home = undefined,
} = {}) {
  const url = String(endpoint ?? '')
    .trim()
    .replace(/\/+$/, '');
  const m = String(model ?? '').trim();
  const p = String(provider ?? 'ollama').trim() || 'ollama';
  if (!LOOPBACK_URL_RE.test(url)) {
    throw new Error('本地 AI 地址必须是本机回环地址（http://127.0.0.1 或 http://localhost），未写入');
  }
  if (!SAFE_MODEL_RE.test(m)) {
    throw new Error('本地模型名称格式不合法，未写入');
  }
  const file = localConfigPath({env, home});
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(
    file,
    `${JSON.stringify({endpoint: url, model: m, provider: p, updatedAt: new Date().toISOString()}, null, 2)}\n`,
    {encoding: 'utf8', mode: 0o600},
  );
  return {file, endpoint: url, model: m, provider: p};
}
