// tests/phaseG-web-ui.test.mjs — 本地 Web 控制台安全、配置写入、路径保护与接口测试（离线，0 积分）
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import './_offline.mjs';

const {readRedactedConfigStatus, saveMcpKey, saveCliKey, saveCloudAi} = await import('../web/config-store.mjs');
const {resolveSafeOutFile, scanProducts, scanReports} = await import('../web/reports-index.mjs');
const {createCockpitServer} = await import('../web/server.mjs');

const withTmp = async (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'sorftime-webui-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
};

test('config-store 写入 MCP / CLI / Codex / AI 配置并严禁回显原始密钥', async () => {
  await withTmp(async (home) => {
    const codexDir = join(home, '.codex');
    mkdirSync(codexDir, {recursive: true});
    writeFileSync(join(codexDir, 'config.toml'), '[other]\nkeep = true\n', 'utf8');

    const env = {USERPROFILE: home, HOME: home};
    const mcpRes = saveMcpKey({authorization: 'TEST_MCP_DUMMY_123', syncCodex: true, env, home});
    assert.equal(mcpRes.ok, true);
    assert.equal(mcpRes.codexSynced, true);
    const toml = readFileSync(join(codexDir, 'config.toml'), 'utf8');
    assert.match(toml, /keep = true/);
    assert.match(toml, /\[mcp_servers\.sorftime\.http_headers\]/);

    saveCliKey({profileName: 'alpha', accountSK: 'DUMMY_SK_A', setCurrent: true, env, home});
    const cliRes = saveCliKey({profileName: 'beta', accountSK: 'DUMMY_SK_B', setCurrent: true, env, home});
    assert.equal(cliRes.profileCount, 2);
    assert.equal(cliRes.currentProfile, 'beta');
    const cliJson = JSON.parse(readFileSync(join(home, '.sorftime', 'config.json'), 'utf8'));
    assert.equal(cliJson.profiles.length, 2);
    assert.equal(cliJson.profiles[0].accountSK, 'DUMMY_SK_A');

    saveCloudAi({baseUrl: 'https://example.invalid/v1', model: 'dummy-model', apiKey: 'DUMMY_AI_KEY', env, home});

    const status = await readRedactedConfigStatus({
      env,
      home,
      localProbe: async () => ({available: false, modelInstalled: false, reason: 'offline'}),
    });
    const dump = JSON.stringify(status);
    assert.equal(dump.includes('TEST_MCP_DUMMY_123'), false);
    assert.equal(dump.includes('DUMMY_SK_A'), false);
    assert.equal(dump.includes('DUMMY_SK_B'), false);
    assert.equal(dump.includes('DUMMY_AI_KEY'), false);
    assert.equal(status.mcp.configured, true);
    assert.equal(status.cli.configured, true);
    assert.equal(status.cli.profiles.length, 2);
    assert.equal(status.cloud.configured, true);
  });
});

test('resolveSafeOutFile 阻断路径穿越，scanReports 正常索引蓝海与深挖报告', async () => {
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    mkdirSync(join(outRoot, 'blueocean', '2026-12-30-US-1'), {recursive: true});
    writeFileSync(
      join(outRoot, 'blueocean', '2026-12-30-US-1', 'blueocean.json'),
      JSON.stringify({picks: [{asin: 'B0TEST0001'}], calls: 10, credits: 50, completion: {status: 'incomplete'}}),
    );
    writeFileSync(join(outRoot, 'blueocean', '2026-12-30-US-1', 'report.html'), '<html>ok</html>');
    assert.equal(resolveSafeOutFile(outRoot, '../secret.txt'), null);
    assert.equal(resolveSafeOutFile(outRoot, 'blueocean/../../secret.txt'), null);
    assert.ok(resolveSafeOutFile(outRoot, 'blueocean/2026-12-30-US-1/report.html'));
    const list = scanReports({outRoot});
    assert.equal(list.length, 1);
    assert.equal(list[0].resumable, true);
    assert.equal(list[0].hasHtml, true);

    writeFileSync(
      join(outRoot, 'blueocean', '2026-12-30-US-1', 'blueocean.json'),
      JSON.stringify({
        generatedAt: '2026-12-30T00:00:00Z',
        profile: {site: 'US'},
        picks: [
          {
            asin: 'B0TEST0001',
            title: 'Test Product',
            image: 'https://m.media-amazon.com/images/I/test.jpg',
            price: 29.99,
            sales: 300,
            grade: {letter: 'A'},
            account: {grossMarginPct: 45, quote: {photo: 'javascript:alert(1)'}},
          },
        ],
      }),
    );
    const prods = scanProducts({outRoot});
    assert.equal(prods.length, 1);
    assert.equal(prods[0].image, 'https://m.media-amazon.com/images/I/test.jpg');
    assert.equal(prods[0].supplierPhoto, null);
    assert.equal(prods[0].revenue, 8997);
  });
});

