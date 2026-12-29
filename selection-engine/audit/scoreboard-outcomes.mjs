// @ts-check
// audit/scoreboard-outcomes.mjs — 真实业务结果积累框架（纯函数 + 文件读写，0 积分）
//
// 为什么要有它：picks-watchlist 跟踪的是 Amazon 页面指标（月销/评论/售价），
// 真正的选品胜率还要记录卖家「拿样 → 下单 → 上架 → 盈利 / 持平 / 亏损 / 放弃」的真实结果。
// 样本少于 minClosed（默认 5 条）时绝不算虚假胜率，诚实写“样本不足”。
import fs from 'node:fs';
import path from 'node:path';
import {median, share, wilson} from './pick-scoreboard.mjs';

export const OUTCOME_STAGES = Object.freeze([
  'watching',
  'sampling',
  'ordered',
  'listed',
  'profitable',
  'breakeven',
  'loss',
  'abandoned',
]);

export const OUTCOME_STAGE_LABELS = Object.freeze({
  watching: '观察中',
  sampling: '拿样核价',
  ordered: '已下单备货',
  listed: '已上架测试',
  profitable: '已盈利',
  breakeven: '基本持平',
  loss: '已亏损',
  abandoned: '已放弃/止损',
});

export const CLOSED_STAGES = Object.freeze(new Set(['profitable', 'breakeven', 'loss', 'abandoned']));
export const DEFAULT_MIN_CLOSED = 5;

const ACTUAL_FIELDS = [
  'realLandedUsd',
  'realPriceUsd',
  'actualAcosPct',
  'monthlyUnits',
  'monthlyNetProfitUsd',
  'investmentUsd',
];

const numOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function defaultOutcomesPath(root) {
  return path.join(root, 'out', 'audit', 'picks-outcomes.json');
}

export function readOutcomes(file) {
  try {
    if (!file || !fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) return parsed;
    return Array.isArray(parsed?.records) ? parsed.records : [];
  } catch {
    return [];
  }
}

export function writeOutcomes(file, records, {at = new Date()} = {}) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const payload = {
    version: 1,
    updatedAt: at.toISOString(),
    records: Array.isArray(records) ? records : [],
  };
  fs.writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return file;
}

/**
 * 新增或更新一条真实跟踪结果。
 * 数值字段留空或非法一律存 null，绝不补 0。
 */
export function upsertOutcome(records, patch = {}, {at = new Date()} = {}) {
  const asin = String(patch.asin ?? '')
    .trim()
    .toUpperCase();
  if (!asin) throw new Error('缺少商品编号（asin）');
  const stage = String(patch.stage ?? 'watching').trim();
  if (!OUTCOME_STAGES.includes(stage)) {
    throw new Error(`非法阶段 stage=${stage}（可选：${OUTCOME_STAGES.join(' / ')}）`);
  }
  const iso = at.toISOString();
  const list = Array.isArray(records) ? records.map((r) => ({...r})) : [];
  const idx = list.findIndex((r) => String(r?.asin ?? '').toUpperCase() === asin);
  const prev = idx >= 0 ? list[idx] : null;
  const nextActual = {...(prev?.actual ?? {})};
  for (const k of ACTUAL_FIELDS) {
    if (k in (patch.actual ?? {})) nextActual[k] = numOrNull(patch.actual[k]);
    else if (k in patch) nextActual[k] = numOrNull(patch[k]);
    else if (!(k in nextActual)) nextActual[k] = null;
  }
  const nextPredicted = {
    grade: patch.grade ?? patch.predicted?.grade ?? prev?.predicted?.grade ?? null,
    priceUsd: numOrNull(patch.predicted?.priceUsd ?? prev?.predicted?.priceUsd),
    marginPct: numOrNull(patch.predicted?.marginPct ?? prev?.predicted?.marginPct),
    netAfterAdUsd: numOrNull(patch.predicted?.netAfterAdUsd ?? prev?.predicted?.netAfterAdUsd),
    monthlyUnits: numOrNull(patch.predicted?.monthlyUnits ?? prev?.predicted?.monthlyUnits),
  };
  const note = String(patch.note ?? '').trim();
  const history = Array.isArray(prev?.history) ? [...prev.history] : [];
  history.push({at: iso, stage, ...(note ? {note} : {})});
  const entry = {
    asin,
    title: String(patch.title ?? prev?.title ?? '').trim(),
    platform: String(patch.platform ?? prev?.platform ?? 'amazon').toLowerCase(),
    site: String(patch.site ?? prev?.site ?? 'US').toUpperCase(),
    stage,
    note,
    predicted: nextPredicted,
    actual: nextActual,
    createdAt: prev?.createdAt ?? iso,
    updatedAt: iso,
    history,
  };
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  return {records: list, entry};
}

