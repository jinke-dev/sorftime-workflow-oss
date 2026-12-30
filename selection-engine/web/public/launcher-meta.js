// launcher-meta.js — 统一「AI 选品工作流」元数据、极简 1-2-3 表单、暖石摘要轨与最近执行表

export const DEPTH_DIVE_EXTRAS = [
  ['imageSimilar', 'image-similar', '以图找同款', '主图搜同款，比按词更准'],
  ['buyerQuestions', 'buyer-questions', '买家高频提问', '拉取购买前常见疑问'],
  ['salesHistory', 'sales-history', '官方逐日销量', '与估算月销分口径对照'],
  ['brandProfile', 'brand-profile', '品牌画像', '看品牌在售规模与铺货类目'],
];

export const SITE_LABELS = Object.fromEntries(
  'US:美国,GB:英国,DE:德国,JP:日本,CA:加拿大,FR:法国,IT:意大利,ES:西班牙,MX:墨西哥,AU:澳洲,IN:印度,BR:巴西,AE:阿联酋,SA:沙特,SG:新加坡,MY:马来,TH:泰国,VN:越南,PH:菲律宾,ID:印尼,TW:台湾,EU:欧洲'
    .split(',')
    .map((p) => p.split(':')),
);

const AMZ_SITES = 'JP,CA,FR,IT,ES,MX,AU,IN,BR,AE,SA'.split(',');
const TK_SITES = 'US,GB,JP,ID,TH,VN,MY,PH'.split(',');
const SH_SITES = 'SG,MY,TH,VN,PH,ID,TW,BR'.split(',');

export const CROSS_PLAT_META = {
  amazon: {
    label: 'Amazon 其余站',
    shortLabel: 'Amazon',
    defaultSite: 'JP',
    sites: AMZ_SITES,
    diveSites: ['US', 'GB', 'DE', ...AMZ_SITES],
    samples: [
      ['', '自动抽词'],
      ['kitchen organizer', '厨房收纳'],
      ['pet supplies', '宠物用品'],
    ],
    capabilityNote: '非美/英/德自动走畅销榜，非美元站自动取消美元硬线防误杀，并串联免费关键词专利初筛。',
    strategies: [
      ['selection-blue-ocean', '小而美蓝海', '集中度与余量过闸 → 1688 核价'],
      ['selection-low-barrier', '轻小件低门槛', '避开重货抛货 → 1688 算账'],
      ['selection-fast-turnover', '快周转新品', '3–12 月起量品 → 趋势复核'],
      ['selection-brand', '品牌精品深耕', '高客单精品评审 → 毛利双核'],
    ],
  },
  tiktok: {
    label: 'TikTok',
    shortLabel: 'TikTok Shop',
    defaultSite: 'US',
    sites: TK_SITES,
    diveSites: TK_SITES,
    samples: [
      ['', '自动扫榜'],
      ['hair clip', '发夹配饰'],
      ['car cleaner', '车载清洁'],
    ],
    capabilityNote: 'TikTok 缺平台重量与广告 CPC，可在「更多设置」补填假设值；自动采带货达人或视频证据。',
    strategies: [
      ['tiktok-blue-ocean-creator', '蓝海 + 达人闭环', '畅销榜发现 → 达人证据 → 1688 核价'],
      ['selection-tiktok-trend', '趋势新品闭环', '1–9 月起量新品 → 核价与风控'],
      ['tiktok-video-selection', '视频带货闭环', '热门带货视频证据 + 1688 算账'],
      ['tiktok-similar-product', '同款机会深挖', '必填产品词，盘点同款竞争水位', true],
    ],
  },
  temu: {
    label: 'Temu',
    shortLabel: 'Temu',
    defaultSite: 'US',
    sites: ['US', 'EU'],
    diveSites: ['US', 'EU'],
    samples: [
      ['', '自动扫榜'],
      ['storage box', '收纳盒'],
      ['phone stand', '手机支架'],
    ],
    capabilityNote: 'Temu 全/半托管口径不同，缺重量与退货实测时可在「更多设置」补填假设，不虚标缺失字段。',
    strategies: [
      ['temu-blue-ocean', 'Temu 全自动蓝海', '畅销榜发现 → 画像过闸 → 1688 核价'],
      ['temu-trend-selection', '趋势新品闭环', '1–9 月起量新品 → 供货与利润核查'],
      ['temu-filter-scan', '低评高销快扫', '高动销低评切口 → 1688 寻源'],
      ['temu-low-price-check', '低价带体检', '聚焦低价跑量带竞争水位与起量空间'],
    ],
  },
  shopee: {
    label: 'Shopee',
    shortLabel: 'Shopee',
    defaultSite: 'SG',
    sites: SH_SITES,
    diveSites: SH_SITES,
    samples: [
      ['', '自动扫榜'],
      ['organizer', '居家收纳'],
      ['tumbler', '保温水杯'],
    ],
    capabilityNote: '非美元站自动清美元硬线防误杀；平台不回重量与尾程费率，建议在「更多设置」补填假设值。',
    strategies: [
      ['shopee-blue-ocean', 'Shopee 全自动蓝海', '畅销榜发现 → 画像过闸 → 1688 核价'],
      ['shopee-trend-selection', '趋势新品闭环', '1–9 月起量新品 → 1688 核价入库'],
    ],
  },
  walmart: {
    label: 'Walmart',
    shortLabel: 'Walmart',
    defaultSite: 'US',
    sites: ['US'],
    diveSites: ['US'],
    samples: [
      ['', '周榜自动抓词'],
      ['desk lamp', '桌面台灯'],
      ['trash can', '垃圾桶'],
    ],
    capabilityNote: '直连 Walmart 美国站 Top100 与热词周榜，自动剔除品牌词黑名单；缺重量/广告费时可填假设。',
    strategies: [
      ['walmart-blue-ocean', 'Walmart 全自动蓝海', 'Top100 发现 → 画像过闸 → 1688 核价'],
      ['walmart-trend-selection', '趋势选品闭环', '高销低评新品切口 → 1688 核价'],
      ['walmart-hot-keyword-scan', '热词周榜闭环', '周榜抓词 → 黑名单排雷 → 闭环选品'],
    ],
  },
};

