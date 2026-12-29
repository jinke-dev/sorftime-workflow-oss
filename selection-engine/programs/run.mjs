// run.mjs — 统一入口（2026-12-02 重构：主编号只给环节，预设与数据面不占编号）
//
// 用法（仓库根目录）：
//   node selection-engine/programs/run.mjs                         列出环节 + 数据面 + 38 个选品预设
//   node selection-engine/programs/run.mjs 2 --id=B0XXXXXXXX      跑 2 号环节（Listing 诊断）
//   node selection-engine/programs/run.mjs 1 --preset=selection-blue-ocean --markets=3   选品环节 + 指定打法
//   node selection-engine/programs/run.mjs keyword --keyword="storage box"   数据面（market keyword 视角）
//   node selection-engine/programs/run.mjs 80                      老编号仍可跑（指向选品预设，会提示新入口）
//   node selection-engine/programs/run.mjs select --preset 15      直接转发给程序
// 结构以仓库根 workflows.json 为准（stages / dataSurfaces / aliases），校验在 catalog.mjs。
// 参数分发在 dispatch.mjs（route-cli 也复用它，避免 run ↔ route 互相 import 成环）。

import {checkKnowledgeFreshness, renderFreshnessWarning} from '../knowledge/freshness.mjs';
import {backupIfShrunk} from '../audit/rawlog-guard.mjs';
import {runMainOrExit} from '../platforms/core/entry-runner.mjs';
import {dispatch} from './dispatch.mjs';

export const LABEL = 'run';

/** 开跑前查一遍原始留痕：被外部清过就先把剩下的备份，再大声说出来（不阻塞跑批） */
function warnIfRawLogShrunk() {
  try {
    const r = backupIfShrunk();
    if (r.ok) return;
    console.log(`⚠️ demo_raw.jsonl 被外部清过：当前 ${r.lines} 行 < 高水位 ${r.highWater} 行（少 ${r.missing} 行）。`);
    console.log(
      r.backedUp
        ? `   已把现存内容备份到 ${r.backedUp}；历史行请从 out/backup/snapshots/ 恢复。`
        : '   备份失败：out/backup 写不进去。',
    );
  } catch {
    // 自检不许成为故障点
  }
}

/** 启动时查一遍知识库；只警告，不阻塞（过期知识该让结论打折，不该让程序跑不起来） */
function warnIfKnowledgeStale() {
  try {
    for (const line of renderFreshnessWarning(checkKnowledgeFreshness())) console.log(line);
  } catch {
    // 自检本身不许成为故障点：查不了就静默跳过
  }
}

export async function main(argv = process.argv.slice(2)) {
  const [first, ...rest] = argv;
  if (
    first === undefined ||
    first === '--help' ||
    first === '-h' ||
    first === '--list' ||
    first === '--menu' ||
    first === 'menu'
  ) {
    return dispatch(argv);
  }
  warnIfKnowledgeStale();
  warnIfRawLogShrunk();
  // 实时汇率（2026-12-11 用户定调"必须联网"）：跑环节前先取一次，进程内共用一份。
  // 这里失败不拦路——要算账的程序（选品/深挖/蓝海）自己会停下要求给网络，市场类报告照常跑。
  try {
    const {ensureFx} = await import('../economics/fx-live.mjs');
    await ensureFx();
  } catch {
    /* 汇率取不到不许拦住流程 */
  }
  // 卖家入口：run.mjs ask "<原话>"（= route.mjs，默认只出计划不花积分）
  // 卖家入口别名（2026-12-02）：run.mjs ask "<原话>" 等同于 route.mjs "<原话>"
  if (first === 'ask' || first === 'route') {
    const {main: routeMain} = await import('./route.mjs');
    return routeMain(rest);
  }
  // 环节链（2026-12-14）：run.mjs chain <key> 按 runtime/graph.mjs 的图跑 workflows.json 声明的一串环节；
  // 各程序自己的 CLI 入口一个字没改，链只是把它们按声明的顺序串起来。
  if (first === 'chain') {
    const {main: chainMain} = await import('./chain.mjs');
    return chainMain(rest);
  }
  return dispatch(argv);
}

runMainOrExit(import.meta.url, main);