test('cockpit server: 强制 127.0.0.1 + CSRF/Origin 校验 + /api/ask + /api/scoreboard/outcome + /api/jobs/preview', async () => {
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    mkdirSync(outRoot, {recursive: true});
    const env = {USERPROFILE: dir, HOME: dir};
    const {server, sessionToken} = createCockpitServer({
      root: dir,
      outRoot,
      env,
      home: dir,
      localProbe: async () => ({available: false, modelInstalled: false, reason: 'offline'}),
      balanceCheck: async () => ({ok: true, creditLeft: 12345, error: null}),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    try {
      const homeRes = await fetch(`${base}/`);
      assert.equal(homeRes.status, 200);
      const html = await homeRes.text();
      assert.ok(html.includes(sessionToken));
      assert.equal(html.includes('__SORFTIME_TOKEN__'), false);
      assert.equal(/<(?:script|link)\b[^>]+(?:src|href)=["']https?:\/\//i.test(html), false);

      const streamMod = await fetch(`${base}/stage-stream.js`);
      assert.equal(streamMod.status, 200);
      assert.match(String(streamMod.headers.get('content-type') || ''), /text\/javascript/i);

      const auroraCss = await fetch(`${base}/styles-aurora.css`);
      assert.equal(auroraCss.status, 200);
      assert.match(String(auroraCss.headers.get('content-type') || ''), /text\/css/i);

      const studioCss = await fetch(`${base}/styles-studio.css`);
      assert.equal(studioCss.status, 200);
      assert.match(String(studioCss.headers.get('content-type') || ''), /text\/css/i);

      const galleryCss = await fetch(`${base}/styles-gallery.css`);
      assert.equal(galleryCss.status, 200);
      assert.match(String(galleryCss.headers.get('content-type') || ''), /text\/css/i);

      const productsJs = await fetch(`${base}/views-products.js`);
      assert.equal(productsJs.status, 200);
      assert.match(String(productsJs.headers.get('content-type') || ''), /text\/javascript/i);

      const prodRes = await fetch(`${base}/api/products`);
      assert.equal(prodRes.status, 200);
      const prodJson = await prodRes.json();
      assert.equal(prodJson.ok, true);
      assert.ok(Array.isArray(prodJson.products));

      const estRes = await fetch(`${base}/api/blueocean-estimate?site=US&want=3`);
      assert.equal(estRes.status, 200);
      const estJson = await estRes.json();
      assert.equal(estJson.ok, true);
      assert.equal(estJson.site, 'US');
      assert.equal(estJson.want, 3);

      // Missing CSRF token → 403
      const noToken = await fetch(`${base}/api/ask`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({utterance: '帮我选品'}),
      });
      assert.equal(noToken.status, 403);

      // Bad Origin → 403
      const badOrigin = await fetch(`${base}/api/ask`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Origin: 'https://evil.example', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({utterance: '帮我选品'}),
      });
      assert.equal(badOrigin.status, 403);

      // Valid ask plan
      const askRes = await fetch(`${base}/api/ask`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({utterance: '帮我选品'}),
      });
      assert.equal(askRes.status, 200);
      const askJson = await askRes.json();
      assert.equal(askJson.ok, true);
      assert.ok(askJson.markdown.length > 10);

      // Save outcome
      const ocRes = await fetch(`${base}/api/scoreboard/outcome`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({asin: 'B0WEB00001', stage: 'sampling', grade: 'A', note: 'UI录入'}),
      });
      assert.equal(ocRes.status, 200);
      const ocJson = await ocRes.json();
      assert.equal(ocJson.summary.trackedCount, 1);

      // Job preview allowlist
      const prevOk = await fetch(`${base}/api/jobs/preview`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({command: 'blueocean', flags: {site: 'US', 'credit-budget': '3000'}}),
      });
      assert.equal(prevOk.status, 200);
      const prevBad = await fetch(`${base}/api/jobs/preview`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({command: 'rm-rf'}),
      });
      assert.equal(prevBad.status, 400);

      // Path traversal blocked
      const trav = await fetch(`${base}/api/reports/file?path=..%2Fpackage.json`);
      assert.equal(trav.status, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
