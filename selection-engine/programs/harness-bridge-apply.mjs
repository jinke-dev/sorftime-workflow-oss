// harness-bridge-apply.mjs — 看图桥接请求汇总与离线回填重算（0 积分，不改原轮文件）
import fs from 'node:fs';
import path from 'node:path';
import {applyBridgeVision} from './blueocean/vision-apply.mjs';
import {resumeCandidate} from './blueocean/recompute.mjs';
import {ELIMINATED_REASON, gradeCandidate} from './blueocean/grade.mjs';
import {addSoftGap} from './blueocean/grade-gaps.mjs';
import {canonicalStage, buildStageReviews} from './blueocean/stage-review.mjs';
import {workflowStatusOf} from './blueocean/patent-investigate.mjs';
// 注意：不静态 import auto-patent-deep*.mjs（那是另一批新文件）；运行期动态可选加载，便于单独抽取本批文件时不炸。
import {findBlueoceanContradictions} from './blueocean/contradictions.mjs';
import {blueoceanConsistencyIssues} from './blueocean/consistency.mjs';
import {writeHtmlReport} from './html-report.mjs';
import {listVisionPending, loadReviewPair} from './harness-bridge-vision-pending.mjs';
import {readJsonSafe} from './harness-bridge-core.mjs';
export {listVisionPending} from './harness-bridge-vision-pending.mjs';
import {renderBlueoceanMarkdown} from './blueocean/markdown.mjs';

function imageBlockingHits(c) {
  const pi = c?.patentImage;
  if (!pi) return [];
  if (Array.isArray(pi.allBlocking) && pi.allBlocking.length) return pi.allBlocking;
  if (Array.isArray(pi.blockingHits) && pi.blockingHits.length) return pi.blockingHits;
  return [];
}

/**
 * 把 out/vision-bridge/<ASIN>.result.json 离线回填到一轮已跑完的 blueocean 输出副本，0 Sorftime 积分。
 * 输出到新目录（默认 <runDir>/bridge-finalized）：blueocean.json、report.html、bridge-finalized.md、合并后的 review/confirmed。
 */
function resolveBridgeTargetDir(runDir, outDir) {
  if (
    !runDir ||
    !fs.existsSync(path.join(runDir, 'blueocean.json')) ||
    !fs.existsSync(path.join(runDir, 'candidates.jsonl'))
  ) {
    throw new Error(`目录不像一轮已完成的 blueocean 输出（缺 blueocean.json 或 candidates.jsonl）：${runDir}`);
  }
  const targetDir = outDir || path.join(runDir, 'bridge-finalized');
  if (path.resolve(targetDir) === path.resolve(runDir)) {
    throw new Error(`离线收口不直接覆盖原始轮目录（保护原始证据）：请换输出目录，默认 <runDir>/bridge-finalized`);
  }
  return targetDir;
}

async function loadBridgeDeepMods() {
  try {
    const [m1, m2] = await Promise.all([
      import('./blueocean/auto-patent-deep.mjs'),
      import('./blueocean/auto-patent-deep-render.mjs'),
    ]);
    return {
      buildPatentDeepReview: m1.buildPatentDeepReview,
      freshAutoPatentDeepSummary: m2.freshAutoPatentDeepSummary,
    };
  } catch {
    return null;
  }
}

