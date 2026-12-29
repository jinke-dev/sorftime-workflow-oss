// profile.mjs — 蓝海选品的用户画像（2026-12-11 用户定调：动态，不写死新手/老手）
//
// 原则：
//   1. 用户没说能力 = 没有。没供应链就按现货、小 MOQ；没设计就不改款；没认证就不碰认证品。
//   2. 用户没说预算 = 最低档（首批 5000 元 + 广告 2000 元，自定线，可改）。
//   3. 用户没说经验 = 没做过；没说风险 = 保守。
//   4. 重量/变体数字是「资金底线基准」不是全员死上限（2026-12-24 用户定调）：钱最少的人也能做的兜底起点
//      （重量 2kg、变体 ≤6），资金往上走时自动从底线往上放宽（资金分界与上浮档数值为自定线）；
//      资金再少也不跌破兜底线；卖家显式指定数字时听卖家的。
//   5. 画像只改"怎么筛"，不改"从哪拿货"：美英德仍然只从隐赚指数来。
//
// 输出两层：
//   profile：画像本身 + assumptions（哪些是默认的，报告要写出来）
//   policy：画像算出来的选品参数（价格带、重量、MOQ、认证、毛利线、候选数、测试方案）

export const PROFILE_DEFAULTS = Object.freeze({
  budget: {firstOrderCny: 5000, adCny: 2000},
  capabilities: {supplyChain: false, design: false, content: false, certification: false},
  experience: 'none',
  risk: 'conservative',
  // maxWeightKg=2 为 2026-12-24 用户批准的重量兜底线（原 1kg）；maxVariationCount=6 为变体兜底线。
  // 这两个值是“最低档基准起点”，实际未显式指定时由 baselineConstraintsForBudget 按资金上浮。
  constraints: {maxWeightKg: 2, moqMax: 200, noCertification: true, maxVariationCount: 6},
  goals: {minMarginPct: 20},
  test: {units: 100, days: 21, stopSellThroughPct: 30},
});

/** 没说可以做就默认不做。卖家在画像里明确说“可以做XX”才逐项解锁。 */
export const DEFAULT_BLOCKED_TABOOS = Object.freeze(['electronics', 'adult', 'drug', 'pesticide', 'bulky']);

/** 报告和画像卡使用的中文名；内部键和解析规则共用同一套拼写。 */
export const TABOO_LABELS = Object.freeze({
  food_contact: '食品接触',
  electronics: '带电/电池',
  kids: '儿童用品',
  liquid: '液体/化妆品',
  powder: '粉末/化学品',
  weapon: '枪械/防身',
  adult: '成人用品',
  drug: '药品/保健品',
  pesticide: '农药',
  bulky: '大件/重货',
});

/** 标题命中规则。默认禁区只用于画像筛选，不是平台禁售结论。 */
export const TABOO_RE = Object.freeze({
  food_contact: /食品|food|杯|碗|餐具|菜板|砧板|cutting board|chopping board|托盘|coffee|茶/i,
  electronics:
    /带电|电池|充电|电子|电器|电动|插电|电源|蓝牙|wi-?fi|灯|\b(?:electronics?|electric(?:al)?|batter(?:y|ies)|rechargeable|cordless|charger|charging|usb|led|lamp|lantern|lightbulb|flashlight|headlamp|power bank|bluetooth|speaker|headphones?|earbuds?)\b/i,
  kids: /儿童|婴儿|宝宝|玩具|\b(?:kids?|children|child|baby|toys?)\b/i,
  liquid: /液体|化妆|护肤|香水|liquid|cosmetic|serum/i,
  powder: /粉末|化学|胶水|powder|resin|epoxy/i,
  weapon: /枪|弹药|防身|警械|\b(?:knives|knife|blades?|sharp)\b/i,
  adult:
    /成人用品|成人玩具|成人情趣|情趣|性用品|避孕套|自慰|飞机杯|性玩具|成人(?:器具|器)|(?:adult|sex)\s*(?:toys?|products?|novelt(?:y|ies))|erotic|dildo|vibrator|condoms?/i,
  drug: /药品|药物|医药|处方药|非处方药|药膏|药水|药片|药丸|胶囊|药品级|保健品|膳食补充剂|补充剂|维生素|止痛药|退烧药|感冒药|\b(?:medicine|medication|pharmaceuticals?|prescription|supplements?|vitamins?|pills?|tablets?|capsules?|probiotics?|pain relief)\b/i,
  pesticide:
    /农药|杀虫[药剂]?|除草剂?|杀菌剂|灭鼠|灭蚊|驱蚊|防蚊|驱虫[剂药]?|杀虫灯|诱虫|粘虫|\b(?:pesticides?|herbicides?|insecticides?|fungicides?|rodenticides?|weed killers?|bug sprays?|insect repellents?|mosquito repellents?)\b/i,
  bulky:
    /大件|重货|家具|沙发|床垫|衣柜|跑步机|\b(?:furniture|sofa|couch|mattress|wardrobe|bookcase|bookshelf|treadmill|elliptical|exercise bike)\b/i,
});

