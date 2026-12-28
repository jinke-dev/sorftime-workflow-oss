// tests/blueocean-reuse-cache.test.mjs — 蓝海跨轮复用（--reuse-days）：隐赚榜 / 商品详情 / 已深查结论三层复用离线测试
// 全离线：0 Sorftime 接口调用、0 积分；缓存都落在临时目录（mkTmp）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, rmSync, writeFileSync} from 'node:fs';
import {mkTmp, makeGoodPick, hardRuntime} from './_blueocean-closure-helpers.mjs';

const {
  DEFAULT_REUSE_DAYS,
  parseReuseDays,
  reuseDaysOf,
  rulesKeyOf,
  readPotentialCache,
  writePotentialCache,
  potentialCacheFile,
  readDetailCache,
  writeDetailCache,
  detailCacheFile,
  readVerifiedOutcome,
  writeVerifiedOutcome,
  verifiedCacheFile,
} = await import('../programs/blueocean/reuse-cache.mjs');
const {scanMarketRows} = await import('../programs/blueocean/run-discovery-helpers.mjs');
const {fetchEntryDetailAndWeight} = await import('../programs/blueocean/run-entry-helpers.mjs');
const {applyPoolClosurePolicy, perCandidateVerifyBudget} = await import('../programs/blueocean/completion-closure.mjs');
const {createVerifyCandidate} = await import('../programs/blueocean/verify-candidate.mjs');
const {setRunCreditBudget} = await import('../platforms/core/budget.mjs');

const ageCache = (file, daysAgo) => {
  const rec = JSON.parse(readFileSync(file, 'utf8'));
  rec.savedAt = new Date(Date.now() - daysAgo * 86400000).toISOString();
  writeFileSync(file, JSON.stringify(rec));
};

test('--reuse-days 参数校验：默认 7 天、0=关、非法值/超上限抛错；ctx 没给按 0=关', () => {
  assert.equal(DEFAULT_REUSE_DAYS, 7);
  assert.equal(parseReuseDays(null), 7);
  assert.equal(parseReuseDays(''), 7);
  assert.equal(parseReuseDays('0'), 0);
  assert.equal(parseReuseDays('3.9'), 3);
  assert.equal(parseReuseDays('90'), 90);
  assert.throws(() => parseReuseDays('-1'), /--reuse-days/);
  assert.throws(() => parseReuseDays('abc'), /--reuse-days/);
  assert.throws(() => parseReuseDays('91'), /--reuse-days/);
  assert.equal(reuseDaysOf({}), 0, '老 ctx / 测试没给 REUSE_DAYS 时按关闭（行为与改动前一致）');
  assert.equal(reuseDaysOf({REUSE_DAYS: 0}), 0);
  assert.equal(reuseDaysOf({REUSE_DAYS: 5}), 5);
});

test('隐赚榜跨轮缓存：窗口内同参数直接复用回包（0 调用、0 积分），关掉或换站点重新取', async (t) => {
  const root = mkTmp();
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const calls = [];
  const mkCtx = (over = {}) => ({
    SITE: 'US',
    REPO: root,
    REUSE_DAYS: 7,
    INDEX_MAX_PAGES: 1,
    INDEX_SCAN_ARGS: {},
    directions: ['cat bed', 'dog bed'],
    rows: (raw) => (Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : []),
    guardedCall: async (tool, args) => {
      calls.push({tool, args});
      return {
        data: [
          {
            asin: `B0${args.search_name
              .replace(/[^a-z]/g, '')
              .slice(0, 4)
              .toUpperCase()}1`,
            title: 't',
            sub_category: [['Cat', '101']],
          },
        ],
      };
    },
    log: () => {},
    CACHE_REUSE: {potential: {hits: 0, misses: 0}, detail: {hits: 0, misses: 0}},
    ...over,
  });
  const freshCheckpoint = () => ({has: () => false, get: () => null, set: (k, v) => v});

  const ctx1 = mkCtx();
  const first = await scanMarketRows(ctx1, freshCheckpoint());
  assert.equal(calls.length, 2, '两个方向词各调一次 potential_product');
  assert.equal(first.get('101').rows.length, 2);
  assert.deepEqual(ctx1.CACHE_REUSE.potential, {hits: 0, misses: 2});

  const ctx2 = mkCtx();
  const second = await scanMarketRows(ctx2, freshCheckpoint());
  assert.equal(calls.length, 2, '第二轮同站点同参数必须 0 调用（复用上次回包）');
  assert.equal(second.get('101').rows.length, 2, '缓存命中照样归堆出同样的行');
  assert.deepEqual(ctx2.CACHE_REUSE.potential, {hits: 2, misses: 0});

  const ctx3 = mkCtx({REUSE_DAYS: 0});
  await scanMarketRows(ctx3, freshCheckpoint());
  assert.equal(calls.length, 4, '--reuse-days=0 关闭复用，照旧重新取');

  const ctxGb = mkCtx({SITE: 'GB'});
  await scanMarketRows(ctxGb, freshCheckpoint());
  assert.equal(calls.length, 6, '换站点不串缓存');

  // 直接校验缓存键：参数顺序不影响命中；过期按窗口作废
  writePotentialCache(root, 'US', {amz_site: 'US', search_name: 'order test', page: 1}, {ok: 1});
  assert.deepEqual(readPotentialCache(root, 'US', {page: 1, search_name: 'order test', amz_site: 'US'}, {days: 7}), {
    ok: 1,
  });
  const file = potentialCacheFile(root, 'US', {amz_site: 'US', search_name: 'order test', page: 1});
  ageCache(file, 8);
  assert.equal(readPotentialCache(root, 'US', {amz_site: 'US', search_name: 'order test', page: 1}, {days: 7}), null);
  assert.equal(readPotentialCache(root, 'US', {amz_site: 'US', search_name: 'order test', page: 1}, {days: 0}), null);
});

