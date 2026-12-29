// tests/phaseD-select-daily-brief.test.mjs — Phase D regression tests (offline, 0 credits)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import './_offline.mjs';

const {createAmazonAdapter} = await import('../programs/select/adapters/amazon.mjs');
const {admissionOf, applyAdmission} = await import('../programs/select/admission.mjs');
const {marketScore, flagProduct} = await import('../programs/select/rules-market.mjs');
const {SELECT_PRESETS} = await import('../programs/select/presets.mjs');
const {applyWeightTopup} = await import('../programs/select/flow/stage-economics.mjs');
const {splitDailyArgs, DAILY_REFUSED} = await import('../programs/daily.mjs');
const {marketMetrics} = await import('../programs/brief/metrics.mjs');
const {salesShareUnderCap} = await import('../analyzers/entry-headroom.mjs');
const {scanCompetitors} = await import('../analyzers/competitor-scan.mjs');
const {toRedditRows} = await import('../analyzers/demand-evidence.mjs');
const {dailySnapshotTrend, categoryTrend} = await import('../programs/select/trends.mjs');
const {sweepThresholds} = await import('../backtest/engine.mjs');
const {readWatchStatus} = await import('../programs/heartbeat/status.mjs');
const {mkdtempSync, writeFileSync, rmSync} = await import('node:fs');
const {tmpdir} = await import('node:os');
const {join} = await import('node:path');

test('createAmazonAdapter: caps are site-aware for US / GB / DE / JP', () => {
  const us = createAmazonAdapter({site: 'US', cacheRoot: tmpdir(), day: '2026-12-30'});
  const de = createAmazonAdapter({site: 'DE', cacheRoot: tmpdir(), day: '2026-12-30'});
  const gb = createAmazonAdapter({site: 'GB', cacheRoot: tmpdir(), day: '2026-12-30'});
  const jp = createAmazonAdapter({site: 'JP', cacheRoot: tmpdir(), day: '2026-12-30'});
  assert.equal(us.caps.opportunityBoard, true);
  assert.equal(us.caps.adData, true);
  assert.equal(us.caps.lowPriceBand, true);
  assert.equal(de.caps.opportunityBoard, true);
  assert.equal(de.caps.adData, false);
  assert.equal(de.caps.lowPriceBand, false);
  assert.equal(gb.caps.opportunityBoard, true);
  assert.equal(gb.caps.adData, false);
  assert.equal(jp.caps.opportunityBoard, false);
  assert.equal(jp.caps.adData, false);
});

test('admission: anchored cert checks (US + DE) and supply cost/title pass-through', () => {
  const clean = admissionOf({price: 25, capitalUsd: 300, costUsd: 6, title: 'Silicone Desk Pad'});
  assert.equal(clean.ok, true);
  assert.equal(
    clean.unknowns.some((u) => u.includes('证书')),
    false,
  );
  const deToy = admissionOf({price: 25, capitalUsd: 300, costUsd: 6, title: 'Holz Spielzeug'}, {site: 'DE'});
  assert.equal(
    deToy.unknowns.some((u) => u.includes('证书')),
    true,
  );
  const rows = [
    {
      id: 'T1',
      title: 'Storage Box',
      price: 50,
      capital: {cashRequiredUsd: 200},
      econ: {cogsUsd: 0.5, offerTitle: '适用于配件'},
      verdict: '可做',
    },
  ];
  applyAdmission(rows);
  assert.ok(rows[0].admission.unknowns.some((u) => u.includes('货源不可信')));
});

test('marketScore normalizes over available dimensions instead of zero-filling missing ones', () => {
  const s = marketScore({demand: {monthlySalesVolume: 200000, avgPrice: 25}, competition: {}});
  assert.ok(s.coverage < 1);
  assert.ok(s.missingDimensions.includes('newness'));
  assert.ok(s.total > 70, `normalized score should stay high when available dims max out, got ${s.total}`);
});

