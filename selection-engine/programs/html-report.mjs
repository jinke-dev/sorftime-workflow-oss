// html-report.mjs — 把一轮选品结果（蓝海 blueocean.json 或通用选品 select.json）做成一份单文件 HTML 报告
//
// 用法（仓库根目录）：
//   node selection-engine/programs/html-report.mjs <运行目录>              默认写到 <运行目录>/report.html
//   node selection-engine/programs/html-report.mjs <运行目录> --out=<文件>  指定输出路径
//   node selection-engine/programs/html-report.mjs <blueocean.json 或 select.json 的路径>
//
// 特点：
//   · 不联网、不取数、0 积分：只读已经落盘的结果 JSON；缺的字段照实写“缺”。
//   · 单文件 HTML，样式和图表（内联 SVG）都在文件里，不依赖 CDN，双击就能用浏览器打开。
//   · 先说人话，再给表格和图；只做数据整理和判断参考，不写盈利承诺，不写“不侵权/安全”这类法律结论。
//   · 蓝海与选品主流程跑完会自动调用这里写 report.html；单独运行也可以（见上）。

import {isMainModule} from '../platforms/core/is-main.mjs';
import {closurePlainLines} from './blueocean/closure-report.mjs';
import {
  blueoceanCategorySection,
  blueoceanFunnelItems,
  blueoceanKpis,
  blueoceanPlainLines,
  blueoceanRows,
  blueoceanTables,
  blueoceanTokenLine,
  selectCharts,
  selectCounts,
  selectKpis,
  selectPlainLines,
  selectTables,
  selectTokenLine,
} from './html-report-model-sections.mjs';
import {dirname, join, resolve as resolvePath} from 'node:path';
import {existsSync, readFileSync, statSync, writeFileSync} from 'node:fs';

export const numOrNull = (v) =>
  v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