export const CP_SCALES = [
  {key: 'light', label: '轻扫 3 类', markets: 3, max: 60},
  {key: 'std', label: '标准 5 类', markets: 5, max: 120},
  {key: 'deep', label: '深扫 8 类', markets: 8, max: 220},
];

export const WF_MODES = ['铺货', '精铺', '精品', '品牌化'];

const WF_CHEV =
  '<svg class="ramp-select-chev" viewBox="0 0 12 12" width="11" height="11" fill="none" aria-hidden="true"><path d="M2.5 4.25 6 7.75l3.5-3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** 右侧 Ramp 暖石吸顶摘要与启动轨（4 步大白话时间轴 + 积分预估 + 全屏唯一主蓝 CTA） */
export function renderSummaryRail({
  steps = [],
  profileInfo,
  estimateHtml = '',
  ctaId,
  ctaLabel = '预览积分并启动',
  esc,
}) {
  const p = profileInfo?.profile;
  const tier = profileInfo?.tier?.label || '新手';
  const usd = Number(p?.capitalCapUsd) || 500;
  const caps = p?.factory ? '有工厂' : p?.ownBrand ? '自有品牌' : p?.brandAuthorized ? '品牌授权' : '轻资产';
  return `
    <aside class="wf-summary-card" aria-label="本次执行摘要与启动">
      <div class="wfs-profile">
        <div class="wfs-prof-copy">
          <span class="wfs-k">当前卖家画像</span>
          <strong class="wfs-v">${esc(tier)} · ≤$${usd.toLocaleString('en-US')} · ${esc(p?.mode || '铺货')} · ${esc(caps)}</strong>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-bp-edit-profile">改画像</button>
      </div>
      <div class="wfs-sec-label">启动后自动执行的 4 个步骤</div>
      <ol class="wfs-timeline">
        ${steps.map((s, i) => `<li class="wfs-step ${s.cls || ''}" data-step-idx="${i}"><span class="wfs-num">${i + 1}</span><div class="wfs-step-copy"><strong>${esc(s.label)}</strong><span data-step-desc="${i}">${esc(s.desc || '')}</span></div></li>`).join('')}
      </ol>
      <div class="wfs-est-slot">${estimateHtml}</div>
      <button class="btn-aurora wf-launch-cta" type="button" id="${esc(ctaId)}"><span>${esc(ctaLabel)}</span><span class="cta-chev" aria-hidden="true">→</span></button>
    </aside>`;
}

