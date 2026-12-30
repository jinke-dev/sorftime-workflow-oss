// @ts-check
// web/agent-fallback.mjs — 确定性工具路由、规则答复与跨 Agent 追问建议（从 agent-chat.mjs 拆出，保证离线 0 模型稳定兜底）
import {parseLink} from '../programs/link-parse.mjs';
import {executeAgentTool, extractAgentTopic, parsePlatform, parseSite} from './agent-tools.mjs';

function parseWant(text, fallback = 3) {
  const m = text.match(/(\d{1,2})\s*(?:个|款|件|品)/);
  return m ? Math.max(1, Math.min(15, Number(m[1]) || fallback)) : fallback;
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
  return rm ? Math.round(Number(rm[1])) : null;
}
function parseCapitalUsdFromText(text) {
  const m = text.match(/\$\s*(\d{3,6})/);
  if (m) return Math.round(Number(m[1]));
  const cny = parseBudgetCny(text);
  return cny ? Math.round(cny / 7.2) : null;
}

/** 确定性工具路由（离线 / LLM 不支持 tools / 兜底保证 100% 稳定） */
export async function planFallbackTools({rawKey, agent, cleanMsg, effectiveText, blackboard, ctx}) {
  const jobs = [];
  const link = parseLink(cleanMsg);
  const asinMatch = cleanMsg.match(/\b(B0[A-Z0-9]{8})\b/i);
  const asin = link.ok && link.id ? link.id : asinMatch ? asinMatch[1].toUpperCase() : null;
  const explicitSite = parseSite(effectiveText, null);
  const site = explicitSite || blackboard.activeSite || 'US';
  const topic = extractAgentTopic(effectiveText);
  const isPureUtil =
    /^(查一下|查看|查询|看看)?.*(余额|积分|系统状态|配置|实盘|记分牌|心跳|卖家画像|我的画像|档案)/.test(cleanMsg);

  if (link.ok && link.id) jobs.push({name: 'parse_product_link', args: {url: link.url}});
  if (/画像|我的能力|记住我|我有工厂|自有品牌|无工厂/.test(cleanMsg)) {
    const wantsUpdate = /设为|改成|更新|我有工厂|自有品牌|无工厂|预算\s*[\d$¥￥]/.test(cleanMsg);
    if (wantsUpdate) {
      const capUsd = parseCapitalUsdFromText(cleanMsg);
      const patch = {};
      if (capUsd) patch.capitalCapUsd = capUsd;
      if (/我有工厂|有工厂/.test(cleanMsg)) patch.factory = true;
      if (/无工厂|没工厂/.test(cleanMsg)) patch.factory = false;
      if (/自有品牌/.test(cleanMsg)) patch.ownBrand = true;
      const m = parseMode(cleanMsg);
      if (m) patch.mode = m;
      jobs.push({name: 'update_seller_profile', args: patch});
    } else {
      jobs.push({name: 'get_seller_profile', args: {}});
    }
  }
  if (/余额|积分|还能跑|剩多少/.test(cleanMsg)) jobs.push({name: 'check_sorftime_balance', args: {}});
  if (/配置|密钥|\bkey\b|连不上|\bmcp\b|\bcli\b|模型|系统状态|环境/i.test(cleanMsg))
    jobs.push({name: 'check_system_health', args: {}});
  if (/实盘|记分牌|胜率|拿样|跟进/.test(cleanMsg)) jobs.push({name: 'get_live_scoreboard', args: {}});
  if (/最近报告|刚才的结果|分析档案|最新档案/.test(cleanMsg))
    jobs.push({name: 'get_recent_artifacts', args: {limit: 3}});
  if (/心跳|预演|\bdry\b|体检系统/i.test(cleanMsg))
    jobs.push({name: 'propose_zero_credit_ops', args: {kind: /预演|\bdry\b/i.test(cleanMsg) ? 'dry' : 'heartbeat'}});

  if (asin && !jobs.some((j) => j.name.startsWith('propose_'))) {
    const plat = link.ok && link.platform ? link.platform : parsePlatform(effectiveText, 'amazon');
    const resolvedSite = link.ok && link.site ? link.site : explicitSite || 'US';
    const wantDiag = /listing|广告|acos|差评改款|定价诊断|竞争结构|跨平台扩张/i.test(cleanMsg);
    if (wantDiag || (agent.id === 'insight' && !/专利|侵权/.test(cleanMsg))) {
      const kind = /广告|acos/i.test(cleanMsg)
        ? 'ads'
        : /差评/.test(cleanMsg)
          ? 'reviews'
          : /定价/.test(cleanMsg)
            ? 'pricing'
            : /竞争/.test(cleanMsg)
              ? 'competition'
              : /扩张/.test(cleanMsg)
                ? 'crossplatform'
                : 'listing';
      jobs.push({
        name: 'propose_insight_or_diagnosis',
        args: {kind, id: asin, platform: plat, site: resolvedSite},
      });
    } else {
      jobs.push({
        name: 'propose_product_dive',
        args: {
          platform: plat,
          site: resolvedSite,
          id: asin,
          patentFocus: agent.id === 'patent' || /专利|侵权/.test(cleanMsg),
          imageSimilar: /以图找同款|图搜同款/.test(cleanMsg),
          buyerQuestions: /买家提问|alexa|问答/i.test(cleanMsg),
          salesHistory: /逐日销量|官方销量/.test(cleanMsg),
          brandProfile: /品牌画像/.test(cleanMsg),
        },
      });
    }
  }

  if (!isPureUtil && !jobs.some((j) => j.name.startsWith('propose_'))) {
    if (rawKey === 'category' && topic) {
      jobs.push({
        name: 'propose_insight_or_diagnosis',
        args: {kind: /走势|趋势|拐点/.test(cleanMsg) ? 'trend' : 'category', term: topic, site},
      });
    } else if (rawKey === 'keyword' && topic) {
      jobs.push({name: 'propose_insight_or_diagnosis', args: {kind: 'keyword', term: topic, site}});
    } else if (agent.id === 'patent' && topic) {
      jobs.push({name: 'propose_patent_check', args: {term: topic, site}});
    } else if (agent.id === 'insight' && topic) {
      const kind = /偏好|跨国|对比|各国|审美/.test(cleanMsg)
        ? 'preference'
        : /广告|acos/i.test(cleanMsg)
          ? 'ads'
          : /差评改款/.test(cleanMsg)
            ? 'reviews'
            : 'social';
      jobs.push({name: 'propose_insight_or_diagnosis', args: {kind, term: topic, site}});
    } else if (agent.id === 'sourcing' && !asin) {
      if (/1688|货源|找货|工厂/.test(cleanMsg) && topic) {
        jobs.push({name: 'propose_product_dive', args: {sourceKeyword: topic}});
      } else {
        jobs.push({name: 'search_product_library', args: {query: cleanMsg, sortBy: 'grade', limit: 3}});
      }
    } else if (agent.id === 'selection') {
      const explicitPlat = parsePlatform(effectiveText, null);
      const isOtherAmz = Boolean(explicitSite && !['US', 'GB', 'DE'].includes(explicitSite));
      const cpDefaultPlat = rawKey === 'crossplatform' && !explicitPlat && !isOtherAmz ? 'tiktok' : 'amazon';
      const plat = explicitPlat || cpDefaultPlat;
      const targetSite =
        rawKey === 'crossplatform' && plat === 'amazon' && !explicitSite
          ? 'JP'
          : explicitSite || (plat === 'shopee' ? 'SG' : 'US');
      jobs.push({
        name: 'propose_selection_run',
        args: {
          platform: plat,
          site: targetSite,
          want: parseWant(effectiveText, 3),
          budgetCny: parseBudgetCny(effectiveText),
          mode: parseMode(effectiveText),
          directions: topic || undefined,
        },
      });
    } else if (agent.id === 'orchestrator') {
      if (/库里|选品库|已有|最高|毛利|利润|销量|推荐|对比|A\s*级|B\s*级/i.test(cleanMsg)) {
        jobs.push({
          name: 'search_product_library',
          args: {
            query: cleanMsg,
            grade: /A\s*级/i.test(cleanMsg) ? 'A' : /B\s*级/i.test(cleanMsg) ? 'B' : undefined,
            sortBy: /销量|月销/.test(cleanMsg) ? 'sales' : /毛利|利润/.test(cleanMsg) ? 'margin' : 'grade',
            limit: 3,
          },
        });
      }
      const wantsFlow =
        /选品|蓝海|预算|找品|专利|侵权|偏好|吐槽|tiktok|temu|shopee|walmart|日本|加拿大|法国|意大利|西班牙|墨西哥|澳洲|新加坡|马来|泰国|越南|菲律宾|印尼|台湾|巴西|欧洲|虾皮|沃尔玛|跨平台|1688/i.test(
          cleanMsg,
        );
      if (wantsFlow && !/^看看/.test(cleanMsg)) {
        if (/专利|侵权/.test(cleanMsg) && topic) {
          jobs.push({name: 'propose_patent_check', args: {term: topic, site}});
        } else if (/吐槽|偏好|reddit|quora/i.test(cleanMsg) && topic) {
          jobs.push({
            name: 'propose_insight_or_diagnosis',
            args: {kind: /偏好/.test(cleanMsg) ? 'preference' : 'social', term: topic, site},
          });
        } else if (/1688|货源/.test(cleanMsg) && topic) {
          jobs.push({name: 'propose_product_dive', args: {sourceKeyword: topic}});
        } else {
          const plat = parsePlatform(effectiveText, 'amazon');
          const targetSite = explicitSite || (plat === 'shopee' ? 'SG' : 'US');
          jobs.push({
            name: 'propose_selection_run',
            args: {
              platform: plat,
              site: targetSite,
              want: parseWant(effectiveText, 3),
              budgetCny: parseBudgetCny(effectiveText),
              mode: parseMode(effectiveText),
              directions: topic || undefined,
            },
          });
        }
      }
    }
  }

  if (!jobs.some((j) => j.name === 'search_product_library') && /库里|选品库|A\s*级|B\s*级|毛利最高/i.test(cleanMsg)) {
    jobs.push({name: 'search_product_library', args: {query: cleanMsg, sortBy: 'margin', limit: 3}});
  }

  const trace = [{label: agent.name, kind: 'agent'}];
  /** @type {Record<string, any>} */
  const cards = {};
  /** @type {Record<string, any>} */
  const bbPatch = {};
  const results = [];
  for (const j of jobs) {
    const res = await executeAgentTool({name: j.name, args: j.args, ctx});
    Object.assign(cards, res.cardsPatch);
    Object.assign(bbPatch, res.blackboardPatch);
    if (res.traceChip) trace.push(res.traceChip);
    results.push({name: j.name, result: res.toolResult});
  }
  return {trace, cards, bbPatch, results, topic, asin};
}

