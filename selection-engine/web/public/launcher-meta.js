// launcher-meta.js — 流水线平台/站点/策略元数据与 CLI 独有杀手锏配置（严格对齐 sites.mjs）

export const BUDGET_TIERS = [
  {cny: 30000, mode: '铺货', title: '小资金试水', sub: '约 3 万 · 轻测试'},
  {cny: 100000, mode: '精铺', title: '稳健选品', sub: '约 10 万 · 推荐'},
  {cny: 300000, mode: '精品', title: '大预算深耕', sub: '约 30 万 · 品质'},
];

export const AGENT_BRIDGE_ITEMS = [
  ['orchestrator', '总控编排 Agent'],
  ['selection', '全平台选品 Agent'],
  ['sourcing', '核价寻源 Agent'],
  ['patent', '专利排雷 Agent'],
  ['insight', '原声诊断 Agent'],
];

export const CLI_DIVE_EXTRAS = [
  ['imageSimilar', 'image-similar', '以图找同款', '主图搜同款约 5 分钟，比按词准'],
  ['buyerQuestions', 'buyer-questions', 'Alexa 买家提问', '采买前高频问题（CLI 独有）'],
  ['salesHistory', 'sales-history', '官方逐日销量', '与估算月销分口径对比（CLI 独有）'],
  ['brandProfile', 'brand-profile', '品牌画像', '看品牌在售规模与铺货类目'],
];

export const SITE_LABELS = {
  US: '美国',
  GB: '英国',
  DE: '德国',
  JP: '日本',
  CA: '加拿大',
  FR: '法国',
  IT: '意大利',
  ES: '西班牙',
  MX: '墨西哥',
  AU: '澳洲',
  IN: '印度',
  BR: '巴西',
  AE: '阿联酋',
  SA: '沙特',
  SG: '新加坡',
  MY: '马来',
  TH: '泰国',
  VN: '越南',
  PH: '菲律宾',
  ID: '印尼',
  TW: '台湾',
  EU: '欧洲',
};

