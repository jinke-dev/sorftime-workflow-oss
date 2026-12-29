// tests/phaseG-scoreboard-outcomes.test.mjs — 真实结果记分牌积累框架测试（离线，0 积分）
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import './_offline.mjs';

const {upsertOutcome, summarizeOutcomes, renderOutcomeSection, readOutcomes, writeOutcomes} =
  await import('../audit/scoreboard-outcomes.mjs');
const {main: trackMain} = await import('../audit/track-picks.mjs');

test('upsertOutcome 保留 null 不补 0，校验非法 stage，记录 history', () => {
  assert.throws(() => upsertOutcome([], {asin: 'B0TEST1234', stage: 'magic'}), /非法阶段/);
  const r1 = upsertOutcome(
    [],
    {asin: 'b0test1234', stage: 'sampling', title: 'Test Mat', grade: 'A', actual: {realLandedUsd: ''}, note: '问厂中'},
    {at: new Date('2026-12-30T00:00:00Z')},
  );
  assert.equal(r1.entry.asin, 'B0TEST1234');
  assert.equal(r1.entry.actual.realLandedUsd, null);
  assert.equal(r1.entry.history.length, 1);

  const r2 = upsertOutcome(r1.records, {
    asin: 'B0TEST1234',
    stage: 'profitable',
    actual: {monthlyUnits: 120, monthlyNetProfitUsd: 960},
    note: '首月盈利',
  });
  assert.equal(r2.records.length, 1);
  assert.equal(r2.entry.history.length, 2);
  assert.equal(r2.entry.actual.monthlyNetProfitUsd, 960);
  assert.equal(r2.entry.actual.realPriceUsd, null);
});

test('summarizeOutcomes 样本 <5 不算虚假胜率；满 5 条输出威尔逊区间与偏差', () => {
  let recs = [];
  for (let i = 0; i < 4; i += 1) {
    recs = upsertOutcome(recs, {asin: `B0SAMP000${i}`, stage: i < 2 ? 'profitable' : 'loss', grade: 'A'}).records;
  }
  const small = summarizeOutcomes([], [], recs);
  assert.equal(small.calibrationReady, false);
  assert.equal(small.winRatePct, null);
  assert.match(small.summaryLine, /样本不足/);
  assert.match(renderOutcomeSection(small), /待积累/);

  recs = upsertOutcome(recs, {
    asin: 'B0SAMP0004',
    stage: 'profitable',
    predicted: {grade: 'A', netAfterAdUsd: 6},
    actual: {monthlyUnits: 100, monthlyNetProfitUsd: 800},
  }).records;
  const ready = summarizeOutcomes([], [], recs);
  assert.equal(ready.calibrationReady, true);
  assert.equal(ready.winRatePct, 60);
  assert.equal(ready.medianUnitProfitDeltaUsd, 2);
  assert.match(renderOutcomeSection(ready), /60%/);
});

test('track-picks --outcome 与 --report 完整落盘闭环（0 积分）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sorftime-outcomes-'));
  try {
    const watchFile = join(dir, 'watch.json');
    const snapFile = join(dir, 'snaps.jsonl');
    const outcomesFile = join(dir, 'outcomes.json');
    const boardsDir = join(dir, 'boards');
    const res1 = await trackMain(['--outcome', '--asin=B0GCDJQZPV', '--stage=sampling', '--grade=A', '--note=已询价'], {
      watchFile,
      snapFile,
      outcomesFile,
      boardsDir,
      log: () => {},
    });
    assert.equal(res1.ok, true);
    assert.equal(readOutcomes(outcomesFile).length, 1);

    const res2 = await trackMain(['--report'], {
      watchFile,
      snapFile,
      outcomesFile,
      boardsDir,
      now: new Date('2026-12-30T00:00:00Z'),
      log: () => {},
    });
    assert.equal(res2.ok, true);
    const md = readFileSync(res2.report, 'utf8');
    assert.match(md, /真实业务结果跟踪/);
    assert.match(md, /样本不足/);
    writeOutcomes(outcomesFile, []);
    assert.deepEqual(readOutcomes(outcomesFile), []);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