export function buildRuleReply({agent, cards, productsCount, message}) {
  const parts = [];
  if (cards.profile) {
    const p = cards.profile;
    parts.push(
      `当前画像为「${p.tier?.label || '新手'}」，首批上限 $${p.profile.capitalCapUsd}，${p.profile.factory ? '有工厂' : '无工厂'}，推荐打法「${p.recommendedMode}」。`,
    );
  }
  if (cards.balance) {
    parts.push(
      cards.balance.ok
        ? `当前账户剩余 ${Number(cards.balance.creditLeft).toLocaleString('en-US')} 积分（本次查询 0 积分）。`
        : `暂时没查到余额：${cards.balance.error || '请检查 MCP 密钥配置'}。`,
    );
  }
  if (cards.setup) {
    const okN = [cards.setup.mcpReady, cards.setup.cliReady, cards.setup.aiReady].filter(Boolean).length;
    parts.push(
      `通道已就绪 ${okN}/3（MCP ${cards.setup.mcpReady ? '在线' : '待配'}，CLI ${cards.setup.cliReady ? '就绪' : '待配'}，AI ${cards.setup.aiReady ? '在线' : '兜底'}）。`,
    );
  }
  if (cards.scoreboard) {
    const sb = cards.scoreboard;
    parts.push(
      sb.calibrationReady && sb.winRatePct != null
        ? `实盘已闭环 ${sb.closedCount} 款，真实胜率 ${sb.winRatePct}%。`
        : `实盘跟进 ${sb.trackedCount} 款，闭环 ${sb.closedCount}/5 款，攒够 5 笔成交自动算胜率。`,
    );
  }
  if (cards.artifact) {
    parts.push(`已调出「${cards.artifact.title}」，当前结论：${cards.artifact.verdict}。`);
  }
  if (cards.products?.length) {
    const top = cards.products[0];
    const sym = top.currencySymbol || '$';
    const metric =
      top.grossMarginPct != null
        ? `毛利 ${top.grossMarginPct}%`
        : top.price != null
          ? `售价 ${sym}${top.price}`
          : '已入库';
    parts.push(
      `已从统一选品库（共 ${productsCount} 款）拉出 ${cards.products.length} 款真品，排首位的是 ${top.asin}（${metric}）。`,
    );
  }
  if (cards.launch) {
    const pat =
      agent.id === 'patent' || cards.launch.spec?.view === 'compliance' || cards.launch.spec?.command === 'dive'
        ? '（专利结果仅作初筛参考，不是法律意见）'
        : '';
    parts.push(
      cards.launch.paid
        ? `${agent.name}已备好「${cards.launch.title}」${pat}。我不会擅自扣积分，点卡片按钮确认后再执行。`
        : `「${cards.launch.title}」全程 0 积分，点按钮直接运行，跑完我会把结论回流到这里。`,
    );
  }
  if (!parts.length) {
    parts.push(
      `我是${agent.name}，已连接卖家画像和统一选品库（${productsCount} 款）。直接贴 5 平台商品链接、ASIN、产品词或预算目标即可开始（输入：${message.slice(0, 24)}）。`,
    );
  }
  return parts.join('');
}

