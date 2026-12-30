// @ts-check
// web/agent-tools.mjs — 真 OpenAI Tool-Calling 工具注册表与白名单执行器（0 积分自动查 / 付费任务一律只出确认卡）
import {join} from 'node:path';
import {repoRoot} from '../platforms/core/mcp.mjs';
import {SELECT_PRESETS} from '../programs/select/presets.mjs';
import {PLATFORMS, resolveSite} from '../programs/select/sites.mjs';
import {estimateWantCredits} from '../programs/blueocean/credit-estimate.mjs';
import {parseLink, extractGoods} from '../programs/link-parse.mjs';
import {
  DEFAULT_PROFILE,
  loadProfileFile,
  recommendPlaybook,
  resolveProfile,
  saveProfileFile,
  selectionPolicyOf,
} from '../programs/seller-profile.mjs';
import {ensureFx} from '../economics/fx-live.mjs';
import {SENSITIVE_VAL_RE} from '../runtime/trace.mjs';
import {defaultOutcomesPath, readOutcomes, summarizeOutcomes} from '../audit/scoreboard-outcomes.mjs';
import {readJson, readJsonl, watchItemsOf} from '../audit/pick-scoreboard.mjs';
import {readRedactedConfigStatus} from './config-store.mjs';
import {scanArtifactDossiers} from './artifact-summary.mjs';

export const SITE_MAP = Object.freeze({
  US: '美国站',
  GB: '英国站',
  DE: '德国站',
  JP: '日本站',
  CA: '加拿大站',
  FR: '法国站',
  IT: '意大利站',
  ES: '西班牙站',
  MX: '墨西哥站',
  AU: '澳洲站',
  IN: '印度站',
  BR: '巴西站',
  AE: '阿联酋站',
  SA: '沙特站',
  SG: '新加坡站',
  MY: '马来站',
  TH: '泰国站',
  VN: '越南站',
  PH: '菲律宾站',
  ID: '印尼站',
  TW: '台湾站',
  EU: '欧洲站',
});

export const PLATFORM_LABELS = Object.freeze({
  amazon: 'Amazon',
  tiktok: 'TikTok Shop',
  temu: 'Temu',
  shopee: 'Shopee',
  walmart: 'Walmart',
});

const scrub = (s) => String(s ?? '').replace(SENSITIVE_VAL_RE, '[REDACTED]');

/** 按中文国名或严格全大写独立代码匹配站点，绝不误判 in/it/id/my 等英文词 */
export function parseSite(text, fallback = null) {
  const s = String(text ?? '');
  if (/英国|(?<![A-Za-z])(?:GB|UK)(?![A-Za-z])/.test(s)) return 'GB';
  if (/德国|(?<![A-Za-z])DE(?![A-Za-z])/.test(s)) return 'DE';
  if (/日本|(?<![A-Za-z])JP(?![A-Za-z])/.test(s)) return 'JP';
  if (/加拿大|(?<![A-Za-z])CA(?![A-Za-z])/.test(s)) return 'CA';
  if (/法国|(?<![A-Za-z])FR(?![A-Za-z])/.test(s)) return 'FR';
  if (/意大利|(?<![A-Za-z])IT(?![A-Za-z])/.test(s)) return 'IT';
  if (/西班牙|(?<![A-Za-z])ES(?![A-Za-z])/.test(s)) return 'ES';
  if (/墨西哥|(?<![A-Za-z])MX(?![A-Za-z])/.test(s)) return 'MX';
  if (/澳洲|澳大利亚|(?<![A-Za-z])AU(?![A-Za-z])/.test(s)) return 'AU';
  if (/印度|(?<![A-Za-z])IN(?![A-Za-z])/.test(s)) return 'IN';
  if (/巴西|(?<![A-Za-z])BR(?![A-Za-z])/.test(s)) return 'BR';
  if (/阿联酋|(?<![A-Za-z])AE(?![A-Za-z])/.test(s)) return 'AE';
  if (/沙特|(?<![A-Za-z])SA(?![A-Za-z])/.test(s)) return 'SA';
  if (/新加坡|(?<![A-Za-z])SG(?![A-Za-z])/.test(s)) return 'SG';
  if (/马来|(?<![A-Za-z])MY(?![A-Za-z])/.test(s)) return 'MY';
  if (/泰国|(?<![A-Za-z])TH(?![A-Za-z])/.test(s)) return 'TH';
  if (/越南|(?<![A-Za-z])VN(?![A-Za-z])/.test(s)) return 'VN';
  if (/菲律宾|(?<![A-Za-z])PH(?![A-Za-z])/.test(s)) return 'PH';
  if (/印尼|印度尼西亚|(?<![A-Za-z])ID(?![A-Za-z])/.test(s)) return 'ID';
  if (/台湾|(?<![A-Za-z])TW(?![A-Za-z])/.test(s)) return 'TW';
  if (/欧洲|(?<![A-Za-z])EU(?![A-Za-z])/.test(s)) return 'EU';
  if (/美国|(?<![A-Za-z])US(?![A-Za-z])/.test(s)) return 'US';
  return fallback;
}

