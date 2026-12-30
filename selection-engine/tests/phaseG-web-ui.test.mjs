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
    assert.match(list[0].displayTitle, /美国站蓝海选品/);
    assert.ok(Array.isArray(list[0].previewImages));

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
      assert.ok(html.includes('class="brand-logo"'));
      assert.ok(html.includes('src="/sorftime-logo.png"'));
      assert.match(html, /<title>Sorftime\b/);
      assert.equal(html.includes('>SORFTIME<'), false);

      const logoRes = await fetch(`${base}/sorftime-logo.png`);
      assert.equal(logoRes.status, 200);
      assert.match(String(logoRes.headers.get('content-type') || ''), /image\/png/i);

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

test('AI Agent chat: 静态资源、CSRF 防护、本地查库、蓝海/深挖确认卡与 SSE 流式事件（全离线 0 积分）', async () => {
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    mkdirSync(join(outRoot, 'blueocean', '2026-12-30-US-9'), {recursive: true});
    writeFileSync(
      join(outRoot, 'blueocean', '2026-12-30-US-9', 'blueocean.json'),
      JSON.stringify({
        generatedAt: '2026-12-30T00:00:00Z',
        profile: {site: 'US'},
        picks: [
          {
            asin: 'B0AGENT001',
            title: 'Silicone Cat Litter Mat',
            image: 'https://m.media-amazon.com/images/I/agent1.jpg',
            price: 24.99,
            sales: 450,
            grade: {letter: 'A'},
            account: {grossMarginPct: 48},
          },
          {
            asin: 'B0AGENT002',
            title: 'Desk Cable Tray',
            image: 'https://m.media-amazon.com/images/I/agent2.jpg',
            price: 19.99,
            sales: 320,
            grade: {letter: 'B'},
            account: {grossMarginPct: 36},
          },
        ],
      }),
    );
    const {server, sessionToken} = createCockpitServer({
      root: dir,
      outRoot,
      env: {USERPROFILE: dir, HOME: dir, SORFTIME_OFFLINE: '1'},
      home: dir,
      localProbe: async () => ({available: false, modelInstalled: false, reason: 'offline'}),
      balanceCheck: async () => ({ok: true, creditLeft: 54321, error: null}),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const jsRes = await fetch(`${base}/views-agent.js`);
      assert.equal(jsRes.status, 200);
      assert.match(String(jsRes.headers.get('content-type') || ''), /text\/javascript/i);
      const cssRes = await fetch(`${base}/styles-agent.css`);
      assert.equal(cssRes.status, 200);
      assert.match(String(cssRes.headers.get('content-type') || ''), /text\/css/i);

      // No CSRF token → 403
      const blocked = await fetch(`${base}/api/agent/chat`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message: '看看库里毛利最高的品'}),
      });
      assert.equal(blocked.status, 403);

      const postChat = (body) =>
        fetch(`${base}/api/agent/chat`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
          body: JSON.stringify(body),
        });

      // Product library lookup
      const libRes = await (await postChat({message: '看看库里毛利最高的品'})).json();
      assert.equal(libRes.ok, true);
      assert.equal(libRes.engine, 'rules');
      assert.ok(libRes.cards.products.length >= 1);
      assert.equal(libRes.cards.products[0].asin, 'B0AGENT001');
      assert.equal(libRes.cards.products[0].image, 'https://m.media-amazon.com/images/I/agent1.jpg');

      // Blueocean proposal card (MUST NOT auto-start any job)
      const boRes = await (await postChat({message: '预算10万帮我选美国站3个蓝海品'})).json();
      assert.equal(boRes.ok, true);
      assert.equal(boRes.cards.launch.spec.command, 'blueocean');
      assert.equal(boRes.cards.launch.paid, true);
      assert.ok('estimate' in boRes.cards.launch);
      assert.equal(boRes.cards.launch.spec.flags['credit-budget'], undefined);
      const jobsJson = await (await fetch(`${base}/api/jobs`)).json();
      assert.equal(jobsJson.jobs.length, 0);

      // ASIN dive proposal
      const diveRes = await (await postChat({message: '帮我深挖 B0TEST1234'})).json();
      assert.equal(diveRes.cards.launch.spec.command, 'dive');
      assert.equal(diveRes.cards.launch.spec.flags.id, 'B0TEST1234');

      // Balance lookup
      const balRes = await (await postChat({message: '查一下余额'})).json();
      assert.equal(balRes.cards.balance.ok, true);
      assert.equal(balRes.cards.balance.creditLeft, 54321);

      // Specialized 5-agent + alias compatibility routing
      const catRes = await (await postChat({agentId: 'category', message: 'cat litter mat'})).json();
      assert.equal(catRes.agentId, 'orchestrator');
      assert.equal(catRes.cards.launch.spec.command, 'market');
      assert.equal(catRes.cards.launch.spec.view, 'category');
      assert.equal(catRes.cards.launch.spec.flags.term, 'cat litter mat');

      const kwRes = await (await postChat({agentId: 'keyword', message: 'yoga mat'})).json();
      assert.equal(kwRes.agentId, 'orchestrator');
      assert.equal(kwRes.cards.launch.spec.view, 'keyword');
      assert.equal(kwRes.cards.launch.spec.flags.keyword, 'yoga mat');

      const patRes = await (await postChat({agentId: 'patent', message: 'magnetic phone mount'})).json();
      assert.equal(patRes.agentId, 'patent');
      assert.equal(patRes.cards.launch.spec.view, 'compliance');
      assert.equal(patRes.cards.launch.spec.flags.term, 'magnetic phone mount');

      const insRes = await (await postChat({agentId: 'insight', message: 'laundry basket'})).json();
      assert.equal(insRes.agentId, 'insight');
      assert.equal(insRes.cards.launch.spec.view, 'social');
      assert.equal(insRes.cards.launch.spec.flags.term, 'laundry basket');

      // Cross-platform agent alias & all-sites routing (no false-positive IN from lowercase "in")
      const cpTikTok = await (await postChat({agentId: 'crossplatform', message: 'TikTok 美国站蓝海达人选品'})).json();
      assert.equal(cpTikTok.agentId, 'selection');
      assert.equal(cpTikTok.cards.launch.spec.command, 'select');
      assert.equal(cpTikTok.cards.launch.spec.flags.platform, 'tiktok');
      assert.equal(cpTikTok.cards.launch.spec.flags.site, 'US');
      assert.equal(cpTikTok.cards.launch.spec.flags.preset, 'tiktok-blue-ocean-creator');
      assert.equal(cpTikTok.cards.launch.launcherTab, 'crossplatform');

      const cpShopee = await (await postChat({agentId: 'selection', message: 'Shopee 蓝海选品'})).json();
      assert.equal(cpShopee.agentId, 'selection');
      assert.equal(cpShopee.cards.launch.spec.flags.platform, 'shopee');
      assert.equal(cpShopee.cards.launch.spec.flags.site, 'SG');
      assert.equal(cpShopee.cards.launch.spec.flags.preset, 'shopee-blue-ocean');

      const cpAmzJp = await (await postChat({agentId: 'crossplatform', message: '日本站亚马逊小而美蓝海选品'})).json();
      assert.equal(cpAmzJp.cards.launch.spec.flags.platform, 'amazon');
      assert.equal(cpAmzJp.cards.launch.spec.flags.site, 'JP');
      assert.equal(cpAmzJp.cards.launch.spec.flags.preset, 'selection-blue-ocean');

      const cpTemuEu = await (await postChat({agentId: 'selection', message: 'Temu 欧洲站低价带'})).json();
      assert.equal(cpTemuEu.cards.launch.spec.flags.platform, 'temu');
      assert.equal(cpTemuEu.cards.launch.spec.flags.site, 'EU');
      assert.equal(cpTemuEu.cards.launch.spec.flags.preset, 'temu-low-price-check');

      const cpWalmart = await (await postChat({agentId: 'selection', message: 'Walmart 热词榜选品'})).json();
      assert.equal(cpWalmart.cards.launch.spec.flags.platform, 'walmart');
      assert.equal(cpWalmart.cards.launch.spec.flags.site, 'US');
      assert.equal(cpWalmart.cards.launch.spec.flags.preset, 'walmart-hot-keyword-scan');

      const noFalseIn = await (
        await postChat({agentId: 'insight', message: 'best laundry basket in the kitchen'})
      ).json();
      assert.notEqual(noFalseIn.cards.launch.spec.flags.site, 'IN');

      const orchJp = await (await postChat({agentId: 'orchestrator', message: '帮我选日本亚马逊蓝海品'})).json();
      assert.equal(orchJp.cards.launch.spec.command, 'select');
      assert.equal(orchJp.cards.launch.spec.flags.platform, 'amazon');
      assert.equal(orchJp.cards.launch.spec.flags.site, 'JP');

      // Link parsing + CLI extras
      const linkChat = await (
        await postChat({agentId: 'sourcing', message: '帮我看看 https://www.amazon.com/dp/B0LINKTEST 并开启以图找同款'})
      ).json();
      assert.equal(linkChat.agentId, 'sourcing');
      assert.equal(linkChat.cards.launch.spec.command, 'dive');
      assert.equal(linkChat.cards.launch.spec.flags.id, 'B0LINKTEST');
      assert.equal(linkChat.cards.launch.spec.flags['image-similar'], true);

      // Persistent threads + clear
      const threadsJson = await (await fetch(`${base}/api/agent/threads`)).json();
      assert.equal(threadsJson.ok, true);
      assert.ok(threadsJson.threads.selection?.length >= 2);
      assert.equal(threadsJson.blackboard.activeAsin, 'B0LINKTEST');
      await fetch(`${base}/api/agent/threads/clear`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({agentId: 'selection'}),
      });
      const clearedJson = await (await fetch(`${base}/api/agent/threads`)).json();
      assert.equal(clearedJson.threads.selection, undefined);

      const jobsAfterAgents = await (await fetch(`${base}/api/jobs`)).json();
      assert.equal(jobsAfterAgents.jobs.length, 0);

      // SSE streaming response
      const sseRes = await postChat({message: '看看库里毛利最高的品', stream: true});
      assert.equal(sseRes.status, 200);
      assert.match(String(sseRes.headers.get('content-type') || ''), /text\/event-stream/i);
      const sseText = await sseRes.text();
      assert.match(sseText, /event: trace/);
      assert.match(sseText, /event: cards/);
      assert.match(sseText, /event: delta/);
      assert.match(sseText, /event: done/);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

