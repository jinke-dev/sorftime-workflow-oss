// tests/phaseE-entry-local-reports.test.mjs — Phase E regression tests (offline, 0 credits)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import './_offline.mjs';

const {flagOn} = await import('../programs/shared.mjs');
const {parseCapitalUsd} = await import('../programs/budget-parse.mjs');
const {parseLink} = await import('../programs/link-parse.mjs');
const {sellerSenseInput, sellerSense} = await import('../local/tasks-sense.mjs');
const {sellerSenseGateCore} = await import('../programs/select/flow/seller-sense.mjs');
const {askLocal, localStats, cloudStats, cacheKey} = await import('../platforms/core/local.mjs');
const {askCloudApi, cloudApiStats} = await import('../platforms/core/cloud-ai.mjs');
const {startRun} = await import('../platforms/core/budget.mjs');
const {startTrace, recordEvent, summarizeTrace, finishTrace, getActiveTrace} = await import('../runtime/trace.mjs');
const {reviewArtifact} = await import('../runtime/reviewer.mjs');
const {createRunState, saveCheckpoint, loadCheckpoint} = await import('../runtime/state.mjs');
const {blueoceanTokenLine, selectTables} = await import('../programs/html-report-model-sections.mjs');
const {renderHtml, renderMd} = await import('../audit/picks-sheet-render.mjs');

const withTmp = async (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'sorftime-phasee-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
};

test('shared flagOn, ￥ CNY parsing, and safeDecode link parsing', () => {
  assert.equal(flagOn(true), true);
  assert.equal(flagOn('1'), true);
  assert.equal(flagOn('true'), true);
  assert.equal(flagOn('yes'), true);
  assert.equal(flagOn('on'), true);
  assert.equal(flagOn('0'), false);
  assert.equal(flagOn('false'), false);
  assert.equal(flagOn(undefined), false);
  assert.equal(flagOn(null), false);

  const cny = parseCapitalUsd('预算 ￥10000');
  assert.ok(cny);
  assert.equal(cny.cny, 10000);

  const badPct = parseLink('https://www.amazon.com/%E0%A4%A/dp/B0GCDJQZPV');
  assert.equal(badPct.ok, true);
  assert.equal(badPct.platform, 'amazon');
  assert.equal(badPct.id, 'B0GCDJQZPV');
});

test('sellerSenseInput sets review flag and sellerSenseGateCore skips whitespace titles', async () => {
  const firstIn = sellerSenseInput([{id: '1', title: 'Silicone Mat'}]);
  assert.equal(firstIn.review, false);
  const reviewIn = sellerSenseInput([{id: '1', title: 'Silicone Mat'}], {
    first: new Map([['1', {code: 'none', verdict: 'pass'}]]),
  });
  assert.equal(reviewIn.review, true);
  const reviewMsgs = sellerSense.build(reviewIn);
  assert.match(reviewMsgs[0].content, /reviewer/i);

  const seen = [];
  const res = await sellerSenseGateCore(
    [
      {id: 'WS', title: '   \t  '},
      {id: 'A1', title: 'Silicone Mat'},
    ],
    {
      review: false,
      run: async (_name, input) => {
        seen.push(input);
        return {
          ok: true,
          value: {items: input.items.map((it) => ({id: it.id, code: 'none', verdict: 'pass', reason: '普货'}))},
        };
      },
    },
    () => {},
  );
  assert.equal(seen.length, 1);
  assert.equal(seen[0].items.length, 1);
  assert.equal(res.byId.has('WS'), false);
  assert.equal(res.byId.get('A1')?.verdict, 'pass');
});

