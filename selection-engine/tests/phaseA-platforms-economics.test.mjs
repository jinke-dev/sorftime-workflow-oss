// phaseA-platforms-economics.test.mjs — Phase A 核心平台、CLI/MCP 守卫、费用与合规修复回归（离线，0 积分）
import test from 'node:test';
import assert from 'node:assert/strict';
import './_offline.mjs';

const {domainFor, CLI_DOMAINS} = await import('../platforms/core/cli.mjs');
const {amazonFulfillment2026, shippingWeight} = await import('../economics/amazon-fulfillment-2026.mjs');
const {platformFeeProfile} = await import('../economics/platform-fees.mjs');
const {walmartFulfillment} = await import('../economics/platform-fee-schedules.mjs');
const {fromSocialResponse, fromRedditPosts} = await import('../platforms/social/index.mjs');
const {fromProductSearchItem: temuItem} = await import('../platforms/temu/product.mjs');
const {fromProductItem: tiktokItem} = await import('../platforms/tiktok/product.mjs');
const {fromVideoItem} = await import('../platforms/tiktok/content.mjs');
const {fromProductSearchItem: shopeeItem, fromKeywordSearch: shopeeKw} =
  await import('../platforms/shopee/product.mjs');
const {fromProductSearchItem: walmartItem} = await import('../platforms/walmart/product.mjs');
const {judgeRisk} = await import('../compliance/ip-check.mjs');
const {searchTrademarks} = await import('../compliance/uspto-trademark.mjs');
const {temuMonthlySales} = await import('../platforms/temu/trend.mjs');
const {filterByManaged} = await import('../programs/select/adapters/temu.mjs');
const {startRun, recordCliConsumed, stats: budgetStats} = await import('../platforms/core/budget.mjs');
const {CACHE_SCHEMA} = await import('../platforms/core/response-cache.mjs');
const {targetCostOf} = await import('../economics/target-cost.mjs');
const {planRestock} = await import('../economics/restock-plan.mjs');

test('domainFor: ali1688 默认 CN、大小写归一与 tiktok UK 别名', () => {
  assert.equal(domainFor('ali1688'), CLI_DOMAINS.ali1688.CN);
  assert.equal(domainFor('shopee', 'sg'), CLI_DOMAINS.shopee.SG);
  assert.equal(domainFor('tiktok', 'uk'), CLI_DOMAINS.tiktok.GB);
  assert.equal(domainFor('social', 'REDDIT'), CLI_DOMAINS.social.reddit);
});

test('CACHE_SCHEMA 升级至 6', () => {
  assert.equal(CACHE_SCHEMA, 6);
});

test('platform productRecord 填齐 currency / shopId / managedType 且过滤月销金额哨兵', () => {
  const sp = shopeeItem({product_id: '1', title: 't', price: 10}, {site: 'SG'});
  assert.equal(sp.currency, 'SGD');
  const tt = tiktokItem({product_id: '2', product_name: 't', price: 12, seller_id: 'S99'}, {site: 'GB'});
  assert.equal(tt.currency, 'GBP');
  assert.equal(tt.shopId, 'S99');
  assert.equal(tt.channel.shopId, 'S99');
  const tm = temuItem(
    {
      product_id: '3',
      product_name: 't',
      price: 8,
      managed_type: '半托管',
      monthly_sale_count: 0,
      cumulative_sale_count: 500,
      monthly_sale_amount: 0,
    },
    {site: 'EU'},
  );
  assert.equal(tm.currency, 'EUR');
  assert.equal(tm.channel.managedType, '半托管');
  assert.equal(tm.salesMonthly, null);
  assert.equal(tm.salesMonthlyAmount, null);
  assert.equal(filterByManaged([tm], 'full').length, 0);
  assert.equal(filterByManaged([tm], 'semi').length, 1);
  const wm = walmartItem({product_id: '4', title: 't', price: 20});
  assert.equal(wm.currency, 'USD');
});

test('tiktok 视频 30 天字段支持带下划线键与负增长', () => {
  const v = fromVideoItem({
    video_id: 'v1',
    author_recent_30_day_fans_growth: -1651,
    author_recent_30_day_like_count: 500,
    author_recent_30_day_video_count: 3,
  });
  assert.equal(v.author.recent30dFansGrowth, -1651);
  assert.equal(v.author.recent30dLikeCount, 500);
  assert.equal(v.author.recent30dVideoCount, 3);
});

test('shopee keyword_search / temu trend / social 错误文本与单对象兼容', () => {
  assert.throws(() => shopeeKw({data: 'Internal server error'}), /异常|错误|不是数组|非数组|string/);
  assert.deepEqual(temuMonthlySales({data: {product_id: '1', avg_price_trend: ['2026-01', 10]}}), []);
  const single = fromSocialResponse({data: {id: 't3_1', title: 'hi'}}, {tool: 'reddit_post_request'});
  assert.equal(single.itemCount, 1);
  assert.throws(() => fromSocialResponse({data: 'An error occurred'}, {tool: 'reddit_post_request'}));
  assert.throws(() => fromRedditPosts({data: 'Rate limit exceeded'}));
  const rp = fromRedditPosts({data: [{reddit_id: 'r1', item_total: '', like_count: null, reply_count: -1}]});
  assert.equal(rp.itemTotal, null);
  assert.equal(rp.posts[0].likes, null);
  assert.equal(rp.posts[0].replies, null);
});

test('recordCliConsumed: fallbackFromTool 补齐 MCP 2 分 → CLI 25 分差额', () => {
  startRun({label: 'phaseA-fb', maxCalls: 10, platform: 'amazon', noCreditCap: true});
  const before = budgetStats().creditUsedMeasured;
  recordCliConsumed('ProductSearch', 25, {skipProvisionalAdjust: false, fallbackFromTool: 'product_search'});
  const after = budgetStats().creditUsedMeasured;
  assert.equal(after - before, 23);
});

test('amazonFulfillment2026 Small Standard 仅按实重；shippingWeight 先排序；非美费率显式拦截', () => {
  const sw = shippingWeight({actualWeightLb: 0.4, dimsIn: [0.5, 14, 10]});
  assert.equal(sw.heightUsedIn, 2);
  const ss = amazonFulfillment2026({weightLb: 0.4, dimsIn: [14, 10, 0.5], window: 'non-peak', date: '2026-11-01'});
  assert.equal(ss.tier, 'small-standard');
  assert.equal(ss.baseFeeUsd, 3.54);

  const gb = platformFeeProfile('amazon', {site: 'GB', salePrice: 30, weightKg: 0.5});
  assert.equal(gb.referralPct, null);
  assert.equal(gb.fulfillment, null);
  const ttId = platformFeeProfile('tiktok', {site: 'ID', salePrice: 10, weightKg: 0.5});
  assert.equal(ttId.referralPct, null);
  assert.equal(ttId.fulfillment, null);
  assert.equal(targetCostOf({platform: 'tiktok', site: 'GB', price: 20, currency: 'GBP'}).ok, false);
  assert.equal(walmartFulfillment({weightLb: 35}).ok, false);
});

test('judgeRisk 识别 normalized active/pending；uspto 离线短路；restock 负日销归 null', async () => {
  const risk = judgeRisk([{publicationNo: 'US1234567B2', legalStatus: {bucket: 'active'}}], {dataAvailable: true});
  assert.equal(risk.riskLevel, 'high');
  const tm = await searchTrademarks({mark: 'TestBrand'});
  assert.equal(tm.skipped, true);
  const rp = planRestock({monthlySales: -30, unitLandedCost: 5, budget: 500});
  assert.equal(rp.safetyStock ?? null, null);
});
