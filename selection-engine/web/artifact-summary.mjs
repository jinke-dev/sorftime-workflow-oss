// @ts-check
// web/artifact-summary.mjs — 结构化产物摘要提取器（让 dive / stage / market / blueocean / select / heartbeat 跑完不再蒸发）
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {extname, join, relative} from 'node:path';
import {CURRENCY_SYMBOLS, resolveSafeOutFile} from './reports-index.mjs';

const toSlash = (p) => String(p ?? '').replace(/\\/g, '/');
const numOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const money = (v, currency = 'USD') => {
  const n = numOrNull(v);
  if (n === null) return '待核';
  const sym = CURRENCY_SYMBOLS[String(currency || 'USD').toUpperCase()] ?? '$';
  return `${sym}${n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)}`;
};
const safeJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const safeReaddir = (dir) => {
  try {
    return readdirSync(dir, {withFileTypes: true});
  } catch {
    return [];
  }
};
const mtimeOf = (file) => {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return 0;
  }
};
const pickSibling = (absPath, ext) => {
  const candidate = absPath.replace(/\.(json|md|html)$/i, ext);
  return candidate !== absPath && existsSync(candidate) ? candidate : null;
};

function summarizeBlueocean(j, ctx) {
  const picks = Array.isArray(j.picks) ? j.picks : [];
  const grades = {A: 0, B: 0, C: 0, other: 0};
  for (const p of picks) {
    const l = p?.grade?.letter;
    if (l === 'A' || l === 'B' || l === 'C') grades[l] += 1;
    else grades.other += 1;
  }
  const site = String(j.profile?.site ?? j.inputs?.site ?? 'US').toUpperCase();
  const incomplete = j.completion?.status === 'incomplete' || j.queue?.stop === 'credit_budget';
  const top = picks
    .slice(0, 3)
    .map((p) => {
      const g = p?.grade?.letter ? `${p.grade.letter}级` : '历史';
      const gm = numOrNull(p?.account?.grossMarginPct);
      return `${p?.asin || ''}（${g}${gm !== null ? ` · 毛利 ${gm}%` : ''}）`;
    })
    .filter(Boolean);
  return {
    ok: true,
    kind: 'blueocean',
    title: `蓝海选品 · ${site}${ctx.day ? ` (${ctx.day})` : ''}`,
    subtitle: incomplete ? '本轮未核完，可断点续跑' : '本轮已完整收口',
    platform: 'amazon',
    site,
    day: ctx.day,
    verdict: incomplete ? '未核完可续跑' : picks.length ? `入选 ${picks.length} 款` : '0 款入选',
    verdictTone: incomplete ? 'warn' : picks.length ? 'ok' : 'info',
    metrics: [
      {label: '入选商品', value: `${picks.length} 款`, tone: picks.length ? 'ok' : 'warn'},
      {label: 'A / B / C', value: `${grades.A} / ${grades.B} / ${grades.C}`},
      {label: '实际积分', value: numOrNull(j.credits) !== null ? Number(j.credits).toLocaleString('en-US') : '待核'},
      {label: '接口调用', value: numOrNull(j.calls) !== null ? `${j.calls} 次` : '待核'},
    ],
    highlights: top.length ? top : ['本轮数据口径下未筛选出符合当前硬门的候选商品。'],
    warnings: incomplete ? ['因预算上限暂停，已核完结论会保留，可在「选品批次」一键续跑。'] : [],
    nextActions: picks[0]?.asin
      ? [
          {label: `深挖 ${picks[0].asin}`, prompt: `帮我深挖 ${picks[0].asin}`, agentId: 'sourcing'},
          {label: `查 ${picks[0].asin} 专利`, prompt: `核查 ${picks[0].asin} 专利风险`, agentId: 'patent'},
        ]
      : [{label: '调整画像再选', prompt: '看看我现在的卖家画像', agentId: 'orchestrator'}],
    ...ctx.links,
  };
}