test('askLocal: cache hit zeroes usage, corrupt cache falls through, retry includes assistant turn, stats reset', async () => {
  await withTmp(async (dir) => {
    const ledger = join(dir, 'ledger.jsonl');
    const cacheDir = join(dir, 'cache');
    const task = {
      name: 'phasee-echo',
      version: 1,
      build: (input) => [{role: 'user', content: JSON.stringify(input)}],
      validate: (out) => (out?.ok === true ? {ok: true, value: out} : {ok: false, errors: ['缺 ok=true']}),
    };
    const seenMessages = [];
    let chatCalls = 0;
    const fetchImpl = async (url, init) => {
      if (String(url).endsWith('/v1/models')) {
        return {ok: true, json: async () => ({data: [{id: 'qwen4'}]})};
      }
      chatCalls += 1;
      const body = JSON.parse(init.body);
      seenMessages.push(body.messages);
      const content = chatCalls === 1 ? JSON.stringify({ok: false}) : JSON.stringify({ok: true});
      return {
        ok: true,
        json: async () => ({
          choices: [{message: {content}, finish_reason: 'stop'}],
          usage: {prompt_tokens: 10, completion_tokens: 5},
        }),
      };
    };

    startRun({label: 'phasee-run-1', max: 10});
    const first = await askLocal(task, {x: 1}, {fetchImpl, ledger, cacheDir, retries: 1});
    assert.equal(first.ok, true);
    assert.equal(first.attempts, 2);
    assert.equal(seenMessages[1].at(-2).role, 'assistant');
    assert.equal(seenMessages[1].at(-2).content, '{"ok":false}');
    assert.equal(seenMessages[1].at(-1).role, 'user');
    assert.ok(localStats().tokens > 0);

    const hit = await askLocal(task, {x: 1}, {fetchImpl, ledger, cacheDir, retries: 1});
    assert.equal(hit.ok, true);
    assert.equal(hit.cached, true);
    assert.equal(hit.promptTokens, 0);
    assert.equal(hit.evalTokens, 0);
    assert.equal(hit.ms, 0);
    assert.equal(hit.attempts, 0);

    // Corrupt cache should not throw and should fall through to model
    const badKeyDir = join(dir, 'bad-cache');
    mkdirSync(badKeyDir, {recursive: true});
    writeFileSync(join(badKeyDir, `${task.name}.${cacheKey(task, {x: 2})}.json`), '{not-json');
    const badRun = await askLocal(task, {x: 2}, {fetchImpl, ledger, cacheDir: badKeyDir, retries: 1});
    assert.equal(badRun.ok, true);
    assert.equal(badRun.cached, false);
    const cacheFile = readFileSync(ledger, 'utf8');
    assert.ok(cacheFile.includes('phasee-echo'));

    // Transport error should not push validation feedback
    let errCalls = 0;
    const errMsgs = [];
    const errFetch = async (url, init) => {
      if (String(url).endsWith('/v1/models')) return {ok: true, json: async () => ({data: [{id: 'qwen4'}]})};
      errCalls += 1;
      errMsgs.push(JSON.parse(init.body).messages);
      return {ok: false, status: 500, text: async () => 'boom'};
    };
    const errRes = await askLocal(task, {x: 3}, {fetchImpl: errFetch, ledger, cacheDir, retries: 1, useCache: false});
    assert.equal(errRes.ok, false);
    assert.equal(errCalls, 2);
    assert.equal(errMsgs[1].length, errMsgs[0].length);

    // New run zeroes stats views
    startRun({label: 'phasee-run-2', max: 10});
    assert.equal(localStats().calls, 0);
    assert.equal(cloudStats().requests, 0);
    assert.equal(cloudApiStats().calls, 0);
  });
});

test('askCloudApi pushes assistant turn before validation retry', async () => {
  const seen = [];
  let n = 0;
  const fetchImpl = async (_url, init) => {
    n += 1;
    seen.push(JSON.parse(init.body).messages);
    const content = n === 1 ? '{"v":0}' : '{"v":1}';
    return {
      ok: true,
      text: async () =>
        JSON.stringify({choices: [{message: {content}}], usage: {prompt_tokens: 4, completion_tokens: 2}}),
    };
  };
  const task = {
    name: 'phasee-cloud',
    version: 1,
    build: () => [{role: 'user', content: 'hi'}],
    validate: (out) => (out?.v === 1 ? {ok: true, value: out} : {ok: false, errors: ['v!=1']}),
  };
  const res = await askCloudApi(
    task,
    {},
    {
      fetchImpl,
      retries: 1,
      config: {configured: true, off: false, baseUrl: 'https://example.invalid/v1', apiKey: 'k', model: 'm'},
    },
  );
  assert.equal(res.ok, true);
  assert.equal(seen[1].at(-2).role, 'assistant');
  assert.equal(seen[1].at(-2).content, '{"v":0}');
  assert.equal(seen[1].at(-1).role, 'user');
});

