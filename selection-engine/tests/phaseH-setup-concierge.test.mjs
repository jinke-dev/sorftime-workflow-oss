// tests/phaseH-setup-concierge.test.mjs — 对话式「设置与连接」AI 配置助手、硬件推荐与白名单任务离线测试（0 积分）
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import './_offline.mjs';

const {readLocalConfig, writeLocalConfig} = await import('../platforms/core/local-config.mjs');
const {recommendLocalModels, probeHardware} = await import('../web/hardware-probe.mjs');
const {parseSetupPaste, handleSetupChat, maskToken} = await import('../web/setup-concierge.mjs');
const {saveLocalAi, saveHarnessMode, syncMcpKeyToCli, readRedactedConfigStatus} =
  await import('../web/config-store.mjs');
const {createJobRunner} = await import('../web/job-runner.mjs');
const {createCockpitServer} = await import('../web/server.mjs');

const withTmp = async (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'sorftime-setup-chat-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
};

test('local-config：env > file > default，拒绝非回环地址与非法模型名', async () => {
  await withTmp(async (home) => {
    const baseEnv = {USERPROFILE: home, HOME: home};
    const def = readLocalConfig({env: baseEnv, home});
    assert.equal(def.endpoint, 'http://127.0.0.1:8081');
    assert.equal(def.source, 'default');

    writeLocalConfig({
      endpoint: 'http://127.0.0.1:11434/',
      model: 'qwen2.5:7b',
      provider: 'ollama',
      env: baseEnv,
      home,
    });
    const fromFile = readLocalConfig({env: baseEnv, home});
    assert.equal(fromFile.endpoint, 'http://127.0.0.1:11434');
    assert.equal(fromFile.model, 'qwen2.5:7b');
    assert.equal(fromFile.provider, 'ollama');
    assert.equal(fromFile.source, 'file');

    const fromEnv = readLocalConfig({
      env: {...baseEnv, SORFTIME_LOCAL_URL: 'http://localhost:9000/', SORFTIME_LOCAL_MODEL: 'qwen3:14b'},
      home,
    });
    assert.equal(fromEnv.endpoint, 'http://localhost:9000');
    assert.equal(fromEnv.model, 'qwen3:14b');
    assert.equal(fromEnv.source, 'env');

    assert.throws(() =>
      writeLocalConfig({endpoint: 'https://evil.example/v1', model: 'qwen2.5:7b', env: baseEnv, home}),
    );
    assert.throws(() =>
      writeLocalConfig({endpoint: 'http://127.0.0.1:11434', model: 'bad;rm -rf /', env: baseEnv, home}),
    );
  });
});

test('recommendLocalModels：覆盖 24GB 独显 / 8GB 显卡 / 16GB 核显本 / 8GB 小内存四档', () => {
  const high = recommendLocalModels({
    os: {platform: 'win32'},
    ram: {totalGb: 64},
    gpu: {vendor: 'nvidia', name: 'RTX 4090', vramGb: 24, unified: false},
    ollama: {models: ['qwen2.5:14b']},
  });
  assert.equal(high.tier, 'high');
  assert.equal(high.primary.id, 'qwen2.5:14b');
  assert.equal(high.primary.installed, true);

  const mid = recommendLocalModels({
    os: {platform: 'darwin'},
    ram: {totalGb: 24},
    gpu: {vendor: 'apple', name: 'Apple M3 Pro', vramGb: 24, unified: true},
    ollama: {models: []},
  });
  assert.equal(mid.tier, 'high');
  assert.equal(mid.installLinks.installCommand, 'brew install ollama');

  const midGpu = recommendLocalModels({
    os: {platform: 'win32'},
    ram: {totalGb: 32},
    gpu: {vendor: 'nvidia', name: 'RTX 4060', vramGb: 8, unified: false},
    ollama: {models: []},
  });
  assert.equal(midGpu.tier, 'mid');
  assert.equal(midGpu.primary.id, 'qwen2.5:7b');

  const light = recommendLocalModels({
    os: {platform: 'linux'},
    ram: {totalGb: 16},
    gpu: null,
    ollama: {models: []},
  });
  assert.equal(light.tier, 'light');
  assert.equal(light.primary.id, 'qwen2.5:3b');

  const low = recommendLocalModels({
    os: {platform: 'win32'},
    ram: {totalGb: 8},
    gpu: null,
    ollama: {models: []},
  });
  assert.equal(low.tier, 'cloud-only');
  assert.equal(low.canRunLocal, false);
});