export function buildSuggestions({agentId, cards, asin, topic}) {
  const out = [];
  const refAsin = asin || cards.products?.[0]?.asin || null;
  if (cards.artifact?.nextActions?.length) {
    for (const a of cards.artifact.nextActions.slice(0, 2)) {
      out.push({label: a.label, prompt: a.prompt, targetAgent: a.agentId || agentId});
    }
  }
  if (refAsin && out.length < 3) {
    if (agentId !== 'sourcing')
      out.push({label: `派给核价 Agent 深挖 ${refAsin} →`, prompt: `帮我深挖 ${refAsin}`, targetAgent: 'sourcing'});
    if (agentId !== 'patent')
      out.push({label: `派给专利 Agent 排雷 →`, prompt: `核查 ${refAsin} 专利和侵权风险`, targetAgent: 'patent'});
    if (agentId !== 'insight')
      out.push({
        label: `派给诊断 Agent 查差评 →`,
        prompt: `帮我诊断 ${refAsin} 的 Listing 和差评`,
        targetAgent: 'insight',
      });
  } else if (topic && out.length < 3) {
    out.push({label: `用「${topic}」选全平台品 →`, prompt: `帮我按 "${topic}" 选蓝海品`, targetAgent: 'selection'});
    out.push({label: '查专利风险 →', prompt: `排查 "${topic}" 专利风险`, targetAgent: 'patent'});
  }
  if (out.length < 2) {
    out.push({label: '查看我的卖家画像', prompt: '看看我现在的卖家画像', targetAgent: 'orchestrator'});
    out.push({label: '跑 0 积分系统体检', prompt: '跑一次每日心跳体检', targetAgent: 'orchestrator'});
  }
  return out.slice(0, 3);
}
