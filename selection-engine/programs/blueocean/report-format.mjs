// report-format.mjs — 蓝海报告共用的金额/百分比展示小件（从 report.mjs 拆出）

const SITE_SYMBOL = {GB: '£', UK: '£', DE: '€', FR: '€', IT: '€', ES: '€', NL: '€', EU: '€', JP: '¥', US: '$'};
export const symbolOfCurrencyOrSite = (cur = '$') => {
  const s = String(cur ?? '$').trim();
  return SITE_SYMBOL[s.toUpperCase()] ?? (s || '$');
};
export const money = (v, cur = '$') =>
  v === null || v === undefined || !Number.isFinite(Number(v))
    ? '缺'
    : `${symbolOfCurrencyOrSite(cur)}${Math.round(Number(v) * 100) / 100}`;
export const pct = (v) =>
  v === null || v === undefined || !Number.isFinite(Number(v)) ? '缺' : `${Math.round(Number(v) * 100) / 100}%`;