function summarizeSelect(j, ctx) {
  const meta = j.meta ?? {};
  const list = Array.isArray(j.picklist) ? j.picklist : [];
  const platform = String(meta.platform ?? 'amazon').toLowerCase();
  const site = String(meta.site ?? 'US').toUpperCase();
  const cur = String(meta.currency ?? 'USD').toUpperCase();
  const top = list.slice(0, 3).map((r) => {
    const id = r?.id ?? r?.asin ?? '';
    const sales = numOrNull(r?.salesMonthly);
    return `${id} · ${String(r?.title ?? '').slice(0, 26)}${sales !== null ? `（月销 ${Math.round(sales)}）` : ''}`;
  });
  return {
    ok: true,
    kind: 'select',
    title: `${platform} ${site} 跨平台选品${ctx.day ? ` (${ctx.day})` : ''}`,
    subtitle: meta.presetName || meta.preset || '畅销榜筛选线索',
    platform,
    site,
    day: ctx.day,
    verdict: list.length ? `筛出 ${list.length} 条线索` : '0 条达标线索',
    verdictTone: list.length ? 'ok' : 'info',
    metrics: [
      {label: '候选线索', value: `${list.length} 条`, tone: list.length ? 'ok' : 'warn'},
      {label: '平台站点', value: `${platform} · ${site}`},
      {label: '币种口径', value: cur},
      {label: '接口调用', value: numOrNull(meta.callsUsed) !== null ? `${meta.callsUsed} 次` : '待核'},
    ],
    highlights: top.length ? top : ['当前筛选条件下暂无达标线索，可放宽范围或更换方向词。'],
    warnings: ['非美元站点与无隐赚指数平台均按真实畅销榜口径运行，缺字段不补 0。'],
    nextActions: list[0]?.id
      ? [
          {
            label: `深挖 ${list[0].id}`,
            prompt: `帮我深挖 ${platform} ${site} 商品 ${list[0].id}`,
            agentId: 'sourcing',
          },
          {label: '查看跨平台画廊', prompt: '看看选品库里的商品', agentId: 'selection'},
        ]
      : [{label: '换个站点重试', prompt: '帮我换个平台选品', agentId: 'selection'}],
    ...ctx.links,
  };
}

function summarizeDive(j, ctx) {
  if (Array.isArray(j.offers) && !j.dossier) {
    const kw = j.keyword || j.query || j.source || '1688 寻源';
    const top = j.offers
      .slice(0, 2)
      .map((o) => `${String(o.title || o.offerId || '').slice(0, 26)} ¥${o.priceAtQtyCny ?? o.priceCny ?? '待核'}`);
    return {
      ok: true,
      kind: 'dive',
      title: `1688 寻源比价 · ${kw}`,
      subtitle: ctx.day || '',
      platform: 'ali1688',
      site: 'CN',
      day: ctx.day,
      verdict: j.offers.length ? `匹配 ${j.offers.length} 家` : '无匹配货源',
      verdictTone: j.offers.length ? 'ok' : 'warn',
      metrics: [
        {label: '搜到货源', value: `${numOrNull(j.found) ?? j.offers.length} 家`},
        {label: '比价样本', value: `${j.offers.length} 家`},
      ],
      highlights: top.length ? top : ['已完成 1688 检索。'],
      warnings: ['1688 挂牌报价仅供成本数量级参考，拿样前请复核。'],
      nextActions: [],
      ...ctx.links,
    };
  }
  const prod = j.product ?? {};
  const dos = j.dossier ?? {};
  const id = String(prod.id ?? prod.asin ?? dos.product?.id ?? '').trim();
  if (!id && !j.dossier) return null;
  const totals = dos.totals ?? {};
  const platform = String(prod.platform ?? dos.platform ?? 'amazon').toLowerCase();
  const site = String(dos.site ?? prod.site ?? ctx.fileSite ?? 'US').toUpperCase();
  const cur = String(prod.currency ?? 'USD').toUpperCase();
  const gateStatus = typeof dos.gate === 'object' ? (dos.gate?.verdict ?? dos.gate?.status ?? null) : dos.gate;
  const gm = numOrNull(totals.grossMarginPct ?? totals.marginPct ?? dos.grossMarginPct);
  const net = numOrNull(totals.netProfitUsd ?? totals.netAfterAd ?? totals.profitPerUnit);
  const warnList = [
    ...(Array.isArray(dos.warnings) ? dos.warnings : []),
    ...(Array.isArray(dos.missing) ? dos.missing.slice(0, 2).map((x) => `待核：${x}`) : []),
  ]
    .map((x) => (typeof x === 'string' ? x : x?.text || x?.message || ''))
    .filter(Boolean)
    .slice(0, 3);
  const highlights = [];
  if (j.imageSimilar?.rows?.length) highlights.push(`图搜相似品命中 ${j.imageSimilar.rows.length} 款（CLI 独有）`);
  if (j.buyerQuestions?.questions?.length)
    highlights.push(`采集到 ${j.buyerQuestions.questions.length} 条 Alexa 买家真实提问`);
  if (j.officialSales?.ok) highlights.push('已拉取官方逐日披露销量序列（与估算月销分口径）');
  if (j.brandProfile?.ok) highlights.push(`品牌名下共 ${j.brandProfile.productCount ?? '?'} 款在售`);
  if (!highlights.length) highlights.push(String(prod.title ?? id).slice(0, 68));
  const tone =
    gateStatus === 'pass' || gateStatus === 'ok'
      ? 'ok'
      : gateStatus === 'fail' || gateStatus === 'reject'
        ? 'alert'
        : 'warn';
  return {
    ok: true,
    kind: 'dive',
    title: `单品深挖 · ${id || '商品档案'}`,
    subtitle: String(prod.title ?? `${platform} ${site}`).slice(0, 64),
    platform,
    site,
    day: ctx.day || String(j.generatedAt ?? '').slice(0, 10),
    verdict: gateStatus ? String(gateStatus) : '已生成档案',
    verdictTone: tone,
    metrics: [
      {label: '售价', value: money(prod.price, cur)},
      {
        label: '参考毛利率',
        value: gm !== null ? `${gm.toFixed(1)}%` : '待核',
        tone: gm !== null && gm >= 25 ? 'ok' : '',
      },
      {label: '单件净利', value: net !== null ? money(net, cur) : '待核'},
      {
        label: '月销 / 评论',
        value: `${numOrNull(prod.salesMonthly) ?? '待核'} / ${numOrNull(prod.reviewCount) ?? '待核'}`,
      },
    ],
    highlights: highlights.slice(0, 4),
    warnings: warnList.length ? warnList : ['成本与专利结论仅作初筛参考，专利底稿不是法律意见。'],
    nextActions: id
      ? [
          {label: `查 ${id} 专利`, prompt: `核查 ${id} 专利和侵权风险`, agentId: 'patent'},
          {label: `诊断 ${id} 差评与 Listing`, prompt: `帮我诊断 ${id} 的 Listing 和差评`, agentId: 'insight'},
        ]
      : [],
    ...ctx.links,
  };
}

