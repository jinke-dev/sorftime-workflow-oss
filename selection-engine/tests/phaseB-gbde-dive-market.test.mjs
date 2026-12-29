// phaseB-gbde-dive-market.test.mjs — Phase B 回归测试：GB/DE 非美合规与蓝海、dive、market/preference
import test from 'node:test';
import assert from 'node:assert/strict';
import './_offline.mjs';
import {nonUsChecks} from '../knowledge/certification-non-us.mjs';
import {certificationFor} from '../programs/blueocean/signals.mjs';
import {gradeCandidate} from '../programs/blueocean/grade.mjs';
import {parseSellerProfile} from '../programs/blueocean/profile-parse.mjs';
import {duplicateKey} from '../programs/blueocean/seed-pick.mjs';
import {econPrecheck} from '../programs/blueocean/econ-precheck.mjs';
import {money} from '../programs/blueocean/report-format.mjs';
import {parsePreferenceTerms} from '../programs/market/flow-preference.mjs';
import {renderKeyword} from '../programs/market/report-views-b.mjs';
import {compareRivalMonthly} from '../programs/dive/rival-monthly.mjs';
import {PROGRAMS} from '../programs/catalog.mjs';

test('nonUsChecks: 站点总览保留 GPSR/EPR 硬线；单品级仅品类认证进 hard', () => {
  const siteLevel = nonUsChecks({sites: ['DE']});
  assert.ok(siteLevel.hard.some((x) => x.id === 'eu-gpsr'));
  assert.ok(siteLevel.opsObligations.some((x) => x.id === 'eu-gpsr'));

  const plain = nonUsChecks({sites: ['DE'], title: 'Silikon Schreibtisch Organizer', category: 'Bürobedarf'});
  assert.deepEqual(plain.hard, []);
  assert.ok(plain.opsObligations.some((x) => x.id === 'eu-gpsr'));
  assert.ok(plain.opsObligations.some((x) => x.id === 'eu-epr'));

  const toy = nonUsChecks({sites: ['DE'], title: 'Holz Spielzeug für Kinder', category: 'Spielzeug'});
  assert.ok(toy.hard.some((x) => x.id === 'eu-ce'));

  const cert = certificationFor({site: 'GB', title: 'Canvas Tote Bag', category: 'Bags'});
  assert.deepEqual(cert.hard, []);
  assert.ok(cert.notes.some((n) => /店铺级义务/.test(n)));
});

test('gradeCandidate: 非美站 AD_SOURCE_UNSUPPORTED 不再叠加 NET_AFTER_AD_UNKNOWN / AD_NOT_ESTIMABLE 双重扣级', () => {
  const g = gradeCandidate({
    account: {level: 'ok', quote: {grade: 'A', moq: 50}, missingCodes: ['NET_AFTER_AD_UNKNOWN']},
    adBill: {level: 'unknown'},
    adValidation: {status: 'pending', reason: '非美国站暂不支持广告账'},
    adEstimate: {estimated: false},
    gradingGaps: [{code: 'AD_SOURCE_UNSUPPORTED', text: '非美国站无广告数据源', stage: 'ad'}],
    patentStatus: 'cleared',
    patentImage: {blocking: 0},
  });
  const codes = g.gaps.map((x) => x.code);
  assert.ok(codes.includes('AD_SOURCE_UNSUPPORTED'));
  assert.ok(!codes.includes('NET_AFTER_AD_UNKNOWN'));
  assert.ok(!codes.includes('AD_NOT_ESTIMABLE'));
});

test('profile-parse: 支持 £/€ 价格偏好且不把价格区间误解析为首批预算', () => {
  const uk = parseSellerProfile('首批预算10万人民币，想做£20-£50的小件，目标毛利25%');
  assert.equal(uk.budget.firstOrderCny, 100000);
  assert.equal(uk.preferences.priceMin, 20);
  assert.equal(uk.preferences.priceMax, 50);

  const onlyPrice = parseSellerProfile('想卖€25-€60的收纳盒');
  assert.equal(onlyPrice.budget.firstOrderCny, undefined);
  assert.equal(onlyPrice.preferences.priceMin, 25);
  assert.equal(onlyPrice.preferences.priceMax, 60);
});

test('duplicateKey 保留德语变音字母；money 支持站点数/符号；econPrecheck 非美站显式跳过', () => {
  const k = duplicateKey('Küchen Organizer für Gewürze');
  assert.match(k, /ü|k/);
  assert.equal(money(12.34, 'GB'), '£12.34');
  assert.equal(money(12.34, 'DE'), '€12.34');
  assert.equal(money(12.34), '$12.34');

  const de = econPrecheck({site: 'DE', price: 30, feePct: 20, adSharePct: 30});
  assert.equal(de.checked, false);
  assert.equal(de.pass, true);
  assert.match(de.reason, /非美国站/);
});

test('market: MARKET_FLAGS 已登记 terms/realtime/customers-say 等参数；renderKeyword 安全处理空 values 与页码', () => {
  for (const f of ['terms', 'realtime', 'customers-say', 'qa-polls', 'feature-terms', 'from-dict', 'query-date']) {
    assert.ok(PROGRAMS.market.flags.includes(f), `MARKET_FLAGS 缺少 ${f}`);
  }
  assert.deepEqual(parsePreferenceTerms('US:litter mat, DE:Katzenstreumatte, bad'), {
    US: 'litter mat',
    DE: 'Katzenstreumatte',
  });
  const md = renderKeyword({
    keyword: 'test',
    platform: 'amazon',
    site: 'US',
    notes: [],
    trend: {searchVolumeTrend: [{date: '2026-01', value: null}]},
    extends: [],
    results: [],
    ranking: {summary: {total: 2, organic: 1, ad: 1, bestOrganic: {page: 2, position: 7}, latestTime: '2026-12-30'}},
  });
  assert.match(md, /最高 \?；最低 \?/);
  assert.match(md, /第 2 页第 7 位/);
});

test('compareRivalMonthly: gSelf <= 0 不误判为在抢量', async () => {
  const res = await compareRivalMonthly({
    asin: 'B0SELF',
    selfSeries: [
      {period: '2026-10', sales: 100},
      {period: '2026-11', sales: 80},
    ],
    rows: [],
    node: null,
    asOf: new Date('2026-12-15T00:00:00Z'),
  });
  assert.equal(res.growth.self, -20);
  assert.match(res.verdict, /未增长/);
});
