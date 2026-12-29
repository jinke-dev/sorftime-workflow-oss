// phase3-funnel-filters.test.mjs — 蓝海漏斗误杀修复与两阶段止损回归测试（全离线，0 积分）
import test from 'node:test';
import assert from 'node:assert/strict';
import './_offline.mjs';

const {assessCertification} = await import('../knowledge/certification-matrix.mjs');
const {titleHitsTaboo} = await import('../programs/blueocean/profile.mjs');
const {freshFaceVerdict} = await import('../programs/blueocean/run-entry-freshface.mjs');
const {adBillVerdict} = await import('../programs/blueocean/ad-audit.mjs');
const {runBatches} = await import('../programs/blueocean/queue.mjs');
const {grantEntryGate} = await import('../programs/blueocean/qualification.mjs');
const {rowViableForEntry} = await import('../programs/blueocean/category-prefilter.mjs');
const {marketPriorScore} = await import('../programs/blueocean/discovery-prior.mjs');
const {suggestHtsFor} = await import('../economics/duty-us.mjs');

test('certification-matrix: 修复 2026-12-29 误杀且保留真正需认证品类', () => {
  const has = (title, category, id) =>
    assessCertification({title, category}).hits.some((h) => h.id === id && h.certGate !== false);

  // 误杀修复
  assert.equal(has('Heated Ice Cream Scoop', 'Kitchen & Dining', 'cosmetics'), false);
  assert.equal(has('Acrylic Makeup Organizer Tray', 'Beauty & Personal Care', 'cosmetics'), false);
  assert.equal(has('Plastic Nursery Pots 4 Inch for Plants', 'Patio, Lawn & Garden', 'children_product'), false);
  assert.equal(has('Baby Memory Book Photo Album Keepsake', 'Home & Kitchen', 'children_product'), false);
  assert.equal(has('Terracotta Clay Pots with Drainage Holes', 'Garden', 'art_materials'), false);

  // 真正需认证必须保留
  assert.equal(has('Vitamin C Face Cream Moisturizer', 'Beauty', 'cosmetics'), true);
  assert.equal(has('Wooden Toddler Learning Toys', 'Toys', 'children_product'), true);
  assert.equal(has('DIY Ceramic Pots to Paint Kit', 'Arts & Crafts', 'art_materials'), true);
});

test('TABOO_RE: food_contact 去掉裸 kitchen；bulky 排除场景修饰语但保留真家具', () => {
  assert.equal(titleHitsTaboo('food_contact', 'Wall Mounted Kitchen Sponge Holder'), false);
  assert.equal(titleHitsTaboo('food_contact', 'Bamboo Cutting Board'), true);

  assert.equal(titleHitsTaboo('bulky', 'Bookshelf Photo Album 4x6'), false);
  assert.equal(titleHitsTaboo('bulky', 'Silicone Cup Holder for Couch Armrest'), false);
  assert.equal(titleHitsTaboo('bulky', 'Couch Caddy Organizer with Pockets'), false);
  assert.equal(titleHitsTaboo('bulky', '5-Tier Wooden Bookshelf Storage Rack'), true);
  assert.equal(titleHitsTaboo('bulky', 'Modern Fabric Sofa Loveseat'), true);
});

test('freshFaceVerdict: 低评余量 ≥ 20% 时不触发新面孔误杀', () => {
  assert.equal(freshFaceVerdict({categoryNewSharePct: 1.5, headroomPct: 35, ageMonths: 20}).triggered, false);
  assert.equal(freshFaceVerdict({categoryNewSharePct: 1.5, headroomPct: 10, ageMonths: 20}).status, 'stale');
  assert.equal(freshFaceVerdict({categoryNewSharePct: 1.5, headroomPct: null, ageMonths: 20}).status, 'stale');
});

test('adBillVerdict: 自然流量主导 (<5% 广告点击且无已计价词) 返回 ok 而非 AD_ESTIMATED 缺口', () => {
  const v = adBillVerdict(
    {price: 25, words: [], pricedWordCount: 0, blendedCostPerAdOrder: null, adWordSharePct: 2.03, totalAdClicks: 10},
    {price: 25, adShareMaxPct: 35},
  );
  assert.equal(v.level, 'ok');
  assert.equal(v.numbers.blendedCostPerAdOrder, 0);
  assert.equal(v.numbers.tacosPct, 0);
});

test('category-prefilter & discovery-prior: 全行免费可行性预判 + viableRows 粗排', () => {
  const limits = {fullEntryCheck: true, priceMin: 25, priceMax: 60, reviewMax: 1000, ratingMin: 3.8};
  assert.equal(rowViableForEntry({price: 10, rating_count: 50, ratings: 4.5, title: 'Hook'}, limits), false);
  assert.equal(rowViableForEntry({price: 35, rating_count: 50, ratings: 4.5, title: 'Hook'}, limits), true);
  assert.ok(marketPriorScore({viableRows: 3, words: ['a', 'b']}) > marketPriorScore({viableRows: 2, words: ['a']}));
});

test('runBatches 两阶段: preVerify 幸存者按低缺口/高净利先送 verify，合格够 want 即停', async () => {
  const verified = [];
  const baseEv = {
    adBill: {level: 'ok'},
    patentStatus: 'cleared',
    patentImage: {level: 'low', blocking: 0},
    economicsStatus: 'passed',
    commercialBudget: {status: 'passed'},
  };
  const c1 = grantEntryGate({
    asin: 'B0LOW',
    ...baseEv,
    gradingGaps: [{code: 'G1'}, {code: 'G2'}],
    account: {level: 'ok', quote: {grade: 'A', cny: 15, moq: 10, stock: 100}, netAfterAd: 2, grossMarginPct: 15},
  });
  const c2 = grantEntryGate({
    asin: 'B0HIGH',
    ...baseEv,
    gradingGaps: [],
    account: {level: 'ok', quote: {grade: 'A', cny: 15, moq: 10, stock: 100}, netAfterAd: 12, grossMarginPct: 35},
  });
  const out = await runBatches({
    queue: [c1, c2],
    want: 1,
    batchSize: 2,
    preVerify: async () => ({done: false}),
    verify: async (c) => {
      verified.push(c.asin);
      c.grade = {letter: 'A', eliminated: false, gapCount: 0, gaps: [], label: 'A级（证据齐全）'};
      return {status: 'passed', stage: 'account', reason: c.grade.label};
    },
    state: {credits: 0, callsLeft: 100, budget: 1000},
    evaluateAll: false,
  });
  assert.deepEqual(verified, ['B0HIGH'], '应优先验证净利更高/缺口更少的幸存者，够 want 后跳过剩余');
  assert.equal(out.qualified.length, 1);
  assert.equal(out.unchecked.length, 1);
});

test('duty-us: 常见美站消费品类已补候选税号（如钢笔清洗液 3402.50.51 / 相册 4820.50.00）', () => {
  const pen = suggestHtsFor({title: 'Fountain Pen Cleaner Solution'});
  assert.ok(pen.candidates.some((c) => c.hts === '3402.50.51'));
  const album = suggestHtsFor({title: 'Bookshelf Photo Album 4x6'});
  assert.ok(album.candidates.some((c) => c.hts === '4820.50.00'));
});