/** 底部最近执行记录表（默认仅展示有合格品的批次，可按需展开 0 款记录；零蓝色按钮） */
export function renderRecentRunsSection(reports = [], showZero = false, esc) {
  const allRuns = (Array.isArray(reports) ? reports : []).filter((r) => r.kind === 'blueocean' || r.kind === 'select');
  const withPicks = allRuns.filter((r) => (r.picksCount ?? 0) > 0);
  const zeroCount = allRuns.length - withPicks.length;
  const visible = (showZero ? allRuns : withPicks).slice(0, 8);
  const rows = visible.length
    ? visible
        .map((r) => {
          const canOpen = Boolean(r.seedId || r.jsonRel || r.htmlRel);
          const count = r.picksCount ?? 0;
          const kindText = r.kind === 'blueocean' ? '亚马逊蓝海' : '全平台选品';
          const [sCls, sTxt] = r.resumable
            ? ['badge-warn', '可续跑']
            : count > 0
              ? ['badge-ok', '已出货']
              : ['badge-info', '未出货'];
          return `<tr class="rh-row" data-run-open="${esc(r.jsonRel || r.htmlRel || '')}" data-run-seed="${esc(r.seedId || '')}"><td class="rh-cell-prod"><div class="rh-prod-text"><div class="rh-prod-title">${esc(r.displayTitle || r.title || '选品批次')}</div><div class="rh-prod-meta mono">${esc(r.day || '')}${r.origin === 'seed' ? ' · 实测示例' : ''}</div></div></td><td class="rh-num">${esc(kindText)} · ${esc(r.site || 'US')}</td><td class="is-right rh-num mono">${count}</td><td class="is-right rh-num mono">${r.credits != null ? r.credits.toLocaleString('en-US') : '<span class="rh-muted">—</span>'}</td><td><span class="badge ${sCls}">${sTxt}</span></td><td class="rh-cell-patent"><div class="wf-run-actions">${r.resumable ? `<button class="btn btn-sm btn-ghost" type="button" data-run-resume="${esc(r.dirRel)}">续跑</button>` : ''}${canOpen ? `<button class="btn btn-sm btn-ink" type="button" data-run-btn="${esc(r.jsonRel || r.htmlRel || '')}" data-run-seed="${esc(r.seedId || '')}">打开报告</button>` : ''}</div></td></tr>`;
        })
        .join('')
    : '<tr><td colspan="6" class="rh-empty">暂无已出货的选品记录</td></tr>';
  return `
    <section class="rh-table-section wf-recent-section" aria-label="最近执行记录">
      <div class="rh-table-head">
        <div class="rh-tabs"><span class="rh-tab active">最近出货记录<span>${visible.length}</span></span></div>
        <div class="wf-recent-tools">
          ${zeroCount > 0 ? `<label class="wf-zero-toggle"><input type="checkbox" id="wf-toggle-zero-runs" ${showZero ? 'checked' : ''} /><span>显示未出货记录 (${zeroCount})</span></label>` : ''}
          <button class="rh-more-link" type="button" data-goto-batches="1">全部选品报告 →</button>
        </div>
      </div>
      <div class="rh-table-wrap"><table class="rh-table wf-recent-table"><thead><tr><th>执行批次</th><th>通道 / 站点</th><th class="is-right">合格品数</th><th class="is-right">消耗积分</th><th>状态</th><th class="is-right">操作</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>`;
}