test('trace tracks blocked tool validations and clears active session; reviewer checks Chinese veto', () => {
  const session = startTrace({label: 'phasee-trace'});
  recordEvent('tool_validated', {tool: 'x', allowed: false}, {session});
  const summary = finishTrace('completed', {session});
  assert.equal(getActiveTrace(), null);
  assert.equal(summary.toolValidationBlocked, 1);
  assert.equal(summary.byEvent.tool_validated_blocked, 1);
  assert.equal(summarizeTrace(session).toolValidationBlocked, 1);

  const blockedReview = reviewArtifact({kind: 'stage', report: {verdict: 'pass', lines: []}, trace: summary});
  assert.equal(blockedReview.verdict, 'fail');
  assert.ok(blockedReview.blockingIssues.some((i) => i.id === 'trace-no-disallowed-action'));

  const vetoReview = reviewArtifact({
    kind: 'stage',
    report: {verdict: 'pass', lines: [{status: 'fail', level: '否决', label: '红线'}]},
  });
  assert.equal(vetoReview.verdict, 'fail');
  assert.ok(vetoReview.blockingIssues.some((i) => i.id === 'stage-veto-blocks-pass'));
});

test('saveCheckpoint redacts secrets without truncating large/deep state', async () => {
  await withTmp(async (dir) => {
    const longText = 'A'.repeat(650);
    const longArr = Array.from({length: 65}, (_, i) => i);
    const deep = {a: {b: {c: {d: {e: {f: {g: {leaf: 'kept'}}}}}}}};
    const st = createRunState({workflow: 'phasee', runId: 'run_phasee_1', facts: {longText, longArr, deep}});
    st.facts.apiKey = 'super-secret-value';
    st.facts.header = 'Bearer abcdefghijklmnop';
    saveCheckpoint(st, {dir});
    const loaded = loadCheckpoint('run_phasee_1', {dir});
    assert.equal(loaded.facts.longText.length, 650);
    assert.equal(loaded.facts.longArr.length, 65);
    assert.equal(loaded.facts.deep.a.b.c.d.e.f.g.leaf, 'kept');
    assert.equal(loaded.facts.apiKey, '[REDACTED]');
    assert.equal(loaded.facts.header, '[REDACTED]');
  });
});

test('html report sections and picks-sheet-render handle local tokens, sales objects, title, and non-mutation', () => {
  const d = {
    numOrNull: (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null),
    fmtInt: (v) => (typeof v === 'number' ? String(v) : '缺'),
    fmtDec: (v) => (typeof v === 'number' ? v.toFixed(2) : '缺'),
    textOf: (v, fb = '缺') => (v === null || v === undefined || v === '' ? fb : String(v)),
  };
  assert.match(
    blueoceanTokenLine({local: {tokens: 120, cloudApi: {tokens: 30}, cloud: {answered: 2}}}, d),
    /150 tokens.*2 次/,
  );
  assert.match(blueoceanTokenLine({sellerSense: [{tokens: 42}]}, d), /42 tokens/);

  const tables = selectTables(
    [{id: 'X1', title: 'Item', verdict: '不做', hard: ['红线']}],
    {
      rowsKnown: true,
      hasMarkets: true,
      currency: '$',
      markets: [
        {name: 'Cat1', status: 'ok', sales: {monthly: 99}},
        {name: 'Cat2', status: 'ok', sales: 50},
      ],
    },
    d,
  );
  assert.equal(tables[0].rows[0][8], '红线');
  assert.equal(tables[1].rows[0][2], '缺');
  assert.equal(tables[1].rows[1][2], '50');

  const crowded = [
    {id: 'B2', title: 'Two', market: 'M', seen: '往日见过'},
    {id: 'A1', title: 'One', market: 'M', seen: '从没见过'},
  ];
  const orderBefore = crowded.map((x) => x.id);
  const html = renderHtml({day: '2026-12-30', crowded});
  const md = renderMd({day: '2026-12-30', crowded});
  assert.match(html, /<title>隐赚榜选品汇总（2026-12-30）<\/title>/);
  assert.match(md, /隐赚榜选品汇总（2026-12-30）/);
  assert.deepEqual(
    crowded.map((x) => x.id),
    orderBefore,
  );
});
