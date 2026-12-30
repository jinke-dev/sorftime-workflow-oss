// @ts-check
// web/setup-concierge.mjs — 对话式「设置与连接」解析与编排引擎（0 积分、无需提前配大模型即可工作、严禁回显原始密钥）
import {repoRoot} from '../platforms/core/mcp.mjs';
import {
  readRedactedConfigStatus,
  saveCliKey,
  saveCloudAi,
  saveHarnessMode,
  saveLocalAi,
  saveMcpKey,
  testMcpBalance,
} from './config-store.mjs';
import {probeHardware, recommendLocalModels} from './hardware-probe.mjs';

export const OFFICIAL_LINKS = Object.freeze({
  mcpCn: 'https://open.sorftime.com/mcp?apk=1',
  mcpIntl: 'https://open-intl.sorftime.com/mcp',
  cliCn: 'https://open.sorftime.com/api',
  cliIntl: 'https://open-intl.sorftime.com/api',
  ollamaDownload: 'https://ollama.com/download',
  llamaCppReleases: 'https://github.com/ggml-org/llama.cpp/releases',
});

export const CLOUD_PRESETS = Object.freeze([
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    keyHint: 'sk-...',
    matchRe: /deepseek/i,
  },
  {
    id: 'qwen',
    name: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    keyHint: 'sk-...',
    matchRe: /千问|qwen|dashscope|通义|百炼/i,
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-plus',
    keyHint: 'API Key',
    matchRe: /智谱|zhipu|glm|bigmodel/i,
  },
  {
    id: 'kimi',
    name: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    keyHint: 'sk-...',
    matchRe: /kimi|moonshot|月之暗面/i,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    keyHint: 'sk-...',
    matchRe: /openai|gpt-/i,
  },
]);

export function maskToken(tok) {
  const s = String(tok ?? '').trim();
  if (!s) return '****';
  if (s.includes('***')) return s;
  if (s.length <= 10) return '****';
  return `${s.slice(0, 3)}****${s.slice(-3)}`;
}

export function maskSetupText(raw, secrets = []) {
  let out = String(raw ?? '');
  for (const s of secrets) {
    const t = String(s ?? '').trim();
    if (t.length >= 6) out = out.split(t).join(maskToken(t));
  }
  out = out.replace(/(\?key=)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskToken(v)}`);
  out = out.replace(/(Bearer\s+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskToken(v)}`);
  out = out.replace(/(sorftime\s+add\s+[A-Za-z0-9._-]+\s+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskToken(v)}`);
  out = out.replace(/(我的\s*Key\s*是[：:\s]+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskToken(v)}`);
  out = out.replace(/(Account-SK[：:\s]+)([A-Za-z0-9._*-]{6,})/gi, (_, p, v) => `${p}${maskToken(v)}`);
  out = out.replace(/\b(sk-[A-Za-z0-9_-]{8,})\b/g, (m) => maskToken(m));
  return out;
}

const isMaskedPlaceholder = (val) => typeof val === 'string' && /\*{3,}/.test(val);
const isLikelyToken = (val) => /^[A-Za-z0-9._-]{10,}$/.test(String(val ?? '').trim()) && !isMaskedPlaceholder(val);
const findPresetById = (id) => CLOUD_PRESETS.find((p) => p.id === id) ?? null;
const findPresetByText = (text) => CLOUD_PRESETS.find((p) => p.matchRe.test(text)) ?? null;

/**
 * 从用户粘贴的官方一键配置指令或自然语言里解析凭证与意图。
 * 支持：官网 MCP 指令、官网 CLI 指令、Cloud API Key（带厂商或 pendingProvider）、本地回环端点、星号掩码识别。
 */
