// phase2-mcp-cli-hardening.test.mjs — MCP & CLI 接口硬化与数据契约回归测试（全离线）
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {offlineEnv} from './_offline.mjs';

const tmp = offlineEnv();

const {num} = await import('../platforms/core/schema.mjs');
const {fromProductDetail, productFromDetail} = await import('../programs/select/adapters/amazon-helpers.mjs');
const {fromCategoryTrend, fromCategorySearch} = await import('../platforms/amazon/catalog.mjs');
const {fromProductSearch} = await import('../platforms/amazon/product.mjs');
const {adShareOfTerm, adShareOf, parseCategoryTrend} = await import('../programs/blueocean/rules.mjs');
const {startRun, stats, recordCliConsumed, chargeCli} = await import('../platforms/core/budget-core.mjs');
const {rawHasData, countOf} = await import('../audit/parse-verify-core.mjs');
const {readPatentDetailCache, writePatentDetailCache, readPatentSearchCache, writePatentSearchCache} =
  await import('../compliance/patent-cache.mjs');
const {isErrorReusePayload, writeDetailCache, readDetailCache} = await import('../programs/blueocean/reuse-cache.mjs');
const {createQuoteFrom} = await import('../economics/supply-join/quote-detail.mjs');

test('schema.num: 空白、纯货币符号、带空格哨兵一律返回 null', () => {
  assert.equal(num('   '), null);
  assert.equal(num('$'), null);
  assert.equal(num(' -1 '), null);
  assert.equal(num(' -9999 '), null);
  assert.equal(num('$1,234.50'), 1234.5);
  assert.equal(num(0), 0);
});

test('amazon-helpers: dimsCm 哨兵全负返回 null；非 US 站点币种与域名正确', () => {
  const det = fromProductDetail({
    data: {
      asin: 'B0TEST0001',
      package_size_cm: ['-1', '-1', '-1'],
      profit_rate: -9999,
      seller_count: -1,
      variation_count: -999,
    },
  });
  assert.equal(det.dimsCm, null);
  assert.equal(det.profitRate, null);
  assert.equal(det.sellerCount, null);
  assert.equal(det.variationCount, null);

  const gb = productFromDetail({data: {asin: 'B0TEST0002', price: 19.99, seller_name: 'ShopGB'}}, {site: 'GB'});
  assert.equal(gb.currency, 'GBP');
  assert.equal(gb.url, 'https://www.amazon.co.uk/dp/B0TEST0002');
  assert.equal(gb.buyboxSeller, 'ShopGB');
});

test('adShareOfTerm: derivedCvr=0.8 (0.8%) 按百分数点计算，不缩小 100 倍', () => {
  // 0.65 / 0.008 / 25 = 325%
  const out = adShareOfTerm({recommendedBid: 0.65, derivedCvr: 0.8}, 25);
  assert.ok(out);
  assert.equal(out.pct, 325);
  assert.equal(adShareOf({keywords: {cpc: 0.65, purchaseCvr: 0.8}}, 25, {cvrIsPct: true}), 325);
  assert.equal(adShareOf({keywords: {cpc: 0.65, purchaseCvr: 0.8}}, 25), 3.3);
});

test('parseCategoryTrend 与 fromCategoryTrend: 过滤 -1 哨兵点', () => {
  const p = parseCategoryTrend(
    {data: ['202608', 120, '202609', -1, '202610', 150]},
    {now: new Date('2026-12-30T00:00:00Z')},
  );
  assert.equal(p.seriesPoints.length, 2);
  assert.ok(p.seriesPoints.every((x) => x.value >= 0));

  const flat = fromCategoryTrend({data: ['202608', 120, '202609', -1, '202610', 150]});
  assert.equal(flat.points.length, 2);
  assert.ok(flat.points.every((x) => x.value >= 0));
});

test('platforms/amazon 列表解析器区分无数据与报错字符串', () => {
  assert.deepEqual(fromCategorySearch('No data available.', {site: 'US'}).categories, []);
  assert.throws(
    () => fromProductSearch("An error occurred invoking 'product_search'.", {site: 'US'}),
    /返回非数组字符串/,
  );
});