test('presets remove hidden opposite bounds from NARROW defaults', () => {
  assert.equal(SELECT_PRESETS['selection-long-profit'].product.priceMax, null);
  assert.equal(SELECT_PRESETS['selection-brand'].product.priceMax, null);
  assert.equal(SELECT_PRESETS['selection-heavy'].product.priceMax, null);
  assert.equal(SELECT_PRESETS['selection-original'].product.priceMax, null);
  assert.equal(SELECT_PRESETS['selection-mass'].product.priceMin, null);
  assert.equal(SELECT_PRESETS['selection-follow'].product.salesMax, null);
  assert.match(SELECT_PRESETS['selection-follow'].basis, /授权|IP|封店/);
});

test('applyWeightTopup uses custom currency symbol', () => {
  const x = {verdict: '可做', pending: [], row: {id: 'G1', price: 20, weightKg: null, fulfillmentFee: null}};
  applyWeightTopup([x], new Map([['G1', {id: 'G1', weightKg: 0.4, fulfillmentFee: 8}]]), {symbol: '£'});
  assert.equal(x.verdict, '待核');
  assert.ok(x.pending.some((p) => p.includes('£8')));
});

test('daily refuses heavy/paid flags; brief temu uses top10; analyzers guard nulls/sentinels', () => {
  assert.ok('spread' in DAILY_REFUSED);
  assert.ok('patent-image-checks' in DAILY_REFUSED);
  assert.deepEqual(splitDailyArgs(['--spread', '--patent-image-checks=1']).unknown, ['spread', 'patent-image-checks']);
  const temu = marketMetrics('temu', {
    id: '1723',
    demand: {monthlySalesVolume: 1000, avgPrice: 12},
    competition: {top10ProductShare: 45},
  });
  assert.equal(temu.competition.scope, 'top10 口径');
  assert.equal(salesShareUnderCap([{star_range: '1001+', monthly_sales_share: 60}], 500), null);
  assert.equal(salesShareUnderCap([{star_range: '0-50', monthly_sales_share: null}], 500), null);
  const comp = scanCompetitors(
    [
      {asin: 'A', title: 'cat mat', launchedAt: '2026-10-01', monthly_sales_volume: null},
      {asin: 'B', title: 'cat mat', launchedAt: null, monthly_sales_volume: null},
    ],
    {style: 'cat mat', asOf: '2026-12-30'},
  );
  assert.equal(comp.newEntrants.sharePct, 100);
  assert.equal(comp.monthlySalesSum, null);
  assert.equal(toRedditRows([{id: 'r1', summary: 'ok', like_count: null}])[0].likes, null);
  assert.equal(
    dailySnapshotTrend([
      {date: '2026-12-01', sales: null},
      {date: '2026-12-20', sales: 100},
    ]).ok,
    false,
  );
  assert.equal(
    categoryTrend([
      {period: '2026-01', value: ''},
      {period: '2026-02', value: 10},
    ]).ok,
    false,
  );
  const swept = sweepThresholds(
    [{asin: 'A', salesMonthly: 200, reviewCount: 50, price: 20, star: 4.5}],
    new Map([['A', {ok: true, changePct: 12}]]),
    {salesMin: [100], reviewMax: [300], priceMin: [15]},
    {upPct: 10},
  );
  assert.equal(swept[0].up, 1);
  // keep flagProduct referenced cleanly
  assert.ok(flagProduct({price: 20, reviewCount: 10, salesMonthly: 200, star: 4.5, ageMonths: 6}).meet.length >= 4);
});

test('heartbeat checkedToday converts UTC timestamp to Shanghai day', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sorftime-test-'));
  try {
    const wf = join(dir, 'watch.json');
    const sf = join(dir, 'snap.jsonl');
    writeFileSync(wf, JSON.stringify({items: [{platform: 'amazon', id: 'B1', addedDay: '2026-12-01'}]}));
    // 2026-12-29T18:00:00Z = 2026-12-30 02:00 Asia/Shanghai
    writeFileSync(sf, JSON.stringify({at: '2026-12-29T18:00:00Z', ok: true}) + '\n');
    const st = readWatchStatus({watchFile: wf, snapFile: sf, today: '2026-12-30'});
    assert.equal(st.checkedToday, true);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
