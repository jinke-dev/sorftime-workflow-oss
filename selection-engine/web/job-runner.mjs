// @ts-check
// web/job-runner.mjs — 白名单子进程执行器（无 shell 拼接、单一付费任务锁、SSE 实时日志与脱敏）
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {repoRoot} from '../platforms/core/mcp.mjs';
import {SENSITIVE_VAL_RE} from '../runtime/trace.mjs';
import {resolveSafeOutFile} from './reports-index.mjs';
import {ALLOWED_OLLAMA_MODELS} from './hardware-probe.mjs';

const SCRIPT_MAP = Object.freeze({
  blueocean: 'selection-engine/programs/blueocean.mjs',
  select: 'selection-engine/programs/select.mjs',
  stage: 'selection-engine/programs/stage.mjs',
  dive: 'selection-engine/programs/dive.mjs',
  market: 'selection-engine/programs/market.mjs',
  brief: 'selection-engine/programs/brief.mjs',
  daily: 'selection-engine/programs/daily.mjs',
  heartbeat: 'selection-engine/programs/heartbeat.mjs',
  route: 'selection-engine/programs/route.mjs',
  'html-report': 'selection-engine/programs/html-report.mjs',
  'track-picks': 'selection-engine/audit/track-picks.mjs',
});

const SAFE_KEY_RE = /^[a-z][a-z0-9-]{0,40}$/;
const MAX_LINES = 400;

const cleanVal = (v) => String(v ?? '').trim();