test('recordCliConsumed: -9999 按 0 结算；null/空串不覆盖预估；skipProvisionalAdjust 保留 MCP 兜底扣账', () => {
  startRun({label: 'phase2-cli-consumed', maxCalls: 20, creditBudget: 500, noCreditCap: true});
  chargeCli('UnknownTestEp');
  const before = stats().creditUsedMeasured;
  assert.ok(before > 0);

  // -9999 哨兵 = 0 消耗，扣回预估
  recordCliConsumed('UnknownTestEp', -9999, {ok: true});
  assert.equal(stats().creditUsedMeasured, 0);

  // null / 空串不改写预估
  chargeCli('UnknownTestEp');
  const mid = stats().creditUsedMeasured;
  recordCliConsumed('UnknownTestEp', null, {ok: true});
  assert.equal(stats().creditUsedMeasured, mid);
  recordCliConsumed('UnknownTestEp', '', {ok: true});
  assert.equal(stats().creditUsedMeasured, mid);

  // skipProvisionalAdjust=true 时不冲销
  recordCliConsumed('UnknownTestEp', 1, {ok: true, skipProvisionalAdjust: true});
  assert.equal(stats().creditUsedMeasured, mid);
});

test('parse-verify-core: 识别暂无相关数据、quota 提示；dataAvailable=false 时 countOf 为 0', () => {
  assert.equal(rawHasData('暂无相关数据'), false);
  assert.equal(rawHasData('please input keyword'), false);
  assert.equal(rawHasData('insufficient request quota'), false);
  assert.equal(rawHasData('积分不足，请充值'), false);
  assert.equal(countOf({dataAvailable: false, error: 'boom', note: 'x'}), 0);
});

test('patent-cache & reuse-cache: 共享磁盘缓存隔离且拒写错误字符串', () => {
  assert.ok(tmp);
  const pubNo = 'USD9999999S1';
  writePatentDetailCache(pubNo, "An error occurred invoking 'patent_request'.");
  assert.equal(readPatentDetailCache(pubNo), null);

  writePatentDetailCache(pubNo, {data: {publication_no: pubNo, legal_status: 1}});
  const detailHit = readPatentDetailCache(pubNo, {now: Date.now() + 45 * 86400000});
  assert.ok(detailHit, '过期专利 45 天内应命中 90 天 TTL 缓存');

  const searchArgs = {keyword: 'test widget', country: ['US']};
  writePatentSearchCache('patent_search_from_keyword', searchArgs, 'No data available.');
  assert.equal(readPatentSearchCache('patent_search_from_keyword', searchArgs), null);
  writePatentSearchCache('patent_search_from_keyword', searchArgs, {data: [{publication_no: pubNo}]});
  assert.equal(readPatentSearchCache('patent_search_from_keyword', searchArgs)?.data?.length, 1);

  assert.equal(isErrorReusePayload('No data available.'), true);
  assert.equal(isErrorReusePayload('暂无相关数据'), true);
  const repoTmp = mkdtempSync(join(tmpdir(), 'sorftime-reuse-'));
  try {
    writeDetailCache(repoTmp, 'US', 'B0ERR00001', "An error occurred invoking 'product_detail'.");
    assert.equal(readDetailCache(repoTmp, 'US', 'B0ERR00001', {days: 7}), null);
  } finally {
    rmSync(repoTmp, {recursive: true, force: true});
  }
});

test('quote-detail: 连续 3 次暂无相关数据提前止损且默认单源上限 5 条', async () => {
  startRun({label: 'phase2-quote-stop', maxCalls: 20, noCreditCap: true});
  let calls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls += 1;
    const req = JSON.parse(init.body);
    return new Response(
      `data: ${JSON.stringify({jsonrpc: '2.0', id: req.id, result: {content: [{type: 'text', text: '暂无相关数据'}]}})}\n\n`,
      {status: 200},
    );
  };
  try {
    const seen = {
      detailDuplicate: 0,
      detailAttempted: 0,
      detailNoData: 0,
      detailBadReply: 0,
      detailEmpty: 0,
      detailCallError: 0,
      moq: null,
    };
    const quoteFrom = createQuoteFrom({
      seen,
      detailTried: new Set(),
      detailRejected: new Set(),
      screenState: {matchedOffers: new Map(), manualLeads: []},
      log: [],
      logFn: () => {},
      purchase: {quoteQty: 100},
      product: {title: 'Test Product'},
      marketRec: {},
      opts: {quantity: 100},
    });
    const cands = [1, 2, 3, 4, 5, 6].map((i) => ({productId: `1000${i}`, title: `Offer ${i}`}));
    const q = await quoteFrom(cands, 'image');
    assert.equal(q, null);
    assert.equal(calls, 3);
    assert.equal(seen.detailNoData, 3);
  } finally {
    globalThis.fetch = origFetch;
  }
});
