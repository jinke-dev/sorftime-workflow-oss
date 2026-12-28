// tests/blueocean-credit-estimate.test.mjs — 目标候选数 → 积分反推（离线，0 积分，只读本地轮次样本）
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const {estimateCreditsForWant, readEstimatorRounds, estimateWantCredits, formatWantEstimate} =
  await import('../programs/blueocean/credit-estimate.mjs');
const {planFromAsk} = await import('../programs/plan.mjs');

const mkRoundDir = (root, name, payload) => {
  const dir = join(root, 'out', 'blueocean', name);
  mkdirSync(dir, {recursive: true});
  writeFileSync(join(dir, 'blueocean.json'), typeof payload === 'string' ? payload : JSON.stringify(payload));
};

test('estimateCreditsForWant：线性折算把出 0 个候选的轮次也算进成本；没样本/0 产出不瞎编', () => {
  const rounds = [
    {
      generatedAt: '2026-12-26T00:00:00Z',
      credits: 6000,
      rows: 1000,
      gatePassed: 150,
      deepChecked: 100,
      picks: 3,
      directions: 20,
    },
    {
      generatedAt: '2026-12-25T00:00:00Z',
      credits: 4000,
      rows: 800,
      gatePassed: 100,
      deepChecked: 80,
      picks: 1,
      directions: 15,
    },
    {
      generatedAt: '2026-12-24T00:00:00Z',
      credits: 5000,
      rows: 900,
      gatePassed: 120,
      deepChecked: 90,
      picks: 0,
      directions: 18,
    },
  ];
  const est = estimateCreditsForWant(10, rounds);
  assert.equal(est.insufficient, false);
  assert.equal(est.want, 10);
  assert.equal(est.basis.rounds, 3);
  assert.equal(est.basis.withPicks, 2);
  assert.deepEqual([est.basis.credits, est.basis.picks, est.basis.rows], [15000, 4, 2700]);
  assert.equal(est.creditsPerPick, 3750, '总积分 ÷ 总候选数（含 0 产出那轮的 5000 分）');
  assert.equal(est.expectedCredits, 37500);
  assert.equal(est.expectedRows, 6750);
  assert.equal(est.expectedDirections, 133);
  assert.equal(est.expectedGatePassed, 925);
  assert.equal(est.expectedDeepChecked, 675);
  // 同样的产出但少一轮 0 产出：成本明显不同（证明 0 产出轮真的计入成本）
  const cheaper = estimateCreditsForWant(10, rounds.slice(0, 2));
  assert.equal(cheaper.expectedCredits, 25000);

  // 一个候选都没出 → 标注证据不足，不给数
  const zero = estimateCreditsForWant(5, [{credits: 1000, rows: 100, picks: 0, directions: 10}]);
  assert.equal(zero.insufficient, true);
  assert.match(zero.reason, /一个候选都没出/);

  assert.equal(estimateCreditsForWant(10, []), null);
  assert.equal(estimateCreditsForWant(0, rounds), null);
  assert.equal(estimateCreditsForWant(-3, rounds), null);
  assert.equal(estimateCreditsForWant('abc', rounds), null);
});

