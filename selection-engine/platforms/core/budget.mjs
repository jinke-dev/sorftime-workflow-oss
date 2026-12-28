// @ts-check
// budget.mjs — 额度守卫（对外入口）
// 记账/护栏/台账在 budget-core.mjs；这里只保留需要传输层 callTool 的 guardedCall，
// 并把 budget-core 的导出全部转出去，现有调用方仍然 import budget.mjs。
// 依赖方向：budget-core ← cli ← fallback ← mcp ← budget，单向下行，不再互相绕环。

import {callTool} from './mcp.mjs';
import {recordEvent} from '../../runtime/trace.mjs';
import {state, checkGuards, log, creditMeasuredForTool, TRANSIENT, NETWORK_RETRIES, sleep} from './budget-core.mjs';

export * from './budget-core.mjs';

/**
 * 记账后的调用。
 * dryRun=true 时不真的发请求，返回 {__dryRun:true}，用于编排联调不烧额度。
 * 网络抖动自动重试（2026-11-27 冒烟时实测 ECONNRESET 一次就整轮崩，报告全丢）。
 */
export async function guardedCall(tool, args = {}, opts = {}) {
  if (state.dryRun) {
    // 演练不发请求、不花额度，所以只记 planned，不动 calls
    state.planned += 1;
    log({tool, args, dryRun: true});
    recordEvent('tool_completed', {tool, args, dryRun: true, ok: true});
    return {__dryRun: true, tool, args};
  }
  const cost = checkGuards(tool);
  // common_usage_query 是 0 积分的免费对账查询：不占 --max 调用名额（2026-12-26 校正；以前一轮能吃掉上百个名额）。
  if (tool !== 'common_usage_query') state.calls += 1;
  state.creditUsed += cost;
  state.creditUsedMeasured += creditMeasuredForTool(tool, {platform: state.platform});
  recordEvent('tool_requested', {tool, args, seq: state.calls});
  const t0 = Date.now();
  let attempt = 0;
  for (;;) {
    try {
      const res = await callTool(tool, args, opts);
      state.consecutiveFailures = 0;
      state.lastErrorSig = null;
      const ms = Date.now() - t0;
      log({tool, args, ms, ok: true, ...(attempt ? {retries: attempt} : {})});
      recordEvent('tool_completed', {tool, ok: true, ms, ...(attempt ? {retries: attempt} : {})});
      return res;
    } catch (err) {
      const message = String(err?.message ?? err);
      if (attempt < NETWORK_RETRIES && TRANSIENT.test(message)) {
        attempt += 1;
        log({tool, args, ms: Date.now() - t0, ok: false, retry: attempt, error: message});
        await sleep(1500 * attempt);
        continue;
      }
      state.failed += 1;
      state.consecutiveFailures += 1;
      state.lastErrorSig = `${tool}:${message.slice(0, 80)}`;
      const ms = Date.now() - t0;
      log({tool, args, ms, ok: false, ...(attempt ? {retries: attempt} : {}), error: message});
      recordEvent('tool_completed', {
        tool,
        ok: false,
        ms,
        error: message.slice(0, 160),
        consecutiveFailures: state.consecutiveFailures,
      });
      throw err;
    }
  }
}
