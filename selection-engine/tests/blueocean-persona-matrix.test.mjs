// blueocean-persona-matrix.test.mjs — 4 类真实卖家画像端到端差异化矩阵测试（全离线，0 积分）
import test from 'node:test';
import assert from 'node:assert/strict';
import './_offline.mjs';

const {buildProfileFull, parseSellerProfile} = await import('../programs/blueocean/profile-parse.mjs');
const {profileCapabilityCeilings} = await import('../programs/blueocean/entry-policy.mjs');
const {seedDisposition} = await import('../programs/blueocean/seed-pick.mjs');
const {rankCandidates, matchCandidate} = await import('../programs/blueocean/personalize.mjs');
const {gradeCandidate} = await import('../programs/blueocean/grade.mjs');
const {grantEntryGate, qualificationOf, hardRejectionReasons} = await import('../programs/blueocean/qualification.mjs');
const {applyQuoteGradeGates} = await import('../programs/blueocean/run-account-screen-helpers.mjs');

test('profile-parse: 外币预算换算、价格区间/上限与扩展能力词识别', () => {
  const usd = parseSellerProfile(
    '我有2万美金预算，希望客单价30-80美元，有合作工厂，能拍图修图做A+，能做私模结构设计，有FBA经验。',
    {
      fxRates: {USD: 7.2},
    },
  );
  assert.equal(usd.budget.firstOrderCny, 144000);
  assert.equal(usd.preferences.priceMin, 30);
  assert.equal(usd.preferences.priceMax, 80);
  assert.equal(usd.capabilities.supplyChain, true);
  assert.equal(usd.capabilities.content, true);
  assert.equal(usd.capabilities.design, true);
  assert.equal(usd.experience, 'some');

  const cap = parseSellerProfile('预算£3000，50美元以内', {fxRates: {GBP: 9.1}});
  assert.equal(cap.budget.firstOrderCny, 27300);
  assert.equal(cap.preferences.priceMax, 50);
});

test('4 类画像产生实质差异化 policy / taboos / ceilings / seeds', () => {
  const newbie = buildProfileFull({
    description: '个人卖家，1.5万元资金，没有供应链、不能改款、不能拍图、不能做认证，新手，保守。',
  });
  const mid = buildProfileFull({
    description: '个人卖家，10万元资金，没有供应链、不能改款、不能拍图、不能做认证，新手，保守。',
  });
  const pro = buildProfileFull({
    description: '团队卖家，30万元资金，有合作工厂，能设计改款，能拍图做视频，有亚马逊运营经验，风险偏好激进。',
  });
  const cert = buildProfileFull({
    description: '个人卖家，15万元资金，能办FCC和UL认证，没有工厂，不能改款，风险偏好正常。',
  });

  // 1) 动态预算分档默认 test.units / adCny
  assert.equal(newbie.policy.testUnits, 50);
  assert.equal(newbie.profile.budget.adCny, 2000);
  assert.equal(mid.policy.testUnits, 100);
  assert.equal(mid.profile.budget.adCny, 15000);
  assert.equal(pro.policy.testUnits, 200);
  assert.equal(pro.profile.budget.adCny, 30000);

  // 2) 售价带、评论上限、评分下限、类目闸与逆势配额差异化
  assert.equal(newbie.policy.priceMin, 18);
  assert.equal(newbie.policy.priceMax, 45);
  assert.equal(newbie.policy.reviewMax, 600);
  assert.equal(newbie.policy.top3Max, 45);
  assert.equal(newbie.policy.headroomMin, 15);
  assert.equal(newbie.policy.contrarianQuota, 3);

  assert.equal(mid.policy.priceMin, 25);
  assert.equal(mid.policy.priceMax, 60);
  assert.equal(mid.policy.reviewMax, 1000);
  assert.equal(mid.policy.top3Max, 50);

  assert.equal(pro.policy.priceMin, 30);
  assert.equal(pro.policy.priceMax, 90);
  assert.equal(pro.policy.ratingMin, 3.3, '能改款卖家放宽评分下限找痛点品');
  assert.equal(pro.policy.reviewMax, 1875, '能拍图卖家评论上限 +25%');
  assert.equal(pro.policy.top3Max, 60);
  assert.equal(pro.policy.newFaceGate, false);
  assert.equal(pro.policy.adShareMax, 45, '激进偏好 +10% 广告线');
  assert.equal(pro.policy.contrarianQuota, 8);
  assert.equal(pro.profile.taboos.includes('bulky'), false, '有工厂且≥20万自动解锁大件');

  // 3) 认证能力解锁 electronics 与带电种子词提权
  assert.equal(cert.profile.taboos.includes('electronics'), false, '能办认证自动解锁 electronics');
  assert.equal(newbie.profile.taboos.includes('electronics'), true);
  assert.equal(seedDisposition('rechargeable desk lamp', {yieldCats: 0}, {allowElectric: false}).action, 'stop');
  const boosted = seedDisposition('rechargeable desk lamp', {yieldCats: 0}, {allowElectric: true});
  assert.equal(boosted.action, 'keep');
  assert.equal(boosted.factor, 1.3);

  // 4) entry-policy 能力上限：ageMaxMonths 锁定 24 硬线；高能力解锁变体上限 20 与售价上限 100
  const midCeilings = profileCapabilityCeilings(mid.profile, mid.policy);
  const proCeilings = profileCapabilityCeilings(pro.profile, pro.policy);
  assert.equal(midCeilings.ageMaxMonths, 24);
  assert.equal(proCeilings.ageMaxMonths, 24);
  assert.equal(midCeilings.maxVariationCount, 6);
  assert.equal(proCeilings.maxVariationCount, 20);
  assert.equal(midCeilings.priceBand.max, 60);
  assert.equal(proCeilings.priceBand.max, 100);
});