function applyBridgeToCandidate(orig, ctx) {
  const hits = imageBlockingHits(orig);
  if (!hits.length) {
    ctx.updatedByAsin.set(String(orig.asin), orig);
    return {review: ctx.review, confirmed: ctx.confirmed};
  }
  const asin = String(orig.asin);
  const p = structuredClone(orig);
  const beforeLetter = p.grade?.letter ?? null;
  const beforeStatus = p.patentStatus ?? null;
  const r = applyBridgeVision({
    asin,
    blocking: hits,
    review: ctx.review,
    confirmed: ctx.confirmed,
    stats: {},
    dir: ctx.visionDir,
    log: () => {},
  });
  const review = r.review;
  const confirmed = r.confirmed;
  if (!r.found || !Array.isArray(r.rows) || !r.rows.length) {
    ctx.unchangedPendingAsins.push(asin);
    ctx.updatedByAsin.set(asin, orig);
    return {review, confirmed};
  }

  // 与 run-patent-image.mjs 桥接回写完全一致：按 no 替换/追加 visionReview
  const newNos = new Set(r.rows.map((x) => String(x.no)));
  p.patentImage = {
    ...p.patentImage,
    visionReview: [
      ...(Array.isArray(p.patentImage.visionReview) ? p.patentImage.visionReview : []).filter(
        (x) => !newNos.has(String(x.no)),
      ),
      ...r.rows,
    ],
  };
  const levels = hits.map((h) => review[String(h.no)]).filter((x) => x === 'A' || x === 'B' || x === 'C');
  p.patentDesignLevels = levels.length ? levels : null;
  const rc = resumeCandidate({candidate: p, review, confirmed});
  const allConfirmedC = rc.allC === true;
  p.evidenceStatus = rc.evidenceStatus;
  p.aiReviewStatus = rc.aiReviewStatus;
  p.patentImage.independentReview = allConfirmedC;
  // 先清外观关旧软缺口（无论是否全 C），避免旧 PATENT_IMAGE_PARTIAL 在新证据排除后残留扣分。
  p.gradingGaps = (Array.isArray(p.gradingGaps) ? p.gradingGaps : []).filter(
    (g) => canonicalStage(g?.stage) !== 'image' && !['PATENT_IMAGE_PARTIAL', 'PATENT_IMAGE_RISK'].includes(g?.code),
  );
  if (allConfirmedC) {
    p.patentStatus = Number(p.patentWeakHits) > 0 ? 'cleared_with_notes' : 'cleared';
  } else {
    p.patentStatus = 'graded';
    addSoftGap(p, {
      status: 'manual',
      stage: 'patent',
      reason: levels.length
        ? `图搜在权 ${hits.length} 件外观，已有分级 ${levels.join('/')}（存疑/错配未全排除）；按外观风险结论继续，不直接淘汰`
        : `图搜在权 ${hits.length} 件外观尚未完成有效看图复核（不是已确认 0 在权），按缺口继续`,
      reasonCodes: [levels.length ? 'PATENT_IMAGE_RISK' : 'PATENT_IMAGE_PARTIAL'],
    });
  }
  p.workflowStatus = workflowStatusOf({
    commercial: p.commercialStatus ?? 'unknown',
    evidence: p.evidenceStatus ?? 'partial',
    ai: p.aiReviewStatus ?? 'uncertain',
  });
  if (orig.grade && typeof orig.grade === 'object') {
    p.grade = gradeCandidate(p);
    if (p.qualification && typeof p.qualification === 'object')
      p.qualification = {...p.qualification, grade: p.grade.letter};
    if (p.queueReason !== undefined) p.queueReason = p.grade.label;
  }
  if (p.patentDeepReview && ctx.deepMods)
    p.patentDeepReview = ctx.deepMods.buildPatentDeepReview(p, {autoEnabled: true, run: null});
  p.stageReviews = buildStageReviews(p);
  ctx.updatedByAsin.set(asin, p);

  ctx.changes.push({
    asin,
    title: String(p.title ?? '').slice(0, 60),
    beforeLetter,
    afterLetter: p.grade?.letter ?? null,
    afterLabel: p.grade?.label ?? null,
    beforePatentStatus: beforeStatus,
    afterPatentStatus: p.patentStatus,
    reviewedCount: levels.length,
    blockingCount: hits.length,
    conclusionCode: p.patentDeepReview?.conclusion?.code ?? null,
    conclusionLabel: p.patentDeepReview?.conclusion?.label ?? null,
  });
  return {review, confirmed};
}