test('probeHardware：mock execFile 与 fetch 正常识别显卡与 Ollama，零外部依赖', async () => {
  const hw = await probeHardware({
    env: {},
    home: tmpdir(),
    osInfo: {
      platform: 'win32',
      arch: 'x64',
      cpus: [{model: 'Ryzen 9'}],
      cpuCores: 16,
      totalmem: 32 * 1024 ** 3,
      freemem: 20 * 1024 ** 3,
    },
    execFileImpl: async (cmd) => {
      if (cmd === 'nvidia-smi') return {stdout: 'NVIDIA GeForce RTX 4070, 12288\n', stderr: ''};
      if (cmd === 'ollama') return {stdout: 'ollama version is 0.6.5\n', stderr: ''};
      throw new Error('unexpected');
    },
    fetchImpl: async (url) => {
      if (url.includes(':11434/api/tags')) {
        return {ok: true, json: async () => ({models: [{name: 'qwen2.5:7b'}]})};
      }
      throw new Error('offline');
    },
  });
  assert.equal(hw.gpu.vramGb, 12);
  assert.equal(hw.ollama.installed, true);
  assert.equal(hw.ollama.running, true);
  assert.deepEqual(hw.ollama.models, ['qwen2.5:7b']);
});

test('parseSetupPaste：准确解析官方 MCP/CLI 指令、拒绝星号掩码、识别云端预设与意图', () => {
  const fakeMcp = 'cnnDUMMY_SECRET_TOKEN_12345zz09';
  const mcpPaste = `亚马逊 是我在做的平台，请帮我配置 Sorftime MCP，按你当前支持的 MCP 能力自动选择方式：\n方式一（优先，远程托管版）：https://mcp.sorftime.com?key=${fakeMcp}\n方式二（本地版）：我的 Key 是：${fakeMcp}`;
  const r1 = parseSetupPaste(mcpPaste);
  assert.equal(r1.mcpKey, fakeMcp);
  assert.equal(r1.intent, 'apply-credentials');

  const maskedPaste = 'https://mcp.sorftime.com?key=cnn********************zz09';
  const rMask = parseSetupPaste(maskedPaste);
  assert.equal(rMask.mcpKey, null);
  assert.equal(rMask.intent, 'masked-warning');

  const fakeSk = 'cnnDUMMY_CLI_SECRET_98765zz09';
  const cliPaste = `请帮我安装并配置 Sorftime CLI：\n2. 添加我的账户: sorftime add shopmain ${fakeSk}\n3. 设为默认账户: sorftime use shopmain`;
  const r2 = parseSetupPaste(cliPaste);
  assert.deepEqual(r2.cli, {profileName: 'shopmain', accountSK: fakeSk});

  const rCloud = parseSetupPaste(['sk', 'dummyDeepSeekKey99999999'].join('-'), 'deepseek');
  assert.equal(rCloud.cloud.providerId, 'deepseek');
  assert.equal(rCloud.cloud.model, 'deepseek-chat');

  assert.equal(parseSetupPaste('帮我检测电脑推荐本地模型').intent, 'hardware-local');
  assert.equal(parseSetupPaste('一键启用直连 Harness AI').intent, 'harness-enable');
  assert.equal(maskToken(['sk', '1234567890abcdef'].join('-')), 'sk-****def');
});

