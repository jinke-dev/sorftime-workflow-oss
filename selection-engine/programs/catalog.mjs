// @ts-check
// catalog.mjs — 环节目录（2026-12-02 重构：三层 + 两级编号）
//
// 架构见 ARCHITECTURE.md。这里只做三件事：
//   ① 读 workflows.json（stages / dataSurfaces / aliases 三块）；
//   ② 校验：环节编号连续、每个环节写全、数据面参数真实、别名指向存在的东西；
//   ③ 把用户输入解析成"跑哪个程序 + 什么参数"。
//
// 编号规则（用户 2026-12-02 定：彻底重构）：
//   · 主编号只给**环节**（1..N），一个环节一套判据；
//   · 预设/参数挂在环节下面（选品 38 个打法用 --preset 选），不占编号；
//   · 数据面（market/dive/brief 的取数视角）**不占环节号**，只能按 key 调用；
//   · 老编号 1–93 进 aliases：能对上环节的指回环节，对不上的是数据面，数字入口只在"不撞环节号"时保留。

import {VIEWS as MARKET_VIEWS} from './market.mjs';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {repoRoot} from '../platforms/core/mcp.mjs';
import {SELECT_PRESETS} from './select/presets.mjs';

import {PROGRAMS, SURFACE_LEVEL} from './catalog-flags.mjs';
export {
  DIVE_FLAGS,
  MARKET_COMMON,
  MARKET_EXTRA,
  MARKET_FLAGS,
  BRIEF_FLAGS,
  STAGE_FLAGS,
  SELECT_FLAGS,
  BLUEOCEAN_FLAGS,
  PROGRAMS,
  SURFACE_LEVEL,
} from './catalog-flags.mjs';

export function loadCatalog() {
  const doc = JSON.parse(readFileSync(join(repoRoot, 'workflows.json'), 'utf8'));
  if (!Array.isArray(doc.stages)) throw new Error('workflows.json 缺 stages 数组（2026-12-02 重构后的格式）');
  if (!Array.isArray(doc.dataSurfaces)) throw new Error('workflows.json 缺 dataSurfaces 数组');
  if (!doc.aliases || typeof doc.aliases !== 'object') throw new Error('workflows.json 缺 aliases 映射');
  return doc;
}
/** 占位符：<品类词> 这类。带着占位符去跑等于没给参数 */
export const isPlaceholder = (v) => typeof v === 'string' && /^<.*>$/.test(v.trim());
/** 环节链的 key 不许和这些撞名（run.mjs 靠第一个参数分发） */
export const RESERVED_CHAIN_KEYS = new Set(['chain', 'ask', 'route', 'menu', '--list', '--help', '--menu']);
/**
 * 校验环节链（workflows.json 的 chains，2026-12-14 加；没有这个键就算合格）。
 * 规则：key 唯一且不撞名；每一步必须且只能写 stage / surface / parallel 之一；
 * 指向的环节必须已上线、数据面必须存在；args 必须是那个程序认识的参数；approval 必须写明 reason。
 * @returns {{ok:boolean, errors:string[]}}
 */
