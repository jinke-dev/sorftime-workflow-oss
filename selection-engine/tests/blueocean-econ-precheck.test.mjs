// blueocean-econ-precheck.test.mjs — 入口经济预检前移（2026-12-19，离线，0 积分）
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {econPrecheck, ECON_PRECHECK} from '../programs/blueocean/econ-precheck.mjs';
import {readBlueoceanSourceSync, readBlueoceanVerifierSourceSync} from './_blueocean-source.mjs';

test('经济预检：主词广告缺数据时不能按 0 当已通过；只有佣金+履约+毛利已 ≥95% 才可提前淘汰', () => {
  const noAd = econPrecheck({
    price: 29.99,
    feePct: 29.9,
    adSharePct: null,
    minMarginPct: 20,
    category: 'Car Organizers',
  });
  assert.equal(noAd.checked, false, '缺主词广告占比：判不了，不声称已通过');
  assert.equal(noAd.pass, true);
  assert.equal(noAd.adEstimatePct, null);
  assert.equal(noAd.remainingPct, null);
  assert.match(noAd.reason, /经济预检判不了/);
  assert.match(noAd.reason, /不按 0 广告下结论/);
  // 即使广告缺，佣金 15 + 履约 65 + 目标毛利 20 = 100 ≥ 95 已经够提前淘汰
  const hopeless = econPrecheck({price: 20, feePct: 65, adSharePct: null, minMarginPct: 20});
  assert.equal(hopeless.checked, true);
  assert.equal(hopeless.pass, false);
  assert.match(hopeless.reason, /经济预检不过/);
  // 广告占比拿到时双轨独立检查：广告前 15+20+20=55，扣估算广告 15+20+10×0.8=43 → 余量 45%
  const withAd = econPrecheck({price: 29.99, feePct: 20, adSharePct: 10, minMarginPct: 20, category: 'Car Organizers'});
  assert.equal(withAd.checked, true);
  assert.equal(withAd.pass, true);
  assert.equal(withAd.referralPct, 15);
  assert.equal(withAd.adEstimatePct, 8);
  assert.equal(withAd.preAdUsedPct, 55);
  assert.equal(withAd.postAdUsedPct, 43);
  assert.equal(withAd.remainingPct, 45);
  assert.match(withAd.reason, /经济预检余量 45%/);
});

test('经济预检：双轨独立不双重扣减——中等广告能过，高广告（计入 adClickRatio 后 ≥95%）才淘汰', () => {
  // 旧逻辑：15 + 29.9 + 25×1.5 + 20 = 102.4% 误杀；新双轨：广告前 64.9%，扣广告(默认0.8) 64.9%，正常放行
  const ok = econPrecheck({price: 39.99, feePct: 29.9, adSharePct: 25, minMarginPct: 20, category: 'Others'});
  assert.equal(ok.checked, true);
  assert.equal(ok.pass, true);
  assert.equal(ok.adEstimatePct, 20);
  // 显式传 adMultiplier 时保留旧乘数行为
  const legacy = econPrecheck({
    price: 39.99,
    feePct: 29.9,
    adSharePct: 25,
    minMarginPct: 20,
    category: 'Others',
    adMultiplier: 1.5,
  });
  assert.equal(legacy.adEstimatePct, 37.5);
  assert.match(legacy.reason, /主词广告 25%×1\.5=37\.5%/);
  assert.equal(ECON_PRECHECK.adMultiplier, 1.5);
});

test('入口广告占比超线改软标签后仍有兜底：高广告占比（扣估算广告 ≥95%）直接判不过', () => {
  // adClickRatio=100% → adFactor=1；佣金 15 + 履约 25 + 广告 60×1=60 = 100% ≥ 95%
  const r = econPrecheck({
    price: 30,
    feePct: 25,
    adSharePct: 60,
    adClickRatio: 100,
    minMarginPct: 20,
    category: 'Others',
  });
  assert.equal(r.checked, true);
  assert.equal(r.pass, false);
  assert.equal(r.adEstimatePct, 60);
  assert.match(r.reason, /估算广告占比 60%×1=60%/);
});

test('经济预检：扣估算广告刚好 95% 也算不过；缺售价/缺履约费判不了不拦', () => {
  // 15 + 30 + 62.5×0.8=50 → 95% ≥ 95%
  const edge = econPrecheck({price: 20, feePct: 30, adSharePct: 62.5, minMarginPct: 20});
  assert.equal(edge.pass, false);
  assert.equal(edge.postAdUsedPct, 95);
  assert.equal(econPrecheck({price: 0, feePct: 25}).checked, false);
  assert.equal(econPrecheck({price: 20, feePct: null}).checked, false);
  assert.equal(econPrecheck({price: 20, feePct: null}).pass, true, '判不了不提前拦，交给后面的硬门');
});

test('接线：经济预检在入口同款/走势付费调用之前，pick 与候选快照留痕', async () => {
  const src = await readBlueoceanSourceSync();
  const from = src.indexOf('const softWarnings =');
  const to = src.indexOf('const mergedSignals =', from);
  const block = src.slice(from, to);
  const econAt = block.indexOf('econPrecheck({');
  const sameAt = block.indexOf("guardedCall('product_search_from_name'");
  const trendAt = block.indexOf("callCapability(amazonAdapter, 'product.trend'");
  assert.ok(econAt > 0, '入口要调 econPrecheck');
  assert.ok(sameAt > econAt, '经济预检要在同款搜索前');
  assert.ok(trendAt > econAt, '经济预检要在单品走势前');
  assert.match(src, /recordDrop\(p, m, '经济预检'/);
  const pick = readFileSync(
    fileURLToPath(new URL('../programs/blueocean/run-entry-pick.mjs', import.meta.url)),
    'utf8',
  );
  assert.match(pick, /econPrecheck: econ \?\? null/);
  const pipeline = readFileSync(
    fileURLToPath(new URL('../programs/blueocean/run-pipeline-stage.mjs', import.meta.url)),
    'utf8',
  );
  assert.match(pipeline, /econPrecheck: c\.econPrecheck \?\? null/);
  const screen = readFileSync(
    fileURLToPath(new URL('../programs/blueocean/run-entry-screen.mjs', import.meta.url)),
    'utf8',
  );
  assert.match(screen, /经济预检 \$\{dropped\.econPrecheck/);
});

test('阶段预算：不再要求整条链一次预留；每个阶段前刷新余额，各阶段自己 canSpend', async () => {
  const src = await readBlueoceanSourceSync();
  assert.doesNotMatch(src, /canSpendCandidate/, '整链预留已移除，预算按阶段预留');
  const body = readBlueoceanVerifierSourceSync();
  assert.ok(body.indexOf('refreshBalanceIfSpent()') > 0);
  assert.ok(body.indexOf('refreshBalanceIfSpent()') < body.indexOf('await adsScreen'));
  const bodyWithoutFirst = body.slice(body.indexOf('refreshBalanceIfSpent()') + 10);
  assert.ok(
    bodyWithoutFirst.indexOf('refreshBalanceIfSpent()') < bodyWithoutFirst.indexOf('await keywordPatentScreen'),
  );
  for (const stage of ['account', 'ads', 'keyword', 'patent']) {
    assert.match(src, new RegExp(`canSpend\\('${stage}'`), `${stage} 阶段要自己查本阶段最坏开销`);
  }
});