test('handleSetupChat + config-store：写盘成功且返回 JSON 绝不含任何原始密钥', async () => {
  await withTmp(async (home) => {
    const env = {USERPROFILE: home, HOME: home};
    const fakeMcpKey = 'cnnFAKE_MCP_VALUE_ABCDEF_99';
    const fakeAiKey = ['sk', 'FAKE_DEEPSEEK_KEY_XYZZY_88'].join('-');

    const mcpRes = await handleSetupChat({
      message: `https://mcp.sorftime.com?key=${fakeMcpKey}`,
      env,
      home,
      localProbe: async () => ({available: false, modelInstalled: false}),
      balanceCheck: async () => ({ok: true, creditLeft: 6600, error: null}),
    });
    const dump1 = JSON.stringify(mcpRes);
    assert.equal(dump1.includes(fakeMcpKey), false);
    assert.equal(mcpRes.balance, 6600);
    assert.ok(mcpRes.actionsPerformed.includes('mcp-saved'));
    assert.ok(mcpRes.cards.syncCli);

    const synced = syncMcpKeyToCli({profileName: 'main', env, home});
    assert.equal(synced.currentProfile, 'main');
    const cliFile = JSON.parse(readFileSync(join(home, '.sorftime', 'config.json'), 'utf8'));
    assert.equal(cliFile.profiles[0].accountSK, fakeMcpKey);

    const cloudRes = await handleSetupChat({
      message: fakeAiKey,
      pendingProvider: 'deepseek',
      env,
      home,
      localProbe: async () => ({available: false, modelInstalled: false}),
    });
    assert.equal(JSON.stringify(cloudRes).includes(fakeAiKey), false);
    assert.ok(cloudRes.actionsPerformed.includes('cloud-saved'));

    saveLocalAi({endpoint: 'http://127.0.0.1:11434', model: 'qwen2.5:7b', provider: 'ollama', env, home});
    saveHarnessMode({enabled: true, host: 'Cursor', env, home});
    const st = await readRedactedConfigStatus({
      env,
      home,
      localProbe: async () => ({available: true, modelInstalled: true}),
    });
    assert.equal(st.harness.configured, true);
    assert.equal(st.harness.host, 'Cursor');
    assert.equal(st.local.endpoint, 'http://127.0.0.1:11434');
    assert.equal(JSON.stringify(st).includes(fakeMcpKey), false);
    assert.equal(JSON.stringify(st).includes(fakeAiKey), false);
  });
});

test('job-runner：ollama-pull 仅放行白名单模型', async () => {
  await withTmp(async (dir) => {
    const runner = createJobRunner({root: dir, outRoot: join(dir, 'out')});
    const ok = runner.previewJob({command: 'ollama-pull', flags: {model: 'qwen2.5:7b'}});
    assert.equal(ok.paid, false);
    assert.equal(ok.cliPreview, 'ollama pull qwen2.5:7b');
    assert.throws(() => runner.previewJob({command: 'ollama-pull', flags: {model: 'evil;rm -rf /'}}));
    assert.throws(() => runner.previewJob({command: 'ollama-pull', flags: {model: 'unknown:99b'}}));
  });
});

test('cockpit server：新增 setup-chat 路由受 CSRF 保护并正常服务静态模块', async () => {
  await withTmp(async (dir) => {
    const outRoot = join(dir, 'out');
    mkdirSync(outRoot, {recursive: true});
    const env = {USERPROFILE: dir, HOME: dir};
    const {server, sessionToken} = createCockpitServer({
      root: dir,
      outRoot,
      env,
      home: dir,
      localProbe: async () => ({available: false, modelInstalled: false}),
      hardwareProbe: async () => ({
        os: {platform: 'win32', arch: 'x64'},
        cpu: {model: 'Test CPU', cores: 8},
        ram: {totalGb: 32, freeGb: 16},
        gpu: {vendor: 'nvidia', name: 'RTX 4060', vramGb: 8, unified: false},
        ollama: {installed: false, version: null, running: false, models: []},
        hostTools: [{id: 'codex', name: 'Codex', detected: true}],
      }),
      balanceCheck: async () => ({ok: true, creditLeft: 5000, error: null}),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const jsRes = await fetch(`${base}/views-setup-chat.js`);
      assert.equal(jsRes.status, 200);

      const hwRes = await fetch(`${base}/api/setup/hardware`);
      assert.equal(hwRes.status, 200);
      const hwJson = await hwRes.json();
      assert.equal(hwJson.recommendation.primary.id, 'qwen2.5:7b');

      const noCsrf = await fetch(`${base}/api/setup/chat`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message: '检测电脑'}),
      });
      assert.equal(noCsrf.status, 403);

      const chatRes = await fetch(`${base}/api/setup/chat`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({message: '检测电脑推荐本地模型'}),
      });
      assert.equal(chatRes.status, 200);
      const chatJson = await chatRes.json();
      assert.ok(chatJson.cards.hardware);

      const hRes = await fetch(`${base}/api/config/harness`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Sorftime-Token': sessionToken},
        body: JSON.stringify({enabled: true, host: 'Codex'}),
      });
      assert.equal(hRes.status, 200);
      const hJson = await hRes.json();
      assert.equal(hJson.status.harness.configured, true);
    } finally {
      server.close();
    }
  });
});
