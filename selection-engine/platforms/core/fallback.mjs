// @ts-check
// core/fallback.mjs — MCP 不可用时的 CLI 兜底（只覆盖字段能一一对上的接口）
//
// CLI 和 MCP 同源但字段名不同（CLI 是 PascalCase，MCP 是 snake_case），
// 而且不少接口形状差很多。这里只接"字段能明确对上"的：
//   product_search   ↔ CLI ProductSearch
//   keyword_detail   ↔ CLI KeywordRequest
// 兜底结果会转换成 MCP 的形状，再走原来的解析器；来源会写进 demo_raw（tool: cli-fallback:*）。
// 分层（2026-12-28）：budget-core ← cli ← fallback ← mcp ← budget 单向下行；cli 不再反向依赖 mcp，
// 这里仍按需动态加载 cli，避免加载期副作用。

import {NULLISH} from './schema.mjs';

const rename = (row, table) => {
  const out = {};
  for (const [from, to] of Object.entries(table)) if (row?.[from] !== undefined) out[to] = row[from];
  return out;
};

const PRODUCT_SEARCH_FIELDS = {
  Asin: 'asin',
  ParentAsin: 'parent_asin',
  Title: 'title',
  SubTitle: 'sub_title',
  Brand: 'brand',
  Photo: 'main_image',
  Price: 'price',
  ListPrice: 'list_price',
  Coupon: 'coupon',
  ListingSalesVolumeOfMonth: 'monthly_sales_volume',
  ListingSalesOfMonth: 'monthly_sales_amount',
  ListingSalesVolumeOfYear: 'yearly_sales_volume',
  Ratings: 'ratings',
  RatingsCount: 'rating_count',
  APlus: 'a_plus',
  HasVideo: 'has_video',
  HasBrandStore: 'has_brand_store',
  ProductBadge: 'badges',
  VariationASINCount: 'variation_count',
  SellerCount: 'seller_count',
  BuyboxSeller: 'buybox_seller',
  OnlineDate: 'online_date',
  Category: 'category',
  BsrCategory: 'sub_category',
  Rank: 'subcategory_rank',
  Season: 'peak_season',
};

const KEYWORD_FIELDS = {
  Keyword: 'keyword',
  KeywordCNName: 'keyword_cn_name',
  Images: 'images',
  Rank: 'weekly_search_rank',
  RankChangeOfWeekly: 'rank_change_of_weekly',
  Update: 'update',
  SearchVolume: 'monthly_search_volume',
  SearchConversionRate: 'search_conversion_rate',
  SearchConversionRateD90: 'search_conversion_rate_90d',
  ClickConversionRateD90: 'click_conversion_rate_90d',
  ClickOf90D: 'click_90d',
  SalesVolumeOf90D: 'sales_volume_90d',
  WordCount: 'word_count',
  Cpc: 'cpc',
  CpcRange: 'cpc_range',
  ShareClickRate: 'share_click_rate',
  ShareConversionRate: 'share_conversion_rate',
  Top3asin: 'top3_asin',
  Top3Brand: 'top3_brand',
  Top3Category: 'top3_category',
  Season: 'peak_season',
  SearchResultProductStats: 'search_result_product_stats',
  AssociatedWithCategory: 'associated_with_category',
  AssociatedWithCategoryDetail: 'associated_with_category_detail',
  SearchVolumeYearly: 'search_volume_yearly',
  PageEstimateDailySales: 'page_estimate_daily_sales',
  PageEstimateAdBudget: 'page_estimate_ad_budget',
  CPO: 'cpo',
  CPORange: 'cpo_range',
  PitCompetitionOfFP: 'pit_competition_of_fp',
  KeywordCategory: 'keyword_category',
  TheoreticalACOSD90: 'theoretical_acos_90d',
  ProductCount: 'product_count',
};

