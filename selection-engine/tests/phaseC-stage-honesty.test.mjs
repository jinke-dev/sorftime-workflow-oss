// phaseC-stage-honesty.test.mjs — Phase C 回归测试：stage 剧本诚实性与平台取数修复
import test from 'node:test';
import assert from 'node:assert/strict';
import './_offline.mjs';
import {tempDir} from './_tmpdir.mjs';
import {STAGES} from '../knowledge/stages.mjs';
import {evaluateStage, renderStage, ageMonthsOf} from '../programs/stage/flow.mjs';
import {stageValue} from '../programs/stage/values.mjs';
import {main as stageMain} from '../programs/stage.mjs';

test('compliance: 未传 --patent 时不得判 pass/干净，brandAuth 保持待核；patentSafe unknown 返 null', () => {
  const res = evaluateStage(STAGES.compliance, {
    product: {title: 'Bamboo Desk Organizer', brand: 'CompetitorBrand', category: 'Home'},
    patent: null,
    options: {platform: 'amazon', site: 'US'},
  });
  assert.equal(res.verdict, 'unknown');
  assert.match(res.label, /待核/);
  assert.equal(res.lines.find((l) => l.key === 'ca.patentRisk').status, 'unknown');
  assert.equal(res.lines.find((l) => l.key === 'ca.hasBrand').status, 'unknown');

  assert.equal(stageValue({patent: {riskLevel: 'unknown'}}, 'patentSafe'), null);
  assert.equal(
    stageValue({patent: {counts: {totalCount: 7, active: 3, expired: 4}}}, 'patentCount'),
    7,
    'counts.totalCount 不重复相加',
  );
  assert.equal(
    STAGES.compliance.platformLines.shopee.some((l) => l.key.includes('patent')),
    false,
  );
});

test('evaluateStage + renderStage: fixes 带 op，bool 类型渲染为「要有」', () => {
  const res = evaluateStage(STAGES.listing, {
    product: {title: '', star: 4.5},
    content: {main_image: []},
    variations: {count: 1},
    errors: [],
  });
  const titleFix = res.fixes.find((f) => /标题/.test(f.label));
  assert.equal(titleFix.op, 'bool');
  const md = renderStage(STAGES.listing, res, {id: 'B0T', platform: 'amazon', day: '2026-12-30'});
  assert.match(md, /目标 要有/);
});

test('stage.mjs: Stage 2 缺 --id 仍拒绝；Stage 12 允许关键词单独跑（离线检查参数校验）', async () => {
  await assert.rejects(() => stageMain(['--stage=listing']), /缺少 --id/);
  // Stage 12 关键词模式在缺 --id 时不再报「缺少 --id」
  const outDir = tempDir('sorftime-test-');
  await assert.doesNotReject(async () => {
    const r = await stageMain(['--stage=compliance', '--keyword=silicone mat', '--max=1', `--out=${outDir}`]);
    assert.equal(r.verdict, 'unknown');
    assert.match(r.label, /待核/);
  });
});

test('stage values: firstPagePriceGapPct / cpcRatioPct / commissionNetVsAvgPct / 有符号 priceVsAvgPct / ageMonthsOf', () => {
  const ctx = {
    product: {price: 20, onlineDate: '2026-07-01/'},
    keywordDetail: {firstPageAvgPrice: 25, cpc: 0.8},
    market: {demand: {avgPrice: 20}},
    options: {commissionPct: 15},
  };
  assert.equal(stageValue(ctx, 'firstPagePriceGapPct'), -20);
  assert.equal(stageValue(ctx, 'cpcRatioPct'), 4);
  assert.equal(stageValue(ctx, 'commissionNetVsAvgPct'), 15);
  assert.equal(stageValue({product: {price: 14}, market: {demand: {avgPrice: 20}}}, 'priceVsAvgPct'), -30);
  assert.equal(stageValue({variations: {error: 'fail', count: 0}}, 'variationCount'), null);
  assert.equal(ageMonthsOf({onlineDate: '2026-07-01/'}, Date.parse('2026-12-01T00:00:00Z')), 5.1);
});

test('stage playbooks: brand / competition / reviews 诚实口径与无反转', () => {
  assert.equal(STAGES.brand.verdicts.pass, '白牌可进');
  const spStar = STAGES.competition.platformLines.shopee.find((l) => l.key === 'cs.shopStarMin');
  assert.equal(spStar.op, 'max');
  assert.equal(
    STAGES.competition.platformLines.tiktok.some((l) => l.key === 'ct.top3BrandMax'),
    false,
  );
  assert.equal(STAGES.reviews.verdicts.pass, '口碑健康');
  assert.equal(STAGES.reviews.verdicts.insufficient, '样本不足');
  assert.equal(
    STAGES.pricing.platformLines.walmart.some((l) => l.key === 'prw.lowPriceShareMax'),
    false,
  );
});