export function parseSetupPaste(text, pendingProvider = null) {
  const raw = String(text ?? '').trim();
  const maskedWarnings = [];
  /** @type {string[]} */
  const secrets = [];

  let mcpKey = null;
  let cli = null;
  let cloud = null;
  let local = null;

  const urlKeyMatches = [...raw.matchAll(/https:\/\/mcp\.sorftime\.com(?:\/[a-z0-9_-]+)?\?key=([^\s&"'）)]+)/gi)];
  for (const m of urlKeyMatches) {
    const val = m[1].trim();
    if (isMaskedPlaceholder(val)) maskedWarnings.push('MCP');
    else if (!mcpKey && isLikelyToken(val)) {
      mcpKey = val;
      secrets.push(val);
    }
  }

  const myKeyMatch = raw.match(/我的\s*Key\s*是[：:\s]+([^\s"'`]+)/i);
  if (myKeyMatch) {
    const val = myKeyMatch[1].trim();
    if (isMaskedPlaceholder(val)) maskedWarnings.push('MCP');
    else if (!mcpKey && isLikelyToken(val)) {
      mcpKey = val;
      secrets.push(val);
    }
  }

  const authMatch = raw.match(/Authorization["']?\s*[:=]\s*["']?(?:Bearer\s+)?([^\s"',}\]]+)/i);
  if (authMatch && !/api\.deepseek|openai|dashscope|bigmodel|moonshot/i.test(raw)) {
    const val = authMatch[1].trim();
    if (isMaskedPlaceholder(val)) maskedWarnings.push('MCP');
    else if (!mcpKey && isLikelyToken(val)) {
      mcpKey = val;
      secrets.push(val);
    }
  }

  const cliAddMatch = raw.match(/sorftime\s+add\s+([A-Za-z0-9._-]{1,40})\s+([^\s"'`]+)/i);
  if (cliAddMatch) {
    const prof = cliAddMatch[1].trim();
    const sk = cliAddMatch[2].trim();
    if (isMaskedPlaceholder(sk)) maskedWarnings.push('CLI');
    else if (isLikelyToken(sk)) {
      cli = {profileName: prof, accountSK: sk};
      secrets.push(sk);
    }
  } else {
    const skLabelMatch = raw.match(/Account-SK[：:\s]+([^\s"'`]+)/i);
    if (skLabelMatch) {
      const sk = skLabelMatch[1].trim();
      if (isMaskedPlaceholder(sk)) maskedWarnings.push('CLI');
      else if (isLikelyToken(sk)) {
        cli = {profileName: 'myaccount', accountSK: sk};
        secrets.push(sk);
      }
    }
  }

  // 本地 AI 端点与模型解析（只认 127.0.0.1 / localhost）
  const localUrlMatch = raw.match(/(https?:\/\/(?:127\.0\.0\.1|localhost):\d{2,5})/i);
  if (localUrlMatch && !mcpKey && !cli) {
    const ep = localUrlMatch[1].replace(/\/+$/, '');
    const modelM = raw.match(/\b(qwen[\w.:-]*|llama[\w.:-]*|deepseek[\w.:-]*)\b/i);
    if (modelM) {
      local = {
        endpoint: ep,
        model: modelM[1],
        provider: /:11434\b/.test(ep) ? 'ollama' : 'llama-server',
      };
    }
  }

  // 云端 AI API Key 解析：支持预设厂商、pendingProvider 或自定义 Base URL + 模型 + Key
  const preset = findPresetById(pendingProvider) ?? findPresetByText(raw);
  const skToken = raw.match(/\b(sk-[A-Za-z0-9_-]{8,})\b/);
  const extUrl = raw.match(
    /https?:\/\/(?!(?:127\.0\.0\.1|localhost|mcp\.sorftime\.com|open(?:-intl)?\.sorftime\.com|oss\.sorftime\.com|ollama\.com|github\.com)\b)[^\s"'`<>]+/i,
  );

  if (extUrl && skToken) {
    const modelM = raw.match(/(?:model|模型)[：:\s=]+([A-Za-z0-9._:/-]+)/i);
    const keyVal = skToken[1].trim();
    cloud = {
      providerId: preset?.id ?? 'custom',
      baseUrl: extUrl[0].replace(/\/chat\/completions\/?$/i, '').replace(/\/+$/, ''),
      model: modelM?.[1] ?? preset?.model ?? 'gpt-4o-mini',
      apiKey: keyVal,
    };
    secrets.push(keyVal);
  } else if (preset && (skToken || isLikelyToken(raw))) {
    const keyVal = (skToken?.[1] ?? raw).trim();
    if (isMaskedPlaceholder(keyVal)) maskedWarnings.push('云端 AI');
    else {
      cloud = {
        providerId: preset.id,
        baseUrl: preset.baseUrl,
        model: preset.model,
        apiKey: keyVal,
      };
      secrets.push(keyVal);
    }
  } else if (!mcpKey && !cli && skToken) {
    const keyVal = skToken[1].trim();
    if (isMaskedPlaceholder(keyVal)) maskedWarnings.push('云端 AI');
    else {
      maskedWarnings.push('云端厂商未识别');
      secrets.push(keyVal);
    }
  }

  // 如果整条消息既不含指令模板也不含云端预设，但刚好是一串干净的 Sorftime Key 且明确提 MCP/CLI
  if (!mcpKey && !cli && !cloud && /^[^\s]{12,80}$/.test(raw) && !maskedWarnings.length) {
    if (isMaskedPlaceholder(raw)) maskedWarnings.push('MCP');
    else if (pendingProvider === 'mcp' || /^cnn[A-Za-z0-9]/i.test(raw)) {
      mcpKey = raw;
      secrets.push(raw);
    } else if (pendingProvider === 'cli') {
      cli = {profileName: 'myaccount', accountSK: raw};
      secrets.push(raw);
    }
  }

  let intent = 'unknown';
  if (mcpKey || cli || cloud || local) intent = 'apply-credentials';
  else if (maskedWarnings.length) intent = 'masked-warning';
  else if (/启用.*harness|开启.*harness|启用直连|直连.*code\s*ai|用.*code\s*ai\s*跑/i.test(raw))
    intent = 'harness-enable';
  else if (/harness|claude\s*code|codex|cursor|workbuddy|openclaw|antigravity/i.test(raw)) intent = 'harness-guide';
  else if (/测连通|测试.*mcp|查余额|余额/i.test(raw)) intent = 'test-mcp';
  else if (/硬件|配置.*电脑|显存|显卡|内存|推荐.*模型|本地\s*ai|本地模型|ollama|llama/i.test(raw))
    intent = 'hardware-local';
  else if (/云端|api\s*key|deepseek|千问|qwen|智谱|glm|kimi|openai/i.test(raw)) intent = 'cloud-guide';
  else if (/\bcli\b|account-sk|逐日销量|alexa/i.test(raw)) intent = 'cli-guide';
  else if (/\bmcp\b|sorftime|密钥|官网|一键配置|怎么配|开始配置/i.test(raw)) intent = 'mcp-guide';
  else if (/状态|体检|检查|还缺|就绪/i.test(raw)) intent = 'status';

  return {intent, mcpKey, cli, cloud, local, maskedWarnings: [...new Set(maskedWarnings)], secrets};
}

/** 对话式配置总入口：按消息自动写入 0600 配置、探测硬件或下发引导卡片，绝不回显任何原始密钥 */
export async function handleSetupChat({
  message,
  pendingProvider = null,
  env = process.env,
  home = undefined,
  root = repoRoot,
  localProbe = null,
  balanceCheck = testMcpBalance,
  hwProbeImpl = null,
} = {}) {
  const parsed = parseSetupPaste(message, pendingProvider);
  const maskedInput = maskSetupText(message, parsed.secrets);
  /** @type {string[]} */
  const actionsPerformed = [];
  /** @type {string[]} */
  const replyLines = [];
  /** @type {Record<string, any>} */
  const cards = {};
  let balance = null;
  let clearPending = false;

  if (parsed.mcpKey) {
    saveMcpKey({authorization: parsed.mcpKey, syncCodex: false, env, home});
    actionsPerformed.push('mcp-saved');
    replyLines.push(`已安全保存 Sorftime MCP 密钥（${maskToken(parsed.mcpKey)}，本机 0600 权限，不回显）。`);
    try {
      const balRes = await balanceCheck();
      if (balRes?.ok && balRes.creditLeft != null) {
        balance = Number(balRes.creditLeft);
        replyLines.push(`0 积分连通测试通过，当前可用余额 ${balance.toLocaleString('en-US')} 积分。`);
      } else {
        replyLines.push(
          `已写入配置，但连通测试暂未返回余额：${String(balRes?.error ?? '请稍后点测连通').slice(0, 100)}。`,
        );
      }
    } catch (err) {
      replyLines.push(`已写入配置，连通测试报错：${String(err?.message ?? err).slice(0, 100)}。`);
    }
    if (pendingProvider === 'mcp') clearPending = true;
  }

  if (parsed.cli) {
    saveCliKey({
      profileName: parsed.cli.profileName || 'myaccount',
      accountSK: parsed.cli.accountSK,
      setCurrent: true,
      env,
      home,
    });
    actionsPerformed.push('cli-saved');
    replyLines.push(
      `已安全保存 Sorftime CLI 配置（Profile：${parsed.cli.profileName}，密钥 ${maskToken(parsed.cli.accountSK)}）。`,
    );
    if (pendingProvider === 'cli') clearPending = true;
  }

  if (parsed.cloud) {
    const {baseUrl, model, apiKey} = parsed.cloud;
    saveCloudAi({baseUrl, model, apiKey, env, home});
    actionsPerformed.push('cloud-saved');
    clearPending = true;
    replyLines.push(`已安全保存云端 AI 配置（模型 ${model}，密钥 ${maskToken(apiKey)}，本机 0600 存储）。`);
  }

  if (parsed.local) {
    saveLocalAi({
      endpoint: parsed.local.endpoint,
      model: parsed.local.model,
      provider: parsed.local.provider,
      env,
      home,
    });
    actionsPerformed.push('local-saved');
    replyLines.push(`已连接本地 AI：${parsed.local.model}（${parsed.local.endpoint}）。`);
  }

  if (parsed.intent === 'masked-warning') {
    if (parsed.maskedWarnings.includes('云端厂商未识别')) {
      replyLines.push('检测到一串 API Key，但还没确认厂商。请先点下方厂商按钮（如 DeepSeek / 通义千问），再粘贴发送。');
      cards.aiConnect = {
        presets: CLOUD_PRESETS.map(({id, name, model, keyHint}) => ({id, name, model, keyHint})),
        links: OFFICIAL_LINKS,
      };
    } else {
      replyLines.push(
        `你粘贴的 ${parsed.maskedWarnings.join(' / ')} 密钥带着星号掩码（***），直接复制页面展示文字拿不到真密钥。请点击官网页面右上角的「复制」或「复制指令 / 复制配置指令」按钮后，再整段粘贴发给我。`,
      );
      cards.sorftimeGuide = {links: OFFICIAL_LINKS};
    }
  } else if (parsed.intent === 'harness-enable') {
    const hw = hwProbeImpl ? await hwProbeImpl() : await probeHardware({env, home});
    const host = hw.hostTools?.find((t) => t.detected)?.name ?? 'Code AI';
    saveHarnessMode({enabled: true, host, env, home});
    actionsPerformed.push('harness-enabled');
    replyLines.push(`已启用「直连 Harness / Code AI」协作模式（当前识别宿主：${host}），无需额外 API Key。`);
    cards.aiConnect = {
      presets: CLOUD_PRESETS.map(({id, name, model, keyHint}) => ({id, name, model, keyHint})),
      hostTools: hw.hostTools,
      harnessEnabled: true,
    };
  } else if (parsed.intent === 'hardware-local') {
    const hw = hwProbeImpl ? await hwProbeImpl() : await probeHardware({env, home});
    const recommendation = recommendLocalModels(hw);
    replyLines.push(`${recommendation.tierLabel}：${recommendation.summary}`);
    cards.hardware = {hardware: hw, recommendation};
  } else if (parsed.intent === 'cloud-guide' || parsed.intent === 'harness-guide') {
    const hw = hwProbeImpl ? await hwProbeImpl() : await probeHardware({env, home});
    replyLines.push(
      parsed.intent === 'harness-guide'
        ? '你可以 0 额外费用直连当前电脑上的 Harness / Code AI（Claude Code / Codex / Cursor / WorkBuddy / Antigravity），也可以随时切回云端 API Key。'
        : '选一个云端厂商后直接粘贴 API Key 发给我即可；不想花额外 API 费用，也可以一键启用「直连 Harness / Code AI」。',
    );
    cards.aiConnect = {
      presets: CLOUD_PRESETS.map(({id, name, model, keyHint}) => ({id, name, model, keyHint})),
      hostTools: hw.hostTools,
      harnessEnabled: false,
    };
  } else if (parsed.intent === 'mcp-guide' || parsed.intent === 'cli-guide') {
    replyLines.push(
      parsed.intent === 'cli-guide'
        ? '点击下方官网 CLI 页面，切换到「CLI」标签点「复制配置指令」，然后整段粘贴发给我，我会自动识别并写入本机 0600 配置。'
        : '点击下方官网 MCP 页面，登录后选择「让AI帮你配」并点「复制指令」，然后整段粘贴发给我，我会自动识别密钥、保存配置并跑 0 积分连通测试。',
    );
    cards.sorftimeGuide = {links: OFFICIAL_LINKS};
  } else if (parsed.intent === 'test-mcp') {
    const balRes = await balanceCheck();
    if (balRes?.ok && balRes.creditLeft != null) {
      balance = Number(balRes.creditLeft);
      replyLines.push(`Sorftime MCP 连通正常（0 积分），当前可用余额 ${balance.toLocaleString('en-US')} 积分。`);
    } else {
      replyLines.push(
        `MCP 连通测试未通过：${String(balRes?.error ?? '请先粘贴官网一键配置指令完成配置').slice(0, 140)}。`,
      );
      cards.sorftimeGuide = {links: OFFICIAL_LINKS};
    }
  } else if (parsed.intent === 'status') {
    const st = await readRedactedConfigStatus({env, home, root, localProbe});
    const parts = [
      `MCP：${st.mcp?.configured ? '已配置' : '待配置'}`,
      `CLI：${st.cli?.configured ? '已就绪' : '可选未配'}`,
      `本地 AI：${st.local?.available && st.local?.modelInstalled ? st.local.model : '未连接'}`,
      `云端 / Harness：${st.cloud?.configured ? st.cloud.model : st.harness?.configured ? '已直连 Harness' : '可选未配'}`,
    ];
    replyLines.push(`当前通道状态：${parts.join('｜')}。点下方快捷项可继续配置。`);
  } else if (parsed.intent === 'unknown') {
    replyLines.push(
      '你可以直接把 Sorftime 官网「复制指令」整段粘贴进来，也可以点下方按钮让我检测电脑硬件推荐本地模型、连接云端 API Key，或直连 Harness / Code AI。',
    );
    cards.sorftimeGuide = {links: OFFICIAL_LINKS};
  }

  const status = await readRedactedConfigStatus({env, home, root, localProbe});
  if (parsed.mcpKey && !status.cli?.configured) {
    cards.syncCli = {cliInstalled: Boolean(status.cli?.installed)};
  }
  if (parsed.cli && !status.cli?.installed) {
    cards.syncCli = {cliInstalled: false, savedProfile: parsed.cli.profileName};
  }
  if (cards.aiConnect) {
    cards.aiConnect.harnessEnabled = Boolean(status.harness?.configured);
  }

  return {
    ok: true,
    reply: replyLines.join('\n'),
    maskedInput,
    actionsPerformed,
    cards,
    status,
    balance,
    clearPending,
  };
}