test('商品详情跨轮缓存：同 ASIN 窗口内复用上次回包，不再花 1 积分重取；关掉复用照旧取', async (t) => {
  const root = mkTmp();
  t.after(() => rmSync(root, {recursive: true, force: true}));
  let detailCalls = 0;
  const mkCtx = (over = {}) => ({
    SITE: 'US',
    REPO: root,
    REUSE_DAYS: 7,
    P_WEIGHT_MAX: null,
    FEE_SHARE_MAX: 100,
    POLICY: {maxVariationCount: 6},
    guardedCall: async () => {
      detailCalls += 1;
      return {data: {weight_g: 500, package_size_cm: [10, 10, 10]}};
    },
    isBudgetStopError: () => false,
    variationLimitReason: () => null,
    fromProductDetail: () => ({weightKg: 0.5, dimsCm: [10, 10, 10], variationCount: 1}),
    CACHE_REUSE: {potential: {hits: 0, misses: 0}, detail: {hits: 0, misses: 0}},
    ...over,
  });
  const mkEs = () => ({
    recordDrop() {},
    recordEarlyPending() {},
    hasFiniteNumber: (v) => typeof v === 'number' && Number.isFinite(v),
  });
  const runOnce = (ctx, asin) =>
    fetchEntryDetailAndWeight(
      ctx,
      mkEs(),
      {name: 'Cat'},
      {asin, price: 29.99},
      {dropped: {}},
      {
        rowSig: {},
        variationHard: true,
      },
    );

  const ctx1 = mkCtx();
  const r1 = await runOnce(ctx1, 'B0DETAIL01');
  assert.equal(detailCalls, 1);
  assert.equal(r1.detailSig.weightKg, 0.5);
  assert.deepEqual(r1.detailSig.dimsCm, [10, 10, 10]);
  assert.deepEqual(ctx1.CACHE_REUSE.detail, {hits: 0, misses: 1});

  const ctx2 = mkCtx();
  const r2 = await runOnce(ctx2, 'B0DETAIL01');
  assert.equal(detailCalls, 1, '同 ASIN 窗口内不能再调 product_detail');
  assert.equal(r2.detailSig.weightKg, 0.5, '复用的回包要能算出同样的重量/尺寸');
  assert.deepEqual(ctx2.CACHE_REUSE.detail, {hits: 1, misses: 0});

  const ctx3 = mkCtx({REUSE_DAYS: 0});
  await runOnce(ctx3, 'B0DETAIL01');
  assert.equal(detailCalls, 2, '--reuse-days=0 关闭复用，照旧重新取');

  // 其他 ASIN 不串缓存；过期按窗口作废
  await runOnce(mkCtx(), 'B0DETAIL02');
  assert.equal(detailCalls, 3, '换 ASIN 必须单独取');
  const file = detailCacheFile(root, 'US', 'B0DETAIL01');
  ageCache(file, 8);
  assert.equal(readDetailCache(root, 'US', 'B0DETAIL01', {days: 7}), null);
  writeDetailCache(root, 'US', 'B0X', {ok: 1});
  assert.deepEqual(readDetailCache(root, 'US', 'B0X', {days: 7}), {ok: 1});
});