function buildUpdatedQueue(bo, picks, eliminatedByAsin = new Map()) {
  const pickLabelByAsin = new Map(picks.filter((p) => p?.grade?.label).map((p) => [String(p.asin), p.grade.label]));
  const decFields = {};
  if (bo.queue?.counts) {
    const qc = bo.queue.counts;
    const delta = {passed: 0, manual: 0, paused: 0, unchecked: 0};
    for (const t of eliminatedByAsin.values()) {
      if (t.prevStatus in delta) delta[t.prevStatus] += 1;
    }
    const newRejected = delta.passed + delta.manual + delta.paused + delta.unchecked;
    if (qc.qualified != null) decFields.qualified = picks.length;
    if (qc.rejected != null) decFields.rejected = Number(qc.rejected) + newRejected;
    if (qc.manual != null) decFields.manual = Math.max(0, Number(qc.manual) - delta.manual);
    if (qc.paused != null) decFields.paused = Math.max(0, Number(qc.paused) - delta.paused);
    if (qc.unchecked != null) decFields.unchecked = Math.max(0, Number(qc.unchecked) - delta.unchecked);
    if (qc.decisions) {
      const d = qc.decisions;
      decFields.decisions = {
        ...d,
        ...(d.passed != null ? {passed: Math.max(0, Number(d.passed) - delta.passed)} : {}),
        ...(d.pending != null ? {pending: Math.max(0, Number(d.pending) - delta.manual - delta.paused)} : {}),
        ...(d.undecided != null ? {undecided: Math.max(0, Number(d.undecided) - delta.unchecked)} : {}),
        ...(d.rejected != null ? {rejected: Number(d.rejected) + newRejected} : {}),
      };
    }
  }
  return bo.queue
    ? {
        ...bo.queue,
        counts: bo.queue.counts ? {...bo.queue.counts, ...decFields} : bo.queue.counts,
        batches: (Array.isArray(bo.queue.batches) ? bo.queue.batches : []).map((b) => ({
          ...b,
          outcomes: (Array.isArray(b?.outcomes) ? b.outcomes : []).map((o) => {
            const asin = String(o?.asin);
            if (eliminatedByAsin.has(asin)) {
              return {
                ...o,
                status: 'rejected',
                stage: 'grade',
                reason: eliminatedByAsin.get(asin).label,
              };
            }
            return o?.status === 'passed' && pickLabelByAsin.has(asin) ? {...o, reason: pickLabelByAsin.get(asin)} : o;
          }),
        })),
      }
    : bo.queue;
}

function buildUpdatedBo({
  bo,
  picks,
  candidates,
  updatedQueue,
  runDir,
  visionDir,
  reviewSrc,
  confirmedSrc,
  changes,
  visionPending,
  eliminatedCount = 0,
  stillEliminatedCount = 0,
  reviewClearedCount = 0,
}) {
  const inheritedInPicks = picks.filter((p) => p?.inheritedFrom).length;
  const completionUpdate =
    bo.completion && typeof bo.completion === 'object' && eliminatedCount > 0
      ? {
          completion: {
            ...bo.completion,
            inheritedInPicks,
            newInPicks: Math.max(0, picks.length - inheritedInPicks),
            qualifiedTotal: picks.length,
          },
        }
      : {};
  const ftoUpdate =
    bo.ftoTriage && typeof bo.ftoTriage === 'object' && Array.isArray(bo.ftoTriage.items) && eliminatedCount > 0
      ? {
          ftoTriage: {
            ...bo.ftoTriage,
            generated: bo.ftoTriage.items.filter((x) => picks.some((p) => String(p.asin) === String(x.asin))).length,
            items: bo.ftoTriage.items.filter((x) => picks.some((p) => String(p.asin) === String(x.asin))),
          },
        }
      : {};
  const noteBits = [];
  if (eliminatedCount > 0)
    noteBits.push(`${eliminatedCount} 个品重算为淘汰品已转 rejected（若原在 picks 则已移出最终候选，计数同步）`);
  if (stillEliminatedCount > 0) noteBits.push(`另有 ${stillEliminatedCount} 个已淘汰候选复核后维持淘汰`);
  if (reviewClearedCount > 0)
    noteBits.push(
      `${reviewClearedCount} 个原淘汰品复看后不再达淘汰条件，保留 rejected 不自动恢复候选（需重跑/人工复核）`,
    );
  const note =
    noteBits.length > 0
      ? `离线合并视觉桥接 .result.json 重算；${noteBits.join('；')}；其余 picks 沿用原轮，不改原轮文件。`
      : '离线合并视觉桥接 .result.json 重算；picks 名单与漏斗计数沿用原轮（未入选候选的新状态见 bridge-finalized.md），不改原轮文件。';
  return {
    ...bo,
    picks,
    candidates,
    ...(bo.funnel && typeof bo.funnel === 'object' && eliminatedCount > 0
      ? {funnel: {...bo.funnel, released: picks.length}}
      : {}),
    ...completionUpdate,
    ...ftoUpdate,
    ...(updatedQueue !== undefined ? {queue: updatedQueue} : {}),
    bridgeFinalized: {
      generatedAt: new Date().toISOString(),
      sourceRunDir: runDir,
      visionDir,
      reviewBase: reviewSrc,
      confirmedBase: confirmedSrc,
      sorftimeCreditsSpent: 0,
      sorftimeCalls: 0,
      changedAsins: changes
        .filter((c) => c.beforeLetter !== c.afterLetter || c.beforePatentStatus !== c.afterPatentStatus)
        .map((c) => c.asin),
      appliedAsins: changes.map((c) => c.asin),
      remainingVisionPendingAsins: visionPending.map((x) => x.asin),
      note,
    },
  };
}