export function validateChains(doc) {
  const errors = [];
  if (doc?.chains === undefined) return {ok: true, errors};
  if (!Array.isArray(doc.chains)) return {ok: false, errors: ['workflows.json 的 chains 必须是数组']};
  const stageKeys = new Set((doc.stages ?? []).map((s) => s.key));
  const surfaceKeys = new Set((doc.dataSurfaces ?? []).map((w) => w.key));
  const seen = new Set();

  const checkRef = (ref, tag) => {
    const stage = findStage(doc, ref);
    if (stage) {
      if (stage.status !== '已上线') errors.push(`${tag} 指向的环节 ${stage.key} 还没上线`);
      return stage.program;
    }
    const surface = findSurface(doc, ref);
    if (surface) return surface.program;
    errors.push(`${tag} 指向不存在的环节或数据面：${ref}`);
    return null;
  };
  const checkArgs = (program, args, tag) => {
    const p = PROGRAMS[program];
    if (!p) return;
    for (const k of Object.keys(args ?? {}))
      if (!p.flags.includes(k)) errors.push(`${tag} 的参数 --${k} 不是 ${program} 认识的`);
  };

  for (const chain of doc.chains) {
    const tag = `环节链 ${chain?.key ?? '?'}`;
    if (!String(chain?.key ?? '').trim()) {
      errors.push(`${tag} 缺 key`);
      continue;
    }
    if (seen.has(chain.key)) errors.push(`${tag} 的 key 重复`);
    seen.add(chain.key);
    if (!String(chain?.name ?? '').trim()) errors.push(`${tag} 缺 name`);
    if (
      RESERVED_CHAIN_KEYS.has(chain.key) ||
      stageKeys.has(chain.key) ||
      surfaceKeys.has(chain.key) ||
      PROGRAMS[chain.key]
    ) {
      errors.push(`${tag} 的 key 与环节 / 数据面 / 程序 / 保留字撞名`);
    }
    if (!Array.isArray(chain?.steps) || !chain.steps.length) {
      errors.push(`${tag} 没有步骤`);
      continue;
    }
    if (
      chain.maxSteps !== undefined &&
      (!Number.isInteger(chain.maxSteps) || chain.maxSteps < 1 || chain.maxSteps > 200)
    ) {
      errors.push(`${tag} 的 maxSteps 必须是 1–200 的整数`);
    }
    chain.steps.forEach((step, i) => {
      const stepTag = `${tag} 第 ${i + 1} 步`;
      const forms = ['stage', 'surface', 'parallel'].filter((k) => step?.[k] !== undefined);
      if (forms.length !== 1) {
        errors.push(`${stepTag} 必须且只能写 stage / surface / parallel 之一`);
        return;
      }
      if (
        step.approval !== undefined &&
        (!step.approval || typeof step.approval !== 'object' || !String(step.approval.reason ?? '').trim())
      ) {
        errors.push(`${stepTag} 的 approval 必须写明 reason`);
      }
      if (step.parallel !== undefined) {
        if (!Array.isArray(step.parallel) || step.parallel.length < 2) {
          errors.push(`${stepTag} 的 parallel 至少要两个分支`);
          return;
        }
        for (const ref of step.parallel) {
          const program = checkRef(ref, `${stepTag} 的分支 ${ref}`);
          if (program) checkArgs(program, step.args, `${stepTag} 的分支 ${ref}`);
        }
        return;
      }
      const program = checkRef(step.stage ?? step.surface, stepTag);
      if (program) checkArgs(program, step.args, stepTag);
    });
  }
  return {ok: errors.length === 0, errors};
}
function validateCatalogStages(stages, errors) {
  const nums = new Set();
  for (const s of stages) {
    const tag = `环节 ${s.num}（${s.key ?? '?'}）`;
    if (nums.has(s.num)) errors.push(`${tag} 编号重复`);
    nums.add(s.num);
    const p = PROGRAMS[s.program];
    if (!p) {
      errors.push(`${tag} 没有指向已知程序：${s.program}`);
      continue;
    }
    for (const f of ['key', 'name', 'level', 'input', 'question', 'how'])
      if (!String(s[f] ?? '').trim()) errors.push(`${tag} 缺 ${f}`);
    if (!['一整套'].includes(s.level)) errors.push(`${tag} 的主表环节 level 只能是「一整套」`);
    if (!['已上线', '计划'].includes(s.status)) errors.push(`${tag} status 只能是 已上线/计划`);
    for (const k of Object.keys(s.args ?? {}))
      if (!p.flags.includes(k)) errors.push(`${tag} 的参数 --${k} 不是 ${s.program} 认识的`);
    if (s.program === 'select') {
      const presets = Array.isArray(s.presets) ? s.presets : [];
      if (presets.length < 10) errors.push(`${tag} 的预设太少（选品环节应挂全部打法预设）`);
      for (const pr of presets) {
        const real = SELECT_PRESETS[pr.key];
        if (!real) errors.push(`${tag} 的预设不存在：${pr.key}`);
        else if (real.num !== pr.oldNum) errors.push(`${tag} 预设 ${pr.key} 的老编号对不上（预设是 No.${real.num}）`);
      }
    }
  }
  return nums;
}
function validateCatalogSurfaces(surfaces, errors) {
  for (const w of surfaces) {
    const tag = `数据面 ${w.num}（${w.key ?? '?'}）`;
    const p = PROGRAMS[w.program];
    if (!p) {
      errors.push(`${tag} 没有指向已知程序：${w.program}`);
      continue;
    }
    if (!String(w.how ?? '').trim()) errors.push(`${tag} 没写靠什么实现`);
    for (const k of Object.keys(w.args ?? {}))
      if (!p.flags.includes(k)) errors.push(`${tag} 的参数 --${k} 不是 ${w.program} 认识的`);
    if (w.program === 'market') {
      const view = MARKET_VIEWS[w.view];
      if (!view) errors.push(`${tag} 市场视角不存在：${w.view}`);
      else
        for (const k of view.needs) if (w.args?.[k] === undefined) errors.push(`${tag} 视角 ${w.view} 需要参数 --${k}`);
    }
  }
}
function validateCatalogAliases(aliases, stageNums, surfaceKeys, errors) {
  for (const [oldNum, target] of Object.entries(aliases)) {
    if (!/^\d+$/.test(String(oldNum))) errors.push(`别名 ${oldNum} 不是数字`);
    if (target?.type === 'preset') {
      if (!SELECT_PRESETS[target.preset]) errors.push(`别名 ${oldNum} 指向不存在的预设 ${target.preset}`);
      if (!stageNums.has(target.stage)) errors.push(`别名 ${oldNum} 指向不存在的环节 ${target.stage}`);
    } else if (target?.type === 'surface') {
      if (!surfaceKeys.has(target.key)) errors.push(`别名 ${oldNum} 指向不存在的数据面 ${target.key}`);
    } else errors.push(`别名 ${oldNum} 类型不认识`);
  }
}
/**
 * 校验整份目录：环节连续、写全、预设真实、数据面参数真实、别名有指向、环节链合法。
 * @returns {{ok:boolean, errors:string[]}}
 */
