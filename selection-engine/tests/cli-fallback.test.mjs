// cli-fallback.test.mjs — MCP 挂了用 CLI 兜底：字段转成 MCP 形状、分→主币种换算、留痕标明来源、没兜底的照旧报错。
// 全程离线：MCP 用假 fetch 抛错，CLI 用 SORFTIME_CLI_ENTRY 指到一个只打印 JSON 的假入口。
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {offlineEnv, fakeMcp} from './_offline.mjs';

const tmp = offlineEnv();

// 假 CLI 入口：按真实 sorftime-cli 1.8.7 形状返回（非 JP 站金额/CPC 为分，CpcRange 逗号分隔分值）
const cliEntry = join(mkdtempSync(join(tmp, 'cli-')), 'fake-cli.mjs');
writeFileSync(
  cliEntry,
  `const endpoint = process.argv[3];
const rawArgs = JSON.parse(process.argv[4] || '{}');
const domain = Number(process.argv[6] || 1);
const bodies = {
  ProductSearch: {Code: 0, Data: {Page: rawArgs.Page ?? 0, PageCount: 5, Products: [{Asin: 'B0X', Title: 'X', Price: domain === 7 ? 1999 : 1999, ListPrice: 2499, Coupon: 300, ListingSalesVolumeOfMonth: 123, ListingSalesOfMonth: 245677, Ratings: 4.5, RatingsCount: 77, BuyboxSeller: 'S', OnlineDate: '2026-01-01', Category: 'Kitchen', BsrCategory: [['Home', 'home', 12]], Rank: 5555, Season: '均衡'}]}},
  KeywordRequest: {Code: 0, Data: {Keyword: 'yoga mat', SearchVolume: 54543, Rank: 12, Cpc: 45, CpcRange: '34,56', SearchConversionRateD90: 3.5, Top3asin: ['A1']}},
};
console.log(JSON.stringify(bodies[endpoint] ?? {Code: 0, Data: null}));
`,
);
process.env.SORFTIME_CLI_ENTRY = cliEntry;
delete process.env.SORFTIME_OFFLINE;

const {callTool} = await import('../platforms/core/mcp.mjs');
const {fromProductSearch} = await import('../platforms/amazon/product.mjs');
const {fromKeywordDetail} = await import('../platforms/amazon/keyword.mjs');
const {runFallback} = await import('../platforms/core/fallback.mjs');

test('MCP 非瞬态错误：product_search 走 CLI 兜底，金额分转美元、页码用 Page、子排名取 BsrCategory', async () => {
  fakeMcp(() => {
    throw new Error('MCP错误 product_search: unsupported');
  });
  const res = await callTool('product_search', {keyword: 'storage organizer', amz_site: 'US', page: 3});
  assert.equal(res.page, 3, '分页参数必须映射为 Page 而不是 PageIndex');
  assert.equal(res.data.length, 1);
  assert.equal(res.data[0].asin, 'B0X');
  assert.equal(res.data[0].price, 19.99);
  assert.equal(res.data[0].list_price, 24.99);
  assert.equal(res.data[0].coupon, 3);
  assert.equal(res.data[0].monthly_sales_amount, 2456.77);
  assert.equal(res.data[0].subcategory_rank, 12);
  assert.equal(res.data[0].monthly_sales_volume, 123);
  assert.equal(res.data[0].buybox_seller, 'S');
  const parsed = fromProductSearch(res, {site: 'US'});
  assert.equal(parsed.products[0].id, 'B0X');
  assert.equal(parsed.products[0].price, 19.99);
  const raw = readFileSync(process.env.SORFTIME_RAW_LOG, 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.ok(raw.some((x) => x.tool === 'cli-fallback:product_search' && String(x.cause).includes('unsupported')));
});

test('JP 站 CLI 兜底不做 ÷100（日元无分位）', async () => {
  const res = await runFallback('product_search', {keyword: 'tea', amz_site: 'JP'});
  assert.equal(res.data[0].price, 1999);
});

test('MCP 把错误当正文返回：keyword_detail 走 CLI 兜底并把 Cpc/CpcRange 分转美元', async () => {
  fakeMcp(() => "An error occurred invoking 'keyword_detail'.");
  const res = await callTool('keyword_detail', {keyword: 'yoga mat', keyword_support_site: 'US'});
  assert.equal(res.data.keyword, 'yoga mat');
  assert.equal(res.data.monthly_search_volume, 54543);
  assert.equal(res.data.cpc, 0.45);
  assert.equal(res.data.cpc_range, '0.34-0.56');
  const parsed = fromKeywordDetail(res, {keyword: 'yoga mat'});
  assert.equal(parsed.keywords?.monthlySearchVolume ?? parsed.monthlySearchVolume, 54543);
  assert.equal(parsed.keywords?.cpc, 0.45);
});

test('瞬态网络抖动（ECONNRESET/terminated）：MCP 先原样抛出让 guardedCall 重试，不直接跳 25 分 CLI 兜底', async () => {
  fakeMcp(() => {
    throw new Error('ECONNRESET');
  });
  await assert.rejects(() => callTool('product_search', {keyword: 'x', amz_site: 'US'}), /ECONNRESET/);
  fakeMcp(() => {
    throw new TypeError('terminated');
  });
  await assert.rejects(() => callTool('product_search', {keyword: 'x', amz_site: 'US'}), /terminated/);
});

test('没有兜底的工具：照旧把 MCP 错误抛出去，不装成功', async () => {
  fakeMcp(() => {
    throw new Error('MCP错误 category_report: fail');
  });
  await assert.rejects(() => callTool('category_report', {node_id: '3744031'}), /fail/);
});

test('兜底也失败：错误里同时保留 MCP 原因和 CLI 失败原因', async () => {
  fakeMcp(() => {
    throw new Error('MCP错误 product_search: fail');
  });
  process.env.SORFTIME_CLI_ENTRY = join(tmp, 'no-such-cli.mjs');
  await assert.rejects(() => callTool('product_search', {keyword: 'x'}), /CLI 兜底也失败/);
  process.env.SORFTIME_CLI_ENTRY = cliEntry;
});