export const fmtInt = (v) => {
  const n = numOrNull(v);
  return n === null ? '缺' : Math.round(n).toLocaleString('en-US');
};
export const fmtDec = (v, digits = 1) => {
  const n = numOrNull(v);
  if (n === null) return '缺';
  return n.toLocaleString('en-US', {maximumFractionDigits: digits, minimumFractionDigits: 0});
};
export const fmtPct = (v) => {
  const n = numOrNull(v);
  return n === null ? '缺' : `${fmtDec(n, 2)}%`;
};
export const hasText = (v) => String(v ?? '').trim().length > 0;
export const textOf = (v, fallback = '缺') => {
  if (Array.isArray(v)) return v.filter(hasText).join('；') || fallback;
  if (v === null || v === undefined || v === '') return fallback;
  return String(v);
};
export function escapeHtml(s) {
  return String(s ?? '').replace(
    /[&<>"']/g,
    (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[ch],
  );
}
export const DECISION_LABEL = Object.freeze({
  passed: '通过',
  rejected: '淘汰',
  manual: '待人工',
  pending: '待核',
  unchecked: '未检查',
  paused: '暂停',
});
export const WORKFLOW_LABEL = Object.freeze({
  ready: '已就绪',
  blocked: '被拦',
  pending: '待核',
});
export function gapTextOf(item) {
  // 已淘汰的候选不该拿旧的 ABCD/缺口当说明；有淘汰原因就先写原因。
  if ((item?.decisionStatus === 'rejected' || item?.queueStatus === 'rejected') && hasText(item?.queueReason))
    return String(item.queueReason);
  const grade = item?.grade ?? null;
  const gaps = Array.isArray(grade?.gaps)
    ? grade.gaps.map((g) => (typeof g === 'string' ? g : g?.text)).filter(hasText)
    : [];
  const conclusions = Array.isArray(grade?.conclusions)
    ? grade.conclusions.map((g) => (typeof g === 'string' ? g : g?.text)).filter(hasText)
    : [];
  // 2026-12-25：grade.reminders（1688 库存 0 等只提醒、不计等级）也要在 HTML 报告里看得到
  const reminders = Array.isArray(grade?.reminders)
    ? grade.reminders.map((g) => (typeof g === 'string' ? g : g?.text)).filter(hasText)
    : [];
  if (gaps.length || conclusions.length || reminders.length) {
    const bits = [];
    if (conclusions.length) bits.push(`已核实：${conclusions.join('；')}`);
    if (gaps.length) bits.push(`还缺：${gaps.join('；')}`);
    if (reminders.length) bits.push(`提醒：${reminders.join('；')}`);
    return bits.join('；');
  }
  if (grade && Number(grade.gapCount) === 0) return '无（证据齐全）';
  const reasons = Array.isArray(item?.qualification?.reasons) ? item.qualification.reasons.filter(hasText) : [];
  if (reasons.length) return reasons.join('；');
  return grade ? '未记录' : '缺';
}
export function gradeLabelOf(item) {
  // 淘汰后的品不再属于候选等级；即使旧数据还留着 grade，也不能在报告里写成 C 级候选。
  if (item?.decisionStatus === 'rejected' || item?.queueStatus === 'rejected')
    return item?.grade?.eliminated === true || /^淘汰品/.test(String(item?.queueReason ?? '')) ? '淘汰品' : '已淘汰';
  const g = item?.grade;
  if (g?.label) return String(g.label);
  if (g?.letter) return `${g.letter} 级`;
  if (item?.qualification?.grade) return `${item.qualification.grade} 级`;
  return '缺';
}
export function decisionTextOf(item) {
  const raw = item?.decisionStatus ?? item?.workflowStatus ?? null;
  if (!hasText(raw)) {
    if (item?.qualification?.qualified === true) return '合格';
    return '缺';
  }
  return DECISION_LABEL[raw] ?? WORKFLOW_LABEL[raw] ?? String(raw);
}
export function tokenLineFrom(value) {
  return hasText(value) ? String(value) : null;
}

const MODEL_DEPS = {
  numOrNull,
  fmtInt,
  fmtDec,
  fmtPct,
  hasText,
  textOf,
  gradeLabelOf,
  gapTextOf,
  decisionTextOf,
  tokenLineFrom,
};
/** 蓝海一轮结果 → 报告模型（纯函数；字段缺就写缺，不补 0） */
export function buildBlueoceanModel(json) {
  const j = json ?? {};
  const hasDirs = Array.isArray(j.directions);
  const hasPassed = Array.isArray(j.passedMarkets);
  const hasPicks = Array.isArray(j.picks);
  const hasCandidates = Array.isArray(j.candidates);
  const dirs = hasDirs ? j.directions : [];
  const passed = hasPassed ? j.passedMarkets : [];
  const picks = hasPicks ? j.picks : [];
  const candidates = hasCandidates ? j.candidates : [];
  const funnel = j.funnel && typeof j.funnel === 'object' ? j.funnel : {};
  const calls = numOrNull(j.calls);
  const credits = numOrNull(j.credits);

  const funnelItems = blueoceanFunnelItems(funnel, MODEL_DEPS);
  const state = {hasDirs, dirs, hasPassed, passed, hasPicks, picks, calls, credits};
  const plain = blueoceanPlainLines(j, state, MODEL_DEPS);
  const kpis = blueoceanKpis({...state, funnelItems, funnel}, MODEL_DEPS);
  const {pickRows, others, otherRows} = blueoceanRows(picks, candidates, MODEL_DEPS);
  const {catRows, categoryChart} = blueoceanCategorySection(passed, MODEL_DEPS);
  const tokenLine = blueoceanTokenLine(j, MODEL_DEPS);
  const tables = blueoceanTables(j, {hasPicks, pickRows, picks, hasCandidates, others, otherRows, catRows, passed});

  plain.push(...closurePlainLines(j));
  return {
    kind: 'blueocean',
    title: '蓝海选品报告',
    subtitle: `方向词 ${hasDirs ? dirs.length : '缺'} 个 → 过闸类目 ${hasPassed ? passed.length : '缺'} 个 → 合格候选 ${hasPicks ? picks.length : '缺'} 个`,
    generatedAt: textOf(j.generatedAt, '未记录'),
    sourceLabel: j.resumedFrom
      ? '数据来自 Sorftime 接口（接续上一轮已落盘数据 + 本轮补查）；本页由程序根据 blueocean.json 自动生成'
      : '数据来自 Sorftime 接口（本轮真实取数）；本页由程序根据 blueocean.json 自动生成',
    plain,
    kpis,
    funnel: funnelItems.length
      ? {title: '这一轮的漏斗：每一步还剩多少（件）', items: funnelItems, valueLabel: '件'}
      : null,
    charts: categoryChart ? [categoryChart] : [],
    tables,
    costRows: [
      ['接口调用', calls === null ? '缺' : `${fmtInt(calls)} 次`],
      ['积分（程序记账估算）', credits === null ? '缺' : fmtInt(credits)],
      ['AI token', tokenLineFrom(tokenLine) ?? '缺'],
    ],
    footnotes: [
      '这份报告只是把这一轮的数据整理清楚，帮你做判断参考：不保证选出来的品能赚钱，也不保证下一轮还能选出来。',
      '专利相关结果是检索与初筛线索，不是法律意见；采购、开模前请按需做正式 FTO / 咨询律师。',
    ],
  };
}

/** 通用选品一轮结果 → 报告模型（纯函数） */
export function buildSelectModel(json) {
  const j = json ?? {};
  const meta = j.meta ?? {};
  const hasPicklist = Array.isArray(j.picklist);
  const hasCandidates = Array.isArray(j.candidates);
  const hasMarkets = Array.isArray(j.markets);
  const picklist = hasPicklist ? j.picklist : [];
  const candidates = hasCandidates ? j.candidates : [];
  const markets = hasMarkets ? j.markets : [];
  const rowsSrc = picklist.length ? picklist : candidates;
  const rowsKnown = hasPicklist || hasCandidates;
  const order = {可做: 0, 待核: 1, 不做: 2};
  const sorted = rowsSrc.slice().sort((a, b) => {
    const va = order[a?.verdict] ?? 9;
    const vb = order[b?.verdict] ?? 9;
    if (va !== vb) return va - vb;
    return (numOrNull(b?.salesMonthly) ?? -1) - (numOrNull(a?.salesMonthly) ?? -1);
  });
  const {counts, countsFromRows, doable, pending, reject} = selectCounts(j, rowsSrc, rowsKnown, MODEL_DEPS);
  const calls = numOrNull(meta.callsUsed);
  const creditBefore = numOrNull(meta.creditBefore);
  const creditAfter = numOrNull(meta.creditAfter);
  const creditsDelta = creditBefore !== null && creditAfter !== null ? Math.max(0, creditBefore - creditAfter) : null;
  const currency = hasText(meta.currency) ? String(meta.currency) : null;
  const title = hasText(meta.title) ? String(meta.title) : '选品结果';
  const day = hasText(meta.day) ? String(meta.day) : null;
  const creditSkipReason = hasText(meta.creditSkipReason) ? String(meta.creditSkipReason) : null;
  const tokenLine = selectTokenLine(j, MODEL_DEPS);
  const state = {
    hasMarkets,
    markets,
    rowsKnown,
    sorted,
    counts,
    countsFromRows,
    doable,
    pending,
    reject,
    calls,
    creditsDelta,
    creditSkipReason,
  };
  const plain = selectPlainLines(state, MODEL_DEPS);
  const kpis = selectKpis(state, MODEL_DEPS);
  const tables = selectTables(sorted, {rowsKnown, hasMarkets, markets, currency}, MODEL_DEPS);
  const {verdictChart, charts} = selectCharts(sorted, state, MODEL_DEPS);

  return {
    kind: 'select',
    title,
    subtitle: [
      day ? `日期 ${day}` : null,
      hasText(meta.platform) ? `平台 ${meta.platform}` : null,
      hasText(meta.site) ? `站点 ${meta.site}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    generatedAt: textOf(meta.generatedAt ?? meta.day, '未记录'),
    sourceLabel: '数据来自 Sorftime 接口（本轮真实取数）；本页由程序根据 select.json 自动生成',
    plain,
    kpis,
    funnel: verdictChart.length ? {title: '判定分布（个）', items: verdictChart, valueLabel: '个'} : null,
    charts,
    tables,
    costRows: [
      ['接口调用', calls === null ? '缺' : `${fmtInt(calls)} 次`],
      ['积分（余额差）', creditsDelta === null ? '缺（以余额差为准）' : fmtInt(creditsDelta)],
      ['AI token', tokenLine],
    ],
    footnotes: [
      '这份报告只是把这一轮的数据整理清楚，帮你做判断参考：不保证选出来的品能赚钱，也不保证下一轮还能选出来。',
      '专利相关结果是检索与初筛线索，不是法律意见；采购、开模前请按需做正式 FTO / 咨询律师。',
    ],
  };
}

export const PALETTE = ['#1183bc', '#53bbdb', '#8ebb69', '#0a4b7a', '#3b9fc9', '#6ba85a'];
/** 横向条形图（内联 SVG，不依赖任何外部资源） */
export function renderBarChart({title = '', items = [], valueLabel = ''} = {}) {
  const rows = (Array.isArray(items) ? items : []).filter((x) => numOrNull(x?.value) !== null);
  if (!rows.length) return '';
  const max = Math.max(...rows.map((x) => Number(x.value)), 1);
  const W = 820;
  const labelW = 220;
  const valueW = 90;
  const barW = W - labelW - valueW - 16;
  const rowH = 32;
  const top = 8;
  const H = top + rows.length * rowH + 6;
  const parts = [];
  parts.push(
    `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(title || '条形图')}" xmlns="http://www.w3.org/2000/svg">`,
  );
  rows.forEach((item, i) => {
    const y = top + i * rowH;
    const value = Number(item.value);
    const width = Math.max(4, Math.round((value / max) * barW));
    const color = PALETTE[i % PALETTE.length];
    const label = String(item.label ?? '');
    const shown = label.length > 24 ? `${label.slice(0, 23)}…` : label;
    parts.push(
      `<text x="${labelW - 10}" y="${y + 19}" text-anchor="end" class="bar-label">${escapeHtml(shown)}</text>`,
    );
    parts.push(`<rect x="${labelW}" y="${y + 6}" width="${barW}" height="16" rx="8" class="bar-track"></rect>`);
    parts.push(
      `<rect x="${labelW}" y="${y + 6}" width="${width}" height="16" rx="8" fill="${color}" class="bar-fill" style="animation-delay:${i * 45}ms"></rect>`,
    );
    parts.push(
      `<text x="${labelW + width + 8}" y="${y + 19}" class="bar-value">${escapeHtml(fmtInt(value))}${valueLabel ? escapeHtml(valueLabel) : ''}</text>`,
    );
  });
  parts.push('</svg>');
  return `<figure class="chart-box"><figcaption>${escapeHtml(title)}</figcaption>${parts.join('')}</figure>`;
}

function cellPillClass(raw) {
  const s = String(raw ?? '').trim();
  if (/^(?:A\s*级|A级（|通过|可做|已就绪)/.test(s)) return 'pill pill-ok';
  if (/^(?:B\s*级|B级（)/.test(s)) return 'pill pill-info';
  if (/^(?:C\s*级|C级（|待核|待人工|暂停|有缺口)/.test(s)) return 'pill pill-warn';
  if (/^(?:已淘汰|淘汰品|淘汰|不做|被拦)/.test(s)) return 'pill pill-bad';
  return '';
}

/** 单元格渲染：普通字符串做转义与语义状态徽章；{text, href} 且为 http(s) 链接时输出可点击 <a>（防 javascript: 等注入） */
export function renderCellHtml(cell) {
  if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
    const href = String(cell.href ?? '').trim();
    const text = escapeHtml(cell.text ?? cell.href ?? '');
    if (/^https?:\/\//i.test(href))
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    return text;
  }
  const esc = escapeHtml(cell);
  const pill = cellPillClass(cell);
  return pill ? `<span class="${pill}">${esc}</span>` : esc;
}

const REPORT_STYLE = `
  :root, html[data-theme="dark"] {
    color-scheme: dark;
    --bg: #05131e; --bg-glow: #0b3556; --glass: rgba(11,34,52,0.72); --card-2: rgba(160,220,234,0.045);
    --line: rgba(160,220,234,0.16); --ink: #eaf2f8; --muted: #9eb9cb; --dim: #6f90a8;
    --brand: #53bbdb; --brand-deep: #1183bc; --ok: #8ebb69; --ok-bg: rgba(142,187,105,0.18); --ok-tx: #c5e6a7;
    --info-bg: rgba(83,187,219,0.16); --info-tx: #a0dcea;
    --warn-bg: rgba(245,183,73,0.16); --warn-tx: #f6c96c;
    --bad-bg: rgba(244,93,115,0.16); --bad-tx: #f893a2;
    --track: rgba(160,220,234,0.08); --th: rgba(160,220,234,0.06); --shadow: 0 22px 54px rgba(2,10,18,0.48);
  }
  html[data-theme="light"] {
    color-scheme: light;
    --bg: #eef4f9; --bg-glow: #cde6f6; --glass: rgba(255,255,255,0.92); --card-2: rgba(10,75,122,0.035);
    --line: rgba(10,75,122,0.13); --ink: #1e293b; --muted: #4b6174; --dim: #6e8395;
    --brand: #1183bc; --brand-deep: #0a4b7a; --ok: #659142; --ok-bg: rgba(142,187,105,0.2); --ok-tx: #3c6020;
    --info-bg: rgba(17,131,188,0.13); --info-tx: #0a4b7a;
    --warn-bg: rgba(217,119,6,0.13); --warn-tx: #92400e;
    --bad-bg: rgba(225,29,72,0.11); --bad-tx: #9f1239;
    --track: rgba(10,75,122,0.08); --th: rgba(10,75,122,0.05); --shadow: 0 14px 36px rgba(10,75,122,0.08);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; color: var(--ink);
    background: radial-gradient(circle at 72% 4%, var(--bg-glow) 0%, var(--bg) 56%);
    font-family: ui-rounded, -apple-system, "SF Pro Rounded", "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    line-height: 1.62; -webkit-font-smoothing: antialiased;
  }
  .page { max-width: 1120px; margin: 0 auto; padding: 24px 20px 64px; }
  .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
  .brand-row { display: inline-flex; align-items: center; gap: 9px; font-weight: 600; font-size: 14px; color: var(--ink); }
  .brand-row svg { width: 22px; height: 22px; color: var(--brand); }
  .tb-actions { display: inline-flex; gap: 8px; }
  .tb-btn {
    border: 1px solid var(--line); background: var(--glass); color: var(--ink); border-radius: 999px;
    padding: 6px 14px; font: inherit; font-size: 12.5px; cursor: pointer; transition: border-color .18s, transform .15s;
  }
  .tb-btn:hover { border-color: var(--brand); transform: translateY(-1px); }
  .hero {
    position: relative; overflow: hidden; border-radius: 26px; padding: 30px 32px; margin-bottom: 20px;
    background: linear-gradient(128deg, #0a4b7a 0%, #1183bc 52%, #1d708e 100%);
    color: #fff; box-shadow: var(--shadow); border: 1px solid rgba(160,220,234,0.28);
    animation: riseIn .45s cubic-bezier(.2,.9,.25,1) both;
  }
  .hero::after {
    content: ""; position: absolute; right: -80px; top: -80px; width: 280px; height: 280px; border-radius: 50%;
    background: radial-gradient(circle, rgba(142,187,105,0.42) 0%, transparent 68%); pointer-events: none;
  }
  .eyebrow { font-size: 12px; letter-spacing: .04em; opacity: .88; margin-bottom: 8px; }
  .hero h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.24; font-weight: 650; }
  .subtitle { margin: 0 0 8px; font-size: 15.5px; opacity: .96; }
  .meta { margin: 0; font-size: 12px; opacity: .8; }
  section { margin-bottom: 18px; animation: riseIn .45s cubic-bezier(.2,.9,.25,1) both; animation-delay: calc(var(--s, 0) * 50ms); }
  h2 { font-size: 17px; margin: 0 0 12px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
  h2::before { content: ""; width: 4px; height: 15px; border-radius: 99px; background: linear-gradient(180deg, #53bbdb, #8ebb69); }
  .card { background: var(--glass); border: 1px solid var(--line); border-radius: 22px; padding: 22px 24px; backdrop-filter: blur(18px); box-shadow: var(--shadow); }
  .lead { border-left: 4px solid var(--brand); }
  .plain-list { margin: 0; padding-left: 18px; }
  .plain-list li { margin: 6px 0; font-size: 14px; color: var(--ink); }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(152px, 1fr)); gap: 12px; }
  .kpi { background: var(--glass); border: 1px solid var(--line); border-radius: 20px; padding: 16px 18px; backdrop-filter: blur(16px); box-shadow: var(--shadow); }
  .kpi-label { color: var(--muted); font-size: 12px; }
  .kpi-value { font-size: 27px; font-weight: 650; margin: 5px 0 2px; font-variant-numeric: tabular-nums; color: var(--ink); }
  .kpi-hint { color: var(--dim); font-size: 11px; }
  .chart-box { margin: 0; }
  .chart-box figcaption { font-size: 13px; color: var(--muted); margin-bottom: 10px; }
  svg.chart { width: 100%; height: auto; display: block; }
  svg.chart text { font-family: inherit; }
  .bar-track { fill: var(--track); }
  .bar-fill { transform-box: fill-box; transform-origin: left center; animation: barGrow .65s cubic-bezier(.2,.9,.25,1) both; }
  .bar-label { font-size: 12px; fill: var(--muted); }
  .bar-value { font-size: 12px; fill: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
  .table-wrap { overflow-x: auto; border-radius: 14px; border: 1px solid var(--line); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { background: var(--th); font-weight: 600; white-space: nowrap; color: var(--muted); font-size: 12px; }
  tbody tr:last-child td { border-bottom: none; }
  tbody tr:hover { background: var(--card-2); }
  td a { color: var(--brand); text-decoration: none; }
  td a:hover { text-decoration: underline; }
  .pill { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
  .pill-ok { background: var(--ok-bg); color: var(--ok-tx); }
  .pill-info { background: var(--info-bg); color: var(--info-tx); }
  .pill-warn { background: var(--warn-bg); color: var(--warn-tx); }
  .pill-bad { background: var(--bad-bg); color: var(--bad-tx); }
  .cost-table { max-width: 620px; }
  .empty { color: var(--muted); margin: 0; }
  .table-note { color: var(--dim); font-size: 12px; margin: 10px 0 0; }
  .foot { color: var(--dim); font-size: 12px; padding: 8px 6px 0; }
  .foot p { margin: 4px 0; }
  @keyframes riseIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes barGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  @media (prefers-reduced-motion: reduce) { .hero, section, .bar-fill { animation: none; } }
  @media print { .toolbar { display: none; } body { background: #fff; color: #111; } .card, .kpi { box-shadow: none; border-color: #ddd; background: #fff; } .hero { background: #0a4b7a; } }
  @media (max-width: 640px) { .hero { padding: 22px 20px; } .hero h1 { font-size: 22px; } .card { padding: 16px; } }
`;

/** 报告模型 → Sorftime V1.0 极光风格单文件离线 HTML（纯函数，零外部依赖） */
export function renderHtml(model) {
  const m = model ?? {};
  const esc = escapeHtml;
  const sections = [];
  let sIdx = 1;
  sections.push(`<nav class="toolbar" aria-label="报告操作">
  <span class="brand-row">
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.5C13 8 16 11 21.5 12C16 13 13 16 12 21.5C11 16 8 13 2.5 12C8 11 11 8 12 2.5Z" fill="currentColor"/></svg>
    <span>Sorftime · 跨境智能选品报告</span>
  </span>
  <span class="tb-actions">
    <button type="button" class="tb-btn" id="sf-theme-btn">切换亮/暗色</button>
    <button type="button" class="tb-btn" id="sf-print-btn">打印 / 存 PDF</button>
  </span>
</nav>`);

  sections.push(`<header class="hero">
  <div class="eyebrow">Sorftime 全自动化工作流 · 离线自包含报告</div>
  <h1>${esc(m.title ?? '报告')}</h1>
  ${hasText(m.subtitle) ? `<p class="subtitle">${esc(m.subtitle)}</p>` : ''}
  <p class="meta">生成 / 跑批时间：${esc(m.generatedAt ?? '未记录')} ｜ ${esc(m.sourceLabel ?? '')}</p>
</header>`);

  if (Array.isArray(m.plain) && m.plain.length) {
    sections.push(`<section class="card lead" style="--s:${sIdx++}">
  <h2>先说人话</h2>
  <ul class="plain-list">
    ${m.plain.map((line) => `<li>${esc(line)}</li>`).join('\n    ')}
  </ul>
</section>`);
  }

  if (Array.isArray(m.kpis) && m.kpis.length) {
    sections.push(`<section style="--s:${sIdx++}">
  <h2>这一轮的数</h2>
  <div class="kpis">
    ${m.kpis
      .map(
        (k) =>
          `<div class="kpi"><div class="kpi-label">${esc(k.label)}</div><div class="kpi-value">${esc(k.value)}</div><div class="kpi-hint">${esc(k.hint ?? '')}</div></div>`,
      )
      .join('\n    ')}
  </div>
</section>`);
  }

  if (m.funnel) {
    sections.push(`<section class="card" style="--s:${sIdx++}">
  <h2>漏斗：从上到下看每一步</h2>
  ${renderBarChart(m.funnel)}
</section>`);
  }

  for (const chart of Array.isArray(m.charts) ? m.charts : []) {
    sections.push(`<section class="card" style="--s:${sIdx++}">
  <h2>${esc(chart.title)}</h2>
  ${renderBarChart(chart)}
</section>`);
  }

  for (const table of Array.isArray(m.tables) ? m.tables : []) {
    const rows = Array.isArray(table.rows) ? table.rows : [];
    const body = rows.length
      ? `<div class="table-wrap"><table>
    <thead><tr>${(table.headers ?? []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>
      ${rows.map((r) => `<tr>${r.map((cell) => `<td>${renderCellHtml(cell)}</td>`).join('')}</tr>`).join('\n      ')}
    </tbody>
  </table></div>`
      : `<p class="empty">${esc(table.emptyText ?? '没有数据。')}</p>`;
    sections.push(`<section class="card" style="--s:${sIdx++}">
  <h2>${esc(table.title)}</h2>
  ${body}
  ${hasText(table.note) ? `<p class="table-note">${esc(table.note)}</p>` : ''}
</section>`);
  }

  if (Array.isArray(m.costRows) && m.costRows.length) {
    sections.push(`<section class="card" style="--s:${sIdx}">
  <h2>花了多少</h2>
  <div class="table-wrap"><table class="cost-table">
    <thead><tr><th>项目</th><th>数值</th></tr></thead>
    <tbody>
      ${m.costRows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('\n      ')}
    </tbody>
  </table></div>
</section>`);
  }

  sections.push(`<footer class="foot">
  ${(Array.isArray(m.footnotes) ? m.footnotes : []).map((line) => `<p>${esc(line)}</p>`).join('\n  ')}
</footer>`);

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.title ?? '报告')}</title>
<style>${REPORT_STYLE}</style>
</head>
<body>
<main class="page">
${sections.join('\n')}
</main>
<script>
(function(){
  var tb=document.getElementById('sf-theme-btn');
  if(tb)tb.addEventListener('click',function(){
    var h=document.documentElement;
    h.setAttribute('data-theme',h.getAttribute('data-theme')==='dark'?'light':'dark');
  });
  var pb=document.getElementById('sf-print-btn');
  if(pb)pb.addEventListener('click',function(){window.print();});
})();
</script>
</body>
</html>
`;
}

/** 读一轮结果 JSON，写 report.html（或 --out 指定的路径） */
export function writeHtmlReport(target, {out = null} = {}) {
  const resolved = resolvePath(String(target ?? ''));
  if (!existsSync(resolved)) throw new Error(`找不到这个路径：${resolved}`);
  let file;
  let dir;
  const st = statSync(resolved);
  if (st.isFile()) {
    file = resolved;
    dir = dirname(resolved);
  } else {
    dir = resolved;
    const b = join(resolved, 'blueocean.json');
    const s = join(resolved, 'select.json');
    if (existsSync(b)) file = b;
    else if (existsSync(s)) file = s;
    else throw new Error(`这个目录里没有 blueocean.json 或 select.json，生成不了网页版报告：${resolved}`);
  }
  let json;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`这个结果文件读不了（不是合法 JSON）：${file}（${String(e?.message ?? e).slice(0, 100)}）`, {
      cause: e,
    });
  }
  const base = file.replace(/\\/g, '/').split('/').pop();
  let model;
  if (base === 'blueocean.json') model = buildBlueoceanModel(json);
  else if (base === 'select.json') model = buildSelectModel(json);
  else if (json && Array.isArray(json.passedMarkets) && Array.isArray(json.picks) && !json.picklist)
    model = buildBlueoceanModel(json);
  else if (json && (Array.isArray(json.picklist) || json.summary || Array.isArray(json.markets)))
    model = buildSelectModel(json);
  else throw new Error(`这个文件看起来不是蓝海或选品结果（需要 blueocean.json 或 select.json）：${file}`);
  const html = renderHtml(model);
  const outPath = out ? resolvePath(String(out)) : join(dir, 'report.html');
  writeFileSync(outPath, html, 'utf8');
  return {path: outPath, kind: model.kind, title: model.title};
}
export const HTML_REPORT_USAGE = `把一轮选品结果做成单文件网页报告（不联网、不取数、0 积分）

用法（仓库根目录）：
  node selection-engine/programs/html-report.mjs <运行目录>              默认写到 <运行目录>/report.html
  node selection-engine/programs/html-report.mjs <运行目录> --out=<文件>  指定输出路径
  node selection-engine/programs/html-report.mjs <blueocean.json 或 select.json 的路径>
  node selection-engine/programs/html-report.mjs --help

说明：蓝海（blueocean）和通用选品（select）跑完会自动写 report.html；这个命令用来对已有结果补生成。`;
export function parseReportArgs(argv = []) {
  const out = {dir: null, outFile: null, help: false, unknown: []};
  for (const raw of argv) {
    const a = String(raw);
    if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--out=')) out.outFile = a.slice('--out='.length);
    else if (a.startsWith('--')) out.unknown.push(a);
    else if (!out.dir) out.dir = a;
    else out.unknown.push(a);
  }
  return out;
}
export async function main(argv = process.argv.slice(2)) {
  const args = parseReportArgs(argv);
  if (args.help) {
    console.log(HTML_REPORT_USAGE);
    return null;
  }
  if (args.unknown.length) {
    throw new Error(`html-report 不认识这些参数：${args.unknown.join(' ')}（--help 看用法）。什么都没做。`);
  }
  if (!args.dir)
    throw new Error(
      '要给一个运行目录或结果 JSON 的路径：node selection-engine/programs/html-report.mjs <运行目录>（--help 看用法）',
    );
  const r = writeHtmlReport(args.dir, {out: args.outFile});
  console.log(`已生成网页版报告：${r.path}`);
  console.log('用浏览器双击打开就能看；这份报告只是数据整理和参考，不保证盈利。');
  return r;
}
export const LABEL = 'html-report';

const isMain = isMainModule(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error(err?.message ?? err);
    process.exit(1);
  });
}