function writeBridgeArtifacts({targetDir, updatedBo, picks, review, confirmed}) {
  const jsonPath = path.join(targetDir, 'blueocean.json');
  fs.writeFileSync(jsonPath, `${JSON.stringify(updatedBo, null, 1)}\n`, 'utf8');
  const mdOfficialPath = path.join(targetDir, 'blueocean.md');
  try {
    fs.writeFileSync(mdOfficialPath, `${renderBlueoceanMarkdown(updatedBo).replace(/\s*$/, '')}\n`, 'utf8');
  } catch {
    // 极老结构轮次官方渲染器缺字段时，写一份满足一致性口径的精简 blueocean.md（如实标离线回填，不编漏斗/积分）
    const simple = [
      '# 看图复核离线回填后的蓝海结果',
      '',
      `合格候选 ${picks.length} 个（离线回填，不重新计数漏斗）。`,
      '',
      ...picks.map((p) => `- ${p.asin}：${p.grade?.label ?? '未重算等级'}`),
      '',
      '> 由 harness-bridge --apply-vision 离线重算生成，未调接口、不花积分。',
      '',
    ].join('\n');
    fs.writeFileSync(mdOfficialPath, simple, 'utf8');
  }
  fs.writeFileSync(path.join(targetDir, 'patent-review.merged.json'), `${JSON.stringify(review, null, 1)}\n`, 'utf8');
  fs.writeFileSync(
    path.join(targetDir, 'patent-review-confirmed.merged.json'),
    `${JSON.stringify([...confirmed].sort(), null, 1)}\n`,
    'utf8',
  );

  let htmlPath = null;
  let htmlError = null;
  try {
    htmlPath = writeHtmlReport(targetDir, {out: path.join(targetDir, 'report.html')}).path;
  } catch (e) {
    htmlError = String(e?.message ?? e).slice(0, 160);
  }
  return {jsonPath, htmlPath, htmlError};
}

function renderBridgeMarkdown({
  runDir,
  targetDir,
  changes,
  visionPending,
  contradictions,
  consistencyIssues,
  htmlError,
  eliminatedCount = 0,
  stillEliminatedCount = 0,
  reviewClearedCount = 0,
}) {
  const L = ['# 看图复核离线回填结果（0 积分）', ''];
  L.push(`原料目录：\`${runDir}\`（原目录文件未改动）`);
  L.push(
    `合并了 ${changes.length} 个 ASIN 的 \`.result.json\`；仍未完成看图复核的 ASIN：${visionPending.length ? visionPending.map((x) => x.asin).join('、') : '无'}。`,
    '',
  );
  const bridgeBits = [];
  if (eliminatedCount > 0)
    bridgeBits.push(`${eliminatedCount} 个品重算为淘汰品已转 rejected（若原在 picks 则已移出最终候选）`);
  if (stillEliminatedCount > 0) bridgeBits.push(`另有 ${stillEliminatedCount} 个已淘汰候选复核后维持淘汰`);
  if (reviewClearedCount > 0)
    bridgeBits.push(`${reviewClearedCount} 个原淘汰品复看后不再达淘汰条件，保留 rejected 不自动恢复候选`);
  L.push(
    bridgeBits.length > 0
      ? `> 本报告只做图片相似性复核后的证据重算，不是法律意见/不侵权保证；${bridgeBits.join('；')}，其余入选名单沿用原轮，其它候选的最新状态一并列在下表供参考。`
      : '> 本报告只做图片相似性复核后的证据重算，不是法律意见/不侵权保证；入选名单（picks）仍沿用原轮，其它候选的最新状态一并列在下表供参考。',
    '',
  );
  L.push('| ASIN | 原等级 → 现等级 | 原专利状态 → 现专利状态 | 有效看图件数 | 四选一（专利角度） | 品 |');
  L.push('| --- | --- | --- | --- | --- | --- |');
  for (const c of changes) {
    L.push(
      `| ${c.asin} | ${c.beforeLetter ?? '—'} → **${c.afterLetter ?? c.afterLabel ?? '—'}** | ${c.beforePatentStatus ?? '—'} → ${c.afterPatentStatus ?? '—'} | ${c.reviewedCount}/${c.blockingCount} | ${c.conclusionLabel ?? '—'} | ${c.title} |`,
    );
  }
  if (visionPending.length) {
    L.push('', '## 还没看完图的候选（可让 AI 继续看图后重跑本命令）', '');
    for (const v of visionPending)
      L.push(`- ${v.asin}：还差 ${v.pendingNos.length} 件（${v.pendingNos.join('、')}），请求包 \`${v.requestFile}\``);
  }
  L.push(
    '',
    `一致性自检：${blueoceanConsistencyIssues(targetDir).length === 0 && contradictions.length === 0 ? '通过（0 矛盾）' : `见下（${consistencyIssues.length + contradictions.length} 条）`}`,
  );
  for (const s of [...consistencyIssues, ...contradictions]) L.push(`- ⚠ ${s}`);
  if (htmlError) L.push('', `⚠ report.html 生成失败：${htmlError}（blueocean.json 已正常写出）`);
  return L.join('\n');
}