test('readEstimatorRounds：只认同站点、近期、非 smoke、带有效 funnel/credits 的轮次，按时间倒序取前 N 轮', () => {
  const root = mkdtempSync(join(tmpdir(), 'bo-credit-est-'));
  try {
    const now = Date.parse('2026-12-28T10:00:00Z');
    const funnel = (rows, gp, deep, rel) => ({rows, gatePassed: gp, deepChecked: deep, released: rel});
    mkRoundDir(root, '2026-12-26-US-a', {
      generatedAt: '2026-12-26T02:00:00Z',
      profile: {site: 'US'},
      directions: ['a', 'b'],
      credits: 1000,
      funnel: funnel(100, 20, 10, 1),
    });
    mkRoundDir(root, '2026-12-25-US-b', {
      generatedAt: '2026-12-25T02:00:00Z',
      profile: {site: 'US'},
      directions: ['c'],
      credits: 2000,
      funnel: funnel(200, 30, 15, 2),
    });
    mkRoundDir(root, '2026-12-24-GB-c', {
      generatedAt: '2026-12-24T02:00:00Z',
      profile: {site: 'GB'},
      credits: 9999,
      funnel: funnel(999, 99, 99, 9),
    });
    mkRoundDir(root, '2026-12-23-US-smoke1', {
      generatedAt: '2026-12-23T02:00:00Z',
      profile: {site: 'US'},
      credits: 8888,
      funnel: funnel(888, 88, 88, 8),
    });
    mkRoundDir(root, '2026-10-01-US-old', {
      generatedAt: '2026-10-01T02:00:00Z',
      profile: {site: 'US'},
      credits: 7777,
      funnel: funnel(777, 77, 77, 7),
    });
    mkRoundDir(root, '2026-12-22-US-bad', '{not-json');
    mkRoundDir(root, '2026-12-21-US-nofunnel', {
      generatedAt: '2026-12-21T02:00:00Z',
      profile: {site: 'US'},
      credits: 500,
    });
    mkRoundDir(root, '2026-12-20-US-nocredits', {
      generatedAt: '2026-12-20T02:00:00Z',
      profile: {site: 'US'},
      funnel: funnel(50, 5, 2, 1),
    });

    const list = readEstimatorRounds({REPO: root, site: 'US', now});
    assert.deepEqual(
      list.map((r) => r.dir),
      ['2026-12-26-US-a', '2026-12-25-US-b'],
    );
    assert.deepEqual(
      {
        credits: list[0].credits,
        rows: list[0].rows,
        gatePassed: list[0].gatePassed,
        deepChecked: list[0].deepChecked,
        picks: list[0].picks,
        directions: list[0].directions,
      },
      {credits: 1000, rows: 100, gatePassed: 20, deepChecked: 10, picks: 1, directions: 2},
    );
    assert.equal(readEstimatorRounds({REPO: root, site: 'GB', now}).length, 1, '换站点只取该站点');
    assert.equal(readEstimatorRounds({REPO: root, site: 'US', now, maxRounds: 1}).length, 1, 'maxRounds 生效');
    assert.equal(readEstimatorRounds({REPO: join(root, 'nope'), site: 'US', now}).length, 0);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('estimateWantCredits / formatWantEstimate：按样本出数并给一句人话；没样本返回 null', () => {
  const root = mkdtempSync(join(tmpdir(), 'bo-credit-est2-'));
  try {
    const now = Date.parse('2026-12-28T10:00:00Z');
    mkRoundDir(root, '2026-12-26-US-a', {
      generatedAt: '2026-12-26T02:00:00Z',
      profile: {site: 'US'},
      directions: ['a', 'b', 'c'],
      credits: 3000,
      funnel: {rows: 300, gatePassed: 60, deepChecked: 30, released: 3},
    });
    const est = estimateWantCredits({REPO: root, site: 'US', want: 6, now});
    assert.equal(est.want, 6);
    assert.equal(est.expectedCredits, 6000);
    assert.equal(est.expectedRows, 600);
    assert.equal(est.expectedDirections, 6);
    const line = formatWantEstimate(est);
    assert.match(line, /要 6 个合格候选/);
    assert.match(line, /6000 积分/);
    assert.match(line, /不是承诺/);
    assert.equal(estimateWantCredits({REPO: join(root, 'nope'), site: 'US', want: 6, now}), null);
    assert.equal(formatWantEstimate(null), null);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('卖家入口：说了要 10 个 → 计划带出积分反推；没说数量 → 先问一句要几个', () => {
  const root = mkdtempSync(join(tmpdir(), 'bo-credit-est3-'));
  try {
    mkRoundDir(root, '2026-12-26-US-a', {
      generatedAt: new Date().toISOString(),
      profile: {site: 'US'},
      directions: ['a', 'b'],
      credits: 4000,
      funnel: {rows: 400, gatePassed: 80, deepChecked: 40, released: 4},
    });
    const p = planFromAsk({platform: 'amazon', stages: [1], params: {mode: '精铺'}, wants: {count: 10}}, {repo: root});
    assert.equal(p.steps[0].stage.program, 'blueocean');
    assert.equal(p.steps[0].args.want, '10');
    assert.ok(p.wantEstimate, '要 10 个时计划必须带出反推结果');
    assert.equal(p.wantEstimate.want, 10);
    assert.equal(p.wantEstimate.expectedCredits, 10000);

    const noCount = planFromAsk({platform: 'amazon', stages: [1], params: {mode: '精铺'}}, {repo: root});
    assert.equal(noCount.steps[0].stage.program, 'blueocean');
    assert.equal(noCount.wantEstimate, null);
    assert.ok(
      noCount.questions.some((q) => /要选几个候选品/.test(q)),
      `没说数量要先问一句：${JSON.stringify(noCount.questions)}`,
    );
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
