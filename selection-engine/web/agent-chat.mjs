// @ts-check
// web/agent-chat.mjs — Sorftime 多专属 AI Agent 编排引擎（0 积分工具层 + 本机 qwen4 / 云端 AI 流式 + 规则兜底）
import {join} from 'node:path';
import {repoRoot} from '../platforms/core/mcp.mjs';
import {LOCAL_ENDPOINT, LOCAL_MODEL, probeLocal} from '../platforms/core/local.mjs';
import {cloudAiConfig} from '../platforms/core/cloud-ai.mjs';
import {aiConfigPath} from '../programs/setup.mjs';
import {plan as routePlan} from '../programs/route.mjs';
import {SELECT_PRESETS} from '../programs/select/presets.mjs';
import {PLATFORMS, resolveSite} from '../programs/select/sites.mjs';
import {estimateWantCredits} from '../programs/blueocean/credit-estimate.mjs';
import {ensureFx} from '../economics/fx-live.mjs';
import {SENSITIVE_VAL_RE} from '../runtime/trace.mjs';
import {defaultOutcomesPath, readOutcomes, summarizeOutcomes} from '../audit/scoreboard-outcomes.mjs';
import {readJson, readJsonl, watchItemsOf} from '../audit/pick-scoreboard.mjs';
import {readRedactedConfigStatus, testMcpBalance} from './config-store.mjs';
import {scanProducts} from './reports-index.mjs';

