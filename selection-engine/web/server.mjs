// @ts-check
// web/server.mjs — 仅绑 127.0.0.1 的本地控制台 HTTP 服务（0 依赖、CSRF Token、严格路径白名单）
import http from 'node:http';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {repoRoot} from '../platforms/core/mcp.mjs';
import {loadCatalog} from '../programs/catalog.mjs';
import {SELECT_PRESETS} from '../programs/select/presets.mjs';
import {VIEWS as MARKET_VIEWS} from '../programs/market.mjs';
import {plan as routePlan, renderPlan} from '../programs/route.mjs';
import {ensureFx} from '../economics/fx-live.mjs';
import {estimateWantCredits} from '../programs/blueocean/credit-estimate.mjs';
import {
  defaultOutcomesPath,
  OUTCOME_STAGE_LABELS,
  OUTCOME_STAGES,
  readOutcomes,
  summarizeOutcomes,
  upsertOutcome,
  writeOutcomes,
} from '../audit/scoreboard-outcomes.mjs';
import {readJson, readJsonl, watchItemsOf} from '../audit/pick-scoreboard.mjs';
import {
  readRedactedConfigStatus,
  saveCliKey,
  saveCloudAi,
  saveHarnessMode,
  saveLocalAi,
  saveMcpKey,
  syncMcpKeyToCli,
  testMcpBalance,
} from './config-store.mjs';
import {probeHardware, recommendLocalModels} from './hardware-probe.mjs';
import {handleSetupChat} from './setup-concierge.mjs';
import {buildAsinImageMap, resolveSafeOutFile, scanProducts, scanReports} from './reports-index.mjs';
import {loadProductDossier, loadReportDetail, renderDownloadableReport} from './report-detail.mjs';
import {createJobRunner} from './job-runner.mjs';
import {runAgentChat, runAgentReadback} from './agent-chat.mjs';
import {clearAgentThread, loadAgentMemory} from './agent-memory.mjs';
import {scanArtifactDossiers, summarizeArtifactFile} from './artifact-summary.mjs';
import {parseLink, extractGoods} from '../programs/link-parse.mjs';
import {
  clearProfileFile,
  DEFAULT_PROFILE,
  inspectProfileFile,
  recommendPlaybook,
  resolveProfile,
  saveProfileFile,
  selectionPolicyOf,
} from '../programs/seller-profile.mjs';

const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url));
const MAX_BODY_BYTES = 1_048_576;

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
});