function summarizeStage(j, ctx) {
  const verdict = String(j.verdict ?? 'unknown');
  const tone = /pass|ok|可做|有空位|干净|真需求|现在上|够|该扩/i.test(j.label || verdict)
    ? 'ok'
    : /fail|reject|不做|别进|有风险|别上|别报|别扩/i.test(j.label || verdict)
      ? 'alert'
      : 'warn';
  const fixes = (Array.isArray(j.fixes) ? j.fixes : [])
    .map((f) => (typeof f === 'string' ? f : f?.action || f?.title || f?.text || ''))
    .filter(Boolean)
    .slice(0, 3);
  const c = j.counts ?? {};
  return {
    ok: true,
    kind: 'stage',
    title: `专项诊断 · ${j.stageName || j.stage || '环节'}`,
    subtitle: `${j.platform || 'amazon'} ${j.site || 'US'} · ${j.id || ''}`,
    platform: String(j.platform ?? 'amazon').toLowerCase(),
    site: String(j.site ?? 'US').toUpperCase(),
    day: ctx.day,
    verdict: j.label || verdict,
    verdictTone: tone,
    metrics: [
      {label: '综合判定', value: j.label || verdict, tone},
      {label: '通过项', value: `${numOrNull(c.pass) ?? 0}`},
      {label: '待核/提醒', value: `${numOrNull(c.review ?? c.warn) ?? 0}`},
      {label: '不通过', value: `${numOrNull(c.fail) ?? 0}`},
    ],
    highlights: fixes.length ? fixes : [String(j.question ?? '已完成专项诊断规则核查。')],
    warnings: ['诊断结果基于公开接口字段，不替代正式法律意见或实际投放测试。'],
    nextActions:
      j.id && !String(j.id).startsWith('kw:')
        ? [{label: `深挖 ${j.id}`, prompt: `帮我深挖 ${j.id}`, agentId: 'sourcing'}]
        : [],
    ...ctx.links,
  };
}

