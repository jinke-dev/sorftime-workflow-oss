// tests/phaseG-1688-pack-alignment.test.mjs — 1688 规格/套数对齐、引流价拦截与防重复乘件数回归测试（离线，0 积分）
import {test} from 'node:test';
import assert from 'node:assert/strict';
import './_fx.mjs';
import {offlineEnv} from './_offline.mjs';

offlineEnv();
const {extractPackCounts, isKitProduct, inferQuoteBasis, materialFit} = await import('../economics/quote-fit.mjs');
const {quoteGradeOf} = await import('../economics/quote-grade.mjs');
const {applyBGradeQuote} = await import('../economics/supply-join/b-grade.mjs');
const {computeLanded} = await import('../economics/supply-join/landed.mjs');
const {extractWeightKg} = await import('../economics/supply-join/attrs.mjs');

test('extractPackCounts 只认显式件数单位，不把型号/尺寸/容量当件数', () => {
  assert.deepEqual(extractPackCounts('N52 Neodymium Magnets 300 PCS Mixed 6 sizes 14mm 304 40oz 2026 3D'), [300]);
  assert.deepEqual(extractPackCounts('Set of 12 Silicone Muffin Cups 2026'), [12]);
  assert.deepEqual(extractPackCounts('300颗强磁钕铁硼圆片盒装'), [300]);
  assert.equal(isKitProduct('N52 Magnets 300 PCS Mixed 6 sizes', 1), true);
  assert.equal(isKitProduct('Plain Silicone Mat', 1), false);
});

test('inferQuoteBasis 区分单颗引流价、整套报价与未知口径；材质扩充 plastic/magnet', () => {
  assert.equal(inferQuoteBasis('强磁钕铁硼单颗散装磁铁', '300 PCS Mixed Magnets Kit', 300), 'single');
  assert.equal(inferQuoteBasis('300颗盒装钕铁硼强磁套装', '300 PCS Mixed Magnets Kit', 300), 'package');
  assert.equal(inferQuoteBasis('强磁圆片', '300 PCS Mixed Magnets Kit', 300), 'unknown');
  assert.equal(materialFit('塑料猫食盆', 'Neodymium Magnet Kit').fit, 'mismatch');
  assert.equal(materialFit('钕铁硼强磁片', 'Neodymium Magnet Kit').fit, 'ok');
});

test('applyBGradeQuote 拦截多件装 <¥1 单颗引流价（如 B0GL1VH8S3 ¥0.03），且不把单件价和整套价混算', () => {
  const mkCtx = (offers) => ({
    screenState: {
      screened: true,
      matchedOffers: new Map(offers.map((o) => [String(o.productId), o])),
      manualLeadCandidates: new Map(),
    },
    detailRejected: new Set(),
    productForEcon: {price: 35.98},
    econPriceUsd: 35.98,
    product: {title: 'AplysiaTech 300 PCS Neodymium Magnets Assortment Kit', price: 35.98, currency: 'USD'},
    marketRec: {name: 'Magnets', currency: 'USD'},
    itemsPerPackageEarly: 1,
    effectivePackCount: 300,
    log: [],
    logFn: () => {},
  });

  // 全是 <¥1 的引流单颗价：全部剔除，不生成假 ¥0.03 B 级价
  const baitOnly = applyBGradeQuote(
    mkCtx([
      {productId: 'm1', title: '强磁钕铁硼圆片', listedPrice: 0.03, moq: 100},
      {productId: 'm2', title: '稀土强磁磁铁', listedPrice: 0.05, moq: 100},
    ]),
    null,
  );
  assert.equal(baitOnly.quote, null);
  assert.match(baitOnly.bGradeSkipReason ?? '', /C 级|2%/);

  // 价差 >15 倍且无整套明确标注：拒绝捏造中位数，转人工核价（三条都高于 2% 地板价 ¥5.18）
  const dispersed = applyBGradeQuote(
    mkCtx([
      {productId: 'd1', title: '强磁钕铁硼圆片', listedPrice: 6, moq: 10},
      {productId: 'd2', title: '强磁钕铁硼圆片', listedPrice: 12, moq: 10},
      {productId: 'd3', title: '强磁钕铁硼圆片', listedPrice: 100, moq: 10},
    ]),
    null,
  );
  assert.equal(dispersed.quote, null);
  assert.match(dispersed.bGradeSkipReason ?? '', /15 倍/);

  // 整套报价与单件报价同时存在：只采纳整套报价并标 inferredQuoteBasis='package'
  const mixed = applyBGradeQuote(
    mkCtx([
      {productId: 's1', title: '强磁钕铁硼单颗', listedPrice: 0.5, moq: 100},
      {productId: 'p1', title: '300颗盒装钕铁硼强磁套装', listedPrice: 36, moq: 5},
    ]),
    null,
  );
  assert.equal(mixed.quote?.unitPriceCny, 36);
  assert.equal(mixed.quote?.inferredQuoteBasis, 'package');
});

test('computeLanded 识别 inferredQuoteBasis=package 不重复乘件数', () => {
  const baseCtx = {
    weight: {packageWeightKg: 0.3, weightKgPerUnit: 0.03},
    itemsPerPackageEarly: 10,
    purchase: {packages: 50},
    dimsCm: null,
    quoteBasis: 'piece',
    channel: '海运普船',
    quoteCnyPerKg: null,
    textile: false,
    duty: null,
    origin: 'CN',
    log: [],
  };
  const pkg = computeLanded(baseCtx, {unitPriceCny: 30, inferredQuoteBasis: 'package', priceBasis: 'similar-listing'});
  const unit = computeLanded(baseCtx, {unitPriceCny: 30, inferredQuoteBasis: null, priceBasis: 'own-offer'});
  assert.ok(pkg.landed.landedCostPerUnit.lowUsd < unit.landed.landedCostPerUnit.lowUsd);
});

test('quoteGradeOf 把多件装 <¥1 列表引流价标为 C；extractWeightKg 支持标题件数回退', () => {
  const g = quoteGradeOf(
    {unitPriceCny: 0.03, priceBasis: 'similar-listing', inferredQuoteBasis: null},
    {retailUnitCny: 259, itemsPerPackage: 12},
  );
  assert.equal(g.grade, 'C');
  assert.match(g.reasons.join('；'), /引流价/);

  const w = extractWeightKg({data: {product_info: '["Item Weight","0.6 kg"]'}}, {title: 'Storage Bin 6 Pack'});
  assert.equal(w.itemCount, 6);
  assert.equal(w.weightKgPerUnit, 0.1);
});