test('design 能力：外观 B 级相似转为可改款避让提醒且 qualificationOf 重算完全一致', () => {
  const baseCandidate = grantEntryGate({
    asin: 'B0DESIGNB1',
    title: 'Desk Organizer',
    price: 35,
    account: {level: 'ok', quote: {grade: 'A', cny: 20, moq: 10, stock: 50}, grossMarginPct: 30, netAfterAd: 6},
    adBill: {level: 'ok'},
    economicsStatus: 'passed',
    commercialBudget: {status: 'passed'},
    patentStatus: 'cleared_with_notes',
    patentImage: {
      level: 'medium',
      blocking: 1,
      allBlocking: [{no: 'USD1234567S1'}],
      visionReview: [{no: 'USD1234567S1', verdict: 'B', confidence: 0.9}],
    },
    sellerCapabilities: {design: true},
  });
  const designerGrade = gradeCandidate(baseCandidate);
  assert.equal(designerGrade.warningCount, 0, '具备改款能力时外观 B 级不计警示项');
  assert.equal(designerGrade.letter, 'A');
  assert.ok(designerGrade.reminders.some((r) => /可通过外观改款避让/.test(r.text)));
  baseCandidate.grade = designerGrade;
  assert.equal(qualificationOf(baseCandidate).qualified, true, 'qualificationOf 重算须与 verifyCandidate 一致');

  const noDesignCandidate = grantEntryGate({
    ...baseCandidate,
    sellerCapabilities: {design: false},
  });
  const plainGrade = gradeCandidate(noDesignCandidate);
  assert.equal(plainGrade.warningCount, 1);
  assert.equal(plainGrade.letter, 'B');
});

test('supplyChain 能力：纯 QUOTE_MISSING 反推 targetFobUsd 且不硬拒（占位/不可信仍硬拒）', () => {
  const v = {missingCodes: ['QUOTE_MISSING'], failureCodes: [], reasons: []};
  applyQuoteGradeGates(v, null, 1000, {
    hasSupplyChain: true,
    price: 40,
    feePct: 20,
    freightUsd: 3,
    minMarginPct: 20,
  });
  assert.equal(v.failureCodes.includes('QUOTE_MISSING'), false);
  assert.equal(v.missingCodes.includes('QUOTE_TARGET_FOB_ONLY'), true);
  assert.equal(v.targetFobUsd, 15); // 40 * (1 - 0.55) - 3 = 18 - 3 = 15

  const reasonsFactory = hardRejectionReasons({
    account: {missingCodes: ['QUOTE_MISSING'], failureCodes: []},
    sellerCapabilities: {supplyChain: true},
  });
  assert.equal(reasonsFactory.length, 0);

  const reasonsPlaceholder = hardRejectionReasons({
    account: {missingCodes: ['QUOTE_MISSING', 'QUOTE_PLACEHOLDER'], failureCodes: []},
    sellerCapabilities: {supplyChain: true},
  });
  assert.ok(reasonsPlaceholder.length > 0, '占位报价即使有工厂也应硬拒');
});

test('personalize: design/content 理由命中且 conservative/aggressive 排序方向不同', () => {
  const pro = buildProfileFull({
    description: '团队卖家，30万元资金，有工厂，能设计改款，能拍图做视频，风险偏好激进。',
  });
  const m = matchCandidate({
    profile: pro.profile,
    candidate: {
      asin: 'B0WEAK',
      title: 'Desk Tray',
      price: 40,
      star: 3.9,
      hasAPlus: false,
      variationCount: 2,
      grossMarginPct: 30,
      netAfterAd: 5,
    },
  });
  assert.ok(m.reasons.some((r) => /设计改款/.test(r)));
  assert.ok(m.reasons.some((r) => /内容拍摄/.test(r)));

  const safePick = {
    asin: 'B0SAFE',
    title: 'Safe Item',
    price: 35,
    sales: 150,
    variationCount: 2,
    headroomPct: 45,
    grade: {letter: 'A'},
    adBill: {adWordSharePct: 10},
    account: {grossProfit: 10, grossMarginPct: 28, netAfterAd: 6},
  };
  const upsidePick = {
    asin: 'B0BIG',
    title: 'Big Item',
    price: 35,
    sales: 1200,
    variationCount: 2,
    headroomPct: 12,
    grade: {letter: 'B'},
    adBill: {adWordSharePct: 55},
    account: {grossProfit: 8, grossMarginPct: 23, netAfterAd: 4},
  };
  const cons = buildProfileFull({description: '10万元资金，风险偏好保守。'});
  assert.equal(rankCandidates({profile: cons.profile, candidates: [upsidePick, safePick]}).ranked[0].asin, 'B0SAFE');
  assert.equal(rankCandidates({profile: pro.profile, candidates: [safePick, upsidePick]}).ranked[0].asin, 'B0BIG');
});