function summarizeMarket(j, ctx) {
  const view = String(j.view ?? 'market');
  const subject = j.keyword || j.term || j.seller || '';
  const platform = String(j.platform ?? 'amazon').toLowerCase();
  const site = String(j.site ?? 'US').toUpperCase();
  const metrics = [
    {label: '视角', value: view},
    {label: '平台站点', value: `${platform} · ${site}`},
    {label: '调用次数', value: numOrNull(j.callsUsed) !== null ? `${j.callsUsed} 次` : '待核'},
    {label: '失败数', value: numOrNull(j.callsFailed) !== null ? `${j.callsFailed}` : '0'},
  ];
  const highlights = [];
  if (Array.isArray(j.results)) highlights.push(`返回 ${j.results.length} 条结果样本`);
  if (Array.isArray(j.extends)) highlights.push(`拓展长尾词 ${j.extends.length} 个`);
  if (j.detail?.searchVolume != null)
    highlights.push(`月搜索量 ${Number(j.detail.searchVolume).toLocaleString('en-US')}`);
  if (Array.isArray(j.notes) && j.notes.length) highlights.push(String(j.notes[0]).slice(0, 80));
  if (!highlights.length) highlights.push(`已完成 ${platform} ${site}「${subject || view}」证据拉取。`);
  const warnings = (Array.isArray(j.errors) ? j.errors : [])
    .slice(0, 2)
    .map((e) => (typeof e === 'string' ? e : `${e.step || '步骤'}：${e.error || '未取到'}`));
  return {
    ok: true,
    kind: 'market',
    title: `市场证据 · ${view}${subject ? ` · ${subject}` : ''}`,
    subtitle: `${platform} ${site} · ${j.asOf || ctx.day || ''}`,
    platform,
    site,
    day: ctx.day || String(j.asOf ?? ''),
    verdict: warnings.length ? '部分缺口' : '已完成',
    verdictTone: warnings.length ? 'warn' : 'ok',
    metrics,
    highlights: highlights.slice(0, 3),
    warnings:
      view === 'compliance'
        ? ['专利初筛结果不保证无漏检、不是法律意见。', ...warnings]
        : warnings.length
          ? warnings
          : ['市场视角仅提供事实证据，不下盈利结论。'],
    nextActions: subject
      ? [
          {label: `用「${subject}」选蓝海品`, prompt: `帮我按 "${subject}" 选蓝海品`, agentId: 'selection'},
          {label: '查专利风险', prompt: `排查 "${subject}" 专利风险`, agentId: 'patent'},
        ]
      : [],
    ...ctx.links,
  };
}