export async function applyVisionBridgeToRun({
  runDir,
  visionDir = 'out/vision-bridge',
  outDir = null,
  globalReviewPath = 'out/patent-review.json',
  globalConfirmedPath = 'out/patent-review-confirmed.json',
  reviewPath = null,
  confirmedPath = null,
} = {}) {
  const targetDir = resolveBridgeTargetDir(runDir, outDir);
  fs.mkdirSync(targetDir, {recursive: true});
  const bo = readJsonSafe(path.join(runDir, 'blueocean.json')) ?? {};
  const origCands = fs
    .readFileSync(path.join(runDir, 'candidates.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

  const loadedPair = loadReviewPair(runDir, reviewPath, confirmedPath, globalReviewPath, globalConfirmedPath);
  let {review, confirmed} = loadedPair;
  const {reviewSrc, confirmedSrc} = loadedPair;
  const deepMods = await loadBridgeDeepMods();

  const changes = [];
  const unchangedPendingAsins = [];
  const updatedByAsin = new Map();
  // 原落盘里已经是 rejected 的淘汰品：复看后若不再达淘汰条件，保留 rejected 终态、不自动恢复候选。
  const origElimRejectedAsins = new Set(
    [...origCands, ...(Array.isArray(bo.candidates) ? bo.candidates : [])]
      .filter((c) => c?.queueStatus === 'rejected' && c?.grade?.eliminated === true)
      .map((c) => String(c.asin)),
  );
  for (const orig of origCands) {
    const res = applyBridgeToCandidate(orig, {
      visionDir,
      review,
      confirmed,
      changes,
      unchangedPendingAsins,
      updatedByAsin,
      deepMods,
    });
    review = res.review;
    confirmed = res.confirmed;
  }

  const updatedCands = origCands.map((c) => updatedByAsin.get(String(c.asin)) ?? c);
  const mappedPicks = (Array.isArray(bo.picks) ? bo.picks : []).map((c) => updatedByAsin.get(String(c.asin)) ?? c);
  const origCandidatesArr = Array.isArray(bo.candidates) ? bo.candidates : updatedCands;
  const boCandidateAsins = new Set(origCandidatesArr.map((c) => String(c.asin)));
  const mappedCandidates = [
    ...origCandidatesArr.map((c) => updatedByAsin.get(String(c.asin)) ?? c),
    ...updatedCands.filter((c) => !boCandidateAsins.has(String(c.asin))),
  ];
  // 2026-12-28：回填重算成淘汰品（≥3 项要留意或红牌）的品不再留在最终候选，转 rejected；
  // picks 与非 picks 候选都检查，避免非 picks 候选挂着 eliminated grade 却不是 rejected。
  const eliminatedByAsin = new Map();
  const noteEliminated = (c) => {
    if (c?.grade?.eliminated !== true) return;
    const asin = String(c.asin);
    const prevStatus = String(c.queueStatus ?? 'passed');
    const existing = eliminatedByAsin.get(asin);
    if (existing) {
      if (prevStatus !== 'rejected' && existing.prevStatus === 'passed') existing.prevStatus = prevStatus;
      return;
    }
    eliminatedByAsin.set(asin, {
      label: c.grade.label ?? '淘汰品',
      type: c.grade.eliminatedType === 'high_risk' ? 'high_risk' : 'flags',
      prevStatus,
    });
  };
  for (const c of mappedPicks) noteEliminated(c);
  for (const c of mappedCandidates) noteEliminated(c);
  const markEliminated = (c) => {
    const asin = String(c?.asin);
    if (!eliminatedByAsin.has(asin)) return c;
    const t = eliminatedByAsin.get(asin);
    const label = t.label;
    return {
      ...c,
      queueStatus: 'rejected',
      decisionStatus: 'rejected',
      queueStage: 'grade',
      queueReason: label,
      reasonCodes: [t.type === 'high_risk' ? ELIMINATED_REASON.HIGH_RISK : ELIMINATED_REASON.FLAGS],
      qualification: {qualified: false, reasons: [`淘汰品：${label}`], grade: null},
    };
  };
  const reviewClearedAsins = new Set();
  for (const c of mappedCandidates) {
    const asin = String(c?.asin);
    if (origElimRejectedAsins.has(asin) && !eliminatedByAsin.has(asin) && c?.grade?.eliminated !== true) {
      reviewClearedAsins.add(asin);
    }
  }
  const markReviewCleared = (c) => {
    const asin = String(c?.asin);
    if (!reviewClearedAsins.has(asin)) return c;
    return {
      ...c,
      queueStatus: 'rejected',
      decisionStatus: 'rejected',
      queueStage: 'grade',
      queueReason: '原淘汰品复看后不再达淘汰条件（不自动恢复候选；需按新证据重跑或人工复核）',
      reasonCodes: ['ELIMINATED_REVIEW_CLEARED'],
      grade: {
        ...(c.grade ?? {}),
        letter: null,
        eliminated: false,
        eliminatedType: null,
        label: '复看后不再达淘汰条件（原淘汰品，不自动恢复候选）',
      },
      qualification: {qualified: false, reasons: ['原淘汰品复看后不再达淘汰条件：不自动恢复候选'], grade: null},
      eliminatedReviewCleared: true,
    };
  };
  const picks = mappedPicks.filter((p) => !eliminatedByAsin.has(String(p.asin)));
  const candidates = mappedCandidates.map((c) => markReviewCleared(markEliminated(c)));
  for (const ch of changes) {
    if (reviewClearedAsins.has(String(ch.asin))) {
      ch.afterLetter = null;
      ch.afterLabel = '复看后不再达淘汰条件（原淘汰品，不自动恢复候选）';
    }
  }
  const movedCount = [...eliminatedByAsin.values()].filter((t) => t.prevStatus !== 'rejected').length;
  const stillEliminatedCount = eliminatedByAsin.size - movedCount;
  const reviewClearedCount = reviewClearedAsins.size;

  const visionPending = listVisionPending({visionDir, runDir});
  const updatedQueue = buildUpdatedQueue(bo, picks, eliminatedByAsin);
  const updatedBo = buildUpdatedBo({
    bo,
    picks,
    candidates,
    updatedQueue,
    runDir,
    visionDir,
    reviewSrc,
    confirmedSrc,
    changes,
    visionPending,
    eliminatedCount: movedCount,
    stillEliminatedCount,
    reviewClearedCount,
  });
  if (bo.autoPatentDeep && deepMods)
    updatedBo.autoPatentDeep = deepMods.freshAutoPatentDeepSummary(bo.autoPatentDeep, picks, candidates);

  const {jsonPath, htmlPath, htmlError} = writeBridgeArtifacts({targetDir, updatedBo, picks, review, confirmed});

  const contradictions = findBlueoceanContradictions({
    ...updatedBo,
    picks,
    candidates,
    queue: updatedBo.queue ?? {batches: []},
  });
  const consistencyIssues = blueoceanConsistencyIssues(targetDir);

  const md = renderBridgeMarkdown({
    runDir,
    targetDir,
    changes,
    visionPending,
    contradictions,
    consistencyIssues,
    htmlError,
    eliminatedCount: movedCount,
    stillEliminatedCount,
    reviewClearedCount,
  });
  const mdPath = path.join(targetDir, 'bridge-finalized.md');
  fs.writeFileSync(mdPath, `${md}\n`, 'utf8');

  return {
    outDir: targetDir,
    jsonPath,
    htmlPath,
    htmlError,
    mdPath,
    appliedCount: changes.length,
    changes,
    remainingVisionPending: visionPending.map((x) => ({
      asin: x.asin,
      requestFile: x.requestFile,
      pendingNos: x.pendingNos,
    })),
    contradictions,
    consistencyIssues,
  };
}