const BULKY_SCENE_EXCLUDE_RE =
  /\b(?:for\s+(?:the\s+)?(?:couch|sofa|bookshelf|bookcase|furniture|bed|mattress)|(?:couch|sofa)\s+(?:cup\s+holder|caddy|tray|armrest|organi[sz]er|cover|slipcover|blanket|throw|pillow|cushion|coasters?|pocket|remote\s+holder)|(?:bookshelf|bookcase)\s+(?:photo\s+album|scrapbook|decor|speaker|bookend|organi[sz]er|light|vase|lamp|box|planter|figurine|gift|album|puzzle|miniature)|(?:under|behind|beside)\s+(?:the\s+)?(?:couch|sofa|bed))\b/i;

/** 单个标题是否命中某画像禁忌（对 bulky 排除“for couch / bookshelf photo album”等场景修饰语误伤） */
export function titleHitsTaboo(tabooKey, title = '') {
  const text = String(title ?? '');
  const re = TABOO_RE[tabooKey];
  if (!re || !re.test(text)) return false;
  if (tabooKey === 'bulky' && BULKY_SCENE_EXCLUDE_RE.test(text)) {
    const stripped = text.replace(BULKY_SCENE_EXCLUDE_RE, ' ');
    return re.test(stripped);
  }
  return true;
}

const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[%,$¥€£]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const bool = (v, dflt = false) =>
  v === null || v === undefined ? dflt : v === true || v === 1 || v === '1' || v === 'true' || v === 'yes';

/**
 * 资金底线基准 → 动态默认上限。
 * 用户定调部分（2026-12-24）：重量/变体是“最低档资金兜底线”而非全员死上限，要从底线往上动态变；
 * 重量底线 1kg→2kg 经用户批准，变体底线 6 保持；资金再少不破底线，显式参数优先。
 * 自定线部分（具体阶梯阈值与档位数字由实现拟定，可用 --max-weight-kg / --max-variations 显式覆盖）：
 * 阶梯（人民币资金）：
 *   < 20 万（含默认最低档与 10 万预算）：重量 2kg、变体 6（10 万预算不多放变体，避免摊薄压货）；
 *   20–30 万：重量 3kg、变体 8；
 *   ≥ 30 万：重量 5kg、变体 12。
 * @param {{firstOrderCny?:number|null, totalCny?:number|null, capitalCny?:number|null, commercialBudgetCny?:number|null}} budget
 */
export function baselineConstraintsForBudget(budget = {}) {
  const cny = Math.max(
    0,
    num(budget.firstOrderCny) ?? 0,
    num(budget.totalCny) ?? 0,
    num(budget.capitalCny) ?? 0,
    num(budget.commercialBudgetCny) ?? 0,
  );
  if (cny >= 300000) return {maxWeightKg: 5, maxVariationCount: 12, label: `资金 ¥${cny}（30 万+）`};
  if (cny >= 200000) return {maxWeightKg: 3, maxVariationCount: 8, label: `资金 ¥${cny}（20–30 万）`};
  return {maxWeightKg: 2, maxVariationCount: 6, label: cny > 0 ? `资金 ¥${cny}（不足 20 万）` : '未给资金/最低兜底档'};
}

/**
 * 归一化画像：缺什么补什么，并记下"哪些是默认"。
 * @param {object} input
 * @returns {{profile:object, policy:object, assumptions:string[]}}
 */