function summarizeHeartbeatMd(absPath, ctx) {
  let lines;
  try {
    lines = readFileSync(absPath, 'utf8')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 14);
  } catch {
    return null;
  }
  const summaryLine = lines.find((l) => /✅|心跳|正常|异常/.test(l)) || lines[0] || '已完成日常体检。';
  return {
    ok: true,
    kind: 'heartbeat',
    title: `每日系统心跳${ctx.day ? ` · ${ctx.day}` : ''}`,
    subtitle: '0 积分本地自检（知识库 / 快照新鲜度 / 备份 / 记分牌）',
    platform: 'system',
    site: 'LOCAL',
    day: ctx.day,
    verdict: /异常|失败|❌/.test(summaryLine) ? '发现提醒' : '健康正常',
    verdictTone: /异常|失败|❌/.test(summaryLine) ? 'warn' : 'ok',
    metrics: [
      {label: '积分消耗', value: '0 积分', tone: 'ok'},
      {label: '检查项', value: `${lines.length} 行摘要`},
    ],
    highlights: lines.slice(0, 4).map((l) => l.replace(/^#+\s*|^-+\s*/, '').slice(0, 90)),
    warnings: [],
    nextActions: [{label: '查看当前余额', prompt: '查一下当前积分余额', agentId: 'orchestrator'}],
    ...ctx.links,
  };
}

/** 安全解析并生成单个产物的结构化摘要（严格限制在 outRoot 内） */
export function summarizeArtifactFile({outRoot, relPath}) {
  const abs = resolveSafeOutFile(outRoot, relPath);
  if (!abs || !existsSync(abs)) return null;
  const norm = toSlash(relative(outRoot, abs));
  const day = norm.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? '';
  const fileSite = norm.match(/-(US|GB|DE|JP|CA|FR|IT|ES|MX|AU|SG|MY|TH|VN|PH|ID|TW|BR|EU)-/i)?.[1] ?? '';
  const ext = extname(abs).toLowerCase();
  const htmlAbs = pickSibling(abs, '.html');
  const mdAbs = ext === '.md' ? abs : pickSibling(abs, '.md');
  const jsonAbs = ext === '.json' ? abs : pickSibling(abs, '.json');
  const links = {
    jsonRel: jsonAbs ? toSlash(relative(outRoot, jsonAbs)) : null,
    mdRel: mdAbs ? toSlash(relative(outRoot, mdAbs)) : null,
    htmlRel: htmlAbs ? toSlash(relative(outRoot, htmlAbs)) : null,
  };
  const ctx = {day, fileSite, links};
  if (norm.startsWith('heartbeat/') && ext === '.md') return summarizeHeartbeatMd(abs, ctx);
  if (!jsonAbs) return null;
  const j = safeJson(jsonAbs);
  if (!j || typeof j !== 'object') return null;
  if (norm.startsWith('blueocean/') || Array.isArray(j.picks)) return summarizeBlueocean(j, ctx);
  if (norm.includes('/select-') || Array.isArray(j.picklist)) return summarizeSelect(j, ctx);
  if (norm.startsWith('dive/') || j.dossier) return summarizeDive(j, ctx);
  if (norm.startsWith('stage/') || j.stageName) return summarizeStage(j, ctx);
  if (norm.startsWith('market/') || j.view) return summarizeMarket(j, ctx);
  return null;
}

function collectCandidatePaths(outRoot, {includeHeartbeat = true} = {}) {
  const rows = [];
  const push = (abs, priority) => rows.push({abs, mtime: mtimeOf(abs), priority});
  for (const dir of ['dive', 'stage', 'market']) {
    const base = join(outRoot, dir);
    for (const dayEnt of safeReaddir(base)) {
      if (!dayEnt.isDirectory()) continue;
      const dayDir = join(base, dayEnt.name);
      for (const f of safeReaddir(dayDir)) {
        if (
          f.isFile() &&
          f.name.endsWith('.json') &&
          !f.name.endsWith('voc-basedata.json') &&
          !f.name.endsWith('.result.json') &&
          f.name !== 'summary.json'
        ) {
          push(join(dayDir, f.name), dir);
        }
      }
    }
  }
  if (includeHeartbeat) {
    const hbDir = join(outRoot, 'heartbeat');
    for (const f of safeReaddir(hbDir)) {
      if (f.isFile() && f.name.endsWith('.md')) push(join(hbDir, f.name), 'heartbeat');
    }
  }
  rows.sort((a, b) => b.mtime - a.mtime);
  return rows;
}

/** 扫描 out/ 下所有结构化分析档案（dive / stage / market；Web 端默认传 includeHeartbeat: false 过滤心跳） */
export function scanArtifactDossiers({outRoot, limit = 80, includeHeartbeat = true} = {}) {
  if (!outRoot || !existsSync(outRoot)) return [];
  const out = [];
  for (const item of collectCandidatePaths(outRoot, {includeHeartbeat})) {
    const rel = toSlash(relative(outRoot, item.abs));
    const sum = summarizeArtifactFile({outRoot, relPath: rel});
    if (sum) out.push({...sum, id: rel});
    if (out.length >= limit) break;
  }
  return out;
}

/** 任务结束后自动定位其对应产物并生成回流摘要 */
export function resolveJobArtifact({outRoot, job} = {}) {
  if (!outRoot || !job) return null;
  const candidates = [job.output?.jsonPath, job.output?.mdPath, job.output?.htmlPath].filter(Boolean);
  for (const raw of candidates) {
    const abs = String(raw);
    const rel = abs.startsWith(outRoot) ? toSlash(relative(outRoot, abs)) : toSlash(abs);
    const sum = summarizeArtifactFile({outRoot, relPath: rel});
    if (sum) return sum;
  }
  const cmd = String(job.command ?? '');
  if (cmd === 'blueocean') {
    const bo = join(outRoot, 'blueocean');
    const dirs = safeReaddir(bo)
      .filter((e) => e.isDirectory() && existsSync(join(bo, e.name, 'blueocean.json')))
      .map((e) => ({name: e.name, mtime: mtimeOf(join(bo, e.name, 'blueocean.json'))}))
      .sort((a, b) => b.mtime - a.mtime);
    if (dirs[0]) return summarizeArtifactFile({outRoot, relPath: `blueocean/${dirs[0].name}/blueocean.json`});
  }
  if (cmd === 'select') {
    const bd = join(outRoot, 'boards');
    const hits = [];
    for (const d of safeReaddir(bd)) {
      if (!d.isDirectory()) continue;
      for (const s of safeReaddir(join(bd, d.name))) {
        const p = join(bd, d.name, s.name, 'select.json');
        if (s.isDirectory() && s.name.startsWith('select-') && existsSync(p)) {
          hits.push({rel: `boards/${d.name}/${s.name}/select.json`, mtime: mtimeOf(p)});
        }
      }
    }
    hits.sort((a, b) => b.mtime - a.mtime);
    if (hits[0]) return summarizeArtifactFile({outRoot, relPath: hits[0].rel});
  }
  if (['dive', 'stage', 'market', 'heartbeat'].includes(cmd)) {
    const hit = collectCandidatePaths(outRoot).find((x) => x.priority === cmd);
    if (hit) return summarizeArtifactFile({outRoot, relPath: toSlash(relative(outRoot, hit.abs))});
  }
  return null;
}