const mkPolicyCtx = (root, pool, over = {}) => ({
  REPO: root,
  SITE: 'US',
  ...hardRuntime(),
  RESUMED_FROM: null,
  directions: ['litter mat', 'fresh word'],
  pickedPool: pool,
  creditBudgetExplicit: false,
  CREDIT_BUDGET: 15000,
  REUSE_DAYS: 7,
  stats: () => ({creditUsedMeasured: 500}),
  actualCreditsFresh: () => false,
  ...over,
});

test('已深查 passed 复用：按现行规则重算等级/资格后带入，0 积分重核，不占后段新候选预算', (t) => {
  const root = mkTmp();
  t.after(() => {
    setRunCreditBudget(null);
    rmSync(root, {recursive: true, force: true});
  });
  const ctx = mkPolicyCtx(root, [makeGoodPick('B0REUSEP1')]);
  const snap = makeGoodPick('B0REUSEP1');
  writeVerifiedOutcome({
    REPO: root,
    site: 'US',
    asin: 'B0REUSEP1',
    outcome: {status: 'passed', stage: 'account', reason: snap.grade.label},
    snapshot: snap,
    rulesKey: rulesKeyOf(ctx),
  });
  applyPoolClosurePolicy(ctx, {hasArg: () => false, log: () => {}});
  assert.equal(ctx.REUSE_SUMMARY.reusedPassed, 1);
  assert.equal(ctx.REUSE_SUMMARY.reusedRejected, 0);
  assert.equal(ctx.REUSE_PLAN.get('B0REUSEP1').result.status, 'passed');
  assert.equal(ctx.REUSE_PLAN.get('B0REUSEP1').result.reason, ctx.pickedPool[0].grade.label);
  assert.ok(ctx.pickedPool[0].reusedFrom?.asin === 'B0REUSEP1', '复用品要留 reusedFrom 痕迹');
  assert.equal(ctx.CLOSURE_BUDGET.newPoolCount, 0, '复用过后段需要花钱的候选数是 0');
  assert.equal(ctx.ACTIVE_CREDIT_BUDGET, Math.ceil(Math.max(15000, 500 + 0 * perCandidateVerifyBudget())));
  setRunCreditBudget(null);
});

test('已深查 rejected 复用：直通旧结论不再重查（0 积分），原因与原因码原样保留', (t) => {
  const root = mkTmp();
  t.after(() => {
    setRunCreditBudget(null);
    rmSync(root, {recursive: true, force: true});
  });
  const ctx = mkPolicyCtx(root, [makeGoodPick('B0REUSEJ1')]);
  writeVerifiedOutcome({
    REPO: root,
    site: 'US',
    asin: 'B0REUSEJ1',
    outcome: {status: 'rejected', stage: 'account', reason: '账/货源过不去', reasonCodes: ['NO_MARGIN']},
    snapshot: null,
    rulesKey: rulesKeyOf(ctx),
  });
  applyPoolClosurePolicy(ctx, {hasArg: () => false, log: () => {}});
  assert.equal(ctx.REUSE_SUMMARY.reusedRejected, 1);
  assert.deepEqual(ctx.REUSE_PLAN.get('B0REUSEJ1').result, {
    status: 'rejected',
    stage: 'account',
    reason: '账/货源过不去',
    reasonCodes: ['NO_MARGIN'],
  });
  assert.equal(ctx.CLOSURE_BUDGET.newPoolCount, 0, '被拒复用同样 0 积分，不再配全链预算');
  setRunCreditBudget(null);
});