/** MCP 参数 → CLI 参数（CLI 用 PascalCase） */
/** CLI 金额字段（非日本站为分）→ 主币种单位 */
const minorToMajor = (v, site = 'US') => {
  if (v === null || v === undefined || v === '') return v;
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  if (NULLISH.has(n) || n < 0) return null;
  if (String(site).toUpperCase() === 'JP') return n;
  return Math.round(n) / 100;
};
/** CLI CpcRange 逗号分值 "34,56" → MCP 短横线美元串 "0.34-0.56" */
const minorRangeToMajor = (v, site = 'US') => {
  if (typeof v !== 'string') return v;
  const parts = v.split(/[,-]/).map((s) => s.trim());
  if (parts.length !== 2) return v;
  const a = minorToMajor(parts[0], site);
  const b = minorToMajor(parts[1], site);
  if (typeof a !== 'number' || typeof b !== 'number') return v;
  return `${a}-${b}`;
};
const PRODUCT_SEARCH_ARGS = {
  keyword: 'Keyword',
  node_id: 'NodeId',
  asin: 'Asin',
  brand: 'Brand',
  seller_name: 'SellerName',
  seller_id: 'SellerId',
  page: 'Page',
  price_range_min: 'PriceRangeMin',
  price_range_max: 'PriceRangeMax',
  month_sale_volume_range_min: 'MonthSaleVolumeRangeMin',
  month_sale_volume_range_max: 'MonthSaleVolumeRangeMax',
  star_range_min: 'StarRangeMin',
  star_range_max: 'StarRangeMax',
  comment_count_range_min: 'CommentCountRangeMin',
  comment_count_range_max: 'CommentCountRangeMax',
  online_date_range_min: 'OnlineDateRangeMin',
  online_date_range_max: 'OnlineDateRangeMax',
  sub_category_rank_range_min: 'SubCategoryRankRangeMin',
  sub_category_rank_range_max: 'SubCategoryRankRangeMax',
  variation_count_range_min: 'VariationCountRangeMin',
  variation_count_range_max: 'VariationCountRangeMax',
  attribute_name: 'AttributeName',
  peak_selling_season: 'PeakSellingSeason',
  shipping_type: 'ShippingType',
};

function toCliArgs(args, table) {
  const out = {};
  for (const [from, to] of Object.entries(table)) if (args?.[from] !== undefined) out[to] = args[from];
  return out;
}

export const FALLBACKS = {
  product_search: {
    endpoint: 'ProductSearch',
    siteOf: (args) => args.amz_site ?? 'US',
    args: (args) => toCliArgs(args, PRODUCT_SEARCH_ARGS),
    from: (data, args = {}) => {
      const site = args.amz_site ?? 'US';
      const products = Array.isArray(data?.Products) ? data.Products : [];
      return {
        data: products.map((p) => {
          const row = rename(p, PRODUCT_SEARCH_FIELDS);
          if (row.price !== undefined) row.price = minorToMajor(row.price, site);
          if (row.list_price !== undefined) row.list_price = minorToMajor(row.list_price, site);
          if (row.monthly_sales_amount !== undefined)
            row.monthly_sales_amount = minorToMajor(row.monthly_sales_amount, site);
          if (typeof row.coupon === 'number' && row.coupon > 0) row.coupon = minorToMajor(row.coupon, site);
          // CLI Rank 是大类目 BSR；细分类目排名在 BsrCategory[0][2]
          const subRank = Array.isArray(p?.BsrCategory?.[0]) ? p.BsrCategory[0][2] : undefined;
          if (subRank !== undefined) row.subcategory_rank = subRank;
          return row;
        }),
        page: data?.Page ?? null,
        page_count: data?.PageCount ?? null,
      };
    },
  },
  keyword_detail: {
    endpoint: 'KeywordRequest',
    siteOf: (args) => args.keyword_support_site ?? 'US',
    args: (args) => ({Keyword: args.keyword}),
    from: (data, args = {}) => {
      const site = args.keyword_support_site ?? 'US';
      const row = rename(Array.isArray(data) ? data[0] : data, KEYWORD_FIELDS);
      if (row.cpc !== undefined) row.cpc = minorToMajor(row.cpc, site);
      if (row.cpc_range !== undefined) row.cpc_range = minorRangeToMajor(row.cpc_range, site);
      return {data: row};
    },
  },
};

export function fallbackFor(tool) {
  return FALLBACKS[tool] ?? null;
}

/**
 * 跑一次 CLI 兜底，返回 MCP 形状的响应。
 * @param {string} tool
 * @param {object} args MCP 参数
 * @param {{call?:Function}} [opts] call 注入（测试用）
 */
export async function runFallback(tool, args, {call = null} = {}) {
  const fb = FALLBACKS[tool];
  if (!fb) throw new Error(`没有 CLI 兜底：${tool}`);
  const {cliCall, domainFor} = await import('./cli.mjs');
  const site = fb.siteOf(args);
  const domain = domainFor('amazon', site);
  const body = (call ?? cliCall)(fb.endpoint, fb.args(args), {
    domain,
    platform: 'amazon',
    site,
    timeoutMs: 240000,
    skipCharge: true,
    fallbackFromTool: tool,
  });
  const data = body?.Data ?? body?.data;
  if (data === undefined || data === null) throw new Error(`CLI 兜底 ${fb.endpoint} 没有返回 Data`);
  return fb.from(data, args);
}