export function buildProfile(input = {}) {
  const b = input.budget ?? {};
  const c = input.capabilities ?? {};
  const k = input.constraints ?? {};
  const g = input.goals ?? {};
  const t = input.test ?? {};
  const assumptions = [];

  // 默认先禁五类；卖家明确说可以做哪类，只解锁那一类。明确说“不做”的优先级高于解锁。
  const allowedSet = new Set(Array.isArray(input.allowedTaboos) ? input.allowedTaboos : []);
  const explicitTaboos = new Set(Array.isArray(input.taboos) ? input.taboos : []);
  const blockedSet = new Set([...DEFAULT_BLOCKED_TABOOS, ...explicitTaboos]);
  for (const key of [...blockedSet]) {
    if (allowedSet.has(key) && !explicitTaboos.has(key)) blockedSet.delete(key);
  }
  const allowedTaboos = [...allowedSet].filter((key) => !explicitTaboos.has(key));

  const capabilities = {
    supplyChain: bool(c.supplyChain, PROFILE_DEFAULTS.capabilities.supplyChain),
    design: bool(c.design, PROFILE_DEFAULTS.capabilities.design),
    content: bool(c.content, PROFILE_DEFAULTS.capabilities.content),
    certification: bool(c.certification, PROFILE_DEFAULTS.capabilities.certification),
  };
  for (const [key, label] of [
    ['supplyChain', '供应链'],
    ['design', '设计/改款'],
    ['content', '内容/拍摄'],
    ['certification', '认证'],
  ]) {
    if (!(key in c)) assumptions.push(`没说${label}能力，按没有`);
  }

  const firstOrderCny = num(b.firstOrderCny) ?? PROFILE_DEFAULTS.budget.firstOrderCny;
  const dynAdCny =
    firstOrderCny >= 200000
      ? 30000
      : firstOrderCny >= 100000
        ? 15000
        : firstOrderCny >= 30000
          ? 5000
          : PROFILE_DEFAULTS.budget.adCny;
  const dynUnits = firstOrderCny >= 200000 ? 200 : firstOrderCny >= 30000 ? 100 : 50;

  const budget = {
    firstOrderCny,
    adCny: num(b.adCny) ?? dynAdCny,
    ...(num(b.totalCny) !== null ? {totalCny: num(b.totalCny)} : {}),
  };
  if (num(b.firstOrderCny) === null) assumptions.push(`没说首批预算，按最低档 ¥${budget.firstOrderCny}`);
  if (num(b.adCny) === null) assumptions.push(`没说广告预算，按资金档估算 ¥${budget.adCny}`);

  // 能力自动解锁默认禁区（显式写入 input.taboos 的禁忌仍优先）
  if (capabilities.certification && !explicitTaboos.has('electronics')) {
    blockedSet.delete('electronics');
  }
  if (capabilities.supplyChain && budget.firstOrderCny >= 200000 && !explicitTaboos.has('bulky')) {
    blockedSet.delete('bulky');
  }

  const experience = ['none', 'some', 'pro'].includes(input.experience)
    ? input.experience
    : PROFILE_DEFAULTS.experience;
  if (!input.experience) assumptions.push('没说经验，按没做过');
  const risk = ['conservative', 'normal', 'aggressive'].includes(input.risk) ? input.risk : PROFILE_DEFAULTS.risk;
  if (!input.risk) assumptions.push('没说风险偏好，按保守');

  // 资金/变体/重量的底线基准随资金档往上动态抬升（未显式指定时）；显式给值永远优先
  // 透传原始 b 的 totalCny 等总资金字段，避免被上面的 budget 归一对象裁掉
  const dyn = baselineConstraintsForBudget({...b, firstOrderCny: budget.firstOrderCny});
  const constraints = {
    maxWeightKg: num(k.maxWeightKg) ?? dyn.maxWeightKg,
    moqMax: num(k.moqMax) ?? (capabilities.supplyChain ? 1000 : PROFILE_DEFAULTS.constraints.moqMax),
    noCertification: k.noCertification === undefined ? !capabilities.certification : bool(k.noCertification, true),
  };
  // 变体数：显式给数字按数字、显式说不限才是 null；没说时走资金档基准（兜底线 6，绝不低于 6）
  let maxVariationCount = dyn.maxVariationCount;
  if (Object.prototype.hasOwnProperty.call(k, 'maxVariationCount') && k.maxVariationCount !== undefined) {
    if (
      k.maxVariationCount === null ||
      k.maxVariationCount === '' ||
      /^(?:off|none|unlimited|不限|不限制)$/i.test(String(k.maxVariationCount))
    ) {
      maxVariationCount = null;
    } else {
      const n = Number(k.maxVariationCount);
      if (Number.isFinite(n) && n >= 0) maxVariationCount = Math.floor(n);
    }
  } else {
    assumptions.push(
      `没说最多变体数，按最多 ${maxVariationCount} 个（当前${dyn.label}档；兜底线 6 个随资金往上放宽，颜色、尺寸等所有子体都算）`,
    );
  }
  constraints.maxVariationCount = maxVariationCount;
  if (num(k.maxWeightKg) === null)
    assumptions.push(
      `没说重量上限，按当前资金档上限 ${constraints.maxWeightKg}kg（${dyn.label}；兜底线 2kg 随资金往上放宽）`,
    );
  if (num(k.moqMax) === null) assumptions.push(`没说起订量上限，按 ${constraints.moqMax} 件`);

  const goals = {minMarginPct: num(g.minMarginPct) ?? PROFILE_DEFAULTS.goals.minMarginPct};
  if (num(g.minMarginPct) === null) assumptions.push(`没说目标毛利，按 ${goals.minMarginPct}%`);

  const test = {
    units: num(t.units) ?? dynUnits,
    days: num(t.days) ?? PROFILE_DEFAULTS.test.days,
    stopSellThroughPct: num(t.stopSellThroughPct) ?? PROFILE_DEFAULTS.test.stopSellThroughPct,
  };
  if (num(t.units) === null) assumptions.push(`没说测试件数，按资金档估算 ${test.units} 件`);

  const profile = {
    site: String(input.site ?? 'US').toUpperCase(),
    budget,
    capabilities,
    experience,
    risk,
    constraints,
    goals,
    test,
    preferences: {...(input.preferences ?? {})},
    taboos: [...blockedSet],
    allowedTaboos,
    defaultBlockedTaboos: [...DEFAULT_BLOCKED_TABOOS],
  };
  const policy = policyOf(profile);
  return {profile, policy, assumptions};
}

