// @ts-check
// web/hardware-probe.mjs — 本机硬件只读探测与本地模型推荐（0 积分、无 shell 拼接、不读宿主密钥）
import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {readLocalConfig} from '../platforms/core/local-config.mjs';
import {isWorkBuddyEnv} from '../platforms/core/workbuddy-env.mjs';

export const ALLOWED_OLLAMA_MODELS = Object.freeze([
  'qwen2.5:14b',
  'qwen2.5:7b',
  'qwen2.5:3b',
  'qwen2.5vl:7b',
  'qwen3:14b',
  'qwen3:8b',
]);

export const LOCAL_MODEL_CATALOG = Object.freeze({
  'qwen2.5:14b': {
    id: 'qwen2.5:14b',
    label: 'Qwen2.5 14B',
    sizeLabel: '约 9 GB',
    role: '中文判断与 1688 初筛精度高',
    vision: false,
  },
  'qwen2.5:7b': {
    id: 'qwen2.5:7b',
    label: 'Qwen2.5 7B',
    sizeLabel: '约 4.7 GB',
    role: '速度与精度均衡首选',
    vision: false,
  },
  'qwen2.5:3b': {
    id: 'qwen2.5:3b',
    label: 'Qwen2.5 3B',
    sizeLabel: '约 1.9 GB',
    role: '极速轻量，低显存/核显可用',
    vision: false,
  },
  'qwen2.5vl:7b': {
    id: 'qwen2.5vl:7b',
    label: 'Qwen2.5-VL 7B',
    sizeLabel: '约 6 GB',
    role: '视觉看图，可用于外观专利初核',
    vision: true,
  },
  'qwen3:14b': {
    id: 'qwen3:14b',
    label: 'Qwen3 14B',
    sizeLabel: '约 9.3 GB',
    role: '新一代中文推理与指令跟随',
    vision: false,
  },
  'qwen3:8b': {
    id: 'qwen3:8b',
    label: 'Qwen3 8B',
    sizeLabel: '约 5.2 GB',
    role: '新一代轻量主力',
    vision: false,
  },
});

const defaultExecFile = (cmd, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(cmd, args, {...opts, shell: false, windowsHide: true}, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve({stdout: String(stdout ?? ''), stderr: String(stderr ?? '')});
    });
  });

async function fetchJsonQuiet(fetchImpl, url, timeoutMs = 1200) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {method: 'GET', signal: ctrl.signal});
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function round1(num) {
  return Math.round(Number(num) * 10) / 10;
}

function detectHostAiTools({env = process.env, home = undefined} = {}) {
  const homeDir = home ?? env.USERPROFILE ?? env.HOME ?? '';
  const safeHas = (...segs) => {
    try {
      return Boolean(homeDir) && existsSync(join(homeDir, ...segs));
    } catch {
      return false;
    }
  };
  return [
    {id: 'workbuddy', name: 'WorkBuddy', detected: isWorkBuddyEnv(env)},
    {
      id: 'claude-code',
      name: 'Claude Code',
      detected: Boolean(env.CLAUDECODE || env.CLAUDE_CODE || safeHas('.claude')),
    },
    {id: 'codex', name: 'Codex', detected: Boolean(env.CODEX_HOME || safeHas('.codex'))},
    {id: 'cursor', name: 'Cursor', detected: Boolean(env.CURSOR_TRACE_ID || safeHas('.cursor'))},
    {
      id: 'antigravity',
      name: 'Antigravity',
      detected: Boolean(env.ANTIGRAVITY_AGENT || safeHas('.gemini', 'antigravity')),
    },
  ];
}

/**
 * 只读探测本机 CPU、内存、显卡显存、Ollama / llama-server 与宿主 Code AI 环境。
 * 绝不读取任何密钥文件，也绝不发起外网请求。
 */