export function validateCatalog(doc) {
  const errors = [];
  const stages = Array.isArray(doc?.stages) ? doc.stages : [];
  const surfaces = Array.isArray(doc?.dataSurfaces) ? doc.dataSurfaces : [];
  const aliases = doc?.aliases && typeof doc.aliases === 'object' ? doc.aliases : {};
  const nums = validateCatalogStages(stages, errors);
  const want = Math.max(13, stages.length);
  for (let n = 1; n <= want; n += 1) if (!nums.has(n)) errors.push(`环节缺 ${n} 号`);
  validateCatalogSurfaces(surfaces, errors);
  const stageNums = new Set(stages.map((s) => s.num));
  const surfaceKeys = new Set(surfaces.map((w) => w.key));
  validateCatalogAliases(aliases, stageNums, surfaceKeys, errors);
  errors.push(...validateChains(doc).errors);
  return {ok: errors.length === 0, errors};
}
/** 找环节：按 key 或新编号 */
export function findStage(doc, keyOrNum) {
  const s = String(keyOrNum ?? '');
  if (!s) return null;
  return (
    (doc?.stages ?? []).find((x) => x.key === s) ??
    (doc?.stages ?? []).find((x) => String(x.num) === s) ??
    (doc?.stages ?? []).find((x) => x.name === s) ??
    null
  );
}
/** 找数据面：按 key；也允许直接按市场视角名（如 keyword / category / trend）指代该视角的第一条 */
export function findSurface(doc, key) {
  const s = String(key ?? '');
  const list = doc?.dataSurfaces ?? [];
  return list.find((x) => x.key === s) ?? list.find((x) => x.program === 'market' && x.view === s) ?? null;
}
/** 选品环节按平台用的默认打法——Amazon 走低门槛（品来源再看站点有没有隐赚），其他平台用各自的榜（TikTok 畅销榜 / Temu 热销榜 / Shopee 飙升榜 / Walmart Top100）。2026-12-03 定 */
export const PLATFORM_DEFAULT_PRESET = Object.freeze({
  amazon: 'selection-low-barrier',
  tiktok: 'selection-tiktok-trend',
  temu: 'temu-trend-selection',
  shopee: 'shopee-trend-selection',
  walmart: 'walmart-trend-selection',
});
/** 找别名（老编号）：只在"不撞环节号"时作为数字入口 */
export function findAlias(doc, keyOrNum) {
  const s = String(keyOrNum ?? '');
  return doc?.aliases?.[s] ?? null;
}
/**
 * 一条输入 → 要跑什么。
 * 解析顺序：环节 key/编号 → 数据面 key → 老编号别名。
 * @returns {{kind:'stage'|'surface'|'preset', entry:object, program:string, argv:string[], missing:string[], note?:string}}
 */