/**
 * 画像 → 选品参数。都是自定线，可改。
 * @param {object} profile
 * @returns {object}
 */
export function policyOf(profile) {
  const c = profile.capabilities;
  const firstOrder = Number(profile.budget?.firstOrderCny) || 0;
  const pro = profile.experience === 'pro' || Boolean(c.supplyChain) || firstOrder >= 200000;
  const mid = !pro && firstOrder >= 30000;
  const highBudget = firstOrder >= 20000;
  const tier = pro ? 'pro' : mid ? 'mid' : 'newbie';
  const basePrice = tier === 'pro' ? {min: 30, max: 90} : tier === 'mid' ? {min: 25, max: 60} : {min: 18, max: 45};
  const baseReviewMax = tier === 'pro' ? 1500 : tier === 'mid' ? 1000 : 600;
  const reviewMax = c.content ? Math.round(baseReviewMax * 1.25) : baseReviewMax;
  const risk = profile.risk ?? 'conservative';
  const adShareMax = risk === 'aggressive' ? 45 : 35;
  const contrarianQuota = risk === 'aggressive' ? 8 : risk === 'conservative' ? 3 : 5;
  return {
    want: pro ? 10 : highBudget ? 5 : 3,
    priceMin: profile.preferences?.priceMin ?? basePrice.min,
    priceMax: profile.preferences?.priceMax ?? basePrice.max,
    reviewMax,
    // 2026-12-23 用户确认：月销硬门 ≥100（<100 淘汰）；>3000 不再自动淘汰，只打标签交竞争结构分析
    salesMin: 100,
    salesMax: null,
    ageMaxMonths: 24,
    ratingMin: c.design ? 3.3 : 3.8,
    feeShareMax: 35,
    adShareMax,
    top3Max: tier === 'pro' ? 60 : tier === 'mid' ? 50 : 45,
    headroomMin: tier === 'pro' ? 5 : tier === 'mid' ? 10 : 15,
    newFaceGate: tier !== 'pro',
    newFaceMonths: tier === 'pro' ? 24 : tier === 'mid' ? 15 : 12,
    contrarianQuota,
    maxWeightKg: profile.constraints.maxWeightKg,
    moqMax: profile.constraints.moqMax,
    maxVariationCount: profile.constraints.maxVariationCount,
    dropCertRequired: profile.constraints.noCertification,
    minMarginPct: profile.goals.minMarginPct,
    // 库存 0 只提醒、不硬砍：1688 的 0 可能是哨兵，要问供应商（2026-12-11 用户定调）
    requireStock: false,
    maxFirstOrderCny: profile.budget.firstOrderCny,
    testUnits: profile.test.units,
    testDays: profile.test.days,
    stopSellThroughPct: profile.test.stopSellThroughPct,
    outputMode: pro ? 'table' : 'card',
    // 有供应链的人可以接受更长的起订/改款；没供应链只做现货
    allowCustom: Boolean(c.supplyChain),
    allowDesign: Boolean(c.design),
    allowContent: Boolean(c.content),
    allowCertification: Boolean(c.certification),
  };
}