const SITE_MAP = Object.freeze({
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

const PLATFORM_LABELS = Object.freeze({
  amazon: 'Amazon',
  tiktok: 'TikTok Shop',
  temu: 'Temu',
  shopee: 'Shopee',
  walmart: 'Walmart',
});

const MARKET_VIEW_LABELS = Object.freeze({
  category: '类目体检',
  keyword: '关键词热度',
  preference: '各国买家偏好',
  trend: '类目走势',
  compliance: '专利与合规',
  social: '海外买家吐槽',
  seller: '竞品卖家店铺',
});

export const AGENT_PROFILES = Object.freeze({
  orchestrator: {
    id: 'orchestrator',
    name: '总控选品 Agent',
    roleFocus:
      '你是 Sorftime 多智能体选品总控官，负责听懂卖家意图、联动本地选品库与积分精算，并把专项任务编排派发给蓝海掘金、跨平台选品、单品深挖、类目体检、关键词掘词、专利排雷或买家洞察 Agent。',
  },
  blueocean: {
    id: 'blueocean',
    name: '蓝海掘金 Agent',
    roleFocus:
      '你是 Sorftime 全自动蓝海掘金 Agent，专攻传统专业版做不到的 6 关全自动蓝海流水线（资金/能力画像→隐赚榜反推类目→1688 核价→专利初筛→实图商品库），帮卖家定好站点、目标数量与历史积分护栏。',
  },
  crossplatform: {
    id: 'crossplatform',
    name: '跨平台选品 Agent',
    roleFocus:
      '你是 Sorftime 跨平台选品 Agent，负责 TikTok Shop（8 站）、Temu（2 站）、Shopee（8 站）、Walmart（美国站）以及 Amazon 其余 11 站（日本/加拿大/法国/意大利/西班牙/墨西哥/澳洲/印度/巴西/阿联酋/沙特）的畅销榜自动化选品；需如实说明隐赚指数仅覆盖 Amazon 美/英/德三站。',
  },
  dive: {
    id: 'dive',
    name: '单品深挖 Agent',
    roleFocus:
      '你是 Sorftime 全自动单品深挖 Agent，专攻给单个 ASIN 自动串完 1688 找同款、FBA 2026 官方体积重/头程/关税净利精算、买家差评痛点与专利初筛，直接给出能否推进拿样的建议。',
  },
  category: {
    id: 'category',
    name: '类目体检 Agent',
    roleFocus:
      '你是 Sorftime 类目体检 Agent，把传统查类目升级为对话式策略判断：针对卖家提到的产品词，说明该重点看体量、垄断度还是新品机会，并备好类目体检/走势抓取确认卡。',
  },
  keyword: {
    id: 'keyword',
    name: '关键词掘词 Agent',
    roleFocus:
      '你是 Sorftime 关键词掘词 Agent，帮卖家围绕核心词挖搜索热度、点击转化率、出价区间与高潜力长尾词，并备好关键词抓取确认卡。',
  },
  patent: {
    id: 'patent',
    name: '专利排雷 Agent',
    roleFocus:
      '你是 Sorftime 专利排雷与合规风控 Agent，帮卖家按产品词或 ASIN 做外观/发明专利与受限类目初筛，降低侵权踩雷风险；必须强调初筛底稿不是正式法律意见。',
  },
  insight: {
    id: 'insight',
    name: '买家洞察 Agent',
    roleFocus:
      '你是 Sorftime 海外买家洞察 Agent，专攻专业版没有的 Reddit/Quora 真实海外吐槽与跨国审美偏好证据包，帮卖家发现差评痛点和差异化微创新切入点。',
  },
});

const COMMON_RULES = [
  '硬规则：',
  '1. 只说大白话短句，每次回答控制在 2 到 4 句；不要输出 Markdown 标题、表格、代码块，也不要输出任何星号 **、井号 # 或列表短横线 -，直接用自然短句说话（实图商品卡、预估积分与执行按钮已经在界面卡片里展示）。',
  '2. 绝对禁止编造上下文里没有的数字、ASIN、销量、利润率或“保证赚钱/爆单”承诺。',
  '3. 若提供了发车确认卡，提醒用户“我不会擅自扣积分，点卡片按钮确认后才开始”。',
  '4. 涉及专利/FTO 时简短提醒“仅作初筛参考，不是法律意见”。',
].join('\n');

const scrub = (s) => String(s ?? '').replace(SENSITIVE_VAL_RE, '[REDACTED]');

function resolveAgent(rawId) {
  const key = String(rawId ?? 'orchestrator')
    .trim()
    .toLowerCase();
  return AGENT_PROFILES[key] ?? AGENT_PROFILES.orchestrator;
}

/** 按中文国名或严格全大写独立代码匹配站点，严禁大小写不敏感误判 in/it/id/my 等英文词 */
function parseSite(text, fallback = null) {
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

function parsePlatform(text, fallback = 'amazon') {
  if (/tiktok|tk/i.test(text)) return 'tiktok';
  if (/temu/i.test(text)) return 'temu';
  if (/shopee|虾皮/i.test(text)) return 'shopee';
  if (/walmart|沃尔玛/i.test(text)) return 'walmart';
  if (/amazon|亚马逊/i.test(text)) return 'amazon';
  return fallback;
}

function parseWant(text, fallback = 3) {
  const m = text.match(/(\d{1,2})\s*(?:个|款|件|品)/);
  if (!m) return fallback;
  return Math.max(1, Math.min(15, Number(m[1]) || fallback));
}

function parseMode(text) {
  if (/品牌/.test(text)) return '品牌化';
  if (/精品/.test(text)) return '精品';
  if (/精铺/.test(text)) return '精铺';
  if (/铺货/.test(text)) return '铺货';
  return null;
}

function parseBudgetCny(text) {
  const wan = text.match(/(\d+(?:\.\d+)?)\s*万(?:元|块|人民币)?/);
  if (wan) return Math.round(Number(wan[1]) * 10000);
  const rm = text.match(/(?:预算|本金|资金|¥|￥)\s*(\d{4,7})/);
  if (rm) return Math.round(Number(rm[1]));
  return null;
}

function extractTermHint(text) {
  const quoted = text.match(/["“'`]([^"”'`]{2,40})["”'`]/);
  if (quoted) return quoted[1].trim();
  const enPhrase = text.match(/\b([a-z][a-z0-9]*(?:\s+[a-z0-9]+){1,4})\b/i);
  if (enPhrase && !/^B0[A-Z0-9]{8}$/i.test(enPhrase[1])) {
    const low = enPhrase[1].toLowerCase();
    if (!['amazon us', 'amazon gb', 'amazon de', 'tiktok shop'].includes(low)) {
      return enPhrase[1].trim();
    }
  }
  return null;
}

/** 从专属 Agent 的简短自然语言输入里提取核心产品词/关键词 */
function extractAgentTopic(text) {
  const hinted = extractTermHint(text);
  if (hinted) return hinted;
  const cleaned = String(text ?? '')
    .replace(/\bB0[A-Z0-9]{8}\b/gi, ' ')
    .replace(
      /(?:请|帮我|帮忙|查一下|看一下|看看|分析一下|分析下|查查|排查|检查|对比一下|对比|搜一下|找一下|关于|一下|这个|这款|有没有|能不能进|的|类目|市场|走势|趋势|关键词|搜索量|长尾词|专利|侵权|合规|雷区|风险|海外|买家|吐槽|痛点|偏好|跨国|跨平台|美国站|英国站|德国站|日本站|加拿大站|法国站|意大利站|西班牙站|墨西哥站|澳洲站|澳大利亚站|印度站|巴西站|阿联酋站|沙特站|新加坡站|马来站|马来西亚站|泰国站|越南站|菲律宾站|印尼站|台湾站|欧洲站|美国|英国|德国|日本|加拿大|法国|意大利|西班牙|墨西哥|澳洲|澳大利亚|印度|巴西|阿联酋|沙特|新加坡|马来|马来西亚|泰国|越南|菲律宾|印尼|台湾|欧洲|亚马逊|虾皮|沃尔玛|amazon|tiktok|temu|shopee|walmart|reddit|quora)/gi,
      ' ',
    )
    .replace(/[，。？！、；;:：,.?!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 2 && cleaned.length <= 48 ? cleaned : null;
}

function extractCrossPlatformTopic(text) {
  const hinted = extractTermHint(text);
  if (hinted) return hinted;
  const raw = extractAgentTopic(text);
  if (!raw) return null;
  const cleaned = raw
    .replace(
      /(?:选品|蓝海|达人|视频|趋势|爆品|爆款|新品|低价带|低价|低评|快扫|筛选|热词榜|热词|周榜|小而美|精品|品牌|快周转|低门槛|轻小件|找品|其余站点|同款|相似|带货|寻源|体检|站)/gi,
      ' ',
    )
    .replace(/\b(?:US|GB|UK|DE|JP|CA|FR|IT|ES|MX|AU|IN|BR|AE|SA|SG|MY|TH|VN|PH|ID|TW|EU)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 2 && cleaned.length <= 48 ? cleaned : null;
}

function pickCrossPlatformPreset(platform, text, topic) {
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

function buildCrossPlatformLaunch({runner, platform, explicitSite, text, topic, subtitleOverride = null}) {
  const safePlat = PLATFORMS[platform] && PLATFORMS[platform].saleable !== false ? platform : 'tiktok';
  const meta = PLATFORMS[safePlat];
  let targetSite = explicitSite;
  if (!targetSite) {
    targetSite = safePlat === 'amazon' ? 'JP' : meta.defaultSite || 'US';
  }
  const resolved = resolveSite({platform: safePlat, site: targetSite});
  const finalSite = resolved.ok ? resolved.site : safePlat === 'amazon' ? 'JP' : meta.defaultSite || 'US';
  const preset = pickCrossPlatformPreset(safePlat, text, topic);
  const presetName = SELECT_PRESETS[preset]?.name ?? '跨平台选品';
  /** @type {Record<string, string>} */
  const flags = {platform: safePlat, site: finalSite, preset};
  if (topic) flags.term = topic;
  const platLabel = PLATFORM_LABELS[safePlat] ?? meta.label;
  const siteLabel = SITE_MAP[finalSite] ?? finalSite;
  const preview = safePreview(runner, {command: 'select', flags});
  if (!preview) return null;
  const pills = [platLabel, siteLabel, presetName];
  if (topic) pills.push(topic);
  return {
    title: `${platLabel} ${siteLabel} · ${presetName}`,
    subtitle:
      subtitleOverride ||
      (safePlat === 'amazon'
        ? '非美/英/德站点自动走畅销榜并清除美元硬线，确认后按需调用 Sorftime 接口'
        : '走该平台真实畅销榜/热词榜与可用内容证据，确认后按需调用 Sorftime 接口'),
    spec: {command: 'select', flags},
    paid: preview.paid,
    estNote: preview.estNote,
    cliPreview: preview.cliPreview,
    pills,
    estimate: null,
    launcherTab: 'crossplatform',
  };
}

function pickProductsFromLibrary(products, query, forceAny = false) {
  if (!products.length) return [];
  const wantsTop =
    forceAny || /库里|选品库|已有|最高|利润|毛利|销量|爆款|A\s*级|B\s*级|推荐|对比|看看|历史|商品/i.test(query);
  const tokens = query
    .toLowerCase()
    .split(/[\s,，。？！、；;]+/)
    .filter((t) => t.length >= 2 && !/^(看看|帮我|推荐|库里|选品|最高|利润|毛利|商品|对比|几个|哪些|什么)$/.test(t));

  let list = [...products];
  if (/A\s*级/i.test(query)) {
    const onlyA = list.filter((p) => p.grade === 'A');
    if (onlyA.length) list = onlyA;
  } else if (/B\s*级/i.test(query)) {
    const onlyB = list.filter((p) => p.grade === 'B');
    if (onlyB.length) list = onlyB;
  }

  const keywordMatched = tokens.length
    ? list.filter((p) => {
        const hay = `${p.asin} ${p.title} ${p.market || ''}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      })
    : [];

  if (keywordMatched.length) list = keywordMatched;
  else if (!wantsTop) return [];

  if (/销量|爆款|卖得最好|月销/.test(query)) {
    list.sort((a, b) => (Number(b.sales) || -1) - (Number(a.sales) || -1));
  } else if (/毛利|利润|赚钱/.test(query)) {
    list.sort((a, b) => (Number(b.grossMarginPct) || -1) - (Number(a.grossMarginPct) || -1));
  } else {
    const rank = (g) => (g === 'A' ? 3 : g === 'B' ? 2 : g === 'C' ? 1 : 0);
    list.sort(
      (a, b) => rank(b.grade) - rank(a.grade) || (Number(b.grossMarginPct) || -1) - (Number(a.grossMarginPct) || -1),
    );
  }
  const limitMatch = query.match(/(\d)\s*(?:个|款)/);
  const limit = Math.max(1, Math.min(4, limitMatch ? Number(limitMatch[1]) : 3));
  return list.slice(0, limit);
}

function safePreview(runner, spec) {
  try {
    return runner.previewJob(spec);
  } catch {
    return null;
  }
}

function buildLaunchCard({runner, spec, title, subtitle, launcherTab, estimate = null}) {
  const preview = safePreview(runner, spec);
  if (!preview) return null;
  /** @type {string[]} */
  const pills = [];
  const f = spec.flags ?? {};
  if (f.site) pills.push(SITE_MAP[String(f.site).toUpperCase()] ?? String(f.site).toUpperCase());
  if (f.sites) pills.push(String(f.sites));
  if (f.platform && f.platform !== 'amazon') pills.push(String(f.platform));
  if (f.want) pills.push(`目标 ${f.want} 款`);
  if (f['budget-cny']) pills.push(`预算 ¥${(Number(f['budget-cny']) / 10000).toFixed(1).replace(/\.0$/, '')}万`);
  if (f.mode) pills.push(String(f.mode));
  if (f.id) pills.push(String(f.id));
  if (estimate?.expectedCredits) {
    pills.push(`约 ${Number(estimate.expectedCredits).toLocaleString('en-US')} 积分`);
  }
  return {
    title,
    subtitle,
    spec,
    paid: preview.paid,
    estNote: preview.estNote,
    cliPreview: preview.cliPreview,
    pills,
    estimate: estimate
      ? {
          expectedCredits: estimate.expectedCredits ?? null,
          rounds: estimate.basis?.rounds ?? 0,
        }
      : null,
    launcherTab,
  };
}

/** 生成贴合当前 Agent 的追问建议与跨 Agent 一键转交胶囊 */
function buildSuggestions({agentId, cards, asin, topic}) {
  /** @type {Array<{label: string, prompt: string, targetAgent?: string}>} */
  const out = [];
  const prod = cards.products?.[0];
  const refAsin = asin || prod?.asin || null;
  const refTopic = topic || (prod?.market ? String(prod.market).slice(0, 28) : null);

  if (agentId === 'crossplatform') {
    out.push({
      label: '换日本站 Amazon 蓝海 →',
      prompt: '日本站亚马逊小而美蓝海选品',
      targetAgent: 'crossplatform',
    });
    if (refTopic) {
      out.push({label: '转交 专利排雷 Agent 查风险 →', prompt: refTopic, targetAgent: 'patent'});
    } else {
      out.push({label: '试试 Shopee 新加坡蓝海 →', prompt: 'Shopee 新加坡站蓝海选品', targetAgent: 'crossplatform'});
    }
    out.push({
      label: '转交 蓝海掘金 Agent 看美英德 →',
      prompt: '预算10万帮我选美国站3个蓝海品',
      targetAgent: 'blueocean',
    });
  } else if (agentId === 'category' && refTopic) {
    out.push({label: '转交 关键词 Agent 挖词 →', prompt: refTopic, targetAgent: 'keyword'});
    out.push({label: '转交 专利排雷 Agent 查风险 →', prompt: refTopic, targetAgent: 'patent'});
    out.push({label: '转交 买家洞察 Agent 看吐槽 →', prompt: refTopic, targetAgent: 'insight'});
  } else if (agentId === 'keyword' && refTopic) {
    out.push({label: '转交 类目体检 Agent 验体量 →', prompt: refTopic, targetAgent: 'category'});
    out.push({
      label: '转交 蓝海掘金 Agent 选品 →',
      prompt: `预算10万选3个美国蓝海品 "${refTopic}"`,
      targetAgent: 'blueocean',
    });
    out.push({label: '查一下当前积分余额', prompt: '查一下当前积分余额'});
  } else if (agentId === 'patent') {
    if (refAsin) {
      out.push({label: '转交 单品深挖 Agent 算净利 →', prompt: `帮我深挖 ${refAsin}`, targetAgent: 'dive'});
    } else if (refTopic) {
      out.push({label: '转交 买家洞察 Agent 看痛点 →', prompt: refTopic, targetAgent: 'insight'});
      out.push({label: '转交 类目体检 Agent 看门槛 →', prompt: refTopic, targetAgent: 'category'});
    }
    out.push({label: '看看库里低风险 A 级品', prompt: '看看库里 A 级高毛利商品', targetAgent: 'orchestrator'});
  } else if (agentId === 'insight' && refTopic) {
    out.push({label: '对比美英德三国买家偏好', prompt: `对比美英德三国买家偏好 "${refTopic}"`});
    out.push({label: '转交 专利排雷 Agent 查雷区 →', prompt: refTopic, targetAgent: 'patent'});
    out.push({
      label: '转交 蓝海掘金 Agent 挑品 →',
      prompt: `预算10万选3个美国蓝海品 "${refTopic}"`,
      targetAgent: 'blueocean',
    });
  } else if (agentId === 'blueocean' || cards.launch?.spec?.command === 'blueocean') {
    out.push({label: '换成德国站 5 个', prompt: '换成德国站 5 个'});
    out.push({label: '跨平台看 TikTok / 日本站 →', prompt: 'TikTok 美国站蓝海达人选品', targetAgent: 'crossplatform'});
    out.push({label: '查一下当前积分余额', prompt: '查一下当前积分余额'});
  } else if (refAsin) {
    out.push({label: `转交 单品深挖 Agent 核算 ${refAsin} →`, prompt: `帮我深挖 ${refAsin}`, targetAgent: 'dive'});
    out.push({label: '转交 专利排雷 Agent 核查 →', prompt: `核查 ${refAsin} 专利和侵权风险`, targetAgent: 'patent'});
    out.push({
      label: '转交 蓝海掘金 Agent 找新品 →',
      prompt: '预算10万帮我选美国站3个蓝海品',
      targetAgent: 'blueocean',
    });
  } else {
    out.push({
      label: '预算10万选美国站3个蓝海品',
      prompt: '预算10万帮我选美国站3个蓝海品',
      targetAgent: 'blueocean',
    });
    out.push({label: '看库里毛利最高的 3 个商品', prompt: '看看库里毛利最高的 3 个商品'});
    out.push({label: '转交 买家洞察 Agent 挖痛点 →', prompt: 'laundry basket', targetAgent: 'insight'});
  }
  return out.slice(0, 3);
}

function buildRuleReply({agent, cards, productsCount, message}) {
  const parts = [];
  if (cards.balance) {
    if (cards.balance.ok && cards.balance.creditLeft != null) {
      parts.push(`当前账户剩余 ${Number(cards.balance.creditLeft).toLocaleString('en-US')} 积分（本次查询 0 积分）。`);
    } else {
      parts.push(`暂时没查到余额：${cards.balance.error || '请检查 MCP 密钥是否配置好'}。`);
    }
  }
  if (cards.setup) {
    const okCount = [cards.setup.mcpReady, cards.setup.cliReady, cards.setup.aiReady].filter(Boolean).length;
    parts.push(
      `核心通道已就绪 ${okCount}/3（取数通道 ${cards.setup.mcpReady ? '正常' : '待配'}，CLI ${cards.setup.cliReady ? '正常' : '待配'}，AI ${cards.setup.aiReady ? '在线' : '规则兜底'}）。`,
    );
  }
  if (cards.scoreboard) {
    const sb = cards.scoreboard;
    parts.push(
      sb.calibrationReady && sb.winRatePct != null
        ? `我的实盘已闭环 ${sb.closedCount} 款，真实胜率 ${sb.winRatePct}%。`
        : `我的实盘已跟进 ${sb.trackedCount} 款，闭环 ${sb.closedCount}/5 款，攒够 5 笔成交后自动算真实胜率。`,
    );
  }
  if (cards.products?.length) {
    const top = cards.products[0];
    const metric =
      top.grossMarginPct != null ? `毛利率 ${top.grossMarginPct}%` : top.sales != null ? `月销 ${top.sales}` : '已归档';
    parts.push(
      `我在本地选品库（共 ${productsCount} 款）里调出了 ${cards.products.length} 款真品，排在前面的是 ${top.asin}（${metric}），点卡片可看原图和 1688 同款。`,
    );
  }
  if (cards.launch) {
    const est = cards.launch.estimate?.expectedCredits;
    if (cards.launch.paid) {
      const patentNote =
        agent.id === 'patent' || cards.launch.spec?.view === 'compliance' || cards.launch.spec?.command === 'dive'
          ? '（专利结果仅作初筛参考，不是法律意见）'
          : '';
      parts.push(
        `${agent.name}已经帮你配好「${cards.launch.title}」${est ? `，按历史实跑折算约 ${Number(est).toLocaleString('en-US')} 积分` : '，运行前自动保留积分护栏'}${patentNote}。我不会擅自扣积分，确认后点卡片按钮再执行。`,
      );
    } else {
      parts.push(`「${cards.launch.title}」全程 0 积分，点下方卡片按钮就能直接跑。`);
    }
  }
  if (!parts.length) {
    parts.push(
      `我是${agent.name}，已接通本地选品库（${productsCount} 款实图商品）。直接发一个产品词、ASIN 或你的预算目标给我，我立刻为你编排好流程（当前输入：${message.slice(0, 24)}）。`,
    );
  }
  return parts.join('');
}

async function streamOpenAiSse({url, apiKey, model, messages, fetchImpl, signal, timeoutMs, onDelta}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onParentAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onParentAbort, {once: true});
  let full = '';
  try {
    /** @type {Record<string, string>} */
    const headers = {'Content-Type': 'application/json'};
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        temperature: 0.35,
        max_tokens: 320,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) return '';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      buf += decoder.decode(value, {stream: true});
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const chunk = parsed?.choices?.[0]?.delta?.content;
          if (typeof chunk === 'string' && chunk) {
            full += chunk;
            onDelta(chunk);
          }
        } catch {
          /* 忽略单块残缺 SSE */
        }
      }
    }
    return full.trim();
  } catch {
    return full.trim();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

function summarizeCardsForPrompt(agent, cards, productsCount) {
  const lines = [`当前值班智能体：${agent.name}`, `本地选品库总数：${productsCount} 款`];
  if (cards.balance) {
    lines.push(
      cards.balance.ok
        ? `当前 Sorftime 余额：${cards.balance.creditLeft} 积分`
        : `查余额失败：${cards.balance.error || '未知'}`,
    );
  }
  if (cards.setup) {
    lines.push(
      `系统状态：MCP=${cards.setup.mcpReady ? '正常' : '未配'} CLI=${cards.setup.cliReady ? '正常' : '未配'} AI=${cards.setup.aiReady ? '在线' : '离线'}`,
    );
  }
  if (cards.scoreboard) {
    lines.push(
      `我的实盘：已跟进 ${cards.scoreboard.trackedCount} 款，闭环 ${cards.scoreboard.closedCount}/5 款，胜率=${cards.scoreboard.calibrationReady ? `${cards.scoreboard.winRatePct}%` : '样本不足'}`,
    );
  }
  if (cards.products?.length) {
    lines.push('已检索到的真实商品（最多4款）：');
    for (const p of cards.products) {
      lines.push(
        `- ${p.asin}｜${p.site}｜${p.grade ? `${p.grade}级` : '历史'}｜售价 ${p.price ?? '缺'}｜月销 ${p.sales ?? '缺'}｜毛利率 ${p.grossMarginPct ?? '缺'}%｜专利 ${p.patentStatus ?? '待核'}｜${String(p.title).slice(0, 48)}`,
      );
    }
  }
  if (cards.launch) {
    lines.push(
      `已生成的确认卡：${cards.launch.title}（${cards.launch.paid ? '需用户确认才扣积分' : '0 积分'}，参数：${cards.launch.pills.join(' / ')}${cards.launch.estimate?.expectedCredits ? `，历史折算约 ${cards.launch.estimate.expectedCredits} 积分` : ''}）`,
    );
  }
  return lines.join('\n');
}

function readScoreboardSnapshot(root, outRoot) {
  const watchFile = join(outRoot, 'audit', 'picks-watchlist.json');
  const snapFile = join(outRoot, 'audit', 'picks-watch-snapshots.jsonl');
  const outcomesFile = defaultOutcomesPath(root === repoRoot ? root : join(outRoot, '..'));
  const watchlist = watchItemsOf(readJson(watchFile)) ?? [];
  const snaps = readJsonl(snapFile);
  const outcomes = readOutcomes(outcomesFile);
  const s = summarizeOutcomes(watchlist, snaps, outcomes);
  return {
    trackedCount: s.trackedCount ?? 0,
    closedCount: s.closedCount ?? 0,
    winRatePct: s.winRatePct ?? null,
    calibrationReady: Boolean(s.calibrationReady),
  };
}

/**
 * 执行一次 0 积分多专属 AI Agent 编排对话：先调本地真实工具推 trace + cards，再流式输出结论。
 * @param {object} options
 * @param {string} options.message
 * @param {string} [options.agentId]
 * @param {Array<{role: string, content: string}>} [options.history]
 * @param {string} [options.root]
 * @param {string} [options.outRoot]
 * @param {Record<string, string | undefined>} [options.env]
 * @param {string} [options.home]
 * @param {{previewJob: (spec: any) => any}} options.runner
 * @param {(() => Promise<any>) | null} [options.localProbe]
 * @param {() => Promise<any>} [options.balanceCheck]
 * @param {((args: {messages: any[], onDelta: (text: string) => void, signal?: AbortSignal}) => Promise<{engine: string, text: string}>) | null} [options.llmStreamImpl]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {((event: string, data: any) => void) | null} [options.onEvent]
 * @param {AbortSignal} [options.signal]
 */
export async function runAgentChat({
  message,
  agentId = 'orchestrator',
  history = [],
  root = repoRoot,
  outRoot = join(root, 'out'),
  env = process.env,
  home = undefined,
  runner,
  localProbe = null,
  balanceCheck = testMcpBalance,
  llmStreamImpl = null,
  fetchImpl = fetch,
  onEvent = null,
  signal = undefined,
}) {
  const agent = resolveAgent(agentId);
  const cleanMsg = String(message ?? '')
    .trim()
    .slice(0, 1000);
  const safeHistory = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-6)
    .map((m) => ({role: m.role, content: m.content.slice(0, 400)}));

  const lastUser = [...safeHistory].reverse().find((m) => m.role === 'user')?.content ?? '';
  const isFollowUp = /^(换成|改成|再看|改为|那)/.test(cleanMsg) && lastUser.length > 0;
  const effectiveText = isFollowUp ? `${lastUser} ${cleanMsg}` : cleanMsg;

  /** @type {Array<{label: string, kind: string}>} */
  const trace = [{label: agent.name, kind: 'agent'}];
  /** @type {Record<string, any>} */
  const cards = {};

  const products = scanProducts({outRoot, limit: 120});
  const asinMatch = cleanMsg.match(/\b(B0[A-Z0-9]{8})\b/i);
  const asin = asinMatch ? asinMatch[1].toUpperCase() : null;
  const explicitSite = parseSite(effectiveText, null);
  const site = explicitSite || 'US';
  const topic = extractAgentTopic(effectiveText);
  const crossTopic = extractCrossPlatformTopic(effectiveText);

  // 0 积分全局基础查询
  const isPureUtil = /^(查一下|查看|查询|看看)?.*(余额|积分|系统状态|配置|实盘|记分牌|心跳)/.test(cleanMsg);
  if (/余额|积分|还能跑|剩多少/.test(cleanMsg)) {
    try {
      const bal = await balanceCheck();
      cards.balance = {
        ok: Boolean(bal?.ok),
        creditLeft: bal?.creditLeft ?? null,
        error: bal?.error ? scrub(bal.error) : null,
      };
    } catch (err) {
      cards.balance = {ok: false, creditLeft: null, error: scrub(String(err))};
    }
    trace.push({label: '余额 · 0 积分', kind: 'tool'});
  }
  if (/配置|密钥|\bkey\b|连不上|\bmcp\b|\bcli\b|模型|系统状态|环境/i.test(cleanMsg)) {
    const st = await readRedactedConfigStatus({env, home, root, localProbe});
    cards.setup = {
      mcpReady: Boolean(st.mcp?.configured),
      cliReady: Boolean(st.cli?.configured),
      aiReady: Boolean((st.local?.available && st.local?.modelInstalled) || st.cloud?.configured),
      localModel: st.local?.available && st.local?.modelInstalled ? st.local.model : null,
      cloudModel: st.cloud?.configured ? st.cloud.model : null,
    };
    trace.push({label: '通道体检', kind: 'tool'});
  }
  if (/实盘|记分牌|胜率|拿样|跟进/.test(cleanMsg)) {
    cards.scoreboard = readScoreboardSnapshot(root, outRoot);
    trace.push({label: '我的实盘', kind: 'tool'});
  }
  if (!cards.launch && /心跳|预演|\bdry\b|体检系统/i.test(cleanMsg)) {
    const isDry = /预演|\bdry\b/i.test(cleanMsg);
    const launch = buildLaunchCard({
      runner,
      spec: isDry ? {command: 'daily', flags: {platform: 'amazon', dry: true}} : {command: 'heartbeat', flags: {}},
      title: isDry ? '日常选品 0 积分预演' : '每日健康心跳检查',
      subtitle: isDry ? '仅估算调用规模，不消耗任何 Sorftime 积分' : '自检知识库、快照新鲜度与本地备份（0 积分）',
      launcherTab: 'blueocean',
    });
    if (launch) cards.launch = launch;
    trace.push({label: '0 积分任务', kind: 'tool'});
  }

  // A. 指定 ASIN：所有 Agent 优先查库并建单品体检卡
  if (asin) {
    const found = products.filter((p) => p.asin === asin);
    if (found.length) cards.products = found;
    const itemPlat = parsePlatform(effectiveText, 'amazon');
    const resolvedDiveSite = resolveSite({platform: itemPlat, site: found[0]?.site || explicitSite || null});
    const itemSite = resolvedDiveSite.ok ? resolvedDiveSite.site : PLATFORMS[itemPlat]?.defaultSite || 'US';
    const patentFocus = agent.id === 'patent' || /专利|侵权/.test(cleanMsg);
    const launch = buildLaunchCard({
      runner,
      spec: {
        command: 'dive',
        flags: {platform: itemPlat, site: itemSite, id: asin, ...(patentFocus ? {'no-reviews': true} : {})},
      },
      title: patentFocus ? `单品专利排雷 · ${asin}` : `全自动单品深挖 · ${asin}`,
      subtitle: patentFocus
        ? '核查外观与发明专利风险与核心属性（初筛底稿非法律意见）'
        : '自动串起 1688 找同款、FBA 2026 官方体积重/头程/关税净利精算与专利初筛',
      launcherTab: 'dive',
    });
    if (launch) cards.launch = launch;
    trace.push({label: found.length ? `命中库内 ${asin}` : `编排 ${asin} 深挖`, kind: 'tool'});
  }

  // B. 专属 Agent 专项工具编排
  if (!cards.launch && !isPureUtil) {
    if (agent.id === 'category' && topic) {
      const isTrend = /走势|趋势|拐点|季节/.test(cleanMsg);
      const view = isTrend ? 'trend' : 'category';
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'market', view, flags: {term: topic, site}},
        title: `${isTrend ? '类目销量走势' : '类目体检'} · ${topic}`,
        subtitle: isTrend
          ? '拉取头部商品近 3 月销量拐点与波动，不直接下盈利结论'
          : '核查细分类目体量、垄断度、评论门槛与低评高销真空',
        launcherTab: 'blueocean',
      });
      if (launch) cards.launch = launch;
      trace.push({label: `${isTrend ? '走势' : '类目'}工具已编排`, kind: 'tool'});
    } else if (agent.id === 'keyword' && topic) {
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'market', view: 'keyword', flags: {keyword: topic, site}},
        title: `关键词热度与转化 · ${topic}`,
        subtitle: '拉取月搜索量、建议出价、转化率、走势与高潜力长尾词',
        launcherTab: 'blueocean',
      });
      if (launch) cards.launch = launch;
      trace.push({label: '掘词工具已编排', kind: 'tool'});
    } else if (agent.id === 'patent' && topic) {
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'market', view: 'compliance', flags: {term: topic, site}},
        title: `专利与合规排雷 · ${topic}`,
        subtitle: '关键词专利初筛 + 受限类目检查（仅作底稿，不是法律意见）',
        launcherTab: 'blueocean',
      });
      if (launch) cards.launch = launch;
      trace.push({label: '排雷工具已编排', kind: 'tool'});
    } else if (agent.id === 'insight' && topic) {
      const wantsPref = /偏好|跨国|对比|各国|欧美|审美|差异/.test(cleanMsg);
      const view = wantsPref ? 'preference' : 'social';
      /** @type {Record<string, string>} */
      const flags = wantsPref
        ? {term: topic, definition: '核心卖点、材质、尺寸与颜色偏好', sites: 'US,GB,DE'}
        : {term: topic};
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'market', view, flags},
        title: wantsPref ? `跨国买家偏好 · ${topic}` : `海外买家吐槽 · ${topic}`,
        subtitle: wantsPref
          ? '多站点对比买家审美、价位带与差评差异（专业版无此跨站证据包）'
          : '直拉 Reddit / Quora 海外社区真实吐槽与痛点（专业版无此社媒源）',
        launcherTab: 'blueocean',
      });
      if (launch) cards.launch = launch;
      trace.push({label: wantsPref ? '跨站偏好编排' : '海外社媒编排', kind: 'tool'});
    } else if (agent.id === 'crossplatform') {
      const explicitNonAmzPlat = parsePlatform(effectiveText, null);
      const isNonCoreAmzSite = Boolean(explicitSite && !['US', 'GB', 'DE'].includes(explicitSite));
      const cpPlat = explicitNonAmzPlat || (isNonCoreAmzSite ? 'amazon' : 'tiktok');
      const launch = buildCrossPlatformLaunch({
        runner,
        platform: cpPlat,
        explicitSite,
        text: effectiveText,
        topic: crossTopic,
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: '跨平台流水线已编排', kind: 'tool'});
      }
    } else if (agent.id === 'blueocean') {
      const reqPlatform = parsePlatform(effectiveText, 'amazon');
      const isNonCoreSite = Boolean(explicitSite && !['US', 'GB', 'DE'].includes(explicitSite));
      if (reqPlatform !== 'amazon' || isNonCoreSite) {
        const launch = buildCrossPlatformLaunch({
          runner,
          platform: reqPlatform,
          explicitSite,
          text: effectiveText,
          topic: crossTopic,
          subtitleOverride: '隐赚榜仅覆盖美/英/德，已自动切换为对应站点/平台畅销榜选品',
        });
        if (launch) {
          cards.launch = launch;
          trace.push({label: '切换跨平台引擎', kind: 'agent'});
        }
      } else {
        const boSite = ['US', 'GB', 'DE'].includes(site) ? site : 'US';
        const want = parseWant(effectiveText, 3);
        const mode = parseMode(effectiveText);
        const budgetCny = parseBudgetCny(effectiveText);
        /** @type {Record<string, string>} */
        const flags = {site: boSite, want: String(want)};
        if (budgetCny) flags['budget-cny'] = String(budgetCny);
        if (mode) flags.mode = mode;
        if (topic && !/^(美国|英国|德国|\d)/.test(topic)) flags.directions = topic;
        const estimate = estimateWantCredits({REPO: root, site: boSite, want});
        const launch = buildLaunchCard({
          runner,
          spec: {command: 'blueocean', flags},
          title: `${SITE_MAP[boSite] ?? boSite}全自动蓝海流水线 · ${want} 款`,
          subtitle: '自动跑完隐赚榜反推、1688 核价与专利初筛，未填封顶自动留 500 积分保底',
          launcherTab: 'blueocean',
          estimate,
        });
        if (launch) cards.launch = launch;
        trace.push({label: estimate?.expectedCredits ? '历史积分已精算' : '蓝海流水线已编排', kind: 'tool'});
      }
    } else if (agent.id === 'dive' && !asin) {
      const picked = pickProductsFromLibrary(products, cleanMsg, true);
      if (picked.length) {
        cards.products = picked;
        trace.push({label: `推荐深挖 · ${picked.length} 款`, kind: 'tool'});
      }
    }
  }

  // C. 本地选品库匹配
  if (!cards.products) {
    const picked = pickProductsFromLibrary(products, cleanMsg);
    if (picked.length) {
      cards.products = picked;
      trace.push({label: `选品库 · ${picked.length} 款`, kind: 'tool'});
    }
  }

  // D. 总控 Agent 通用多智能体编排路由
  const wantsOrchestratorWorkflow =
    agent.id === 'orchestrator' &&
    !cards.launch &&
    !(
      /^(看看|查一下|查看|查询)/.test(cleanMsg) &&
      (cards.products || cards.balance || cards.setup || cards.scoreboard)
    ) &&
    /选品|蓝海|预算|找品|市场|类目|竞品|合规|侵权|专利|偏好|吐槽|关键词|tiktok|temu|shopee|walmart|美国站|英国站|德国站|日本|加拿大|法国|意大利|西班牙|墨西哥|澳洲|澳大利亚|新加坡|马来|泰国|越南|菲律宾|印尼|台湾|巴西|阿联酋|沙特|欧洲|虾皮|沃尔玛|跨平台|其余站点|换成|改成/i.test(
      cleanMsg,
    );

  if (wantsOrchestratorWorkflow) {
    if (/[￥¥]|人民币|万元|元|块/.test(effectiveText) && env.SORFTIME_OFFLINE !== '1') {
      await ensureFx().catch(() => null);
    }
    const platform = parsePlatform(effectiveText, 'amazon');
    const want = parseWant(effectiveText, 3);
    const mode = parseMode(effectiveText);
    const budgetCny = parseBudgetCny(effectiveText);
    const term = extractTermHint(effectiveText);
    const planned = routePlan(effectiveText, {site, platform, ...(mode ? {mode} : {})});
    const firstStep = planned?.steps?.[0];
    const prog = firstStep?.stage?.program;

    if (
      platform === 'amazon' &&
      explicitSite &&
      !['US', 'GB', 'DE'].includes(explicitSite) &&
      /选品|蓝海|找品|趋势|爆品|爆款|低价|热词|跨平台|其余站点/.test(effectiveText)
    ) {
      const launch = buildCrossPlatformLaunch({
        runner,
        platform: 'amazon',
        explicitSite,
        text: effectiveText,
        topic: crossTopic,
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: '调度 跨平台选品 Agent', kind: 'agent'});
      }
    } else if (
      platform === 'amazon' &&
      ['US', 'GB', 'DE'].includes(site) &&
      /蓝海|选品|找品|预算/.test(effectiveText)
    ) {
      /** @type {Record<string, string>} */
      const flags = {site, want: String(want)};
      if (budgetCny) flags['budget-cny'] = String(budgetCny);
      if (mode) flags.mode = mode;
      if (term) flags.directions = term;
      const estimate = estimateWantCredits({REPO: root, site, want});
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'blueocean', flags},
        title: `${SITE_MAP[site] ?? site}全自动蓝海流水线 · ${want} 款`,
        subtitle: '总控编排：蓝海掘金 Agent → 1688 核价 → 专利初筛，自动保留 500 积分保底',
        launcherTab: 'blueocean',
        estimate,
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: '调度 蓝海掘金 Agent', kind: 'agent'});
        if (estimate?.expectedCredits) trace.push({label: '积分已精算', kind: 'tool'});
      }
    } else if (prog === 'market' || /类目|偏好|走势|合规|侵权|专利|吐槽|关键词|卖家/.test(effectiveText)) {
      const view = /偏好/.test(effectiveText)
        ? 'preference'
        : /走势|趋势/.test(effectiveText)
          ? 'trend'
          : /合规|侵权|专利/.test(effectiveText)
            ? 'compliance'
            : /吐槽|reddit|quora/i.test(effectiveText)
              ? 'social'
              : /卖家|店铺/.test(effectiveText)
                ? 'seller'
                : /关键词/.test(effectiveText)
                  ? 'keyword'
                  : 'category';
      const label = MARKET_VIEW_LABELS[view] ?? '市场分析';
      /** @type {Record<string, string>} */
      const flags = view === 'preference' ? {sites: 'US,GB,DE'} : {site};
      if (view === 'keyword') flags.keyword = term || topic || 'cat litter mat';
      else if (view === 'seller') flags.seller = term || topic || 'Amazon';
      else {
        flags.term = term || topic || 'cat litter mat';
        if (view === 'preference') flags.definition = '核心卖点、材质、尺寸与颜色偏好';
      }
      const launch = buildLaunchCard({
        runner,
        spec: {command: 'market', view, flags},
        title: `${label} · ${flags.keyword || flags.seller || flags.term}`,
        subtitle: '总控已派发对应专项 Agent 工具，确认后按需调用 Sorftime 接口',
        launcherTab: 'blueocean',
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: `调度 ${label}`, kind: 'tool'});
      }
    } else if (prog === 'select' || platform !== 'amazon') {
      const launch = buildCrossPlatformLaunch({
        runner,
        platform,
        explicitSite,
        text: effectiveText,
        topic: crossTopic,
      });
      if (launch) {
        cards.launch = launch;
        trace.push({label: '调度 跨平台选品 Agent', kind: 'agent'});
      }
    }
  }

  onEvent?.('trace', trace);
  onEvent?.('cards', cards);

  // LLM 流式生成（本机 qwen4 → 云端 AI → 规则兜底）
  const messages = [
    {role: 'system', content: `${agent.roleFocus}\n${COMMON_RULES}`},
    ...safeHistory,
    {
      role: 'user',
      content: `【实时工具上下文】\n${summarizeCardsForPrompt(agent, cards, products.length)}\n\n【卖家提问】\n${cleanMsg}`,
    },
  ];

  let engine = 'rules';
  let reply = '';
  const streamDelta = (chunk) => {
    const clean = scrub(chunk);
    if (clean) onEvent?.('delta', {text: clean});
  };

  if (llmStreamImpl) {
    try {
      const res = await llmStreamImpl({messages, onDelta: streamDelta, signal});
      if (res?.text) {
        engine = res.engine || 'custom';
        reply = scrub(res.text);
      }
    } catch {
      /* 降级规则 */
    }
  } else if (env.SORFTIME_OFFLINE !== '1' && env.SORFTIME_LOCAL_DISABLED !== '1') {
    const localInfo = await probeLocal(fetchImpl, 1200).catch(() => ({available: false, modelInstalled: false}));
    if (localInfo.available && localInfo.modelInstalled) {
      const localText = await streamOpenAiSse({
        url: `${LOCAL_ENDPOINT}/v1/chat/completions`,
        apiKey: '',
        model: LOCAL_MODEL,
        messages,
        fetchImpl,
        signal,
        timeoutMs: 12000,
        onDelta: streamDelta,
      });
      if (localText) {
        engine = `local:${LOCAL_MODEL}`;
        reply = scrub(localText);
      }
    }
    if (!reply) {
      const aiFile = aiConfigPath({env, home: home ?? env.USERPROFILE ?? env.HOME ?? ''});
      const cfg = cloudAiConfig({env, file: aiFile});
      if (cfg.configured) {
        const cloudText = await streamOpenAiSse({
          url: `${cfg.baseUrl}/chat/completions`,
          apiKey: cfg.apiKey,
          model: cfg.model,
          messages,
          fetchImpl,
          signal,
          timeoutMs: 12000,
          onDelta: streamDelta,
        });
        if (cloudText) {
          engine = `cloud:${cfg.model}`;
          reply = scrub(cloudText);
        }
      }
    }
  }

  if (!reply) {
    engine = 'rules';
    reply = scrub(buildRuleReply({agent, cards, productsCount: products.length, message: cleanMsg}));
    streamDelta(reply);
  }

  const finalTrace = [
    ...trace,
    {
      label: engine.startsWith('local:')
        ? `本地 AI · ${engine.slice(6)}`
        : engine.startsWith('cloud:')
          ? '云端 AI'
          : '智能编排引擎',
      kind: 'ai',
    },
  ];
  const suggestions = buildSuggestions({agentId: agent.id, cards, asin, topic});
  const result = {ok: true, agentId: agent.id, engine, reply, trace: finalTrace, cards, suggestions};
  onEvent?.('trace', finalTrace);
  onEvent?.('done', result);
  return result;
}