const STATIC_FILES = new Set([
  '/styles-base.css',
  '/styles-aurora.css',
  '/styles-components.css',
  '/styles-studio.css',
  '/styles-gallery.css',
  '/styles-agent.css',
  '/styles-report.css',
  '/styles-workbench.css',
  '/styles-setup.css',
  '/fx-canvas.js',
  '/home-charts.js',
  '/stage-stream.js',
  '/app.js',
  '/launcher-meta.js',
  '/views-launcher.js',
  '/views-products.js',
  '/product-drawer.js',
  '/patent-workbench.js',
  '/payback-forecaster.js',
  '/report-interactive.js',
  '/views-report-viewer.js',
  '/views-data.js',
  '/views-setup-chat.js',
  '/views-profile-modal.js',
  '/agent-cards.js',
  '/views-agent.js',
  '/sorftime-logo.png',
  '/fonts/inter-latin-wght-normal.woff2',
]);

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('请求体过大（上限 1 MB）'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

function safeTokenEqual(a, b) {
  const ba = Buffer.from(String(a ?? ''), 'utf8');
  const bb = Buffer.from(String(b ?? ''), 'utf8');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}

function isAllowedHost(hostHeader) {
  const h = String(hostHeader ?? '').toLowerCase();
  return /^127\.0\.0\.1(?::\d+)?$/.test(h) || /^localhost(?::\d+)?$/.test(h);
}

function isAllowedOrigin(originHeader) {
  if (!originHeader) return true;
  return /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(String(originHeader));
}

function buildCatalogPayload() {
  const doc = loadCatalog();
  const presetsByPlatform = {};
  for (const [key, p] of Object.entries(SELECT_PRESETS)) {
    const plat = String(p.platform ?? 'amazon').toLowerCase();
    (presetsByPlatform[plat] ??= []).push({
      key,
      num: p.num,
      name: p.name,
      platform: plat,
      site: p.site ?? (plat === 'shopee' ? 'SG' : 'US'),
      basis: p.basis ?? '',
    });
  }
  return {
    stages: doc.stages.map((s) => ({
      num: s.num,
      key: s.key,
      name: s.name,
      program: s.program,
      input: s.input,
      question: s.question,
      status: s.status,
    })),
    surfaceCount: doc.dataSurfaces.length,
    presetCount: Object.keys(SELECT_PRESETS).length,
    presetsByPlatform,
    marketViews: Object.entries(MARKET_VIEWS).map(([key, v]) => ({
      key,
      about: v.about ?? key,
      needs: v.needs ?? [],
    })),
    outcomeStages: OUTCOME_STAGES.map((k) => ({key: k, label: OUTCOME_STAGE_LABELS[k]})),
  };
}

export function createCockpitServer({
  root = repoRoot,
  outRoot = join(root, 'out'),
  env = process.env,
  home = undefined,
  localProbe = null,
  hardwareProbe = null,
  balanceCheck = testMcpBalance,
  jobRunner = null,
  agentLlm = null,
  includeSeed = root === repoRoot,
} = {}) {
  const sessionToken = randomBytes(32).toString('hex');
  const runner = jobRunner ?? createJobRunner({root, outRoot});
  const watchFile = join(outRoot, 'audit', 'picks-watchlist.json');
  const snapFile = join(outRoot, 'audit', 'picks-watch-snapshots.jsonl');
  const outcomesFile = defaultOutcomesPath(root === repoRoot ? root : join(outRoot, '..'));

  const server = http.createServer(async (req, res) => {
    try {
      if (!isAllowedHost(req.headers.host)) {
        return sendJson(res, 403, {ok: false, error: '仅允许本机 127.0.0.1 / localhost 访问'});
      }
      const method = req.method ?? 'GET';
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = url.pathname;

      if (method === 'GET' && pathname === '/') {
        const html = readFileSync(join(PUBLIC_DIR, 'index.html'), 'utf8').replace('__SORFTIME_TOKEN__', sessionToken);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy':
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; frame-src 'self'; connect-src 'self'",
        });
        res.end(html);
        return;
      }

      if (method === 'GET' && STATIC_FILES.has(pathname)) {
        const file = join(PUBLIC_DIR, pathname.slice(1));
        const ext = extname(file);
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(readFileSync(file));
        return;
      }

      if (pathname.startsWith('/api/') && method !== 'GET') {
        if (!isAllowedOrigin(req.headers.origin) || !safeTokenEqual(req.headers['x-sorftime-token'], sessionToken)) {
          return sendJson(res, 403, {ok: false, error: '会话校验失败（Origin 或 CSRF Token 不匹配）'});
        }
      }

      if (method === 'GET' && pathname === '/api/status') {
        return sendJson(res, 200, await readRedactedConfigStatus({env, home, root, localProbe}));
      }
      if (method === 'GET' && pathname === '/api/balance') {
        return sendJson(res, 200, await balanceCheck());
      }
      if (method === 'GET' && pathname === '/api/catalog') {
        return sendJson(res, 200, buildCatalogPayload());
      }
      if (method === 'GET' && pathname === '/api/blueocean-estimate') {
        const rawSite = String(url.searchParams.get('site') ?? 'US').toUpperCase();
        const site = ['US', 'GB', 'DE'].includes(rawSite) ? rawSite : 'US';
        const want = Math.max(1, Math.min(50, Math.floor(Number(url.searchParams.get('want')) || 3)));
        const estimate = estimateWantCredits({REPO: root, site, want});
        return sendJson(res, 200, {ok: true, site, want, estimate});
      }
      if (method === 'POST' && pathname === '/api/ask') {
        const body = await readJsonBody(req);
        const utterance = String(body?.utterance ?? '').trim();
        if (!utterance) return sendJson(res, 400, {ok: false, error: '请输入你想问的问题'});
        const flags = body?.flags && typeof body.flags === 'object' ? body.flags : {};
        if (/[￥¥]|人民币|万元|元|块/.test(utterance)) {
          await ensureFx().catch(() => null);
        }
        const planned = routePlan(utterance, flags);
        return sendJson(res, 200, {ok: true, markdown: renderPlan(planned), plan: planned});
      }
      if (method === 'POST' && pathname === '/api/agent/chat') {
        const body = await readJsonBody(req);
        const message = String(body?.message ?? '').trim();
        if (!message) return sendJson(res, 400, {ok: false, error: '请输入你想问的问题'});
        const wantsStream =
          body?.stream === true ||
          String(req.headers.accept ?? '')
            .toLowerCase()
            .includes('text/event-stream');
        if (!wantsStream) {
          const result = await runAgentChat({
            message,
            agentId: body?.agentId,
            history: body?.history,
            root,
            outRoot,
            env,
            home,
            runner,
            localProbe,
            balanceCheck,
            llmStreamImpl: agentLlm,
            includeSeed,
          });
          return sendJson(res, 200, result);
        }
        const ac = new AbortController();
        res.on('close', () => {
          if (!res.writableEnded) ac.abort();
        });
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Content-Type-Options': 'nosniff',
        });
        try {
          await runAgentChat({
            message,
            agentId: body?.agentId,
            history: body?.history,
            root,
            outRoot,
            env,
            home,
            runner,
            localProbe,
            balanceCheck,
            llmStreamImpl: agentLlm,
            includeSeed,
            signal: ac.signal,
            onEvent(ev, data) {
              if (!res.writableEnded) res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
            },
          });
        } catch (err) {
          if (!res.writableEnded) {
            res.write(`event: error\ndata: ${JSON.stringify({error: String(err?.message ?? err).slice(0, 200)})}\n\n`);
          }
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      if (method === 'GET' && pathname === '/api/profile') {
        const inspected = inspectProfileFile(root);
        const resolved = resolveProfile(inspected.expired ? {} : (inspected.profile ?? {}));
        const policy = selectionPolicyOf(resolved.profile);
        const playbook = recommendPlaybook(resolved.profile);
        return sendJson(res, 200, {
          ok: true,
          saved: Boolean(inspected.exists && !inspected.expired && !inspected.corrupted),
          meta: inspected.meta,
          profile: resolved.profile,
          level: resolved.level,
          tier: policy.tier,
          categoryMode: policy.categoryMode,
          reasons: policy.reasons,
          recommendedMode: playbook.primary.id,
        });
      }
      if (method === 'POST' && pathname === '/api/profile') {
        const body = await readJsonBody(req);
        const clean = {};
        for (const k of Object.keys(DEFAULT_PROFILE)) {
          if (body?.[k] !== undefined && body[k] !== null && body[k] !== '') clean[k] = body[k];
        }
        if (clean.capitalCapUsd !== undefined)
          clean.capitalCapUsd = Math.max(100, Math.min(5_000_000, Number(clean.capitalCapUsd) || 500));
        for (const b of ['factory', 'ownBrand', 'brandAuthorized'])
          if (clean[b] !== undefined) clean[b] = Boolean(clean[b]);
        saveProfileFile(clean, root, {source: 'cockpit'});
        const resolved = resolveProfile(clean);
        const policy = selectionPolicyOf(resolved.profile);
        const playbook = recommendPlaybook(resolved.profile);
        return sendJson(res, 200, {
          ok: true,
          saved: true,
          profile: resolved.profile,
          level: resolved.level,
          tier: policy.tier,
          categoryMode: policy.categoryMode,
          reasons: policy.reasons,
          recommendedMode: playbook.primary.id,
        });
      }
      if (method === 'DELETE' && pathname === '/api/profile') {
        clearProfileFile(root);
        const resolved = resolveProfile({});
        const policy = selectionPolicyOf(resolved.profile);
        const playbook = recommendPlaybook(resolved.profile);
        return sendJson(res, 200, {
          ok: true,
          saved: false,
          profile: resolved.profile,
          level: resolved.level,
          tier: policy.tier,
          categoryMode: policy.categoryMode,
          reasons: policy.reasons,
          recommendedMode: playbook.primary.id,
        });
      }
      if (method === 'POST' && pathname === '/api/link-parse') {
        const body = await readJsonBody(req);
        const input = String(body?.input ?? '').trim();
        if (!input) return sendJson(res, 400, {ok: false, error: '请输入商品链接'});
        return sendJson(res, 200, {ok: true, parsed: parseLink(input), goods: extractGoods(input)});
      }
      if (method === 'GET' && pathname === '/api/agent/threads') {
        return sendJson(res, 200, {ok: true, ...loadAgentMemory(outRoot)});
      }
      if (method === 'POST' && pathname === '/api/agent/threads/clear') {
        const body = await readJsonBody(req);
        const state = clearAgentThread(outRoot, body?.agentId || null);
        return sendJson(res, 200, {ok: true, ...state});
      }
      if (method === 'POST' && pathname === '/api/agent/readback') {
        const body = await readJsonBody(req);
        const job = body?.jobId ? runner.getJob(String(body.jobId)) : null;
        const wantsStream =
          body?.stream === true ||
          String(req.headers.accept ?? '')
            .toLowerCase()
            .includes('text/event-stream');
        if (!wantsStream) {
          const result = await runAgentReadback({
            agentId: body?.agentId,
            job: job ? runner.serialize(job) : body?.job || null,
            artifactRel: body?.artifactRel || null,
            root,
            outRoot,
            env,
            home,
            llmStreamImpl: agentLlm,
          });
          return sendJson(res, 200, result);
        }
        const ac = new AbortController();
        res.on('close', () => {
          if (!res.writableEnded) ac.abort();
        });
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Content-Type-Options': 'nosniff',
        });
        try {
          await runAgentReadback({
            agentId: body?.agentId,
            job: job ? runner.serialize(job) : body?.job || null,
            artifactRel: body?.artifactRel || null,
            root,
            outRoot,
            env,
            home,
            llmStreamImpl: agentLlm,
            signal: ac.signal,
            onEvent(ev, data) {
              if (!res.writableEnded) res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
            },
          });
        } catch (err) {
          if (!res.writableEnded) {
            res.write(`event: error\ndata: ${JSON.stringify({error: String(err?.message ?? err).slice(0, 200)})}\n\n`);
          }
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }
      if (method === 'GET' && pathname === '/api/artifacts') {
        return sendJson(res, 200, {ok: true, artifacts: scanArtifactDossiers({outRoot, includeHeartbeat: false})});
      }
      if (method === 'GET' && pathname === '/api/reports') {
        return sendJson(res, 200, {ok: true, reports: scanReports({outRoot, includeSeed, includeHeartbeat: false})});
      }
      if (method === 'GET' && pathname === '/api/products') {
        return sendJson(res, 200, {ok: true, products: scanProducts({outRoot, includeSeed})});
      }
      if (method === 'GET' && pathname === '/api/products/dossier') {
        const asin = url.searchParams.get('asin') ?? '';
        const site = url.searchParams.get('site') ?? 'US';
        const platform = url.searchParams.get('platform') ?? 'amazon';
        const relPath = url.searchParams.get('path') ?? '';
        const seedId = url.searchParams.get('seedId') ?? '';
        const dossier = loadProductDossier({outRoot, asin, site, platform, relPath, seedId, includeSeed});
        if (!dossier) return sendJson(res, 404, {ok: false, error: '未找到该商品的专利与回款档案'});
        return sendJson(res, 200, dossier);
      }
      if (method === 'GET' && pathname === '/api/reports/patent-image') {
        const asin = url.searchParams.get('asin') ?? '';
        const no = url.searchParams.get('no') ?? '';
        if (!/^[A-Z0-9]{10}$/.test(asin) || !/^[A-Z0-9-]+$/.test(no)) {
          return sendJson(res, 400, {ok: false, error: '无效的 ASIN 或专利号格式'});
        }
        let hit = null;
        for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
          const abs = resolveSafeOutFile(outRoot, `audit/patent-audit/img/${asin}/${no}${ext}`);
          if (abs && existsSync(abs)) {
            hit = {abs, ext};
            break;
          }
        }
        if (!hit) return sendJson(res, 404, {ok: false, error: '本地专利缓存图不存在'});
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[hit.ext] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(readFileSync(hit.abs));
        return;
      }
      if (method === 'GET' && pathname === '/api/reports/detail') {
        const rel = url.searchParams.get('path') ?? '';
        const seedId = url.searchParams.get('seedId') ?? '';
        const detail = loadReportDetail({outRoot, relPath: rel, seedId, summarizeFn: summarizeArtifactFile});
        if (!detail) return sendJson(res, 404, {ok: false, error: '报告不存在或路径越界'});
        return sendJson(res, 200, detail);
      }
      if (method === 'GET' && pathname === '/api/reports/download') {
        const rel = url.searchParams.get('path') ?? '';
        const seedId = url.searchParams.get('seedId') ?? '';
        const file = renderDownloadableReport({outRoot, relPath: rel, seedId});
        if (!file) return sendJson(res, 404, {ok: false, error: '报告不存在或路径越界'});
        const asciiName = String(file.filename || 'Sorftime-report.html').replace(/[^a-zA-Z0-9._-]+/g, '-');
        res.writeHead(200, {
          'Content-Type': file.contentType,
          'Content-Disposition': `attachment; filename="${asciiName}"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(file.body);
        return;
      }
      if (method === 'GET' && pathname === '/api/reports/file') {
        const rel = url.searchParams.get('path') ?? '';
        const target = resolveSafeOutFile(outRoot, rel);
        if (!target || !existsSync(target)) {
          return sendJson(res, 404, {ok: false, error: '报告文件不存在或路径越界'});
        }
        const ext = extname(target).toLowerCase();
        const isHtml = ext === '.html';
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] ?? 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          ...(isHtml
            ? {
                'Content-Security-Policy':
                  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https: http:; font-src data:",
              }
            : {}),
        });
        res.end(readFileSync(target));
        return;
      }
      if (method === 'POST' && pathname === '/api/reports/generate-html') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, {ok: true, job: runner.startJob({command: 'html-report', dirRel: body?.dirRel})});
      }

      if (method === 'GET' && pathname === '/api/scoreboard') {
        const imgMap = buildAsinImageMap({outRoot});
        const withImg = (item) => ({...item, image: imgMap.get(String(item?.asin ?? '').trim()) ?? null});
        const watchlist = (watchItemsOf(readJson(watchFile)) ?? []).map(withImg);
        const snaps = readJsonl(snapFile);
        const outcomes = readOutcomes(outcomesFile);
        const rawSummary = summarizeOutcomes(watchlist, snaps, outcomes);
        const summary = {
          ...rawSummary,
          records: (rawSummary.records ?? []).map(withImg),
        };
        return sendJson(res, 200, {ok: true, summary, watchlist: watchlist.slice(0, 200)});
      }
      if (method === 'POST' && pathname === '/api/scoreboard/outcome') {
        const body = await readJsonBody(req);
        const current = readOutcomes(outcomesFile);
        const {records, entry} = upsertOutcome(current, body);
        writeOutcomes(outcomesFile, records);
        const watchlist = watchItemsOf(readJson(watchFile)) ?? [];
        const snaps = readJsonl(snapFile);
        return sendJson(res, 200, {ok: true, entry, summary: summarizeOutcomes(watchlist, snaps, records)});
      }
      if (method === 'POST' && pathname === '/api/scoreboard/baseline') {
        return sendJson(res, 200, {ok: true, job: runner.startJob({command: 'track-picks', flags: {baseline: true}})});
      }
      if (method === 'POST' && pathname === '/api/scoreboard/report') {
        return sendJson(res, 200, {ok: true, job: runner.startJob({command: 'track-picks', flags: {report: true}})});
      }

      if (method === 'POST' && pathname === '/api/config/mcp') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          saveMcpKey({authorization: body?.authorization, syncCodex: Boolean(body?.syncCodex), env, home}),
        );
      }
      if (method === 'POST' && pathname === '/api/config/cli') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          saveCliKey({
            profileName: body?.profileName || 'myaccount',
            accountSK: body?.accountSK,
            setCurrent: body?.setCurrent !== false,
            env,
            home,
          }),
        );
      }
      if (method === 'POST' && pathname === '/api/config/ai') {
        const body = await readJsonBody(req);
        return sendJson(
          res,
          200,
          saveCloudAi({baseUrl: body?.baseUrl, model: body?.model, apiKey: body?.apiKey, env, home}),
        );
      }
      if (method === 'POST' && pathname === '/api/config/local') {
        const body = await readJsonBody(req);
        const result = saveLocalAi({
          endpoint: body?.endpoint || 'http://127.0.0.1:11434',
          model: body?.model,
          provider: body?.provider || 'ollama',
          env,
          home,
        });
        const status = await readRedactedConfigStatus({env, home, root, localProbe});
        return sendJson(res, 200, {ok: true, result, status});
      }
      if (method === 'POST' && pathname === '/api/config/harness') {
        const body = await readJsonBody(req);
        const result = saveHarnessMode({enabled: body?.enabled !== false, host: body?.host || 'code-ai', env, home});
        const status = await readRedactedConfigStatus({env, home, root, localProbe});
        return sendJson(res, 200, {ok: true, result, status});
      }
      if (method === 'POST' && pathname === '/api/config/sync-mcp-to-cli') {
        const body = await readJsonBody(req);
        const result = syncMcpKeyToCli({profileName: body?.profileName || 'myaccount', env, home});
        const status = await readRedactedConfigStatus({env, home, root, localProbe});
        return sendJson(res, 200, {ok: true, result, status});
      }
      if (method === 'GET' && pathname === '/api/setup/hardware') {
        const hardware = hardwareProbe ? await hardwareProbe() : await probeHardware({env, home});
        return sendJson(res, 200, {ok: true, hardware, recommendation: recommendLocalModels(hardware)});
      }
      if (method === 'POST' && pathname === '/api/setup/chat') {
        const body = await readJsonBody(req);
        const message = String(body?.message ?? '').trim();
        if (!message) return sendJson(res, 400, {ok: false, error: '请输入内容或粘贴官网配置指令'});
        const out = await handleSetupChat({
          message,
          pendingProvider: body?.pendingProvider || null,
          env,
          home,
          root,
          localProbe,
          balanceCheck,
          hwProbeImpl: hardwareProbe,
        });
        return sendJson(res, 200, out);
      }
      if (method === 'POST' && pathname === '/api/config/test-mcp') {
        return sendJson(res, 200, await balanceCheck());
      }

      if (method === 'POST' && pathname === '/api/jobs/preview') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, {ok: true, preview: runner.previewJob(body)});
      }
      if (method === 'POST' && pathname === '/api/jobs/start') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, {ok: true, job: runner.startJob(body)});
      }
      if (method === 'GET' && pathname === '/api/jobs') {
        return sendJson(res, 200, {ok: true, jobs: runner.listJobs()});
      }
      const streamMatch = pathname.match(/^\/api\/jobs\/([a-z0-9_]+)\/stream$/);
      if (method === 'GET' && streamMatch) {
        const job = runner.getJob(streamMatch[1]);
        if (!job) return sendJson(res, 404, {ok: false, error: '任务不存在'});
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        for (const line of job.lines) {
          res.write(`event: line\ndata: ${JSON.stringify(line)}\n\n`);
        }
        if (job.status !== 'running') {
          res.write(`event: done\ndata: ${JSON.stringify(runner.serialize(job))}\n\n`);
          res.end();
          return;
        }
        const listener = (event, payload) => {
          res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
          if (event === 'done') res.end();
        };
        job.listeners.add(listener);
        req.on('close', () => job.listeners.delete(listener));
        return;
      }
      const cancelMatch = pathname.match(/^\/api\/jobs\/([a-z0-9_]+)\/cancel$/);
      if (method === 'POST' && cancelMatch) {
        const cancelled = runner.cancelJob(cancelMatch[1]);
        if (!cancelled) return sendJson(res, 404, {ok: false, error: '任务不存在'});
        return sendJson(res, 200, {ok: true, job: cancelled});
      }

      sendJson(res, 404, {ok: false, error: '接口不存在'});
    } catch (err) {
      sendJson(res, 400, {ok: false, error: String(err?.message ?? err).slice(0, 240)});
    }
  });

  return {server, sessionToken};
}