test('复用护栏：规则指纹变了 / 超窗 / 待核（manual）都不复用，照旧花钱重核', (t) => {
  const root = mkTmp();
  t.after(() => {
    setRunCreditBudget(null);
    rmSync(root, {recursive: true, force: true});
  });
  const snap = makeGoodPick('B0GUARD1');
  // 1) 规则指纹不一致：写入时用别的指纹
  const ctx1 = mkPolicyCtx(root, [makeGoodPick('B0GUARD1')]);
  writeVerifiedOutcome({
    REPO: root,
    site: 'US',
    asin: 'B0GUARD1',
    outcome: {status: 'passed', stage: 'account', reason: snap.grade.label},
    snapshot: snap,
    rulesKey: 'other-rules-key',
  });
  applyPoolClosurePolicy(ctx1, {hasArg: () => false, log: () => {}});
  assert.equal(ctx1.REUSE_SUMMARY.reusedPassed, 0, '规则指纹变了不许复用旧通过结论');
  assert.equal(ctx1.CLOSURE_BUDGET.newPoolCount, 1, '不复用就照旧配预算重核');
  assert.equal(
    readVerifiedOutcome({REPO: root, site: 'US', asin: 'B0GUARD1', days: 7, rulesKey: 'other-rules-key'}).outcome
      .status,
    'passed',
  );

  // 2) 超出窗口：文件 savedAt 改成 8 天前
  const ctx2 = mkPolicyCtx(root, [makeGoodPick('B0GUARD2')]);
  writeVerifiedOutcome({
    REPO: root,
    site: 'US',
    asin: 'B0GUARD2',
    outcome: {status: 'passed', stage: 'account', reason: snap.grade.label},
    snapshot: makeGoodPick('B0GUARD2'),
    rulesKey: rulesKeyOf(ctx2),
  });
  ageCache(verifiedCacheFile(root, 'US', 'B0GUARD2'), 8);
  applyPoolClosurePolicy(ctx2, {hasArg: () => false, log: () => {}});
  assert.equal(ctx2.REUSE_SUMMARY.reusedPassed, 0, '超过复用窗口不许复用');
  assert.equal(ctx2.CLOSURE_BUDGET.newPoolCount, 1);

  // 3) 待核不缓存也不复用：manual 旧结论当作没命中，候选照常进付费核查
  const ctx3 = mkPolicyCtx(root, [makeGoodPick('B0GUARD3')]);
  writeVerifiedOutcome({
    REPO: root,
    site: 'US',
    asin: 'B0GUARD3',
    outcome: {status: 'manual', stage: 'weight', reason: '缺包装尺寸'},
    snapshot: null,
    rulesKey: rulesKeyOf(ctx3),
  });
  applyPoolClosurePolicy(ctx3, {hasArg: () => false, log: () => {}});
  assert.equal(ctx3.REUSE_SUMMARY.reusedPassed, 0);
  assert.equal(ctx3.REUSE_SUMMARY.reusedRejected, 0);
  assert.equal(ctx3.REUSE_PLAN, undefined, '待核不走直通');
  assert.equal(ctx3.CLOSURE_BUDGET.newPoolCount, 1);

  // 4) 窗口设成 0（关闭）：即使缓存存在也不复用
  const ctx4 = mkPolicyCtx(root, [makeGoodPick('B0GUARD4')], {REUSE_DAYS: 0});
  writeVerifiedOutcome({
    REPO: root,
    site: 'US',
    asin: 'B0GUARD4',
    outcome: {status: 'rejected', stage: 'account', reason: '账/货源过不去', reasonCodes: ['NO_MARGIN']},
    snapshot: null,
    rulesKey: rulesKeyOf(ctx4),
  });
  applyPoolClosurePolicy(ctx4, {hasArg: () => false, log: () => {}});
  assert.equal(ctx4.REUSE_SUMMARY.enabled, false);
  assert.equal(ctx4.REUSE_SUMMARY.reusedRejected, 0);
  assert.equal(ctx4.CLOSURE_BUDGET.newPoolCount, 1);
  setRunCreditBudget(null);
});

test('verifyCandidate 命中 REUSE_PLAN 时 0 付费调用直接返回旧结论', async () => {
  let touched = 0;
  const runtime = {
    beginSpan: () => ({}),
    endSpan: () => {},
    hasEntryGate: () => {
      touched += 1;
      return true;
    },
    refreshBalanceIfSpent: async () => {},
    accountScreen: async () => {
      touched += 1;
      return {status: 'pass'};
    },
    adsScreen: async () => {
      touched += 1;
      return {status: 'pass'};
    },
    finalizeAccountAfterAds: () => {
      touched += 1;
      return {status: 'pass'};
    },
    capitalSnapshotFor: () => null,
    budgetScreen: () => ({status: 'pass'}),
    keywordPatentScreen: async () => {
      touched += 1;
      return {status: 'pass'};
    },
    imagePatentScreen: async () => {
      touched += 1;
      return {status: 'pass'};
    },
    gradeCandidate: () => ({letter: null, eliminated: false, label: 'stub'}),
    RESUME_PLAN: null,
    INHERIT_PLAN: null,
    REUSE_PLAN: new Map([
      [
        'B0PASSTHRU1',
        {result: {status: 'rejected', stage: 'account', reason: '账/货源过不去', reasonCodes: ['NO_MARGIN']}},
      ],
    ]),
  };
  const verify = createVerifyCandidate(runtime);
  const out = await verify(makeGoodPick('B0PASSTHRU1'), {});
  assert.deepEqual(out, {status: 'rejected', stage: 'account', reason: '账/货源过不去', reasonCodes: ['NO_MARGIN']});
  assert.equal(touched, 0, '命中 REUSE_PLAN 不得再碰任何付费核查或入口检查');
});