export function parsePlatform(text, fallback = 'amazon') {
  const s = String(text ?? '');
  if (/tiktok|\btk\b/i.test(s)) return 'tiktok';
  if (/temu/i.test(s)) return 'temu';
  if (/shopee|虾皮/i.test(s)) return 'shopee';
  if (/walmart|沃尔玛/i.test(s)) return 'walmart';
  if (/amazon|亚马逊/i.test(s)) return 'amazon';
  return fallback;
}

export function extractAgentTopic(text) {
  const quoted = String(text ?? '').match(/["“'`]([^"”'`]{2,40})["”'`]/);
  if (quoted) return quoted[1].trim();
  const cleaned = String(text ?? '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bB0[A-Z0-9]{8}\b/gi, ' ')
    .replace(
      /(?:请|帮我|帮忙|查一下|看一下|看看|分析一下|分析下|查查|排查|检查|诊断|对比一下|对比|搜一下|找一下|关于|一下|这个|这款|有没有|能不能进|的|类目|市场|走势|趋势|关键词|搜索量|长尾词|专利|侵权|合规|雷区|风险|海外|买家|吐槽|痛点|偏好|跨国|跨平台|选品|蓝海|达人|视频|爆品|爆款|新品|低价带|低价|低评|快扫|筛选|热词榜|热词|周榜|小而美|精品|品牌|快周转|低门槛|轻小件|找品|其余站点|同款|相似|带货|寻源|体检|深挖|核算|核价|美国站|英国站|德国站|日本站|加拿大站|法国站|意大利站|西班牙站|墨西哥站|澳洲站|澳大利亚站|印度站|巴西站|阿联酋站|沙特站|新加坡站|马来站|马来西亚站|泰国站|越南站|菲律宾站|印尼站|台湾站|欧洲站|美国|英国|德国|日本|加拿大|法国|意大利|西班牙|墨西哥|澳洲|澳大利亚|印度|巴西|阿联酋|沙特|新加坡|马来|马来西亚|泰国|越南|菲律宾|印尼|台湾|欧洲|亚马逊|虾皮|沃尔玛|amazon|tiktok|temu|shopee|walmart|reddit|quora|listing|acos)/gi,
      ' ',
    )
    .replace(/(?<![A-Za-z])(?:US|GB|UK|DE|JP|CA|FR|IT|ES|MX|AU|IN|BR|AE|SA|SG|MY|TH|VN|PH|ID|TW|EU)(?![A-Za-z])/g, ' ')
    .replace(/[，。？！、；;:：,.?!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 2 && cleaned.length <= 48 ? cleaned : null;
}

export function buildProfileSnapshot(root) {
  const saved = loadProfileFile(root);
  const resolved = resolveProfile(saved ?? {});
  const policy = selectionPolicyOf(resolved.profile);
  const playbook = recommendPlaybook(resolved.profile);
  return {
    saved: Boolean(saved),
    profile: resolved.profile,
    level: resolved.level,
    tier: policy.tier,
    categoryMode: policy.categoryMode,
    reasons: policy.reasons,
    recommendedMode: playbook.primary.id,
  };
}

export function pickCrossPlatformPreset(platform, text, topic) {
  const s = String(text ?? '');
  if (platform === 'tiktok') {
    if (/达人|蓝海/.test(s)) return 'tiktok-blue-ocean-creator';
    if (/视频/.test(s)) return 'tiktok-video-selection';
    if (/同款|相似/.test(s) && topic) return 'tiktok-similar-product';
    return 'selection-tiktok-trend';
  }
  if (platform === 'temu') {
    if (/低价|5美|便宜/.test(s)) return 'temu-low-price-check';
    if (/快扫|低评|筛选/.test(s)) return 'temu-filter-scan';
    if (/蓝海/.test(s)) return 'temu-blue-ocean';
    return 'temu-trend-selection';
  }
  if (platform === 'shopee') {
    if (/蓝海/.test(s)) return 'shopee-blue-ocean';
    return 'shopee-trend-selection';
  }
  if (platform === 'walmart') {
    if (/热词|周榜/.test(s)) return 'walmart-hot-keyword-scan';
    if (/蓝海/.test(s)) return 'walmart-blue-ocean';
    return 'walmart-trend-selection';
  }
  if (/精品|品牌/.test(s)) return 'selection-brand';
  if (/快周转|爆款/.test(s)) return 'selection-fast-turnover';
  if (/低门槛|轻小件/.test(s)) return 'selection-low-barrier';
  return 'selection-blue-ocean';
}

function safePreview(runner, spec) {
  try {
    return runner.previewJob(spec);
  } catch {
    return null;
  }
}

export function makeLaunchCard({runner, spec, title, subtitle, launcherTab, estimate = null, pills = []}) {
  const preview = safePreview(runner, spec);
  if (!preview) return null;
  return {
    title,
    subtitle,
    spec,
    paid: preview.paid,
    estNote: preview.estNote,
    cliPreview: preview.cliPreview,
    pills,
    estimate: estimate
      ? {expectedCredits: estimate.expectedCredits ?? null, rounds: estimate.basis?.rounds ?? 0}
      : null,
    launcherTab,
  };
}

/** OpenAI 标准 Function/Tool Calling 工具定义（前 8 项 0 积分自动读/改本地记忆，后 5 项仅出确认卡） */
export const OPENAI_TOOLS = Object.freeze([
  {
    type: 'function',
    function: {
      name: 'get_seller_profile',
      description: '读取本地持久化的卖家能力画像（资金、工厂、品牌、默认平台站点与选品门槛策略），0 积分。',
      parameters: {type: 'object', properties: {}},
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_seller_profile',
      description: '保存或更新本地卖家画像，0 积分。',
      parameters: {
        type: 'object',
        properties: {
          platform: {type: 'string', enum: ['amazon', 'tiktok', 'temu', 'shopee', 'walmart']},
          site: {type: 'string'},
          mode: {type: 'string', enum: ['铺货', '精铺', '精品', '品牌化']},
          capitalCapUsd: {type: 'number'},
          factory: {type: 'boolean'},
          ownBrand: {type: 'boolean'},
          brandAuthorized: {type: 'boolean'},
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'parse_product_link',
      description: '离线解析 Amazon/Walmart/Shopee/Temu/TikTok 商品链接，抽平台/站点/ID，0 积分。',
      parameters: {type: 'object', properties: {url: {type: 'string'}}, required: ['url']},
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_product_library',
      description: '检索本地统一选品库（含 blueocean 与 5 平台 select 线索），0 积分。',
      parameters: {
        type: 'object',
        properties: {
          query: {type: 'string'},
          platform: {type: 'string'},
          grade: {type: 'string', enum: ['A', 'B', 'C']},
          sortBy: {type: 'string', enum: ['margin', 'sales', 'grade']},
          limit: {type: 'number'},
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_sorftime_balance',
      description: '查询 Sorftime 剩余积分，0 积分。',
      parameters: {type: 'object', properties: {}},
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_system_health',
      description: '体检 MCP / CLI / 本地 AI / 云端 AI 通道，0 积分。',
      parameters: {type: 'object', properties: {}},
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_live_scoreboard',
      description: '读取我的实盘跟进与闭环胜率，0 积分。',
      parameters: {type: 'object', properties: {}},
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_recent_artifacts',
      description: '读取最近完成的单品深挖/诊断/市场分析结构化摘要，0 积分。',
      parameters: {type: 'object', properties: {limit: {type: 'number'}}},
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_selection_run',
      description:
        '生成全平台选品任务确认卡（不自动扣积分）。Amazon US/GB/DE 走 blueocean，其余站点及其他平台走 select。',
      parameters: {
        type: 'object',
        properties: {
          platform: {type: 'string', enum: ['amazon', 'tiktok', 'temu', 'shopee', 'walmart']},
          site: {type: 'string'},
          want: {type: 'number'},
          budgetCny: {type: 'number'},
          mode: {type: 'string'},
          directions: {type: 'string'},
          presetHint: {type: 'string'},
          reuseDays: {type: 'number'},
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_product_dive',
      description: '生成单品深挖或 1688 独立寻源确认卡（不自动扣积分）。支持 CLI 独有参数。',
      parameters: {
        type: 'object',
        properties: {
          platform: {type: 'string'},
          site: {type: 'string'},
          id: {type: 'string'},
          sourceKeyword: {type: 'string'},
          imageSimilar: {type: 'boolean'},
          buyerQuestions: {type: 'boolean'},
          salesHistory: {type: 'boolean'},
          brandProfile: {type: 'boolean'},
          patentFocus: {type: 'boolean'},
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_patent_check',
      description: '生成专利与合规排雷确认卡（不自动扣积分，非法律意见）。',
      parameters: {
        type: 'object',
        properties: {term: {type: 'string'}, asin: {type: 'string'}, site: {type: 'string'}},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_insight_or_diagnosis',
      description:
        '生成海外原声(social/preference)、上架前诊断(stage: listing/ads/reviews/pricing/competition/crossplatform)或按需子视角(category/keyword/trend/monitoring)确认卡。',
      parameters: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: [
              'social',
              'preference',
              'category',
              'keyword',
              'trend',
              'monitoring',
              'listing',
              'ads',
              'reviews',
              'pricing',
              'competition',
              'crossplatform',
            ],
          },
          term: {type: 'string'},
          id: {type: 'string'},
          platform: {type: 'string'},
          site: {type: 'string'},
        },
        required: ['kind'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_zero_credit_ops',
      description: '生成 0 积分日常任务确认卡（heartbeat 或 daily dry）。',
      parameters: {type: 'object', properties: {kind: {type: 'string', enum: ['heartbeat', 'dry']}}},
    },
  },
]);

function filterProducts(products, {query = '', platform = '', grade = '', sortBy = 'grade', limit = 3} = {}) {
  let list = [...products];
  if (platform) list = list.filter((p) => String(p.platform || 'amazon').toLowerCase() === platform.toLowerCase());
  if (grade) {
    const g = list.filter((p) => p.grade === grade.toUpperCase());
    if (g.length) list = g;
  }
  const tokens = String(query || '')
    .toLowerCase()
    .split(/[\s,，。？！、；;]+/)
    .filter(
      (t) => t.length >= 2 && !/^(看看|帮我|推荐|库里|选品|最高|利润|毛利|商品|对比|几个|哪些|什么|一下)$/.test(t),
    );
  if (tokens.length) {
    const hit = list.filter((p) =>
      tokens.some((t) => `${p.asin} ${p.title} ${p.market || ''} ${p.platform || ''}`.toLowerCase().includes(t)),
    );
    if (hit.length) list = hit;
  }
  if (sortBy === 'sales') list.sort((a, b) => (Number(b.sales) || -1) - (Number(a.sales) || -1));
  else if (sortBy === 'margin')
    list.sort((a, b) => (Number(b.grossMarginPct) || -1) - (Number(a.grossMarginPct) || -1));
  else {
    const rank = (g) => (g === 'A' ? 3 : g === 'B' ? 2 : g === 'C' ? 1 : 0);
    list.sort(
      (a, b) => rank(b.grade) - rank(a.grade) || (Number(b.grossMarginPct) || -1) - (Number(a.grossMarginPct) || -1),
    );
  }
  return list.slice(0, Math.max(1, Math.min(4, Number(limit) || 3)));
}

/** 白名单执行单个 Agent 工具，严禁自动触发付费子进程 */
export async function executeAgentTool({name, args = {}, ctx}) {
  const {root, outRoot, env, home, runner, localProbe, balanceCheck, products, rawText = ''} = ctx;
  const a = args && typeof args === 'object' ? args : {};
  /** @type {Record<string, any>} */
  const cardsPatch = {};
  /** @type {Record<string, any>} */
  const blackboardPatch = {};

  if (name === 'get_seller_profile') {
    const snap = buildProfileSnapshot(root);
    cardsPatch.profile = snap;
    return {toolResult: snap, cardsPatch, traceChip: {label: '读取卖家画像', kind: 'tool'}, blackboardPatch};
  }
  if (name === 'update_seller_profile') {
    const prev = loadProfileFile(root) ?? {};
    const next = {...prev};
    for (const k of Object.keys(DEFAULT_PROFILE))
      if (a[k] !== undefined && a[k] !== null && a[k] !== '') next[k] = a[k];
    saveProfileFile(next, root, {source: 'agent'});
    const snap = buildProfileSnapshot(root);
    cardsPatch.profile = snap;
    if (snap.profile.platform) blackboardPatch.activePlatform = snap.profile.platform;
    if (snap.profile.site) blackboardPatch.activeSite = snap.profile.site;
    return {
      toolResult: {saved: true, ...snap},
      cardsPatch,
      traceChip: {label: '已更新卖家画像', kind: 'tool'},
      blackboardPatch,
    };
  }
  if (name === 'parse_product_link') {
    const parsed = parseLink(String(a.url || rawText));
    const goods = extractGoods(String(a.url || rawText));
    if (parsed.ok && parsed.id) {
      blackboardPatch.activeAsin = parsed.id;
      blackboardPatch.activePlatform = parsed.platform;
      if (parsed.site) blackboardPatch.activeSite = parsed.site;
    }
    return {
      toolResult: {parsed, goods},
      cardsPatch,
      traceChip: {label: parsed.ok ? `识别 ${parsed.platform} 链接` : '链接待核', kind: 'tool'},
      blackboardPatch,
    };
  }
  if (name === 'search_product_library') {
    const found = filterProducts(products, a);
    cardsPatch.products = found;
    return {
      toolResult: {
        totalInLibrary: products.length,
        matched: found.map((p) => ({
          asin: p.asin,
          platform: p.platform,
          site: p.site,
          price: p.price,
          sales: p.sales,
          grade: p.grade,
          grossMarginPct: p.grossMarginPct,
          title: String(p.title).slice(0, 48),
        })),
      },
      cardsPatch,
      traceChip: {label: `选品库 · ${found.length} 款`, kind: 'tool'},
      blackboardPatch,
    };
  }
  if (name === 'check_sorftime_balance') {
    let bal;
    try {
      const r = await balanceCheck();
      bal = {ok: Boolean(r?.ok), creditLeft: r?.creditLeft ?? null, error: r?.error ? scrub(r.error) : null};
    } catch (err) {
      bal = {ok: false, creditLeft: null, error: scrub(String(err))};
    }
    cardsPatch.balance = bal;
    return {toolResult: bal, cardsPatch, traceChip: {label: '余额 · 0 积分', kind: 'tool'}, blackboardPatch};
  }
  if (name === 'check_system_health') {
    const st = await readRedactedConfigStatus({env, home, root, localProbe});
    const setup = {
      mcpReady: Boolean(st.mcp?.configured),
      cliReady: Boolean(st.cli?.configured),
      aiReady: Boolean((st.local?.available && st.local?.modelInstalled) || st.cloud?.configured),
      localModel: st.local?.available && st.local?.modelInstalled ? st.local.model : null,
      cloudModel: st.cloud?.configured ? st.cloud.model : null,
    };
    cardsPatch.setup = setup;
    return {toolResult: setup, cardsPatch, traceChip: {label: '通道体检', kind: 'tool'}, blackboardPatch};
  }
  if (name === 'get_live_scoreboard') {
    const watchFile = join(outRoot, 'audit', 'picks-watchlist.json');
    const snapFile = join(outRoot, 'audit', 'picks-watch-snapshots.jsonl');
    const outcomesFile = defaultOutcomesPath(root === repoRoot ? root : join(outRoot, '..'));
    const s = summarizeOutcomes(
      watchItemsOf(readJson(watchFile)) ?? [],
      readJsonl(snapFile),
      readOutcomes(outcomesFile),
    );
    const sb = {
      trackedCount: s.trackedCount ?? 0,
      closedCount: s.closedCount ?? 0,
      winRatePct: s.winRatePct ?? null,
      calibrationReady: Boolean(s.calibrationReady),
    };
    cardsPatch.scoreboard = sb;
    return {toolResult: sb, cardsPatch, traceChip: {label: '我的实盘', kind: 'tool'}, blackboardPatch};
  }
  if (name === 'get_recent_artifacts') {
    const docs = scanArtifactDossiers({outRoot, limit: Math.max(1, Math.min(5, Number(a.limit) || 3))});
    if (docs[0]) cardsPatch.artifact = docs[0];
    return {
      toolResult: {
        count: docs.length,
        recent: docs.map((d) => ({title: d.title, verdict: d.verdict, metrics: d.metrics})),
      },
      cardsPatch,
      traceChip: {label: `分析档案 · ${docs.length} 份`, kind: 'tool'},
      blackboardPatch,
    };
  }
  if (name === 'propose_selection_run') {
    if (a.budgetCny && env.SORFTIME_OFFLINE !== '1') await ensureFx().catch(() => null);
    const prof = buildProfileSnapshot(root).profile;
    const platform = String(a.platform || prof.platform || 'amazon').toLowerCase();
    const safePlat = PLATFORMS[platform] && PLATFORMS[platform].saleable !== false ? platform : 'amazon';
    const wantSite = a.site || (safePlat === 'amazon' ? 'US' : PLATFORMS[safePlat].defaultSite);
    const resolved = resolveSite({platform: safePlat, site: wantSite});
    const site = resolved.ok ? resolved.site : safePlat === 'amazon' ? 'US' : PLATFORMS[safePlat].defaultSite;
    const isBlueocean = safePlat === 'amazon' && ['US', 'GB', 'DE'].includes(site);
    blackboardPatch.activePlatform = safePlat;
    blackboardPatch.activeSite = site;
    if (a.directions) blackboardPatch.activeTopic = String(a.directions);
    if (isBlueocean) {
      const want = Math.max(1, Math.min(15, Number(a.want) || 3));
      const reuseDays = Number.isFinite(Number(a.reuseDays)) ? Number(a.reuseDays) : 7;
      /** @type {Record<string, string>} */
      const flags = {site, want: String(want), 'reuse-days': String(reuseDays)};
      if (a.budgetCny) flags['budget-cny'] = String(Math.round(Number(a.budgetCny)));
      else if (prof.capitalCapUsd) flags['capital-cap'] = String(Math.round(Number(prof.capitalCapUsd)));
      if (a.mode || prof.mode) flags.mode = String(a.mode || prof.mode);
      if (a.directions) flags.directions = String(a.directions);
      const estimate = estimateWantCredits({REPO: root, site, want});
      const pills = [SITE_MAP[site] ?? site, `目标 ${want} 款`, `7天复用省积分`];
      if (flags.mode) pills.push(flags.mode);
      if (estimate?.expectedCredits) pills.push(`约 ${Number(estimate.expectedCredits).toLocaleString('en-US')} 积分`);
      const launch = makeLaunchCard({
        runner,
        spec: {command: 'blueocean', flags},
        title: `${SITE_MAP[site] ?? site}全自动蓝海流水线 · ${want} 款`,
        subtitle: '已带入你的卖家画像与 7 天复用护栏，未填封顶自动留 500 积分保底',
        launcherTab: 'blueocean',
        estimate,
        pills,
      });
      if (launch) cardsPatch.launch = launch;
      return {
        toolResult: {proposed: true, command: 'blueocean', flags, estimate},
        cardsPatch,
        traceChip: {label: '编排 蓝海流水线', kind: 'agent'},
        blackboardPatch,
      };
    }
    const preset =
      a.presetHint && SELECT_PRESETS[a.presetHint]
        ? a.presetHint
        : pickCrossPlatformPreset(safePlat, rawText, a.directions);
    /** @type {Record<string, string>} */
    const flags = {platform: safePlat, site, preset};
    if (a.directions) flags.term = String(a.directions);
    const platLabel = PLATFORM_LABELS[safePlat] ?? safePlat;
    const presetName = SELECT_PRESETS[preset]?.name ?? '跨平台选品';
    const launch = makeLaunchCard({
      runner,
      spec: {command: 'select', flags},
      title: `${platLabel} ${SITE_MAP[site] ?? site} · ${presetName}`,
      subtitle: '隐赚指数仅覆盖 Amazon 美/英/德；本任务走该平台真实畅销榜/热词榜并统一汇入商品画廊',
      launcherTab: 'crossplatform',
      pills: [platLabel, SITE_MAP[site] ?? site, presetName, ...(a.directions ? [String(a.directions)] : [])],
    });
    if (launch) cardsPatch.launch = launch;
    return {
      toolResult: {proposed: true, command: 'select', flags},
      cardsPatch,
      traceChip: {label: `编排 ${platLabel} 选品`, kind: 'agent'},
      blackboardPatch,
    };
  }
  if (name === 'propose_product_dive') {
    if (a.sourceKeyword && !a.id) {
      const launch = makeLaunchCard({
        runner,
        spec: {command: 'dive', flags: {'source-keyword': String(a.sourceKeyword)}},
        title: `1688 独立寻源 · ${a.sourceKeyword}`,
        subtitle: '按关键词直搜 1688 货源并做阶梯报价对比',
        launcherTab: 'dive',
        pills: ['1688 寻源', String(a.sourceKeyword)],
      });
      if (launch) cardsPatch.launch = launch;
      return {
        toolResult: {proposed: true, command: 'dive', sourceKeyword: a.sourceKeyword},
        cardsPatch,
        traceChip: {label: '编排 1688 寻源', kind: 'tool'},
        blackboardPatch,
      };
    }
    const id = String(a.id || '')
      .trim()
      .toUpperCase();
    const safePlat = PLATFORMS[String(a.platform || 'amazon').toLowerCase()]
      ? String(a.platform || 'amazon').toLowerCase()
      : 'amazon';
    const resolved = resolveSite({platform: safePlat, site: a.site || null});
    const site = resolved.ok ? resolved.site : PLATFORMS[safePlat].defaultSite || 'US';
    /** @type {Record<string, any>} */
    const flags = {platform: safePlat, site, id};
    const pills = [PLATFORM_LABELS[safePlat] ?? safePlat, SITE_MAP[site] ?? site, id];
    if (a.patentFocus) flags['no-reviews'] = true;
    if (a.imageSimilar) {
      flags['image-similar'] = true;
      pills.push('CLI 以图找同款');
    }
    if (a.buyerQuestions) {
      flags['buyer-questions'] = true;
      pills.push('CLI 买家提问');
    }
    if (a.salesHistory) {
      flags['sales-history'] = true;
      pills.push('CLI 官方逐日销量');
    }
    if (a.brandProfile) {
      flags['brand-profile'] = true;
      pills.push('CLI 品牌画像');
    }
    if (id) {
      blackboardPatch.activeAsin = id;
      blackboardPatch.activePlatform = safePlat;
      blackboardPatch.activeSite = site;
    }
    const hit = products.filter((p) => p.asin === id);
    if (hit.length) cardsPatch.products = hit;
    const launch = makeLaunchCard({
      runner,
      spec: {command: 'dive', flags},
      title: `${a.patentFocus ? '单品专利排雷' : '单品核价与深挖'} · ${id}`,
      subtitle: '串起 1688 找同款、FBA 2026 官方体积重/头程/关税净利精算与专利初筛（初筛底稿非法律意见）',
      launcherTab: 'dive',
      pills,
    });
    if (launch) cardsPatch.launch = launch;
    return {
      toolResult: {proposed: true, command: 'dive', flags},
      cardsPatch,
      traceChip: {label: `编排 ${id} 深挖`, kind: 'tool'},
      blackboardPatch,
    };
  }
  if (name === 'propose_patent_check') {
    const site = resolveSite({platform: 'amazon', site: a.site || 'US'}).ok
      ? String(a.site || 'US').toUpperCase()
      : 'US';
    if (a.asin) {
      return executeAgentTool({
        name: 'propose_product_dive',
        args: {platform: 'amazon', site, id: a.asin, patentFocus: true},
        ctx,
      });
    }
    const term = String(a.term || '').trim();
    const launch = makeLaunchCard({
      runner,
      spec: {command: 'market', view: 'compliance', flags: {term, site}},
      title: `专利与合规排雷 · ${term}`,
      subtitle: '关键词专利初筛 + 受限类目检查（不保证无漏检、不是法律意见）',
      launcherTab: 'blueocean',
      pills: [SITE_MAP[site] ?? site, '专利初筛', term],
    });
    if (launch) cardsPatch.launch = launch;
    if (term) blackboardPatch.activeTopic = term;
    return {
      toolResult: {proposed: true, view: 'compliance', term, site},
      cardsPatch,
      traceChip: {label: '编排 专利排雷', kind: 'tool'},
      blackboardPatch,
    };
  }
  if (name === 'propose_insight_or_diagnosis') {
    const kind = String(a.kind || 'social');
    const safePlat = PLATFORMS[String(a.platform || 'amazon').toLowerCase()]
      ? String(a.platform || 'amazon').toLowerCase()
      : 'amazon';
    const resolved = resolveSite({platform: safePlat, site: a.site || null});
    const site = resolved.ok ? resolved.site : 'US';
    const isStage = ['listing', 'ads', 'reviews', 'pricing', 'competition', 'crossplatform'].includes(kind);
    if (isStage) {
      /** @type {Record<string, string>} */
      const flags = {stage: kind, platform: safePlat, site};
      if (a.id) flags.id = String(a.id).toUpperCase();
      if (a.term) flags.keyword = String(a.term);
      const launch = makeLaunchCard({
        runner,
        spec: {command: 'stage', flags},
        title: `上架前专项诊断（${kind}）· ${a.id || a.term || ''}`,
        subtitle: '运行后端判据线输出三档结论、改款动作与撤退信号',
        launcherTab: 'dive',
        pills: [SITE_MAP[site] ?? site, kind, String(a.id || a.term || '')].filter(Boolean),
      });
      if (launch) cardsPatch.launch = launch;
      return {
        toolResult: {proposed: true, command: 'stage', flags},
        cardsPatch,
        traceChip: {label: `编排 ${kind} 诊断`, kind: 'tool'},
        blackboardPatch,
      };
    }
    const term = String(a.term || '').trim();
    /** @type {Record<string, string>} */
    const flags =
      kind === 'preference'
        ? {term, definition: '核心卖点、材质、尺寸与颜色偏好', sites: 'US,GB,DE'}
        : kind === 'keyword'
          ? {keyword: term, site}
          : kind === 'monitoring'
            ? {family: 'keyword', site}
            : {term, site};
    const labelMap = {
      social: '海外买家吐槽',
      preference: '跨国买家偏好',
      category: '类目体检',
      keyword: '关键词热度',
      trend: '类目走势',
      monitoring: '只读监控任务',
    };
    const launch = makeLaunchCard({
      runner,
      spec: {command: 'market', view: kind, flags},
      title: `${labelMap[kind] || kind}${term ? ` · ${term}` : ''}`,
      subtitle:
        kind === 'social' || kind === 'preference'
          ? '直拉 Reddit/Quora 与跨站证据（专业版无此口径）'
          : '按需底层子工具，跑完自动回流对话解读',
      launcherTab: 'blueocean',
      pills: [labelMap[kind] || kind, ...(term ? [term] : [SITE_MAP[site] ?? site])],
    });
    if (launch) cardsPatch.launch = launch;
    if (term) blackboardPatch.activeTopic = term;
    return {
      toolResult: {proposed: true, command: 'market', view: kind, flags},
      cardsPatch,
      traceChip: {label: `编排 ${labelMap[kind] || kind}`, kind: 'tool'},
      blackboardPatch,
    };
  }
  if (name === 'propose_zero_credit_ops') {
    const isDry = a.kind === 'dry';
    const launch = makeLaunchCard({
      runner,
      spec: isDry ? {command: 'daily', flags: {platform: 'amazon', dry: true}} : {command: 'heartbeat', flags: {}},
      title: isDry ? '日常选品 0 积分预演' : '每日健康心跳检查',
      subtitle: isDry ? '仅估算规模，0 积分消耗' : '自检知识库、快照新鲜度与本地备份（0 积分，跑完自动回流结论）',
      launcherTab: 'blueocean',
      pills: ['0 积分', isDry ? '预演' : '系统心跳'],
    });
    if (launch) cardsPatch.launch = launch;
    return {
      toolResult: {proposed: true, kind: isDry ? 'dry' : 'heartbeat'},
      cardsPatch,
      traceChip: {label: '0 积分任务', kind: 'tool'},
      blackboardPatch,
    };
  }
  return {
    toolResult: {error: `未知工具：${name}`},
    cardsPatch,
    traceChip: {label: '忽略未知工具', kind: 'tool'},
    blackboardPatch,
  };
}
