// credit-estimate.mjs — 目标候选数（--want / 卖家说"要 N 个"）→ 积分成本反推（2026-12-28 用户定调）
//
// 0 积分：只读本地 out/blueocean 下同站点、非 smoke 的实跑轮次（blueocean.json），不走任何接口。
// 口径（透明、可核对）：
//   · 样本 = 最近最多 10 轮、最近 30 天内的同站点轮次；出 0 个候选的轮次也照算花费（失败的钱真花了）；
//   · 每候选成本 = 样本总积分 ÷ 样本总出候选数（funnel.released 之和）；
//   · 要 N 个的预估 = N × 每候选成本；同时折算需要扫的榜上行数、方向词数、过门候选数、深查数；
//   · 样本里一个候选都没出（picks=0）或没有可用轮次 → 返回 null，不瞎编系数。
// 注意：这是按历史实际花费的线性折算，不是承诺——可能一轮出 0 个，也可能比预估值省（判不过会提前停）。
// 若卖家还自加"非抛货"等更严条件，留存率比程序口径低，预期积分要相应放大（历史约 7/19，不写死进代码）。

import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

export const ESTIMATE_ROUNDS = 10;
export const ESTIMATE_MAX_AGE_DAYS = 30;

const siteOf = (data, dirName) => {
  const s = data?.profile?.site ?? data?.inputs?.site;
  if (s) return String(s).toUpperCase();
  const m = String(dirName).match(/-(US|GB|DE)-/i);
  return m ? m[1].toUpperCase() : null;
};

/** 读本地同站点近期轮次的开销/产出样本（0 积分；只读本地文件） */
export function readEstimatorRounds({
  REPO,
  site = 'US',
  maxRounds = ESTIMATE_ROUNDS,
  maxAgeDays = ESTIMATE_MAX_AGE_DAYS,
  now = Date.now(),
} = {}) {
  if (!REPO) return [];
  const base = join(REPO, 'out', 'blueocean');
  if (!existsSync(base)) return [];
  const target = String(site || 'US').toUpperCase();
  const cutoff = now - maxAgeDays * 86400000;
  const rows = [];
  for (const entry of readdirSync(base, {withFileTypes: true})) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.includes('smoke')) continue;
    const file = join(base, entry.name, 'blueocean.json');
    if (!existsSync(file)) continue;
    let data;
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    if (siteOf(data, entry.name) !== target) continue;
    const at = Date.parse(data.generatedAt);
    if (!Number.isFinite(at) || at < cutoff || at > now + 86400000) continue;
    const f = data.funnel ?? {};
    const credits = Number(data.credits);
    if (!Number.isFinite(credits) || credits <= 0) continue;
    const numOrZero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    if (numOrZero(f.rows) <= 0) continue;
    rows.push({
      dir: entry.name,
      generatedAt: data.generatedAt,
      credits,
      rows: numOrZero(f.rows),
      gatePassed: numOrZero(f.gatePassed),
      deepChecked: numOrZero(f.deepChecked),
      picks: numOrZero(f.released),
      directions: Array.isArray(data.directions) ? data.directions.length : 0,
    });
  }
  rows.sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt));
  return rows.slice(0, Math.max(1, Number(maxRounds) || ESTIMATE_ROUNDS));
}

const r1 = (x) => Math.round(x);

/** 纯函数：按样本反推 want 个候选需要的积分与规模 */
export function estimateCreditsForWant(want, rounds = []) {
  const w = Math.floor(Number(want));
  if (!Number.isFinite(w) || w <= 0) return null;
  const list = (Array.isArray(rounds) ? rounds : []).filter((r) => r && Number(r.credits) >= 0 && Number(r.rows) >= 0);
  if (!list.length) return null;
  const sum = (k) => list.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const credits = sum('credits');
  const picks = sum('picks');
  const rows = sum('rows');
  const gatePassed = sum('gatePassed');
  const deepChecked = sum('deepChecked');
  const directions = sum('directions');
  if (!(picks > 0) || !(credits > 0)) {
    return {
      want: w,
      insufficient: true,
      basis: {rounds: list.length, withPicks: 0, credits, picks: 0, rows, directions, gatePassed, deepChecked},
      reason: `本地最近 ${list.length} 轮同站点实跑一个候选都没出，没法折算每个候选的积分`,
    };
  }
  const times = w / picks;
  const since = list[list.length - 1]?.generatedAt ?? null;
  const until = list[0]?.generatedAt ?? null;
  return {
    want: w,
    insufficient: false,
    basis: {
      rounds: list.length,
      withPicks: list.filter((x) => Number(x.picks) > 0).length,
      credits,
      picks,
      rows,
      directions,
      gatePassed,
      deepChecked,
      since,
      until,
    },
    creditsPerPick: r1(credits / picks),
    expectedCredits: r1(credits * times),
    expectedRows: r1(rows * times),
    expectedDirections: r1(directions * times),
    expectedGatePassed: r1(gatePassed * times),
    expectedDeepChecked: r1(deepChecked * times),
  };
}

/** 一次性调用：按 REPO/site/want 给出反推结果（无样本 / 0 产出时返回 null） */
export function estimateWantCredits({
  REPO,
  site = 'US',
  want,
  maxRounds = ESTIMATE_ROUNDS,
  maxAgeDays = ESTIMATE_MAX_AGE_DAYS,
  now = Date.now(),
} = {}) {
  const rounds = readEstimatorRounds({REPO, site, maxRounds, maxAgeDays, now});
  const est = estimateCreditsForWant(want, rounds);
  return est && !est.insufficient ? est : null;
}

/** 一句人话（日志 / 计划页共用） */
export function formatWantEstimate(est) {
  if (!est || est.insufficient) return null;
  const b = est.basis;
  return `要 ${est.want} 个合格候选：按本地最近 ${b.rounds} 轮同站点实跑（共花 ${r1(b.credits)} 积分、出 ${b.picks} 个候选，出 0 个的轮次也算进去）折算约需 ${est.expectedCredits} 积分（约 ${est.expectedRows} 行榜、${est.expectedDirections} 个方向词、${est.expectedGatePassed} 个过门候选、${est.expectedDeepChecked} 个深查）；这是历史线性折算不是承诺，实际可能更省或一轮出 0 个`;
}