export function buildBlueoceanWorkbench({wf, state, resumable, profCny, esc}) {
  const sites = [
    ['US', '美国站', '含美国专利复核'],
    ['GB', '英国站', '无美国专利接口'],
    ['DE', '德国站', '无美国专利接口'],
  ];
  const caps = [
    ['supply-chain', '有供应链'],
    ['design', '能改款'],
    ['content', '能拍图'],
    ['certification', '能办认证'],
  ];
  const resumeOpts = [['', '全新开始一轮'], ...resumable.map((r) => [r.dirRel, `续跑：${r.displayTitle || r.title}`])];
  const curResume = resumeOpts.find((o) => o[0] === wf.bo.resumeRun) || resumeOpts[0];
  const siteName = wf.bo.site === 'US' ? '美国' : wf.bo.site === 'GB' ? '英国' : '德国';

  return `
    <div class="wf-workbench">
      <div class="wf-form-pane">
        <div class="wf-section">
          <div class="wf-sec-head"><div class="wf-sec-title"><span>01</span>选择站点与目标</div><button type="button" class="wf-inline-link" id="btn-bo-to-cross">其他国家或平台 →</button></div>
          <div class="tile-row-3">${sites.map(([c, n, s]) => `<button type="button" class="site-tile ${wf.bo.site === c ? 'active' : ''}" data-bo-site="${c}"><span class="site-code">${n}</span><span class="site-sub">${s}</span></button>`).join('')}</div>
          <div class="wf-input-grid-2">
            <div class="field">
              <label for="bo-want">想选出几个品</label>
              <input class="input mono" id="bo-want" type="number" min="1" max="30" step="1" value="${esc(wf.bo.want)}" />
              <div class="wf-quick-row">${[1, 3, 5, 10].map((n) => `<button type="button" class="wf-quick-link" data-bo-wset="${n}">${n} 个</button>`).join('')}</div>
            </div>
            <div class="field">
              <div class="wf-label-row"><label for="bo-budget">投入预算 (元)</label><span class="wf-sync-note">已按画像填入 · <button type="button" class="wf-inline-edit" data-edit-profile="1">改画像</button></span></div>
              <input class="input mono" id="bo-budget" type="number" min="1000" step="1000" value="${esc(wf.bo.budgetCny)}" />
              <div class="wf-quick-row">
                <button type="button" class="wf-quick-link" data-bo-bset="${profCny}">跟画像 ¥${profCny.toLocaleString('en-US')}</button>
                <button type="button" class="wf-quick-link" data-bo-bset="30000">3 万</button>
                <button type="button" class="wf-quick-link" data-bo-bset="100000">10 万</button>
                <button type="button" class="wf-quick-link" data-bo-bset="300000">30 万</button>
              </div>
            </div>
          </div>
        </div>
        <div class="wf-section">
          <div class="wf-sec-title"><span>02</span>选品方向（可选）</div>
          <input class="input" id="bo-dirs" value="${esc(wf.bo.directions)}" placeholder="留空自动发现低竞争蓝海，也可输入如 pet supplies, kitchen organizer" />
          <div class="sample-chips">${[
            ['', '自动发现'],
            ['pet supplies', '宠物用品'],
            ['kitchen organizer', '厨房收纳'],
          ]
            .map(
              ([val, lbl]) => `<button type="button" class="hero-chip" data-bo-dir="${esc(val)}">${esc(lbl)}</button>`,
            )
            .join('')}</div>
        </div>
        <details class="wf-adv-drawer">
          <summary>更多设置（运营打法 / 7 天复用 / 自定义门槛 / 优势能力 / 积分封顶 / 断点续跑）</summary>
          <div class="adv-stack">
            <div class="field"><label>运营打法（默认同步卖家画像）</label><div class="seg-control">${WF_MODES.map((m) => `<button type="button" class="seg-pill ${wf.bo.mode === m ? 'active' : ''}" data-bo-mode="${m}">${m}</button>`).join('')}</div></div>
            <label class="switch-row"><span>7 天跨轮复用缓存省积分</span><input class="apple-switch" type="checkbox" id="bo-reuse-sw" ${wf.bo.reuse7 ? 'checked' : ''} /></label>
            <div class="wf-input-grid-4">
              <label class="simple-label">最高评论数<input class="input mono" id="bo-rev-max" type="number" min="0" placeholder="画像默认" value="${esc(wf.bo.reviewMax)}" /></label>
              <label class="simple-label">最低月销<input class="input mono" id="bo-sales-min" type="number" min="0" placeholder="画像默认" value="${esc(wf.bo.salesMin)}" /></label>
              <label class="simple-label">最低售价 $<input class="input mono" id="bo-price-min" type="number" min="0" step="1" placeholder="画像默认" value="${esc(wf.bo.priceMin)}" /></label>
              <label class="simple-label">最高售价 $<input class="input mono" id="bo-price-max" type="number" min="0" step="1" placeholder="画像默认" value="${esc(wf.bo.priceMax)}" /></label>
            </div>
            <div class="tile-row-2">${caps.map(([k, lbl]) => `<button type="button" class="cap-tile ${wf.bo.caps[k] ? 'active' : ''}" data-bo-cap="${k}"><span>${lbl}</span></button>`).join('')}</div>
            <input class="input" id="bo-profile-text" value="${esc(wf.bo.profileText)}" placeholder="补充偏好，如：无工厂不做带电大件" />
            <label class="switch-row"><span>手动设定积分封顶</span><input class="apple-switch" type="checkbox" id="bo-custom-sw" ${wf.bo.customCapOn ? 'checked' : ''} /></label>
            ${wf.bo.customCapOn ? `<div class="dial-group"><div class="dial-head"><span>封顶值</span><strong class="dial-val mono" id="val-cap">${wf.bo.customCap.toLocaleString('en-US')}</strong></div><input class="aurora-slider" id="sl-cap" type="range" min="500" max="20000" step="100" value="${wf.bo.customCap}" /></div>` : ''}
            <div class="ramp-select"><span class="ramp-select-val" id="bo-resume-val">${esc(curResume[1])}</span>${WF_CHEV}<select class="rh-sel-native" id="bo-resume" aria-label="断点续跑">${resumeOpts.map(([v, t]) => `<option value="${esc(v)}" ${wf.bo.resumeRun === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
          </div>
        </details>
      </div>
      ${renderSummaryRail({
        profileInfo: state.profileInfo,
        ctaId: 'btn-bo-launch',
        steps: [
          {
            label: `扫${siteName}站蓝海榜定位机会`,
            desc: `${wf.bo.directions ? `围绕「${wf.bo.directions}」` : '自动发现方向'}，目标筛出 ${wf.bo.want} 款`,
          },
          {
            label: '过滤红海与高退货类目',
            desc: wf.bo.reuse7 ? '核验走势与进入余量 · 7 天复用省积分' : '全量实时重验走势与进入余量',
            cls: wf.bo.reuse7 ? '' : 'is-warn',
          },
          {
            label: '1688 同款核价与净利精算',
            desc: `按预算 ¥${Number(wf.bo.budgetCny || 0).toLocaleString('en-US')} · ${wf.bo.mode}打法算清头程关税与广告账`,
          },
          {
            label: wf.bo.site === 'US' ? '专利检索与外观视觉排雷' : '合规口径标注与报告入库',
            desc:
              wf.bo.site === 'US'
                ? '筛查关键词与外观在权命中，自动生成商业报告'
                : '英德站如实标「未调用美国专利接口 · 待核」，生成报告',
            cls: wf.bo.site === 'US' ? '' : 'is-warn',
          },
        ],
        estimateHtml: '<div class="coupled-box" id="bo-coupled-box"></div>',
        esc,
      })}
    </div>`;
}

export function buildCrossplatformWorkbench({wf, state, profUsd, esc}) {
  const meta = CROSS_PLAT_META[wf.cp.plat] || CROSS_PLAT_META.shopee;
  if (!meta.sites.includes(wf.cp.site)) wf.cp.site = meta.defaultSite;
  if (!meta.strategies.some((s) => s[0] === wf.cp.preset)) wf.cp.preset = meta.strategies[0][0];
  const activeStrat = meta.strategies.find((s) => s[0] === wf.cp.preset) || meta.strategies[0];
  const siteZh = SITE_LABELS[wf.cp.site] || wf.cp.site;

  return `
    <div class="wf-workbench">
      <div class="wf-form-pane">
        <div class="wf-section">
          <div class="wf-sec-title"><span>01</span>选择平台与国家</div>
          <div class="plat-pill-grid">${['amazon', 'tiktok', 'temu', 'shopee', 'walmart'].map((k) => `<button type="button" class="plat-pill ${wf.cp.plat === k ? 'active' : ''}" data-cp-p="${k}">${esc(CROSS_PLAT_META[k].label)}</button>`).join('')}</div>
          <div class="site-chip-grid" role="group" aria-label="选择目标国家">${meta.sites.map((code) => `<button type="button" class="site-chip ${wf.cp.site === code ? 'active' : ''}" data-cp-site="${code}"><span>${esc(SITE_LABELS[code] || code)}</span><span class="sc-code">${code}</span></button>`).join('')}</div>
        </div>
        <div class="wf-section">
          <div class="wf-sec-title"><span>02</span>目标数量与资金上限</div>
          <div class="wf-input-grid-2">
            <div class="field"><label for="cp-want">想选出几个品</label><input class="input mono" id="cp-want" type="number" min="1" max="20" step="1" value="${esc(wf.cp.want)}" /></div>
            <div class="field">
              <div class="wf-label-row"><label for="cp-cap">单品资金上限 ($)</label><span class="wf-sync-note">已按画像填入 · <button type="button" class="wf-inline-edit" data-edit-profile="1">改画像</button></span></div>
              <input class="input mono" id="cp-cap" type="number" min="100" step="50" value="${esc(wf.cp.capitalCapUsd)}" />
              <div class="wf-quick-row">
                <button type="button" class="wf-quick-link" data-cp-cset="${profUsd}">跟画像 $${profUsd.toLocaleString('en-US')}</button>
                <button type="button" class="wf-quick-link" data-cp-cset="2000">$2,000</button>
                <button type="button" class="wf-quick-link" data-cp-cset="5000">$5,000</button>
              </div>
            </div>
          </div>
          <input class="input" id="cp-term" value="${esc(wf.cp.term)}" placeholder="${activeStrat[3] ? '当前细分路线必填核心产品词' : '方向词（可选，留空自动按畅销榜/热词发现）'}" />
          <div class="sample-chips">${meta.samples.map(([val, lbl]) => `<button type="button" class="hero-chip" data-cp-sample="${esc(val)}">${esc(lbl)}</button>`).join('')}</div>
        </div>
        <details class="wf-adv-drawer">
          <summary>更多设置（细分路线 / 1688 深挖开关 / 扫描规模 / 门槛与平台假设）</summary>
          <div class="adv-stack">
            <div class="scenario-grid">${meta.strategies.map(([k, t, sub]) => `<button type="button" class="scenario-card ${wf.cp.preset === k ? 'active' : ''}" data-cp-preset="${k}"><span class="sc-title">${esc(t)}</span><span class="sc-sub">${esc(sub)}</span></button>`).join('')}</div>
            <label class="switch-row"><span>自动串联 1688 核价与风控深挖</span><input class="apple-switch" type="checkbox" id="cp-deep-sw" ${wf.cp.deepOn ? 'checked' : ''} /></label>
            <div class="wf-quick-row"><span style="font-size:11px;color:var(--text-dim)">扫描规模：</span>${CP_SCALES.map((s) => `<button type="button" class="wf-quick-link" data-cp-scale="${s.key}">${esc(s.label)} / ${s.max} 次</button>`).join('')}</div>
            <div class="wf-input-grid-4">
              <label class="simple-label">扫描类目数<input class="input mono" id="cp-markets" type="number" min="1" max="30" value="${esc(wf.cp.markets)}" /></label>
              <label class="simple-label">调用上限<input class="input mono" id="cp-max" type="number" min="20" max="500" value="${esc(wf.cp.maxCalls)}" /></label>
              <label class="simple-label">最高评论数<input class="input mono" id="cp-rev-max" type="number" min="0" placeholder="按默认" value="${esc(wf.cp.reviewMax)}" /></label>
              <label class="simple-label">最低月销<input class="input mono" id="cp-sales-min" type="number" min="0" placeholder="按默认" value="${esc(wf.cp.salesFloor)}" /></label>
            </div>
            ${wf.cp.plat !== 'amazon' ? `<div class="wf-input-grid-2"><label class="simple-label">预估单件重量 kg（缺重时用）<input class="input mono" id="cp-weight" type="number" min="0.05" step="0.05" placeholder="留空不假设" value="${esc(wf.cp.assumeWeightKg)}" /></label><label class="simple-label">预估广告占比 %（无 CPC 时用）<input class="input mono" id="cp-adshare" type="number" min="0" max="80" step="1" placeholder="留空不假设" value="${esc(wf.cp.assumeAdShare)}" /></label></div>` : ''}
          </div>
        </details>
      </div>
      ${renderSummaryRail({
        profileInfo: state.profileInfo,
        ctaId: 'btn-cp-launch',
        steps: [
          {
            label: `扫描 ${meta.shortLabel} ${siteZh}热销榜`,
            desc: `路线：${activeStrat[1]} · 覆盖 ${wf.cp.markets} 个类目`,
          },
          {label: '常识与卖家画像硬闸过滤', desc: `按单品上限 ≤$${wf.cp.capitalCapUsd} 筛除不适配品类`},
          {
            label: wf.cp.deepOn ? `1688 核价与深挖 (${wf.cp.want} 款)` : '仅输出初筛榜单',
            desc: wf.cp.deepOn ? '串联货源比价、差评与平台证据' : '可在「更多设置」重新开启 1688 深挖',
            cls: wf.cp.deepOn ? '' : 'is-off',
          },
          {label: '达标商品统一归入选品库', desc: `调用上限 ${wf.cp.maxCalls} 次，保留完整站点口径`},
        ],
        estimateHtml: `<div class="coupled-box"><div class="coupled-main"><strong>${esc(meta.shortLabel)} · ${esc(siteZh)} (${esc(wf.cp.site)})</strong><span class="v-chip v-chip-pass">上限 ${wf.cp.maxCalls} 次</span></div><div class="coupled-sub">${esc(meta.capabilityNote)}</div></div>`,
        esc,
      })}
    </div>`;
}

export function buildDiveWorkbench({wf, state, profUsd, esc}) {
  const plats = [
    ['amazon', 'Amazon'],
    ['tiktok', 'TikTok'],
    ['temu', 'Temu'],
    ['shopee', 'Shopee'],
    ['walmart', 'Walmart'],
  ];
  const diveMeta = CROSS_PLAT_META[wf.dive.plat] || CROSS_PLAT_META.amazon;
  const diveSites = diveMeta.diveSites || ['US'];
  if (!diveSites.includes(wf.dive.site)) wf.dive.site = wf.dive.plat === 'shopee' ? 'SG' : 'US';
  const quickPicks =
    wf.dive.plat === 'amazon'
      ? (state.products || []).filter((p) => p.platform === 'amazon' || !p.platform).slice(0, 3)
      : [];
  const isSrc = wf.dive.mode === 'source';

  return `
    <div class="wf-workbench">
      <div class="wf-form-pane">
        <div class="wf-section">
          <div class="wf-sec-head">
            <div class="wf-sec-title"><span>01</span>选择方式并粘贴商品</div>
            <div class="rh-seg-toggle">
              <button type="button" class="rh-seg-btn ${!isSrc ? 'active' : ''}" data-dm="asin">单品核价排雷</button>
              <button type="button" class="rh-seg-btn ${isSrc ? 'active' : ''}" data-dm="source">1688 独立寻源</button>
            </div>
          </div>
          ${wf.dive.linkNote ? `<div class="v-chip v-chip-pass">${esc(wf.dive.linkNote)}</div>` : ''}
          ${
            isSrc
              ? `<div class="wf-input-grid-2"><label class="simple-label">1688 关键词搜货<input class="input" id="src-kw" value="${esc(wf.dive.sourceKw)}" placeholder="例如：硅胶猫砂垫" /></label><label class="simple-label">或：以图搜货源（图片直链）<input class="input" id="src-img" value="${esc(wf.dive.sourceImg)}" placeholder="https://..." /></label></div>`
              : `<label class="simple-label">商品链接或编号（粘贴 5 平台链接自动识别站点）<input class="input wf-paste-box" id="dv-id" value="${esc(wf.dive.id)}" placeholder="直接粘贴 Amazon / TikTok / Temu / Shopee / Walmart 链接或 B0..." /></label>
                ${quickPicks.length ? `<div class="sample-chips"><span class="wf-chip-lbl">近期商品：</span>${quickPicks.map((p) => `<button type="button" class="hero-chip mono" data-dv-pick="${esc(p.asin)}" data-dv-psite="${esc(p.site)}">${esc(p.asin)}</button>`).join('')}</div>` : ''}
                <div class="plat-pill-grid">${plats.map(([k, l]) => `<button type="button" class="plat-pill ${wf.dive.plat === k ? 'active' : ''}" data-dv-p="${k}">${l}</button>`).join('')}</div>
                <div class="site-chip-grid">${diveSites.map((code) => `<button type="button" class="site-chip ${wf.dive.site === code ? 'active' : ''}" data-dv-site="${code}"><span>${esc(SITE_LABELS[code] || code)}</span><span class="sc-code">${code}</span></button>`).join('')}</div>`
          }
        </div>
        ${
          !isSrc
            ? `<div class="wf-section">
                <div class="wf-sec-title"><span>02</span>核查项</div>
                <div class="wf-switch-grid-3">
                  <button type="button" class="wf-sw-pill ${wf.dive.supply ? 'active' : ''}" data-dv-sw="supply"><strong>1688 核价</strong><span>采购与净利核算</span></button>
                  <button type="button" class="wf-sw-pill ${wf.dive.patent ? 'active' : ''}" data-dv-sw="patent"><strong>专利初筛</strong><span>外观与发明排雷</span></button>
                  <button type="button" class="wf-sw-pill ${wf.dive.reviews ? 'active' : ''}" data-dv-sw="reviews"><strong>差评痛点</strong><span>提炼买家吐槽点</span></button>
                </div>
              </div>
              <details class="wf-adv-drawer">
                <summary>更多设置（测款预算 / 深度数据项）</summary>
                <div class="adv-stack">
                  <div class="wf-input-grid-2">
                    <label class="simple-label">测款预算 $（可选，默认跟随画像）<input class="input mono" id="dv-budget" type="number" min="50" placeholder="如 ${profUsd}" value="${esc(wf.dive.budgetUsd)}" /></label>
                    ${wf.dive.plat === 'temu' ? `<label class="simple-label">Temu 供货价（人民币元）<input class="input mono" id="dv-temu" value="${esc(wf.dive.temuPrice)}" placeholder="例如：28" /></label>` : '<div></div>'}
                  </div>
                  ${wf.dive.plat === 'amazon' ? `<div class="tile-row-2">${DEPTH_DIVE_EXTRAS.map(([k, , label, desc]) => `<button type="button" class="cap-tile ${wf.dive[k] ? 'active' : ''}" data-dv-sw="${k}" title="${esc(desc)}"><span>${esc(label)}</span></button>`).join('')}</div>` : ''}
                </div>
              </details>`
            : ''
        }
      </div>
      ${renderSummaryRail({
        profileInfo: state.profileInfo,
        ctaId: isSrc ? 'btn-src-launch' : 'btn-dv-launch',
        steps: isSrc
          ? [
              {
                label: '解析 1688 寻源线索',
                desc: wf.dive.sourceImg
                  ? '以图搜同款货源'
                  : wf.dive.sourceKw
                    ? `关键词「${wf.dive.sourceKw}」`
                    : '填写关键词或图片直链',
              },
              {label: '抓取工厂阶梯报价与起订量', desc: '筛除无关类目与异常报价'},
              {label: '评估货源匹配度与分级', desc: '输出 A/B/C/D 报价分级'},
              {label: '归档寻源结果到选品库', desc: '支持直达 1688 链接或继续核价'},
            ]
          : [
              {
                label: `拉取 ${diveMeta.shortLabel} ${wf.dive.site} 商品数据`,
                desc: wf.dive.id ? `目标 ${wf.dive.id} · 售价、销量与类目` : '待粘贴链接或编号',
              },
              {
                label: wf.dive.supply ? '1688 同款核价与净利精算' : '已关闭 1688 核价',
                desc: wf.dive.supply ? '合算采购、头程、关税与广告账' : '点击左侧「核查项」可重新开启',
                cls: wf.dive.supply ? '' : 'is-off',
              },
              {
                label: wf.dive.patent ? '专利与侵权风险初筛' : '已关闭专利初筛',
                desc: wf.dive.patent ? '初筛底稿，不构成法律意见' : '点击左侧「核查项」可重新开启',
                cls: wf.dive.patent ? '' : 'is-off',
              },
              {
                label: wf.dive.reviews ? '挖掘买家差评痛点并归档' : '生成单品核价评估档案',
                desc: '写入选品库，支持随时追问 AI',
              },
            ],
        estimateHtml: `<div class="coupled-box"><div class="coupled-main"><strong>${isSrc ? '1688 独立寻源' : `${esc(diveMeta.shortLabel)} · ${esc(wf.dive.site)}`}</strong><span class="v-chip v-chip-pass">确认后扣积分</span></div><div class="coupled-sub">${esc(diveMeta.capabilityNote)}</div></div>`,
        esc,
      })}
    </div>`;
}