export function toArgv(doc, input, user = {}) {
  const pair = ([k, v]) => (v === true ? `--${k}` : `--${k}=${v}`);
  const stage = findStage(doc, input);
  if (stage) {
    if (stage.status === '计划')
      return {
        kind: 'stage',
        entry: stage,
        program: stage.program,
        argv: [],
        missing: [],
        note: `环节 ${stage.num}「${stage.name}」还没上线（计划中）：先把它做完再跑`,
      };
    if (stage.program === 'select') {
      const platformArg = String(user.platform ?? 'amazon').toLowerCase();
      const presetKey = user.preset
        ? String(user.preset)
        : (PLATFORM_DEFAULT_PRESET[platformArg] ?? 'selection-low-barrier');
      const preset = SELECT_PRESETS[presetKey];
      const missing = preset ? [] : [`--preset=${presetKey} 不存在`];
      const rest = Object.entries(user)
        .filter(([k]) => k !== 'preset')
        .map(pair);
      return {kind: 'stage', entry: stage, program: 'select', argv: [`--preset=${presetKey}`, ...rest], missing};
    }
    const merged = {...(stage.args ?? {}), ...user};
    return {
      kind: 'stage',
      entry: stage,
      program: stage.program,
      argv: Object.entries(merged).map(pair),
      missing: Object.keys(merged).filter((k) => isPlaceholder(merged[k])),
    };
  }
  const surface = findSurface(doc, input);
  if (surface) {
    const merged = {...(surface.args ?? {}), ...user};
    const argv =
      surface.program === 'market'
        ? [surface.view, ...Object.entries(merged).map(pair)]
        : Object.entries(merged).map(pair);
    return {
      kind: 'surface',
      entry: surface,
      program: surface.program,
      argv,
      missing: Object.keys(merged).filter((k) => isPlaceholder(merged[k])),
      note: `这是数据面（${SURFACE_LEVEL[surface.program] ?? surface.program}），不是环节：它只给数据，不给三档结论`,
    };
  }
  const alias = findAlias(doc, input);
  if (alias) {
    if (alias.type === 'preset') {
      const preset = SELECT_PRESETS[alias.preset];
      const stage1 = findStage(doc, String(alias.stage));
      return {
        kind: 'preset',
        entry: stage1,
        program: 'select',
        argv: [`--preset=${alias.preset}`, ...Object.entries(user).map(pair)],
        missing: [],
        note: `老编号 ${input} = 选品环节的预设「${preset?.name ?? alias.preset}」；新入口是 \`选品 --preset=${alias.preset}\``,
      };
    }
    const surfaceEntry = findSurface(doc, alias.key);
    const merged = {...(surfaceEntry?.args ?? {}), ...user};
    const argv =
      surfaceEntry?.program === 'market'
        ? [surfaceEntry.view, ...Object.entries(merged).map(pair)]
        : Object.entries(merged).map(pair);
    return {
      kind: 'surface',
      entry: surfaceEntry,
      program: surfaceEntry.program,
      argv,
      missing: Object.keys(merged).filter((k) => isPlaceholder(merged[k])),
      note: `老编号 ${input} 现在是数据面「${surfaceEntry?.name ?? alias.key}」`,
    };
  }
  return null;
}
/** 目录 → Markdown：主表只列环节；数据面与老编号放附录 */
export function renderCatalog(doc) {
  const stages = [...(doc?.stages ?? [])].sort((a, b) => a.num - b.num);
  const surfaces = [...(doc?.dataSurfaces ?? [])].sort((a, b) => a.num - b.num);
  const L = ['## 一、环节（一套判据：问题 → 判据线 → 三档 → 动作 → 退出 → 节奏）', ''];
  L.push('| 编号 | 环节 | 程序 | 输入 | 状态 | 怎么跑 / 判什么 |');
  L.push('| ---: | --- | --- | --- | --- | --- |');
  for (const s of stages) {
    const run =
      s.program === 'select'
        ? `select --preset=<${(s.presets ?? []).length} 个打法预设之一>`
        : `stage --stage=${s.key} ${Object.entries(s.args ?? {})
            .filter(([k, v]) => k !== 'stage' && v !== true)
            .map(([k, v]) => `--${k}=${v}`)
            .join(' ')}`.trim();
    L.push(`| ${s.num} | ${s.name} | ${s.program} | ${s.input} | ${s.status} | ${run}<br>${s.how ?? ''} |`);
  }
  L.push('', '## 二、数据面（取数通道：给数据，不给三档结论）', '');
  L.push('| 老编号 | 名称 | 程序 | 怎么跑 |');
  L.push('| ---: | --- | --- | --- |');
  for (const w of surfaces) {
    const run = `${w.program}${w.view ? ` ${w.view}` : ''}${
      Object.keys(w.args ?? {}).length
        ? ' ' +
          Object.entries(w.args)
            .map(([k, v]) => (v === true ? `--${k}` : `--${k}=${v}`))
            .join(' ')
        : ''
    }`;
    L.push(`| ${w.num} | ${w.name} | ${w.program} | ${run}<br>${w.how ?? ''} |`);
  }
  L.push('', '## 三、选品环节的 38 个打法预设', '');
  L.push('| 老编号 | 预设 | 名称 | 跑法 |');
  L.push('| ---: | --- | --- | --- |');
  const sel = stages.find((s) => s.key === 'selection');
  for (const pr of (sel?.presets ?? []).sort((a, b) => a.oldNum - b.oldNum)) {
    L.push(`| ${pr.oldNum} | ${pr.key} | ${pr.name} | \`run.mjs 选品 --preset=${pr.key}\` |`);
  }
  return L.join('\n');
}