test('P0+P1 闭环：统一 5 平台选品库、结构化分析档案、卖家画像读写、链接解析、真 Tool-Calling ReAct 循环与结果回流', async () => {
  const {runAgentChat, runAgentReadback} = await import('../web/agent-chat.mjs');
  const {createJobRunner} = await import('../web/job-runner.mjs');
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    mkdirSync(join(outRoot, 'boards', '2026-12-30', 'select-tiktok-blue-ocean-creator'), {recursive: true});
    writeFileSync(
      join(outRoot, 'boards', '2026-12-30', 'select-tiktok-blue-ocean-creator', 'select.json'),
      JSON.stringify({
        meta: {platform: 'tiktok', site: 'GB', currency: 'GBP', preset: 'tiktok-blue-ocean-creator', callsUsed: 12},
        picklist: [
          {
            id: '1731798750895051454',
            title: 'UK TikTok Hair Clip',
            image: 'https://example.com/tk.jpg',
            price: 12.5,
            salesMonthly: 800,
            revenueMonthly: 10000,
            reviewCount: 40,
            star: 4.7,
            verdict: '可做',
          },
        ],
      }),
    );
    mkdirSync(join(outRoot, 'dive', '2026-12-30'), {recursive: true});
    writeFileSync(
      join(outRoot, 'dive', '2026-12-30', 'amazon-US-B0DIVE0001.json'),
      JSON.stringify({
        generatedAt: '2026-12-30T00:00:00Z',
        product: {
          platform: 'amazon',
          id: 'B0DIVE0001',
          title: 'Silicone Mat',
          price: 29.99,
          currency: 'USD',
          salesMonthly: 300,
          reviewCount: 55,
        },
        dossier: {gate: 'pass', totals: {grossMarginPct: 38.5, netAfterAd: 6.2}, warnings: ['尺寸待复核']},
      }),
    );

    const unified = scanProducts({outRoot});
    assert.equal(unified.length, 1);
    assert.equal(unified[0].platform, 'tiktok');
    assert.equal(unified[0].site, 'GB');
    assert.equal(unified[0].currencySymbol, '£');
    assert.equal(unified[0].sales, 800);

    // Real bounded OpenAI Tool-Calling ReAct loop test (2 rounds: tool_calls -> final content)
    const runner = createJobRunner({root: dir, outRoot});
    const seenRoles = [];
    let calls = 0;
    const toolRes = await runAgentChat({
      message: '查一下我的卖家画像并推荐深挖 B0DIVE0001',
      agentId: 'orchestrator',
      root: dir,
      outRoot,
      env: {USERPROFILE: dir, HOME: dir, SORFTIME_OFFLINE: '1'},
      runner,
      balanceCheck: async () => ({ok: true, creditLeft: 9999}),
      llmToolImpl: async ({messages, tools}) => {
        calls += 1;
        seenRoles.push(messages.map((m) => m.role));
        assert.ok(tools.some((t) => t.function.name === 'get_seller_profile'));
        if (calls === 1) {
          return {
            choices: [
              {
                message: {
                  role: 'assistant',
                  content: '',
                  tool_calls: [
                    {id: 'tc1', type: 'function', function: {name: 'get_seller_profile', arguments: '{}'}},
                    {
                      id: 'tc2',
                      type: 'function',
                      function: {
                        name: 'propose_product_dive',
                        arguments: JSON.stringify({id: 'B0DIVE0001', salesHistory: true}),
                      },
                    },
                  ],
                },
              },
            ],
          };
        }
        return {
          choices: [
            {message: {role: 'assistant', content: '已读取你的默认画像并备好深挖确认卡，点按钮确认后才扣积分。'}},
          ],
        };
      },
    });
    assert.equal(toolRes.toolLoop, true);
    assert.ok(seenRoles[1].includes('tool'));
    assert.equal(toolRes.cards.profile.profile.capitalCapUsd, 500);
    assert.equal(toolRes.cards.launch.spec.flags['sales-history'], true);
    assert.equal(runner.listJobs().length, 0);

    // Readback test
    const rb = await runAgentReadback({
      agentId: 'sourcing',
      artifactRel: 'dive/2026-12-30/amazon-US-B0DIVE0001.json',
      root: dir,
      outRoot,
      env: {USERPROFILE: dir, HOME: dir, SORFTIME_OFFLINE: '1'},
    });
    assert.equal(rb.ok, true);
    assert.equal(rb.cards.artifact.kind, 'dive');
    assert.equal(rb.cards.artifact.metrics[1].value, '38.5%');

    // HTTP endpoints: /api/profile, /api/link-parse, /api/artifacts
    const {server, sessionToken} = createCockpitServer({
      root: dir,
      outRoot,
      env: {USERPROFILE: dir, HOME: dir, SORFTIME_OFFLINE: '1'},
      home: dir,
      localProbe: async () => ({available: false, modelInstalled: false, reason: 'offline'}),
      balanceCheck: async () => ({ok: true, creditLeft: 8888}),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const pSave = await (
        await fetch(`${base}/api/profile`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
          body: JSON.stringify({capitalCapUsd: 4000, factory: true, mode: '精品', site: 'DE'}),
        })
      ).json();
      assert.equal(pSave.ok, true);
      assert.equal(pSave.saved, true);
      assert.equal(pSave.tier.id, 'medium');

      const pGet = await (await fetch(`${base}/api/profile`)).json();
      assert.equal(pGet.profile.capitalCapUsd, 4000);
      assert.equal(pGet.profile.factory, true);

      const pDel = await (
        await fetch(`${base}/api/profile`, {method: 'DELETE', headers: {'X-Sorftime-Token': sessionToken}})
      ).json();
      assert.equal(pDel.saved, false);
      assert.equal(pDel.profile.capitalCapUsd, 500);

      const lp = await (
        await fetch(`${base}/api/link-parse`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
          body: JSON.stringify({input: 'https://shopee.sg/Magic-Clip-i.12345.987654321'}),
        })
      ).json();
      assert.equal(lp.parsed.ok, true);
      assert.equal(lp.parsed.platform, 'shopee');
      assert.equal(lp.parsed.site, 'SG');
      assert.equal(lp.parsed.id, '987654321');

      const arts = await (await fetch(`${base}/api/artifacts`)).json();
      assert.equal(arts.ok, true);
      assert.ok(arts.artifacts.some((a) => a.kind === 'dive'));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

test('严格准入过滤、已验证种子合并与工作台原生报告详情/下载接口（0 积分，防穿越）', async () => {
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    // 1. Blueocean: A (pass), B (pass), D (reject), eliminated C (reject), negative-net C (reject)
    //    AND older run where D-grade item used to be C-grade (must NOT resurrect!)
    mkdirSync(join(outRoot, 'blueocean', '2026-12-29-US-new'), {recursive: true});
    writeFileSync(
      join(outRoot, 'blueocean', '2026-12-29-US-new', 'blueocean.json'),
      JSON.stringify({
        generatedAt: '2026-12-29T00:00:00Z',
        profile: {site: 'US'},
        directions: ['mat'],
        passedMarkets: [{name: 'Cat Mats', monthlySales: 50000}],
        picks: [
          {
            asin: 'B0KEEP000A',
            title: 'Keep A',
            price: 29.99,
            sales: 300,
            grade: {letter: 'A', label: 'A级'},
            account: {grossMarginPct: 42, netAfterAd: 6.5, quote: {cny: 18, moq: 1, grade: 'A'}},
          },
          {
            asin: 'B0DROP000D',
            title: 'Drop D',
            price: 29.99,
            sales: 100,
            grade: {letter: 'D', label: 'D级'},
            account: {grossMarginPct: 25, netAfterAd: 2.0},
          },
          {
            asin: 'B0DROPELIM',
            title: 'Drop Eliminated',
            price: 25.0,
            sales: 120,
            grade: {letter: 'C', eliminated: true},
            account: {netAfterAd: 4.0},
          },
          {
            asin: 'B0DROPNEG1',
            title: 'Drop Negative Net',
            price: 20.0,
            sales: 100,
            grade: {letter: 'C'},
            account: {netAfterAd: -1.5},
          },
        ],
      }),
    );
    mkdirSync(join(outRoot, 'blueocean', '2026-12-17-US-old'), {recursive: true});
    writeFileSync(
      join(outRoot, 'blueocean', '2026-12-17-US-old', 'blueocean.json'),
      JSON.stringify({
        generatedAt: '2026-12-17T00:00:00Z',
        profile: {site: 'US'},
        picks: [
          {
            asin: 'B0DROP000D',
            title: 'Old C must not resurrect',
            price: 29.99,
            sales: 100,
            grade: {letter: 'C'},
            account: {netAfterAd: 5.0},
          },
        ],
      }),
    );
    // 2. Select: Amazon US '可做' MUST be excluded; TikTok GB '可做' MUST pass; TikTok GB '待核' MUST be excluded
    mkdirSync(join(outRoot, 'boards', '2026-12-29', 'select-amz-us'), {recursive: true});
    writeFileSync(
      join(outRoot, 'boards', '2026-12-29', 'select-amz-us', 'select.json'),
      JSON.stringify({
        meta: {platform: 'amazon', site: 'US', currency: 'USD'},
        picklist: [{id: 'B0AMZROUGH', title: 'Rough Amz US', verdict: '可做', price: 20, salesMonthly: 200}],
      }),
    );
    mkdirSync(join(outRoot, 'boards', '2026-12-29', 'select-tk-gb'), {recursive: true});
    writeFileSync(
      join(outRoot, 'boards', '2026-12-29', 'select-tk-gb', 'select.json'),
      JSON.stringify({
        meta: {platform: 'tiktok', site: 'GB', currency: 'GBP'},
        picklist: [
          {id: '173100000001', title: 'TK Good', verdict: '可做', price: 15, salesMonthly: 500},
          {id: '173100000002', title: 'TK Pending', verdict: '待核', price: 15, salesMonthly: 500},
        ],
      }),
    );

    const strict = scanProducts({outRoot});
    assert.deepEqual(
      strict.map((p) => p.asin),
      ['B0KEEP000A', '173100000001'],
    );
    assert.equal(strict[0].origin, 'local');
    assert.equal(strict[1].currencySymbol, '£');

    // 3. Seed merge: empty out/ yields verified 11 A/B/C picks; local run appends & overrides matching ASIN
    const emptyOut = join(dir, 'empty-out');
    mkdirSync(emptyOut, {recursive: true});
    const seedOnly = scanProducts({outRoot: emptyOut, includeSeed: true});
    assert.equal(seedOnly.length, 11);
    assert.ok(seedOnly.every((p) => ['A', 'B', 'C'].includes(p.grade) && p.origin === 'seed'));

    const merged = scanProducts({outRoot, includeSeed: true});
    assert.equal(merged.length, 13);
    assert.equal(merged[0].origin, 'local');
    assert.equal(merged[1].origin, 'local');
    assert.equal(merged[2].origin, 'seed');

    const seedReports = scanReports({outRoot: emptyOut, includeSeed: true});
    assert.equal(seedReports.filter((r) => r.origin === 'seed').length, 7);

    // 4. Server endpoints: /api/reports/detail + /api/reports/download (live + seed + traversal blocked)
    const {server} = createCockpitServer({
      root: dir,
      outRoot,
      env: {USERPROFILE: dir, HOME: dir, SORFTIME_OFFLINE: '1'},
      home: dir,
      includeSeed: true,
      localProbe: async () => ({available: false, modelInstalled: false, reason: 'offline'}),
      balanceCheck: async () => ({ok: true, creditLeft: 5000}),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const cssRes = await fetch(`${base}/styles-report.css`);
      assert.equal(cssRes.status, 200);
      const jsRes = await fetch(`${base}/views-report-viewer.js`);
      assert.equal(jsRes.status, 200);

      const detLocal = await (
        await fetch(`${base}/api/reports/detail?path=blueocean%2F2026-12-29-US-new%2Fblueocean.json`)
      ).json();
      assert.equal(detLocal.ok, true);
      assert.equal(detLocal.report.origin, 'local');
      assert.equal(detLocal.report.pickCards.length, 1);
      assert.equal(detLocal.report.pickCards[0].costBreakdown.net, 6.5);

      const dlLocal = await fetch(`${base}/api/reports/download?path=blueocean%2F2026-12-29-US-new%2Fblueocean.json`);
      assert.equal(dlLocal.status, 200);
      assert.match(String(dlLocal.headers.get('content-disposition') || ''), /attachment; filename="Sorftime-/);
      const dlHtml = await dlLocal.text();
      assert.match(dlHtml, /data-theme="light"/);
      assert.match(dlHtml, /Sorftime/);

      const firstSeedId = seedReports[0].seedId;
      const detSeed = await (
        await fetch(`${base}/api/reports/detail?seedId=${encodeURIComponent(firstSeedId)}`)
      ).json();
      assert.equal(detSeed.ok, true);
      assert.equal(detSeed.report.origin, 'seed');
      assert.ok(detSeed.report.pickCards.length >= 1);
      const seedCard = detSeed.report.pickCards[0];
      assert.equal(seedCard.marketMetrics?.trendSeries?.length, 24);
      assert.ok(seedCard.capitalPlan?.cashRequiredCny > 0);
      assert.ok(seedCard.adKeywords?.length >= 1);
      assert.equal(seedCard.mainKeyword?.top3ConversionSharePct, 54.17);
      assert.ok(seedCard.ipSummary?.keywordSummary);
      assert.equal(/--credit-budget|run_\d{8}/.test(seedCard.executiveSummary || ''), false);

      const dlSeed = await fetch(`${base}/api/reports/download?seedId=${encodeURIComponent(firstSeedId)}`);
      assert.equal(dlSeed.status, 200);
      assert.match(String(dlSeed.headers.get('content-disposition') || ''), /attachment;/);
      const dlSeedHtml = await dlSeed.text();
      assert.match(dlSeedHtml, /trend-svg/);
      assert.match(dlSeedHtml, /donut-wrap/);
      assert.match(dlSeedHtml, /data-theme="light"/);
      assert.equal(/(?:src|href)\s*=\s*["']https:\/\/fonts\./i.test(dlSeedHtml), false);

      const agentSrc = readFileSync(join(process.cwd(), 'selection-engine/web/public/views-agent.js'), 'utf8');
      assert.equal(/\p{Extended_Pictographic}/u.test(agentSrc), false, 'views-agent.js 禁止残留表情符');

      const badDet = await fetch(`${base}/api/reports/detail?path=..%2Fpackage.json`);
      assert.equal(badDet.status, 404);
      const badDl = await fetch(`${base}/api/reports/download?path=..%2Fpackage.json`);
      assert.equal(badDl.status, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

test('dossier-builders: buildListingUrl、三层专利附图降级、过期检测、非美站口径、缺广告费保护与多件装整包价', async () => {
  const {buildListingUrl, loadProductDossier} = await import('../web/report-detail.mjs');
  const {buildCashflowModel, buildPatentDossier, isSignedUrlFresh} = await import('../web/dossier-builders.mjs');
  const {renderCommercialReportHtml} = await import('../web/commercial-report-html.mjs');

  // 1. buildListingUrl
  assert.equal(
    buildListingUrl({platform: 'amazon', site: 'US', asin: 'b0gl1vh8s3'}),
    'https://www.amazon.com/dp/B0GL1VH8S3',
  );
  assert.equal(
    buildListingUrl({platform: 'amazon', site: 'DE', asin: 'B0GL1VH8S3'}),
    'https://www.amazon.de/dp/B0GL1VH8S3',
  );
  assert.equal(
    buildListingUrl({platform: 'amazon', site: 'GB', asin: 'B0GL1VH8S3'}),
    'https://www.amazon.co.uk/dp/B0GL1VH8S3',
  );
  assert.equal(
    buildListingUrl({platform: 'amazon', site: 'US', asin: 'B0GL1VH8S3', url: 'javascript:alert(1)'}),
    'https://www.amazon.com/dp/B0GL1VH8S3',
  );
  assert.equal(buildListingUrl({platform: 'tiktok', site: 'US', asin: '1731000001'}), null);
  assert.equal(
    buildListingUrl({platform: 'tiktok', site: 'US', asin: '1731000001', url: 'https://shop.tiktok.com/view/1'}),
    'https://shop.tiktok.com/view/1',
  );

  // 2. isSignedUrlFresh (response-expires & q-sign-time)
  const nowMs = Date.parse('2026-12-30T12:00:00Z');
  const freshUrl =
    'https://data-fulltext-image-thumbnail.zhihuiya.com/US/USD1.png?sign=q-sign-algorithm%3Dsha1%26q-ak%3DAKIDFAKE123456%26q-sign-time%3D1798570000%3B1799182529&response-expires=Tue%2C%2005%20Jan%202027%2020%3A55%3A29%20GMT';
  const expiredRespUrl =
    'https://data-abstract-image.zhihuiya.com/US/USD2.png?sign=q-sign-algorithm%3Dsha1%26q-ak%3DAKIDFAKE123456%26q-sign-time%3D1798570000%3B1799182529&response-expires=Thu%2C%2024%20Dec%202026%2005%3A08%3A17%20GMT';
  const expiredSignUrl =
    'https://data-abstract-image.zhihuiya.com/US/USD3.png?sign=q-sign-algorithm%3Dsha1%26q-ak%3DAKIDFAKE123456%26q-sign-time%3D1700000000%3B1700010000';
  assert.equal(isSignedUrlFresh(freshUrl, nowMs), true);
  assert.equal(isSignedUrlFresh(expiredRespUrl, nowMs), false);
  assert.equal(isSignedUrlFresh(expiredSignUrl, nowMs), false);
  assert.equal(isSignedUrlFresh('https://data-abstract-image.zhihuiya.com/US/USD4.png?sign=broken', nowMs), false);

  // 3. buildPatentDossier: 3-tier fallback + non-US usPatentAvailable=false + seed sanitization
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    const runDirAbs = join(outRoot, 'blueocean', '2026-12-30-US-test');
    mkdirSync(join(runDirAbs, 'fto-triage'), {recursive: true});
    mkdirSync(join(outRoot, 'audit', 'patent-audit', 'img', 'B0PAT00001'), {recursive: true});
    writeFileSync(
      join(outRoot, 'audit', 'patent-audit', 'img', 'B0PAT00001', 'USD100001S.png'),
      Buffer.from([137, 80, 78, 71]),
    );
    writeFileSync(
      join(runDirAbs, 'fto-triage', 'B0PAT00001.json'),
      JSON.stringify({
        result: {level: 'RED', reason: '发现相关在权命中，详见 C:\\Users\\secret\\fto.md'},
        utility: {
          keyword: 'rare earth magnet',
          judged: 20,
          related: 2,
          activeRelated: ['US20250108966A1'],
          relatedRows: [
            {no: 'US20250108966A1', title: 'Magnet Box', verdict: 'related', status: 'active', reason: '结构近似'},
          ],
        },
        design: {hits: 100, statusLookedUp: 3, blocking: 3},
        gaps: ['缺实物拆解（路径 C:\\Users\\demo\\a.txt）'],
        openQuestions: ['确认同族专利'],
        nextSteps: ['先拿样核对结构'],
        troEvidence: [{item: '外观在权', date: '2026-12-30', fact: '3 件', source: 'Sorftime', meaning: '需核验'}],
      }),
    );

    const mockPick = {
      asin: 'B0PAT00001',
      title: '300 Pack Rare Earth Magnets',
      image: 'https://m.media-amazon.com/images/I/pat1.jpg',
      price: 35.98,
      sales: 133.3,
      patentStatus: 'cleared_with_notes',
      patentImage: {
        hits: 100,
        verified: 3,
        blocking: 3,
        allBlocking: [
          {
            no: 'USD100001S',
            title: 'Tier1 Local',
            applicant: 'ACME',
            date: '2024-01-01',
            similarity: 70,
            status: 'blocking',
            photo: expiredRespUrl,
          },
          {
            no: 'USD100002S',
            title: 'Tier2 Fresh',
            applicant: 'BETA',
            date: '2025-02-02',
            similarity: 55,
            status: 'blocking',
            photo: freshUrl,
          },
          {
            no: 'USD100003S',
            title: 'Tier3 Expired',
            applicant: 'GAMMA',
            date: '2023-03-03',
            similarity: 40,
            status: 'blocking',
            photo: expiredRespUrl,
          },
        ],
        visionReview: [
          {no: 'USD100001S', verdict: 'C', reason: '外观明显不同', figuresReviewed: 1, figuresTotal: 4},
          {no: 'USD100002S', verdict: 'B', reason: '轮廓局部相近', figuresReviewed: 2, figuresTotal: 5},
        ],
      },
      account: {
        goods: {usd: 1.34},
        duty: {usd: 0.53},
        freight: {usd: 0.47},
        referral: {usd: 5.23},
        fulfillment: {usd: 3.66},
        returns: {usd: 1.24},
        adCostPerOrder: 5.58,
        netAfterAd: 17.93,
        grossMarginPct: 65.3,
        quote: {
          cny: 0.03,
          moq: 5,
          photo: 'https://cbu01.alicdn.com/a.jpg',
          url: 'https://detail.1688.com/offer/1.html',
        },
      },
      firstOrder: {
        units: 50,
        days: 21,
        landedUnitCost: 2.34,
        fx: {rate: 6.7, date: '2026-12-30', source: 'open.er-api'},
      },
      commercialBudget: {firstOrderCny: 783, adTestBudgetCny: 2000, cashRequiredCny: 2783},
      capital: {
        cashRequiredUsd: 415.88,
        paybackMonths: 0.32,
        components: {
          firstOrderQty: 50,
          unitCost: 2.34,
          adTestBudgetUsd: 298.88,
          monthlyUnits: 71.4,
          settlementDays: 17,
        },
      },
    };

    const pdLocal = buildPatentDossier(mockPick, {site: 'US', platform: 'amazon', outRoot, runDirAbs, nowMs});
    assert.equal(pdLocal.usPatentAvailable, true);
    assert.equal(pdLocal.ftoLevel, 'RED');
    assert.equal(pdLocal.notLegalOpinion, true);
    assert.equal(pdLocal.ftoReason.includes('C:\\Users'), false);
    assert.equal(pdLocal.gaps[0].includes('C:\\Users'), false);
    assert.equal(pdLocal.keyword.blockingCount, 1);
    assert.equal(pdLocal.keyword.relatedRows.length, 1);
    assert.equal(pdLocal.troEvidence.length, 1);
    assert.equal(pdLocal.design.items[0].photoSource, 'local');
    assert.equal(pdLocal.design.items[0].photoUrl, '/api/reports/patent-image?asin=B0PAT00001&no=USD100001S');
    assert.equal(pdLocal.design.items[0].visionVerdict, 'C');
    assert.equal(pdLocal.design.items[0].figuresReviewed, 1);
    assert.equal(pdLocal.design.items[1].photoSource, 'signed');
    assert.equal(pdLocal.design.items[1].photoUrl, freshUrl);
    assert.ok(pdLocal.design.items[1].photoExpiresAt);
    assert.equal(pdLocal.design.items[2].photoSource, 'none');
    assert.equal(pdLocal.design.items[2].photoUrl, null);
    assert.equal(pdLocal.design.items[2].googlePatentsUrl, 'https://patents.google.com/patent/USD100003S/en');

    // Seed mode: ZERO zhihuiya / AKID / q-sign / Windows paths; all photoUrl === null
    const pdSeed = buildPatentDossier(mockPick, {
      site: 'US',
      platform: 'amazon',
      outRoot,
      runDirAbs,
      sanitizeForSeed: true,
      nowMs,
    });
    const pdSeedDump = JSON.stringify(pdSeed);
    assert.equal(/AKID|zhihuiya|q-sign|C:\\\\Users/i.test(pdSeedDump), false);
    assert.ok(pdSeed.design.items.every((it) => it.photoUrl === null && it.photoSource === 'none'));

    // Non-US site MUST have usPatentAvailable: false and status: 'not_applicable' (never 'cleared')
    const pdDe = buildPatentDossier(mockPick, {site: 'DE', platform: 'amazon', outRoot, runDirAbs});
    assert.equal(pdDe.usPatentAvailable, false);
    assert.equal(pdDe.status, 'not_applicable');
    assert.notEqual(pdDe.status, 'cleared');

    // 4. buildCashflowModel: multi-pack unitGoodsCny + null-ad protection
    const cfMulti = buildCashflowModel(mockPick, {site: 'US', currencySymbol: '$'});
    assert.equal(cfMulti.fxRate, 6.7);
    assert.equal(cfMulti.unitGoodsUsd, 1.34);
    assert.equal(cfMulti.unitGoodsCny, 8.98);
    assert.equal(cfMulti.quoteCny, 0.03);
    assert.equal(cfMulti.isMultiPackHint, true);
    assert.equal(cfMulti.hasMeasuredNet, true);
    assert.equal(cfMulti.paybackMonthsStatic, 0.32);
    assert.equal(cfMulti.settlementDays, 17);
    assert.equal(cfMulti.settlementConservativeDays, 26);
    assert.equal(cfMulti.rawLeadTimes.productionDays, null);
    assert.equal(cfMulti.logisticsPresets.length, 3);
    assert.equal(cfMulti.scenarios.length, 3);

    const cfMissingAd = buildCashflowModel(
      {
        ...mockPick,
        account: {...mockPick.account, adCostPerOrder: null, netAfterAd: null},
        capital: null,
      },
      {site: 'US', currencySymbol: '$'},
    );
    assert.equal(cfMissingAd.hasMeasuredNet, false);
    assert.equal(cfMissingAd.paybackMonthsStatic, null);
    assert.equal(cfMissingAd.firstOrderQty, 50);
    assert.equal(cfMissingAd.cashRequiredCny, 2783);

    // 5. renderCommercialReportHtml: Amazon link + interactive donut/trend/patent/cashflow hooks
    const html = renderCommercialReportHtml({
      displayTitle: 'US 蓝海测试报告',
      site: 'US',
      day: '2026-12-30',
      pickCards: [
        {
          asin: 'B0PAT00001',
          title: mockPick.title,
          site: 'US',
          currencySymbol: '$',
          listingUrl: 'https://www.amazon.com/dp/B0PAT00001',
          price: 35.98,
          sales: 133.3,
          revenue: 4796,
          grade: 'A',
          grossMarginPct: 65.3,
          costBreakdown: {
            goods: 1.34,
            duty: 0.53,
            freight: 0.47,
            referral: 5.23,
            fulfillment: 3.66,
            returns: 1.24,
            ad: 5.58,
            net: 17.93,
          },
          marketMetrics: {
            name: 'Magnets',
            trendSeries: [
              {period: '202601', value: 1000},
              {period: '202602', value: 1200},
            ],
          },
          patentDossier: pdLocal,
          cashflowModel: cfMulti,
        },
      ],
    });
    assert.match(html, /打开亚马逊原页 ↗/);
    assert.match(html, /https:\/\/www\.amazon\.com\/dp\/B0PAT00001/);
    assert.match(html, /data-seg-key="goods"/);
    assert.match(html, /data-seg-key="net"/);
    assert.match(html, /class="tr-hit"/);
    assert.match(html, /class="tip-card"/);
    assert.match(html, /patents\.google\.com\/patent\/USD100001S\/en/);
    assert.match(html, /不构成正式法律意见/);
    assert.match(html, /class="panel cf-sim"/);
    assert.match(html, /class="sec-nav"/);
    assert.match(html, /data-sec="patent"/);
    assert.match(html, /data-k="goodsCny"/);

    // 6. Seed bundle on disk: zero secrets/paths + full sanitized dossiers & 8 scalars
    const rawSeedText = readFileSync(join(process.cwd(), 'selection-engine/web/verified-picks-seed.json'), 'utf8');
    assert.equal(/AKID[A-Za-z0-9]{6,}|zhihuiya\.com|q-sign-|[A-Za-z]:\\\\/i.test(rawSeedText), false);
    const seedParsed = JSON.parse(rawSeedText);
    assert.equal(seedParsed.picks.length, 11);
    assert.equal(seedParsed.reports.length, 7);
    assert.ok(
      seedParsed.picks.every((p) => p.listingUrl && 'ftoLevel' in p && 'hasMeasuredNet' in p && 'cashRequiredCny' in p),
    );
    const seedDossier = loadProductDossier({
      outRoot: join(dir, 'empty'),
      asin: 'B0HP1MSMBH',
      site: 'US',
      platform: 'amazon',
      includeSeed: true,
    });
    assert.equal(seedDossier?.ok, true);
    assert.equal(seedDossier?.dossier.patentDossier.ftoLevel, 'RED');
    assert.equal(seedDossier?.dossier.cashflowModel.hasMeasuredNet, false);
    assert.equal(seedDossier?.dossier.cashflowModel.paybackMonthsStatic, null);
  });
});

test('HTTP 端点：/api/products/dossier、/api/reports/patent-image 防穿越与 Web UI 过滤 heartbeat', async () => {
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    const boDir = join(outRoot, 'blueocean', '2026-12-30-US-99');
    mkdirSync(join(boDir, 'fto-triage'), {recursive: true});
    mkdirSync(join(outRoot, 'heartbeat'), {recursive: true});
    mkdirSync(join(outRoot, 'audit', 'patent-audit', 'img', 'B0HTTP0001'), {recursive: true});
    writeFileSync(join(outRoot, 'heartbeat', '2026-12-30.md'), '# 心跳正常\n- OK\n');
    writeFileSync(
      join(outRoot, 'audit', 'patent-audit', 'img', 'B0HTTP0001', 'USD900001S.png'),
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    );
    writeFileSync(
      join(boDir, 'blueocean.json'),
      JSON.stringify({
        generatedAt: '2026-12-30T00:00:00Z',
        profile: {site: 'US'},
        picks: [
          {
            asin: 'B0HTTP0001',
            title: 'HTTP Dossier Item',
            price: 29.99,
            sales: 200,
            grade: {letter: 'A'},
            patentStatus: 'cleared',
            patentImage: {hits: 50, verified: 1, blocking: 1, allBlocking: [{no: 'USD900001S', title: 'Test Design'}]},
            ftoTriage: {result: 'YELLOW', gapCount: 3, gaps: ['g1', 'g2', 'g3']},
            account: {goods: {usd: 3.0}, netAfterAd: 6.5, grossMarginPct: 40, adCostPerOrder: 4.5, quote: {cny: 20}},
            firstOrder: {units: 100, days: 21, fx: {rate: 6.7}},
            commercialBudget: {firstOrderCny: 3000, adTestBudgetCny: 2000, cashRequiredCny: 5000},
            capital: {
              cashRequiredUsd: 746.27,
              paybackMonths: 0.8,
              components: {firstOrderQty: 100, unitCost: 4.5, monthlyUnits: 142.9, settlementDays: 17},
            },
          },
        ],
      }),
    );

    // Direct function defaults preserve heartbeat for CLI; includeHeartbeat: false filters it
    assert.equal(
      scanReports({outRoot}).some((r) => r.kind === 'heartbeat'),
      true,
    );
    assert.equal(
      scanReports({outRoot, includeHeartbeat: false}).some((r) => r.kind === 'heartbeat'),
      false,
    );

    const {server} = createCockpitServer({
      root: dir,
      outRoot,
      env: {USERPROFILE: dir, HOME: dir, SORFTIME_OFFLINE: '1'},
      home: dir,
      includeSeed: true,
      localProbe: async () => ({available: false, modelInstalled: false, reason: 'offline'}),
      balanceCheck: async () => ({ok: true, creditLeft: 5000}),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      // Web API never exposes heartbeat
      const reps = await (await fetch(`${base}/api/reports`)).json();
      assert.equal(
        reps.reports.some((r) => r.kind === 'heartbeat'),
        false,
      );
      const arts = await (await fetch(`${base}/api/artifacts`)).json();
      assert.equal(
        arts.artifacts.some((a) => a.kind === 'heartbeat'),
        false,
      );

      // /api/products includes 8 lightweight scalars
      const prods = await (await fetch(`${base}/api/products`)).json();
      const hit = prods.products.find((p) => p.asin === 'B0HTTP0001');
      assert.ok(hit);
      assert.equal(hit.ftoLevel, 'YELLOW');
      assert.equal(hit.ftoGapCount, 3);
      assert.equal(hit.designBlockingCount, 1);
      assert.equal(hit.paybackMonthsStatic, 0.8);
      assert.equal(hit.cashRequiredCny, 5000);
      assert.equal(hit.firstOrderQty, 100);
      assert.equal(hit.settlementDays, 17);
      assert.equal(hit.hasMeasuredNet, true);

      // /api/products/dossier local + seed + 404
      const dosLocal = await (
        await fetch(`${base}/api/products/dossier?asin=B0HTTP0001&site=US&platform=amazon`)
      ).json();
      assert.equal(dosLocal.ok, true);
      assert.equal(dosLocal.dossier.listingUrl, 'https://www.amazon.com/dp/B0HTTP0001');
      assert.equal(dosLocal.dossier.patentDossier.design.items[0].photoSource, 'local');
      assert.equal(dosLocal.dossier.cashflowModel.hasMeasuredNet, true);

      const dosMiss = await fetch(`${base}/api/products/dossier?asin=B0NOTEXIST&site=US&platform=amazon`);
      assert.equal(dosMiss.status, 404);

      // /api/reports/patent-image valid + traversal blocked + 404
      const imgOk = await fetch(`${base}/api/reports/patent-image?asin=B0HTTP0001&no=USD900001S`);
      assert.equal(imgOk.status, 200);
      assert.equal(imgOk.headers.get('content-type'), 'image/png');
      assert.equal(imgOk.headers.get('cache-control'), 'no-store');

      const imgTrav1 = await fetch(`${base}/api/reports/patent-image?asin=..%2F..%2Fetc&no=USD900001S`);
      assert.equal(imgTrav1.status, 400);
      const imgTrav2 = await fetch(`${base}/api/reports/patent-image?asin=B0HTTP0001&no=..%2Fsecret`);
      assert.equal(imgTrav2.status, 400);
      const imgMiss = await fetch(`${base}/api/reports/patent-image?asin=B0HTTP0001&no=USD999999S`);
      assert.equal(imgMiss.status, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
