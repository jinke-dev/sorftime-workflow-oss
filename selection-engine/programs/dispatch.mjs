// @ts-check
// dispatch.mjs — 环节/数据面/选品预设/程序的分发（从 run.mjs 抽出，2026-12-28）
// 只做"参数 → 程序入口"的转发，不 import run.mjs 或 route.mjs：
// 这样 route-cli.mjs 执行计划时可以复用它，又不会和 run.mjs ↔ route.mjs 绕成环。

import {loadCatalog, PROGRAMS, SURFACE_LEVEL, toArgv, validateCatalog} from './catalog.mjs';
import {renderMenu} from './menu.mjs';
import {parseArgs} from './shared.mjs';

export const LABEL = 'run';

/** 列出目录：先环节（一整套），再数据面，最后选品预设 */
export function printCatalog(doc) {
  const stages = [...(doc?.stages ?? [])].sort((a, b) => a.num - b.num);
  console.log('环节（一整套：问题 → 判据线 → 三档 → 动作 → 退出 → 节奏）');
  for (const s of stages) {
    const presetInfo = s.program === 'select' ? `（--preset 选打法：${(s.presets ?? []).length} 个）` : '';
    console.log(
      `${String(s.num).padStart(2)}  ${s.key.padEnd(16)} ${s.program.padEnd(7)} ${s.status.padEnd(3)} ${s.name}${presetInfo}`,
    );
  }
  const surfaces = [...(doc?.dataSurfaces ?? [])].sort((a, b) => a.num - b.num);
  console.log(`\n数据面（取数通道，不占环节号，不给三档结论）共 ${surfaces.length} 条：`);
  for (const w of surfaces) {
    const tail = `${w.view ?? ''} ${Object.entries(w.args ?? {})
      .map(([k, v]) => (v === true ? `--${k}` : `--${k}=${v}`))
      .join(' ')}`.trim();
    console.log(`      ${w.key.padEnd(38)} ${w.program.padEnd(7)} ${SURFACE_LEVEL[w.program] ?? ''} ${tail}`);
  }
  const sel = stages.find((s) => s.key === 'selection');
  const presets = [...(sel?.presets ?? [])].sort((a, b) => a.oldNum - b.oldNum);
  console.log(`\n选品环节的 ${presets.length} 个打法预设（用 --preset=<key> 选；老编号仍可当别名跑）：`);
  for (const pr of presets)
    console.log(`      ${pr.key.padEnd(32)} 老编号 ${String(pr.oldNum).padStart(2)}  ${pr.name}`);
  console.log(
    `\n程序：${Object.entries(PROGRAMS)
      .map(([k, p]) => `${k} = ${p.about}`)
      .join('；')}`,
  );
  console.log('卖家入口：run.mjs ask "<卖家原话>"（等同 route.mjs，默认只出计划不花积分）');
}

/** 分发一条已确认不是在 route/chain 模式的命令；返回被调程序的结果 */
export async function dispatch(argv = []) {
  const [first, ...rest] = argv;
  const doc = loadCatalog();
  const check = validateCatalog(doc);
  if (!check.ok) throw new Error(`workflows.json 目录不合格：\n${check.errors.join('\n')}`);
  if (first === undefined || first === '--list' || first === '--help' || first === '-h') {
    printCatalog(doc);
    return null;
  }
  // 能力菜单（2026-12-02）：给大模型看的最短清单，从 workflows.json 现生成，不手写
  if (first === '--menu' || first === 'menu') {
    console.log(renderMenu(doc));
    return null;
  }
  // 直接转发给某个程序（select/dive/market/brief/stage 可以当第一个参数）
  if (PROGRAMS[first]) {
    const mod = await import(PROGRAMS[first].entry);
    return mod.main(rest);
  }
  const plan = toArgv(doc, first, parseArgs(rest));
  if (!plan) {
    throw new Error(
      `没有这个环节或数据面：${first}。用 --list 看目录；老编号可以跑，但新入口是「环节号/环节 key」或「数据面 key」。`,
    );
  }
  if (plan.note) console.log(`[${LABEL}] ${plan.note}`);
  if (plan.entry?.status === '计划') throw new Error(plan.note ?? `环节 ${first} 还没上线`);
  if (plan.missing.length) {
    const e = plan.entry ?? {};
    throw new Error(
      `${first}「${e.name ?? ''}」需要你给参数：${plan.missing.map((k) => `--${k}=…`).join(' ')}（占位符不能直接跑）`,
    );
  }
  const title =
    plan.kind === 'stage'
      ? `环节 ${plan.entry.num}「${plan.entry.name}」`
      : plan.kind === 'preset'
        ? `选品预设「${plan.entry?.presets?.find((p) => p.key === plan.argv[0]?.replace('--preset=', ''))?.name ?? ''}」`
        : `数据面「${plan.entry?.name ?? first}」`;
  console.log(`[${LABEL}] ${title} → ${plan.program} ${plan.argv.join(' ')}`);
  const mod = await import(PROGRAMS[plan.program].entry);
  return mod.main(plan.argv);
}