export const CROSS_PLAT_META = {
  amazon: {
    label: 'Amazon 其余站',
    shortLabel: 'Amazon',
    defaultSite: 'JP',
    sites: ['JP', 'CA', 'FR', 'IT', 'ES', 'MX', 'AU', 'IN', 'BR', 'AE', 'SA'],
    diveSites: ['US', 'GB', 'DE', 'JP', 'CA', 'FR', 'IT', 'ES', 'MX', 'AU', 'IN', 'BR', 'AE', 'SA'],
    samples: [
      ['', '留空自动抽词'],
      ['kitchen organizer', '厨房收纳'],
      ['pet supplies', '宠物用品'],
    ],
    notes: [
      '✓ 非美/英/德自动走平台畅销榜取数',
      '✓ 非美元站点自动清除美元硬线防误杀',
      '✓ 跑完统一汇入「选品库 · 商品画廊」',
    ],
    strategies: [
      ['selection-blue-ocean', '小而美长尾', 'Top3 份额低、评论 ≤200 缝隙', 'globe'],
      ['selection-low-barrier', '低门槛轻小件', '重量轻、评论少，适合试水', 'blueocean'],
      ['selection-fast-turnover', '快周转新品', '上架 3–12 月、起量快', 'design'],
      ['selection-brand', '品牌精品深耕', '高客单高评分，看长期壁垒', 'cert'],
    ],
  },
  tiktok: {
    label: 'TikTok',
    shortLabel: 'TikTok Shop',
    defaultSite: 'US',
    sites: ['US', 'GB', 'JP', 'ID', 'TH', 'VN', 'MY', 'PH'],
    diveSites: ['US', 'GB', 'JP', 'ID', 'TH', 'VN', 'MY', 'PH'],
    samples: [
      ['', '留空扫热销榜'],
      ['hair clip', '发夹配饰'],
      ['car cleaner', '车载清洁'],
    ],
    notes: [
      '✓ 覆盖美/英/日/印尼/泰/越/马/菲 8 站',
      '✓ 自动串接带货达人或视频内容证据',
      '✓ 跑完统一汇入「选品库 · 商品画廊」',
    ],
    strategies: [
      ['tiktok-blue-ocean-creator', '蓝海 + 达人寻源', '畅销榜筛选并采带货达人线索', 'content'],
      ['selection-tiktok-trend', '趋势新品爆款', '首次曝光 1–9 个月起量品', 'design'],
      ['tiktok-video-selection', '视频带货选品', '自动拉取热门带货视频证据', 'globe'],
      ['tiktok-similar-product', '同款机会深挖', '必填方向词，盘点同款密度', 'dive', true],
    ],
  },
  temu: {
    label: 'Temu',
    shortLabel: 'Temu',
    defaultSite: 'US',
    sites: ['US', 'EU'],
    diveSites: ['US', 'EU'],
    samples: [
      ['', '留空扫畅销榜'],
      ['storage box', '收纳盒'],
      ['phone stand', '手机支架'],
    ],
    notes: [
      '✓ 覆盖美国 US 与欧洲 EU 两大官方站',
      '✓ 畅销榜高销低评初筛，不虚标缺失字段',
      '✓ 跑完统一汇入「选品库 · 商品画廊」',
    ],
    strategies: [
      ['temu-blue-ocean', 'Temu 蓝海选品', '评论 ≤500、评分 ≥4.0 默认线', 'globe'],
      ['temu-trend-selection', 'Temu 趋势新品', '上架 1–9 月、月销 ≥300', 'design'],
      ['temu-filter-scan', '低评高销快扫', '月销 ≥300 且评论 ≤200', 'dive'],
      ['temu-low-price-check', '低价带体检 ≤$5', '聚焦 ≤$5 跑量带竞争水位', 'supply'],
    ],
  },
  shopee: {
    label: 'Shopee',
    shortLabel: 'Shopee',
    defaultSite: 'SG',
    sites: ['SG', 'MY', 'TH', 'VN', 'PH', 'ID', 'TW', 'BR'],
    diveSites: ['SG', 'MY', 'TH', 'VN', 'PH', 'ID', 'TW', 'BR'],
    samples: [
      ['', '留空扫畅销榜'],
      ['organizer', '居家收纳'],
      ['tumbler', '保温水杯'],
    ],
    notes: [
      '✓ 覆盖新/马/泰/越/菲/印尼/台/巴 8 站',
      '✓ 非美元币种自动清美元硬线防误杀',
      '✓ 跑完统一汇入「选品库 · 商品画廊」',
    ],
    strategies: [
      ['shopee-blue-ocean', 'Shopee 蓝海选品', '评论 ≤500、评分 ≥4.0 默认线', 'globe'],
      ['shopee-trend-selection', 'Shopee 趋势新品', '上架 1–9 月、月销 ≥100', 'design'],
    ],
  },
  walmart: {
    label: 'Walmart',
    shortLabel: 'Walmart',
    defaultSite: 'US',
    sites: ['US'],
    diveSites: ['US'],
    samples: [
      ['', '留空按周榜词'],
      ['desk lamp', '桌面台灯'],
      ['trash can', '垃圾桶'],
    ],
    notes: [
      '✓ 直连 Walmart 美国站 Top100 榜单',
      '✓ 支持热词周榜发现，过滤品牌词',
      '✓ 跑完统一汇入「选品库 · 商品画廊」',
    ],
    strategies: [
      ['walmart-blue-ocean', 'Walmart 蓝海选品', '月销 ≥100 且评分 ≥4.0', 'globe'],
      ['walmart-trend-selection', 'Walmart 趋势选品', '月销 ≥300、评论 ≤500', 'design'],
      ['walmart-hot-keyword-scan', '热词周榜选品', '拉周榜热词再找细分类目', 'dive'],
    ],
  },
};

export const CP_SCALES = [
  {key: 'light', label: '轻量 · 3 类', markets: 3, max: 60},
  {key: 'std', label: '标准 · 5 类', markets: 5, max: 100},
  {key: 'deep', label: '深度 · 8 类', markets: 8, max: 180},
];