export async function probeHardware({
  env = process.env,
  home = undefined,
  execFileImpl = null,
  fetchImpl = fetch,
  osInfo = null,
} = {}) {
  const execFn = execFileImpl ?? defaultExecFile;
  const platform = osInfo?.platform ?? process.platform;
  const arch = osInfo?.arch ?? process.arch;
  const cpus = osInfo?.cpus ?? os.cpus();
  const cpuModel = String(cpus?.[0]?.model ?? '未知 CPU')
    .replace(/\s+/g, ' ')
    .trim();
  const cpuCores = Number(osInfo?.cpuCores ?? cpus?.length ?? 0);
  const ramTotalGb = round1((osInfo?.totalmem ?? os.totalmem()) / 1024 ** 3);
  const ramFreeGb = round1((osInfo?.freemem ?? os.freemem()) / 1024 ** 3);

  /** @type {{vendor:string, name:string, vramGb:number, unified:boolean} | null} */
  let gpu = null;
  if (platform === 'darwin' && arch === 'arm64') {
    gpu = {vendor: 'apple', name: cpuModel || 'Apple Silicon', vramGb: ramTotalGb, unified: true};
  } else {
    try {
      const {stdout} = await execFn('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], {
        timeout: 2500,
      });
      const firstLine = String(stdout ?? '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find(Boolean);
      if (firstLine) {
        const parts = firstLine.split(',').map((s) => s.trim());
        const name = parts[0] || 'NVIDIA GPU';
        const mb = Number(parts[1]);
        if (Number.isFinite(mb) && mb > 0) {
          gpu = {vendor: 'nvidia', name, vramGb: round1(mb / 1024), unified: false};
        }
      }
    } catch {
      gpu = null;
    }
  }

  let ollamaInstalled = false;
  let ollamaVersion = null;
  try {
    const {stdout, stderr} = await execFn('ollama', ['--version'], {timeout: 2000});
    const combined = `${stdout ?? ''} ${stderr ?? ''}`.trim();
    if (combined) {
      ollamaInstalled = true;
      const m = combined.match(/\d+\.\d+(?:\.\d+)?/);
      ollamaVersion = m ? m[0] : '已安装';
    }
  } catch {
    ollamaInstalled = false;
  }

  const probeDisabled = env.SORFTIME_LOCAL_DISABLED === '1' || env.SORFTIME_OFFLINE === '1';
  const localCfg = readLocalConfig({env, home});
  let ollamaRunning = false;
  /** @type {string[]} */
  let ollamaModels = [];
  let localServerRunning = false;
  /** @type {string[]} */
  let localServerModels = [];

  if (!probeDisabled) {
    const tags = await fetchJsonQuiet(fetchImpl, 'http://127.0.0.1:11434/api/tags', 1200);
    if (tags && Array.isArray(tags.models)) {
      ollamaRunning = true;
      ollamaModels = tags.models.map((m) => String(m?.name ?? '')).filter(Boolean);
      if (!ollamaInstalled) ollamaInstalled = true;
    }
    const v1 = await fetchJsonQuiet(fetchImpl, `${localCfg.endpoint}/v1/models`, 1200);
    if (v1 && Array.isArray(v1.data)) {
      localServerRunning = true;
      localServerModels = v1.data.map((m) => String(m?.id ?? '')).filter(Boolean);
    }
  }

  return {
    os: {platform, arch},
    cpu: {model: cpuModel, cores: cpuCores},
    ram: {totalGb: ramTotalGb, freeGb: ramFreeGb},
    gpu,
    ollama: {installed: ollamaInstalled, version: ollamaVersion, running: ollamaRunning, models: ollamaModels},
    localServer: {
      running: localServerRunning,
      endpoint: localCfg.endpoint,
      configuredModel: localCfg.model,
      provider: localCfg.provider,
      models: localServerModels,
    },
    hostTools: detectHostAiTools({env, home}),
  };
}

/** 根据硬件探测结果给出分档本地模型推荐与平台安装指令（纯函数，无副作用） */
export function recommendLocalModels(hw) {
  const ramGb = Number(hw?.ram?.totalGb ?? 0);
  const vramGb = Number(hw?.gpu?.vramGb ?? 0);
  const unified = Boolean(hw?.gpu?.unified);
  const platform = hw?.os?.platform ?? process.platform;
  const installedSet = new Set(Array.isArray(hw?.ollama?.models) ? hw.ollama.models : []);
  const mark = (id) => ({
    ...LOCAL_MODEL_CATALOG[id],
    installed: installedSet.has(id) || installedSet.has(`${id}:latest`),
  });

  const installCommand =
    platform === 'darwin'
      ? 'brew install ollama'
      : platform === 'linux'
        ? 'curl -fsSL https://ollama.com/install.sh | sh'
        : 'winget install Ollama.Ollama';

  const installLinks = {
    ollamaDownload: 'https://ollama.com/download',
    llamaCppReleases: 'https://github.com/ggml-org/llama.cpp/releases',
    installCommand,
  };

  if (vramGb >= 20 || (unified && ramGb >= 32)) {
    return {
      tier: 'high',
      tierLabel: '旗舰显卡 / 大统一内存',
      summary: unified
        ? `检测到 ${ramGb} GB 统一内存，可流畅运行 14B 级本地模型。`
        : `检测到 ${hw.gpu.name}（${vramGb} GB 显存），可流畅运行 14B 级本地模型与视觉看图模型。`,
      canRunLocal: true,
      primary: mark('qwen2.5:14b'),
      alternatives: [mark('qwen2.5vl:7b'), mark('qwen3:14b')],
      installLinks,
    };
  }
  if (vramGb >= 8 || (unified && ramGb >= 16)) {
    return {
      tier: 'mid',
      tierLabel: '主流显卡 / 16GB+ Apple 芯片',
      summary: unified
        ? `检测到 ${ramGb} GB 统一内存，推荐 7B 主力模型，兼顾速度与中文判断质量。`
        : `检测到 ${hw.gpu.name}（${vramGb} GB 显存），推荐 7B 主力模型，也可按需加装视觉模型看专利图。`,
      canRunLocal: true,
      primary: mark('qwen2.5:7b'),
      alternatives: [mark('qwen2.5vl:7b'), mark('qwen2.5:3b')],
      installLinks,
    };
  }
  if (ramGb >= 12) {
    return {
      tier: 'light',
      tierLabel: '轻薄本 / 核显模式',
      summary: `检测到 ${ramGb} GB 内存（无大显存独立显卡），建议先用 3B 轻量模型；想更快可切「直连 Harness / Code AI」或云端 API。`,
      canRunLocal: true,
      primary: mark('qwen2.5:3b'),
      alternatives: [mark('qwen2.5:7b')],
      installLinks,
    };
  }
  return {
    tier: 'cloud-only',
    tierLabel: '内存偏紧 · 建议走云端 / Harness',
    summary: `当前仅检测到 ${ramGb} GB 内存，本地运行大模型容易卡顿；建议直接启用「直连 Harness / Code AI」或填写云端 API Key。`,
    canRunLocal: false,
    primary: null,
    alternatives: [mark('qwen2.5:3b')],
    installLinks,
  };
}