function resolveNpmInstallExec(flags = {}) {
  const mirror = Boolean(flags.mirror);
  const tail = ['install', '-g', 'sorftime-cli', ...(mirror ? ['--registry=https://registry.npmmirror.com'] : [])];
  const candidates = [
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  const npmCliJs = candidates.find((p) => existsSync(p));
  if (npmCliJs) {
    return {
      execBin: process.execPath,
      execArgs: [npmCliJs, ...tail],
      cliPreview: `npm ${tail.join(' ')}`,
    };
  }
  if (process.platform !== 'win32') {
    return {execBin: 'npm', execArgs: tail, cliPreview: `npm ${tail.join(' ')}`};
  }
  throw new Error('未找到本机 npm-cli.js，请在终端手动运行：npm install -g sorftime-cli');
}

function buildArgv(command, params = {}, outRoot = join(repoRoot, 'out')) {
  const p = params && typeof params === 'object' ? params : {};
  const flags = p.flags && typeof p.flags === 'object' ? p.flags : {};
  if (command === 'ollama-pull') {
    const model = cleanVal(flags.model);
    if (!ALLOWED_OLLAMA_MODELS.includes(model)) {
      throw new Error(`不允许下载非白名单模型：${model || '空'}`);
    }
    return {
      script: '',
      argv: [`--model=${model}`],
      execBin: 'ollama',
      execArgs: ['pull', model],
      cliPreview: `ollama pull ${model}`,
      paid: false,
      estNote: '0 Sorftime 积分（仅从 Ollama 官方源下载本地模型）',
    };
  }
  if (command === 'install-cli') {
    const spec = resolveNpmInstallExec(flags);
    return {
      script: '',
      argv: flags.mirror ? ['--mirror'] : [],
      execBin: spec.execBin,
      execArgs: spec.execArgs,
      cliPreview: spec.cliPreview,
      paid: false,
      estNote: '0 Sorftime 积分（全局安装官方 sorftime-cli）',
    };
  }
  if (!(command in SCRIPT_MAP)) {
    throw new Error(`不支持的工作流命令：${command}`);
  }
  const argv = [];
  if (command === 'html-report') {
    const safe = resolveSafeOutFile(outRoot, cleanVal(p.dirRel));
    if (!safe) throw new Error('无效的报告目录');
    argv.push(safe);
    return {script: SCRIPT_MAP[command], argv, paid: false, estNote: '0 积分（本地重生成 report.html）'};
  }
  if (command === 'route') {
    const text = cleanVal(p.utterance);
    if (!text) throw new Error('请填写问题');
    argv.push(text);
    if (p.run === true) argv.push('--run');
    return {
      script: SCRIPT_MAP[command],
      argv,
      paid: p.run === true,
      estNote: p.run === true ? '按计划里各步骤预计扣费，实际以余额差为准' : '0 积分（只出计划）',
    };
  }
  if (command === 'market' && cleanVal(p.view)) {
    const view = cleanVal(p.view);
    if (!/^[a-z][a-z0-9-]{0,30}$/.test(view)) throw new Error(`无效视角：${view}`);
    argv.push(view);
  }
  const nodeFlags = p.flags && typeof p.flags === 'object' ? p.flags : {};
  for (const [k, raw] of Object.entries(nodeFlags)) {
    if (!SAFE_KEY_RE.test(k)) throw new Error(`非法参数名：${k}`);
    if (raw === false || raw === undefined || raw === null || raw === '') continue;
    if (k === 'resume-run') {
      const safe = resolveSafeOutFile(outRoot, cleanVal(raw));
      if (!safe) throw new Error('无效的续跑目录');
      argv.push(`--${k}=${safe}`);
      continue;
    }
    if (raw === true) {
      argv.push(`--${k}`);
      continue;
    }
    const text = String(raw);
    if (/[\0\r\n]/.test(text) || text.length > 500) throw new Error(`参数值非法或过长：${k}`);
    argv.push(`--${k}=${text}`);
  }
  let paid = true;
  if (command === 'daily' && argv.includes('--dry')) paid = false;
  if (command === 'heartbeat' && !argv.includes('--collect')) paid = false;
  if (command === 'brief' && !argv.includes('--collect') && !argv.includes('--backfill')) paid = false;
  if (command === 'track-picks' && !argv.includes('--check')) paid = false;
  const estNote =
    command === 'blueocean'
      ? `受 --credit-budget 硬上限保护（未显式传则按余额−500 封顶，不足 500 不跑）；不保证选出合格品，积分照扣`
      : paid
        ? '会真实调用 Sorftime 接口扣积分，实际以跑前跑后余额差为准；不保证结果一定盈利或产出合格品'
        : '0 积分（仅读取本地文件或预估）';
  return {script: SCRIPT_MAP[command], argv, paid, estNote};
}

function scrubLine(line) {
  return String(line ?? '').replace(SENSITIVE_VAL_RE, '[REDACTED]');
}

function extractPaths(line) {
  const out = {};
  const htmlMatch = line.match(/([A-Za-z]:[\\/][^\r\n"']+?report\.html)/i);
  if (htmlMatch) out.htmlPath = htmlMatch[1];
  const jsonMatch = line.match(/([A-Za-z]:[\\/][^\r\n"']+?\.json)/i);
  if (jsonMatch) out.jsonPath = jsonMatch[1];
  const mdMatch = line.match(/(?:产物|档案|写入|汇总在)[：:\s]*([A-Za-z0-9_./\\:-]+?\.md)/i);
  if (mdMatch) {
    out.mdPath = mdMatch[1];
    const sib = mdMatch[1].replace(/\.md$/i, '.json');
    if (!out.jsonPath && existsSync(sib)) out.jsonPath = sib;
  }
  return out;
}

export function createJobRunner({root = repoRoot, outRoot = join(repoRoot, 'out'), spawnImpl = spawn} = {}) {
  /** @type {Map<string, any>} */
  const jobs = new Map();

  const serialize = (job) => ({
    id: job.id,
    command: job.command,
    argv: job.argv,
    cliPreview: `node ${job.script} ${job.argv.join(' ')}`,
    paid: job.paid,
    status: job.status,
    exitCode: job.exitCode,
    startedAt: job.startedAt,
    endedAt: job.endedAt,
    linesCount: job.lines.length,
    output: job.output,
    error: job.error,
  });

  const emit = (job, event, payload) => {
    for (const fn of job.listeners) {
      try {
        fn(event, payload);
      } catch {
        /* SSE 连接关闭时忽略 */
      }
    }
  };

  function previewJob(spec = {}) {
    const command = cleanVal(spec.command);
    const built = buildArgv(command, spec, outRoot);
    return {
      command,
      script: built.script,
      argv: built.argv,
      cliPreview: built.cliPreview ?? `node ${built.script} ${built.argv.join(' ')}`,
      paid: built.paid,
      estNote: built.estNote,
      disclaimer: '结果仅供参考，不承诺盈利，专利/FTO 为初筛底稿不是法律意见。',
    };
  }

  function startJob(spec = {}) {
    const command = cleanVal(spec.command);
    const built = buildArgv(command, spec, outRoot);
    if (built.paid) {
      for (const existing of jobs.values()) {
        if (existing.paid && existing.status === 'running') {
          throw new Error(`已有付费任务在运行（${existing.command} / ${existing.id}），请等它结束或先取消`);
        }
      }
    }
    const id = `job_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`;
    const job = {
      id,
      command,
      script: built.script,
      argv: built.argv,
      cliPreview: built.cliPreview ?? `node ${built.script} ${built.argv.join(' ')}`,
      paid: built.paid,
      status: 'running',
      exitCode: null,
      startedAt: new Date().toISOString(),
      endedAt: null,
      lines: [],
      output: {},
      error: null,
      listeners: new Set(),
      child: null,
    };
    jobs.set(id, job);

    const pushLine = (stream, raw) => {
      const text = scrubLine(raw);
      if (!text.trim()) return;
      const entry = {stream, text, at: new Date().toISOString()};
      job.lines.push(entry);
      if (job.lines.length > MAX_LINES) job.lines.shift();
      Object.assign(job.output, extractPaths(text));
      emit(job, 'line', entry);
    };

    const spawnCmd = built.execBin ?? process.execPath;
    const spawnArgs = built.execArgs ?? [resolve(root, built.script), ...built.argv];
    const child = spawnImpl(spawnCmd, spawnArgs, {
      cwd: root,
      shell: false,
      env: {...process.env},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    job.child = child;
    let outBuf = '';
    let errBuf = '';
    child.stdout?.on('data', (chunk) => {
      outBuf += chunk.toString('utf8');
      const parts = outBuf.split(/\r?\n/);
      outBuf = parts.pop() ?? '';
      for (const line of parts) pushLine('stdout', line);
    });
    child.stderr?.on('data', (chunk) => {
      errBuf += chunk.toString('utf8');
      const parts = errBuf.split(/\r?\n/);
      errBuf = parts.pop() ?? '';
      for (const line of parts) pushLine('stderr', line);
    });
    child.on('error', (err) => {
      job.status = 'failed';
      job.error = scrubLine(err?.message ?? err);
      job.endedAt = new Date().toISOString();
      emit(job, 'done', serialize(job));
    });
    child.on('close', (code) => {
      if (outBuf) pushLine('stdout', outBuf);
      if (errBuf) pushLine('stderr', errBuf);
      if (job.status === 'running') job.status = code === 0 ? 'completed' : 'failed';
      job.exitCode = code;
      job.endedAt = new Date().toISOString();
      emit(job, 'done', serialize(job));
    });
    return serialize(job);
  }

  function listJobs() {
    return [...jobs.values()].reverse().slice(0, 30).map(serialize);
  }

  function getJob(id) {
    return jobs.get(id) ?? null;
  }

  function cancelJob(id) {
    const job = jobs.get(id);
    if (!job) return null;
    if (job.status === 'running' && job.child) {
      job.status = 'cancelled';
      try {
        job.child.kill();
      } catch {
        /* 进程可能刚结束 */
      }
      job.endedAt = new Date().toISOString();
      emit(job, 'done', serialize(job));
    }
    return serialize(job);
  }

  return {previewJob, startJob, listJobs, getJob, cancelJob, serialize};
}