/** 汇总观察名单 + 快照 + 真实跟踪结果。未满 minClosed 时不计算胜率。 */
export function summarizeOutcomes(
  watchlist = [],
  snapshots = [],
  outcomes = [],
  {minClosed = DEFAULT_MIN_CLOSED} = {},
) {
  const recs = Array.isArray(outcomes) ? outcomes : [];
  const stageCounts = Object.fromEntries(OUTCOME_STAGES.map((s) => [s, 0]));
  for (const r of recs) {
    if (r?.stage && r.stage in stageCounts) stageCounts[r.stage] += 1;
  }
  const closed = recs.filter((r) => CLOSED_STAGES.has(r?.stage));
  const wins = closed.filter((r) => r.stage === 'profitable');
  const closedCount = closed.length;
  const calibrationReady = closedCount >= minClosed;

  const byGrade = {};
  for (const key of ['A', 'B', 'C', '未分级']) {
    const gAll = recs.filter((r) => {
      const g = r?.predicted?.grade ? String(r.predicted.grade).toUpperCase() : null;
      return key === '未分级' ? !['A', 'B', 'C'].includes(g ?? '') : g === key;
    });
    const gClosed = gAll.filter((r) => CLOSED_STAGES.has(r?.stage));
    const gWins = gClosed.filter((r) => r.stage === 'profitable');
    byGrade[key] = {
      tracked: gAll.length,
      closed: gClosed.length,
      profitable: gWins.length,
      winRatePct: gClosed.length >= minClosed ? share(gWins.length, gClosed.length) : null,
      winInterval: gClosed.length >= minClosed ? wilson(gWins.length, gClosed.length) : [null, null],
    };
  }

  const profitDeltas = recs
    .map((r) => {
      const pred = numOrNull(r?.predicted?.netAfterAdUsd);
      const units = numOrNull(r?.actual?.monthlyUnits);
      const act = numOrNull(r?.actual?.monthlyNetProfitUsd);
      if (pred === null || act === null || units === null || units <= 0) return null;
      return Math.round((act / units - pred) * 100) / 100;
    })
    .filter((v) => v !== null);

  const summaryLine = calibrationReady
    ? `已积累 ${closedCount} 条闭环结果：盈利 ${wins.length} 条（胜率 ${share(wins.length, closedCount)}%，95% 区间 ${wilson(wins.length, closedCount)[0]}–${wilson(wins.length, closedCount)[1]}%）。`
    : `样本不足：当前已记录 ${recs.length} 条、闭环 ${closedCount} 条；至少积累 ${minClosed} 条真实上架/止损结果后才计算胜率与偏差。`;

  return {
    watchlistTotal: Array.isArray(watchlist) ? watchlist.length : 0,
    snapshotCount: Array.isArray(snapshots) ? snapshots.length : 0,
    trackedCount: recs.length,
    closedCount,
    profitableCount: wins.length,
    minClosed,
    calibrationReady,
    winRatePct: calibrationReady ? share(wins.length, closedCount) : null,
    winInterval: calibrationReady ? wilson(wins.length, closedCount) : [null, null],
    stageCounts,
    byGrade,
    medianUnitProfitDeltaUsd: profitDeltas.length ? median(profitDeltas) : null,
    summaryLine,
    records: recs,
  };
}

/** 渲染 Markdown 段落，追加到 picks-scoreboard.md 末尾 */
export function renderOutcomeSection(summary) {
  const L = ['', '## 真实业务结果跟踪（卖货闭环沉淀）', '', summary.summaryLine, ''];
  L.push(
    '| 阶段 | 数量 |',
    '| --- | ---: |',
    ...OUTCOME_STAGES.map((s) => `| ${OUTCOME_STAGE_LABELS[s]} | ${summary.stageCounts[s] ?? 0} |`),
  );
  if (summary.trackedCount > 0) {
    L.push(
      '',
      '| 等级 | 跟踪 | 闭环 | 盈利 | 胜率（满样本才算） |',
      '| --- | ---: | ---: | ---: | --- |',
      ...['A', 'B', 'C', '未分级'].map((g) => {
        const b = summary.byGrade[g];
        const rate =
          b.winRatePct == null
            ? `待积累（需 ≥${summary.minClosed}）`
            : `${b.winRatePct}%（${b.winInterval[0]}–${b.winInterval[1]}%）`;
        return `| ${g} | ${b.tracked} | ${b.closed} | ${b.profitable} | ${rate} |`;
      }),
    );
    if (summary.medianUnitProfitDeltaUsd !== null) {
      L.push(
        '',
        `实测与预估单件净利偏差中位数：${summary.medianUnitProfitDeltaUsd > 0 ? '+' : ''}$${summary.medianUnitProfitDeltaUsd}（仅纳入预估与实测均非空的样本）。`,
      );
    }
  } else {
    L.push(
      '',
      '尚未录入真实拿样/下单/上架结果；可运行 `node selection-engine/audit/track-picks.mjs --outcome --asin=<ASIN> --stage=sampling --note="..."` 或在本地控制台「记分牌与胜率」页面登记。',
    );
  }
  return `${L.join('\n')}\n`;
}
