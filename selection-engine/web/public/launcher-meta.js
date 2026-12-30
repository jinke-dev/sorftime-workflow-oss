// launcher-meta.js — 流水线平台/站点/多智能体路线元数据、垂直点阵拓扑与最近执行记录表

export const BUDGET_TIERS = [
  {cny: 30000, mode: '铺货', title: '小资金试水', sub: '约 3 万'},
  {cny: 100000, mode: '精铺', title: '稳健选品', sub: '约 10 万'},
  {cny: 300000, mode: '精品', title: '大预算深耕', sub: '约 30 万'},
];

export const AGENT_BRIDGE_ITEMS = [
  ['orchestrator', '总控编排 Agent'],
  ['selection', '全平台选品 Agent'],
  ['sourcing', '核价寻源 Agent'],
  ['patent', '专利排雷 Agent'],
  ['insight', '原声诊断 Agent'],
];

export const CLI_DIVE_EXTRAS = [
  ['imageSimilar', 'image-similar', '以图找同款', '主图搜同款，比按词更准'],
  ['buyerQuestions', 'buyer-questions', 'Alexa 买家提问', '采买前高频问题（CLI 独有）'],
  ['salesHistory', 'sales-history', '官方逐日销量', '与估算月销分口径对比（CLI 独有）'],
  ['brandProfile', 'brand-profile', '品牌画像', '看品牌在售规模与铺货类目'],
];

export const SITE_LABELS = {
  US: '美国',
  GB: '英国',
  DE: '德国',
  JP: '日本',
  CA: '加拿大',
  FR: '法国',
  IT: '意大利',
  ES: '西班牙',
  MX: '墨西哥',
  AU: '澳洲',
  IN: '印度',
  BR: '巴西',
  AE: '阿联酋',
  SA: '沙特',
  SG: '新加坡',
  MY: '马来',
  TH: '泰国',
  VN: '越南',
  PH: '菲律宾',
  ID: '印尼',
  TW: '台湾',
  EU: '欧洲',
};

export const CROSS_PLAT_META = {
  amazon: {
    label: 'Amazon 其余站',
    shortLabel: 'Amazon',
    defaultSite: 'JP',
    sites: ['JP', 'CA', 'FR', 'IT', 'ES', 'MX', 'AU', 'IN', 'BR', 'AE', 'SA'],
    diveSites: ['US', 'GB', 'DE', 'JP', 'CA', 'FR', 'IT', 'ES', 'MX', 'AU', 'IN', 'BR', 'AE', 'SA'],
    samples: [
      ['', '自动抽词'],
      ['kitchen organizer', '厨房收纳'],
      ['pet supplies', '宠物用品'],
    ],
    capabilityNote: '非美/英/德自动走畅销榜，非美元站自动清除美元硬线防误杀，并串联免费关键词专利初筛。',
    strategies: [
      ['selection-blue-ocean', '小而美蓝海闭环', '集中度与余量过闸 → 画像四问 → 1688 核价', 'globe'],
      ['selection-low-barrier', '轻小件低门槛闭环', '避开重货抛货 → AI 常识闸 → 1688 算账', 'blueocean'],
      ['selection-fast-turnover', '快周转新品闭环', '3–12 月起量品 → 趋势复核 → 核价入库', 'design'],
      ['selection-brand', '品牌精品深耕', '高客单精品评审 → 资金与毛利双核', 'cert'],
    ],
  },
  tiktok: {
    label: 'TikTok',
    shortLabel: 'TikTok Shop',
    defaultSite: 'US',
    sites: ['US', 'GB', 'JP', 'ID', 'TH', 'VN', 'MY', 'PH'],
    diveSites: ['US', 'GB', 'JP', 'ID', 'TH', 'VN', 'MY', 'PH'],
    samples: [
      ['', '自动扫榜'],
      ['hair clip', '发夹配饰'],
      ['car cleaner', '车载清洁'],
    ],
    capabilityNote: 'TikTok 缺平台重量与 CPC，开启深挖时可在进阶参数补填预估重量与广告占比；自动采带货达人或视频。',
    strategies: [
      ['tiktok-blue-ocean-creator', '蓝海 + 达人闭环', '畅销榜发现 → 画像四问 → 自动采达人证据 → 1688 核价', 'content'],
      ['selection-tiktok-trend', '趋势新品闭环', '1–9 月起量新品 → AI 常识闸 → 核价与风控', 'design'],
      ['tiktok-video-selection', '视频带货闭环', '自动拉取热门带货视频证据并串联 1688 算账', 'globe'],
      ['tiktok-similar-product', '同款机会深挖', '必填产品词，盘点同款密度与头部空间', 'dive', true],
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
    capabilityNote: 'Temu 全/半托管口径不同，平台不回重量与退货实测；可在进阶参数填假设值补算，不虚标缺失字段。',
    strategies: [
      ['temu-blue-ocean', 'Temu 全自动蓝海', '畅销榜发现 → AI 常识闸 → 画像四问 → 1688 核价', 'globe'],
      ['temu-trend-selection', '趋势新品闭环', '1–9 月起量新品 → 画像过闸 → 供货与利润核查', 'design'],
      ['temu-filter-scan', '低评高销快扫', '高动销低评切口 → 过闸后自动串接 1688 寻源', 'dive'],
      ['temu-low-price-check', '低价带体检', '聚焦低价跑量带竞争水位与起量空间', 'supply'],
    ],
  },
  shopee: {
    label: 'Shopee',
    shortLabel: 'Shopee',
    defaultSite: 'SG',
    sites: ['SG', 'MY', 'TH', 'VN', 'PH', 'ID', 'TW', 'BR'],
    diveSites: ['SG', 'MY', 'TH', 'VN', 'PH', 'ID', 'TW', 'BR'],
    samples: [
      ['', '自动扫榜'],
      ['organizer', '居家收纳'],
      ['tumbler', '保温水杯'],
    ],
    capabilityNote: '非美元站自动清美元硬线防误杀；Shopee 不回重量与尾程费率，建议在进阶参数补填预估重量与广告占比。',
    strategies: [
      ['shopee-blue-ocean', 'Shopee 全自动蓝海', '畅销榜发现 → AI 常识闸 → 画像四问 → 1688 核价入库', 'globe'],
      ['shopee-trend-selection', '趋势新品闭环', '1–9 月起量新品 → 过画像硬闸 → 1688 核价与归档', 'design'],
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
    capabilityNote: '直连 Walmart 美国站 Top100 与热词周榜，自动剔除品牌词黑名单；缺平台重量/广告费时可填假设值。',
    strategies: [
      ['walmart-blue-ocean', 'Walmart 全自动蓝海', 'Top100 发现 → AI 常识闸 → 画像四问 → 1688 核价', 'globe'],
      ['walmart-trend-selection', '趋势选品闭环', '高销低评新品切口 → 画像过闸 → 1688 核价', 'design'],
      ['walmart-hot-keyword-scan', '热词周榜闭环', '周榜抓词 → 黑名单排雷 → 细分类目闭环选品', 'dive'],
    ],
  },
};

export const CP_SCALES = [
  {key: 'light', label: '轻扫 3 类', markets: 3, max: 60},
  {key: 'std', label: '标准 5 类', markets: 5, max: 120},
  {key: 'deep', label: '深扫 8 类', markets: 8, max: 220},
];

/** 右侧全高 Ramp #26 点阵画布：实时展示生效卖家画像 + 垂直多智能体编排链路 + 预估护栏 */
export function renderVerticalBlueprint({title = '编排拓扑 · 按序协同', steps = [], profileInfo, footHtml = '', esc}) {
  const p = profileInfo?.profile;
  const tier = profileInfo?.tier?.label || '新手';
  const usd = Number(p?.capitalCapUsd) || 500;
  const capsText = p?.factory ? '有工厂' : p?.ownBrand ? '自有品牌' : p?.brandAuthorized ? '品牌授权' : '无工厂无品牌';
  const modeText = p?.mode || '铺货';
  const reasonsCount = profileInfo?.reasons?.length || 0;

  return `
    <aside class="bp-canvas" aria-label="多智能体自动编排拓扑">
      <div class="bp-profile-strip">
        <div class="bp-ps-meta">
          <span class="bp-ps-k">跟随卖家画像联动</span>
          <strong class="bp-ps-v">${esc(tier)} · ≤$${usd.toLocaleString('en-US')} · ${esc(modeText)} · ${esc(capsText)}</strong>
          ${reasonsCount ? `<span class="bp-ps-sub">已自动挂载 ${reasonsCount} 条画像硬门策略</span>` : ''}
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-bp-edit-profile">改画像</button>
      </div>

      <div class="bp-caption">${esc(title)}</div>
      <div class="bp-vlist">
        ${steps
          .map((s, i) => {
            const code = s.code || `AG${i + 1}`;
            const tone = s.cls === 'is-warn' ? 'is-warn' : s.cls === 'is-off' ? 'is-off' : s.tone || 'slate';
            return `
              <div class="bp-vnode ${s.cls || ''}">
                <span class="bp-role is-${tone}">${esc(code)}</span>
                <div class="bp-vcopy">
                  <strong>${esc(s.label)}</strong>
                  ${s.desc ? `<span>${esc(s.desc)}</span>` : ''}
                </div>
              </div>`;
          })
          .join('')}
      </div>

      ${footHtml ? `<div class="bp-foot">${footHtml}</div>` : ''}
    </aside>`;
}

/** 底部全通栏 Ramp #18 最近执行记录表（彻底填满 1080p 下半屏） */
export function renderRecentRunsSection(reports = [], esc) {
  const runs = (Array.isArray(reports) ? reports : [])
    .filter((r) => r.kind === 'blueocean' || r.kind === 'select')
    .slice(0, 8);
  return `
    <section class="rh-table-section wf-recent-section" aria-label="最近流水线执行记录">
      <div class="rh-table-head">
        <div class="rh-tabs">
          <span class="rh-tab active">最近流水线记录<span>${runs.length}</span></span>
        </div>
        <button class="rh-more-link" type="button" data-goto-batches="1">查看全部历史报告 →</button>
      </div>
      <div class="rh-table-wrap">
        <table class="rh-table wf-recent-table">
          <thead>
            <tr>
              <th>执行批次</th>
              <th>通道 / 站点</th>
              <th class="is-right">合格品数</th>
              <th class="is-right">消耗积分</th>
              <th>状态</th>
              <th class="is-right">操作</th>
            </tr>
          </thead>
          <tbody>
            ${
              runs.length
                ? runs
                    .map((r) => {
                      const canOpen = Boolean(r.seedId || r.jsonRel || r.htmlRel);
                      const count = r.picksCount ?? 0;
                      const kindText = r.kind === 'blueocean' ? '蓝海 6 关' : '跨平台编排';
                      const statusCls = r.resumable ? 'badge-warn' : count > 0 ? 'badge-ok' : 'badge-info';
                      const statusTxt = r.resumable ? '可续跑' : count > 0 ? '已出货' : '0 款过闸';
                      return `
                        <tr class="rh-row" data-run-open="${esc(r.jsonRel || r.htmlRel || '')}" data-run-seed="${esc(r.seedId || '')}">
                          <td class="rh-cell-prod">
                            <div class="rh-prod-text">
                              <div class="rh-prod-title">${esc(r.displayTitle || r.title || '选品批次')}</div>
                              <div class="rh-prod-meta mono">${esc(r.day || '')}${r.origin === 'seed' ? ' · 实测示例' : ''}</div>
                            </div>
                          </td>
                          <td class="rh-num">${esc(kindText)} · ${esc(r.site || 'US')}</td>
                          <td class="is-right rh-num mono">${count}</td>
                          <td class="is-right rh-num mono">${r.credits != null ? r.credits.toLocaleString('en-US') : '<span class="rh-muted">—</span>'}</td>
                          <td><span class="badge ${statusCls}">${statusTxt}</span></td>
                          <td class="rh-cell-patent">
                            <div class="wf-run-actions">
                              ${r.resumable ? `<button class="btn btn-sm btn-ghost" type="button" data-run-resume="${esc(r.dirRel)}">续跑</button>` : ''}
                              ${canOpen ? `<button class="btn btn-sm btn-ghost" type="button" data-run-btn="${esc(r.jsonRel || r.htmlRel || '')}" data-run-seed="${esc(r.seedId || '')}">打开报告</button>` : ''}
                            </div>
                          </td>
                        </tr>`;
                    })
                    .join('')
                : '<tr><td colspan="6" class="rh-empty">暂无历史流水线记录</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </section>`;
}

const WF_ICONS = {
  blueocean:
    '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/>',
  globe:
    '<circle cx="12" cy="12" r="8.2" stroke="currentColor" stroke-width="1.35"/><path d="M3.8 12h16.4M12 3.8c2.4 2.5 3.6 5.2 3.6 8.2s-1.2 5.7-3.6 8.2" stroke="currentColor" stroke-width="1.15" opacity="0.72"/>',
  dive: '<circle cx="11" cy="11" r="5.8" stroke="currentColor" stroke-width="1.35"/><path d="m15.6 15.6 4 4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>',
  supply:
    '<path d="M4 9h16M5 9l1.5 9h11L19 9M8 9V6.5a4 4 0 0 1 8 0V9" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>',
  design:
    '<path d="m12 3.5 2.4 5 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8L12 3.5Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>',
  content:
    '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5" stroke="currentColor" stroke-width="1.35"/><circle cx="9" cy="10.5" r="1.4" fill="currentColor"/>',
  cert: '<path d="M12 3.5 18.2 6v5c0 4.1-2.7 7.4-6.2 9-3.5-1.6-6.2-4.9-6.2-9V6L12 3.5Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/>',
};
const WF_CHEV =
  '<svg class="ramp-select-chev" viewBox="0 0 12 12" width="11" height="11" fill="none" aria-hidden="true"><path d="M2.5 4.25 6 7.75l3.5-3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const wfSvg = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${WF_ICONS[name] || WF_ICONS.globe}</svg>`;

export const WF_MODES = ['铺货', '精铺', '精品', '品牌化'];

export function buildBlueoceanWorkbench({wf, state, resumable, profCny, esc}) {
  const sites = [
    ['US', '美国站', '全能力'],
    ['GB', '英国站', '无美国专利'],
    ['DE', '德国站', '无美国专利'],
  ];
  const capItems = [
    ['supply-chain', '有供应链', 'supply'],
    ['design', '能改款', 'design'],
    ['content', '能拍图', 'content'],
    ['certification', '能办认证', 'cert'],
  ];
  const resumeOpts = [['', '全新开始一轮'], ...resumable.map((r) => [r.dirRel, `续跑：${r.displayTitle || r.title}`])];
  const curResume = resumeOpts.find((o) => o[0] === wf.bo.resumeRun) || resumeOpts[0];
  const siteName = wf.bo.site === 'US' ? '美国' : wf.bo.site === 'GB' ? '英国' : '德国';

  return `
    <div class="wf-workbench">
      <div class="wf-form-pane">
        <div class="wf-section">
          <div class="wf-sec-title"><span>01</span>站点与资金目标（默认跟随卖家画像，可自由改）</div>
          <div class="tile-row-3">
            ${sites.map(([c, n, s]) => `<button type="button" class="site-tile ${wf.bo.site === c ? 'active' : ''}" data-bo-site="${c}"><span class="site-code">${n}</span><span class="site-sub">${s}</span></button>`).join('')}
          </div>
          <button type="button" class="bo-cross-hint" id="btn-bo-to-cross">隐赚榜仅覆盖美/英/德 · 查日本/欧洲或其他平台点此切换 →</button>
          <div class="wf-input-grid-2">
            <div class="field">
              <label for="bo-budget">投入资金（人民币元）</label>
              <input class="input mono" id="bo-budget" type="number" min="1000" step="1000" value="${esc(wf.bo.budgetCny)}" />
              <div class="wf-quick-row">
                <button type="button" class="wf-quick-link" data-bo-bset="${profCny}">跟画像 ¥${profCny.toLocaleString('en-US')}</button>
                <button type="button" class="wf-quick-link" data-bo-bset="30000">3 万</button>
                <button type="button" class="wf-quick-link" data-bo-bset="100000">10 万</button>
                <button type="button" class="wf-quick-link" data-bo-bset="300000">30 万</button>
              </div>
            </div>
            <div class="field">
              <label for="bo-want">目标选出几个品</label>
              <input class="input mono" id="bo-want" type="number" min="1" max="30" step="1" value="${esc(wf.bo.want)}" />
              <div class="wf-quick-row">
                ${[1, 3, 5, 10].map((n) => `<button type="button" class="wf-quick-link" data-bo-wset="${n}">${n} 个</button>`).join('')}
              </div>
            </div>
          </div>
          <div class="field">
            <label>运营打法（默认随画像同步）</label>
            <div class="seg-control">
              ${WF_MODES.map((m) => `<button type="button" class="seg-pill ${wf.bo.mode === m ? 'active' : ''}" data-bo-mode="${m}">${m}</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="wf-section">
          <div class="wf-sec-title"><span>02</span>方向词与复用策略</div>
          <input class="input" id="bo-dirs" value="${esc(wf.bo.directions)}" placeholder="留空自动挑蓝海方向，也可手填如：pet supplies, kitchen organizer" />
          <div class="sample-chips">
            ${[
              ['', '自动盲挑'],
              ['pet supplies', '宠物用品'],
              ['kitchen organizer', '厨房收纳'],
            ]
              .map(
                ([val, lbl]) =>
                  `<button type="button" class="hero-chip" data-bo-dir="${esc(val)}">${esc(lbl)}</button>`,
              )
              .join('')}
          </div>
          <label class="switch-row"><span>7 天跨轮复用缓存省积分</span><input class="apple-switch" type="checkbox" id="bo-reuse-sw" ${wf.bo.reuse7 ? 'checked' : ''} /></label>
        </div>

        <details class="details-cmd">
          <summary>进阶参数（自定义门槛覆盖画像默认 / 优势能力 / 积分封顶 / 断点续跑）</summary>
          <div class="adv-stack">
            <div class="wf-input-grid-4">
              <label class="simple-label">最高评论数<input class="input mono" id="bo-rev-max" type="number" min="0" placeholder="按画像默认" value="${esc(wf.bo.reviewMax)}" /></label>
              <label class="simple-label">最低月销<input class="input mono" id="bo-sales-min" type="number" min="0" placeholder="按画像默认" value="${esc(wf.bo.salesMin)}" /></label>
              <label class="simple-label">最低售价 $<input class="input mono" id="bo-price-min" type="number" min="0" step="1" placeholder="按画像默认" value="${esc(wf.bo.priceMin)}" /></label>
              <label class="simple-label">最高售价 $<input class="input mono" id="bo-price-max" type="number" min="0" step="1" placeholder="按画像默认" value="${esc(wf.bo.priceMax)}" /></label>
            </div>
            <div class="tile-row-2">
              ${capItems.map(([key, lbl, ic]) => `<button type="button" class="cap-tile ${wf.bo.caps[key] ? 'active' : ''}" data-bo-cap="${key}">${wfSvg(ic)}<span>${lbl}</span></button>`).join('')}
            </div>
            <input class="input" id="bo-profile-text" value="${esc(wf.bo.profileText)}" placeholder="一句话补充自述，如：无工厂不做带电大件" />
            <label class="switch-row"><span>手动设定积分封顶</span><input class="apple-switch" type="checkbox" id="bo-custom-sw" ${wf.bo.customCapOn ? 'checked' : ''} /></label>
            ${wf.bo.customCapOn ? `<div class="dial-group"><div class="dial-head"><span>封顶值</span><strong class="dial-val mono" id="val-cap">${wf.bo.customCap.toLocaleString('en-US')}</strong></div><input class="aurora-slider" id="sl-cap" type="range" min="500" max="20000" step="100" value="${wf.bo.customCap}" /></div>` : ''}
            <div class="ramp-select">
              <span class="ramp-select-val" id="bo-resume-val">${esc(curResume[1])}</span>${WF_CHEV}
              <select class="rh-sel-native" id="bo-resume" aria-label="断点续跑">
                ${resumeOpts.map(([v, t]) => `<option value="${esc(v)}" ${wf.bo.resumeRun === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select>
            </div>
          </div>
        </details>

        <div class="launch-dock">
          <div class="launch-pills">
            <span class="v-chip">${siteName}站 · ${esc(wf.bo.mode)}</span>
            <span class="v-chip mono" id="bo-pill-summary">¥${Number(wf.bo.budgetCny).toLocaleString('en-US')} · ${wf.bo.want} 个</span>
            <span class="v-chip v-chip-warn" id="bo-cap-pill">留 500 保底</span>
          </div>
          <button class="btn-aurora" type="button" id="btn-bo-launch"><span>预览积分并启动流水线</span><span class="cta-chev">→</span></button>
        </div>
      </div>

      ${renderVerticalBlueprint({
        title: '蓝海 6 关多智能体编排拓扑',
        profileInfo: state.profileInfo,
        steps: [
          {code: 'AG1', label: `${siteName}站隐赚探针`, desc: '方向词扫隐赚榜并反推细分类目', tone: 'blue'},
          {code: 'AG2', label: '类目三道硬闸 + 季节闸', desc: '走势 / 集中度 / 进入余量，拦截伪蓝海', tone: 'slate'},
          {
            code: 'AG3',
            label: wf.bo.reuse7 ? '7 天跨轮复用省积分' : '全量实时重查',
            desc: wf.bo.reuse7 ? '已查证据自动复用，减少重复消耗' : '跳过复用缓存，全部重拉',
            cls: wf.bo.reuse7 ? '' : 'is-warn',
          },
          {code: 'AG4', label: '1688 核价 + 毛利与广告账', desc: '头程关税履约 + 盈亏平衡核算', tone: 'sage'},
          {
            code: 'AG5',
            label: wf.bo.site === 'US' ? '专利初筛与外观视觉复核' : '无美国专利接口',
            desc: wf.bo.site === 'US' ? '关键词检索 + 法律状态 + 图搜复核' : '英德站如实标待核，不装作已查',
            cls: wf.bo.site === 'US' ? '' : 'is-warn',
          },
          {code: 'AG6', label: '商业报告入库 + Agent 回流', desc: '自动归入精选商品库并生成可读解卡片', tone: 'slate'},
        ],
        footHtml: '<div class="coupled-box" id="bo-coupled-box"></div>',
        esc,
      })}
    </div>`;
}

export function buildCrossplatformWorkbench({wf, state, profUsd, esc}) {
  const meta = CROSS_PLAT_META[wf.cp.plat] || CROSS_PLAT_META.shopee;
  if (!meta.sites.includes(wf.cp.site)) wf.cp.site = meta.defaultSite;
  if (!meta.strategies.some((s) => s[0] === wf.cp.preset)) wf.cp.preset = meta.strategies[0][0];
  const activeStrat = meta.strategies.find((s) => s[0] === wf.cp.preset) || meta.strategies[0];
  const needsTerm = Boolean(activeStrat[4]);

  return `
    <div class="wf-workbench">
      <div class="wf-form-pane">
        <div class="wf-section">
          <div class="wf-sec-title"><span>01</span>平台、国家站点与编排路线</div>
          <div class="plat-pill-grid">${['amazon', 'tiktok', 'temu', 'shopee', 'walmart'].map((k) => `<button type="button" class="plat-pill ${wf.cp.plat === k ? 'active' : ''}" data-cp-p="${k}">${esc(CROSS_PLAT_META[k].label)}</button>`).join('')}</div>
          <div class="site-chip-grid" role="group" aria-label="选择目标站点">
            ${meta.sites.map((code) => `<button type="button" class="site-chip ${wf.cp.site === code ? 'active' : ''}" data-cp-site="${code}"><span>${esc(SITE_LABELS[code] || code)}</span><span class="sc-code">${code}</span></button>`).join('')}
          </div>
          <div class="scenario-grid">
            ${meta.strategies.map(([key, title, sub, ic]) => `<button type="button" class="scenario-card ${wf.cp.preset === key ? 'active' : ''}" data-cp-preset="${key}"><span class="sc-icon">${wfSvg(ic)}</span><span class="sc-title">${esc(title)}</span><span class="sc-sub">${esc(sub)}</span></button>`).join('')}
          </div>
        </div>

        <div class="wf-section">
          <div class="wf-sec-title"><span>02</span>自由输入目标与画像预算</div>
          <div class="wf-input-grid-2">
            <div class="field">
              <label for="cp-want">想选出几个品（同步深挖）</label>
              <input class="input mono" id="cp-want" type="number" min="1" max="20" step="1" value="${esc(wf.cp.want)}" />
            </div>
            <div class="field">
              <label for="cp-cap">单品首批资金上限 $（跟随画像）</label>
              <input class="input mono" id="cp-cap" type="number" min="100" step="50" value="${esc(wf.cp.capitalCapUsd)}" />
              <div class="wf-quick-row">
                <button type="button" class="wf-quick-link" data-cp-cset="${profUsd}">跟画像 $${profUsd.toLocaleString('en-US')}</button>
                <button type="button" class="wf-quick-link" data-cp-cset="2000">$2,000</button>
                <button type="button" class="wf-quick-link" data-cp-cset="5000">$5,000</button>
              </div>
            </div>
          </div>
          <label class="switch-row"><span>自动串联 1688 核价与风控深挖（不止浅层筛选）</span><input class="apple-switch" type="checkbox" id="cp-deep-sw" ${wf.cp.deepOn ? 'checked' : ''} /></label>
          <input class="input" id="cp-term" value="${esc(wf.cp.term)}" placeholder="${needsTerm ? '此路线必填核心产品词' : '方向词（可选，留空自动按榜单/热词发现）'}" />
          <div class="sample-chips">${meta.samples.map(([val, lbl]) => `<button type="button" class="hero-chip" data-cp-sample="${esc(val)}">${esc(lbl)}</button>`).join('')}</div>
        </div>

        <details class="details-cmd">
          <summary>进阶参数（扫描规模 / 覆盖门槛 / 平台缺失假设值）</summary>
          <div class="adv-stack">
            <div class="wf-quick-row">
              <span style="font-size:11px;color:var(--text-dim)">快捷填规模：</span>
              ${CP_SCALES.map((s) => `<button type="button" class="wf-quick-link" data-cp-scale="${s.key}">${esc(s.label)} / ${s.max} 次</button>`).join('')}
            </div>
            <div class="wf-input-grid-4">
              <label class="simple-label">扫描类目数<input class="input mono" id="cp-markets" type="number" min="1" max="30" value="${esc(wf.cp.markets)}" /></label>
              <label class="simple-label">调用上限<input class="input mono" id="cp-max" type="number" min="20" max="500" value="${esc(wf.cp.maxCalls)}" /></label>
              <label class="simple-label">最高评论数<input class="input mono" id="cp-rev-max" type="number" min="0" placeholder="按默认" value="${esc(wf.cp.reviewMax)}" /></label>
              <label class="simple-label">最低月销<input class="input mono" id="cp-sales-min" type="number" min="0" placeholder="按默认" value="${esc(wf.cp.salesFloor)}" /></label>
            </div>
            ${
              wf.cp.plat !== 'amazon'
                ? `<div class="wf-input-grid-2">
                    <label class="simple-label">预估单件重量 kg（平台不回重时补算用）<input class="input mono" id="cp-weight" type="number" min="0.05" step="0.05" placeholder="留空不假设" value="${esc(wf.cp.assumeWeightKg)}" /></label>
                    <label class="simple-label">预估广告占比 %（平台无 CPC 时补算用）<input class="input mono" id="cp-adshare" type="number" min="0" max="80" step="1" placeholder="留空不假设" value="${esc(wf.cp.assumeAdShare)}" /></label>
                  </div>`
                : ''
            }
          </div>
        </details>

        <div class="launch-dock">
          <div class="launch-pills">
            <span class="v-chip">${esc(meta.shortLabel)} · ${esc(SITE_LABELS[wf.cp.site] || wf.cp.site)} ${esc(wf.cp.site)}</span>
            <span class="v-chip mono">${wf.cp.deepOn ? `深挖 ${wf.cp.want} 个` : '仅初筛'} · ≤$${wf.cp.capitalCapUsd}</span>
            <span class="v-chip v-chip-warn">上限 ${wf.cp.maxCalls} 次调用</span>
          </div>
          <button class="btn-aurora" type="button" id="btn-cp-launch"><span>预览积分并启动跨平台闭环</span><span class="cta-chev">→</span></button>
        </div>
      </div>

      ${renderVerticalBlueprint({
        title: `${meta.shortLabel} 真多智能体闭环`,
        profileInfo: state.profileInfo,
        steps: [
          {
            code: 'AG1',
            label: `${SITE_LABELS[wf.cp.site] || wf.cp.site}榜单与类目发现`,
            desc: `${activeStrat[1]} · 扫 ${wf.cp.markets} 个类目`,
            tone: 'blue',
          },
          {code: 'AG2', label: '本地 AI 常识闸', desc: '过滤带电/抛货/中国卖家不宜切口', tone: 'slate'},
          {code: 'AG3', label: '卖家画像四问硬闸', desc: `按 ≤$${wf.cp.capitalCapUsd} 核对钱/证/牌/货`, tone: 'slate'},
          {
            code: 'AG4',
            label: wf.cp.deepOn ? `1688 同款核价与深挖 (${wf.cp.want} 品)` : '1688 核价已关闭',
            desc: wf.cp.deepOn ? '串联货源比价、差评与达人/专利证据' : '开启上方开关才会自动算账',
            cls: wf.cp.deepOn ? '' : 'is-off',
            tone: 'sage',
          },
          {code: 'AG5', label: '统一汇入选品库与报告', desc: '达标商品自动入库并保留完整口径', tone: 'slate'},
        ],
        footHtml: `<div class="bp-cap-note">${esc(meta.capabilityNote)}</div>`,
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
  const cliActive =
    wf.dive.plat === 'amazon' &&
    (wf.dive.imageSimilar || wf.dive.buyerQuestions || wf.dive.salesHistory || wf.dive.brandProfile);

  return `
    <div class="wf-workbench">
      <div class="wf-form-pane">
        <div class="wf-section">
          <div class="wf-sec-title" style="justify-content:space-between">
            <div style="display:inline-flex;align-items:center;gap:7px"><span>01</span>深挖模式与目标商品</div>
            <div class="rh-seg-toggle">
              <button type="button" class="rh-seg-btn ${wf.dive.mode === 'asin' ? 'active' : ''}" data-dm="asin">单品核价深挖</button>
              <button type="button" class="rh-seg-btn ${wf.dive.mode === 'source' ? 'active' : ''}" data-dm="source">1688 独立寻源</button>
            </div>
          </div>
          ${wf.dive.linkNote ? `<div class="v-chip v-chip-pass">${esc(wf.dive.linkNote)}</div>` : ''}
          ${
            wf.dive.mode === 'source'
              ? `<div class="wf-input-grid-2">
                  <label class="simple-label">1688 关键词搜货<input class="input" id="src-kw" value="${esc(wf.dive.sourceKw)}" placeholder="例如：硅胶猫砂垫" /></label>
                  <label class="simple-label">或：以图搜货源（图片直链）<input class="input" id="src-img" value="${esc(wf.dive.sourceImg)}" placeholder="https://..." /></label>
                </div>`
              : `<div class="plat-pill-grid">${plats.map(([k, l]) => `<button type="button" class="plat-pill ${wf.dive.plat === k ? 'active' : ''}" data-dv-p="${k}">${l}</button>`).join('')}</div>
                <label class="simple-label">商品链接 / ASIN / ID（粘贴自动识别）<input class="input" id="dv-id" value="${esc(wf.dive.id)}" placeholder="直接粘贴 5 平台链接或 B0..." /></label>
                ${quickPicks.length ? `<div class="sample-chips">${quickPicks.map((p) => `<button type="button" class="hero-chip mono" data-dv-pick="${esc(p.asin)}" data-dv-psite="${esc(p.site)}">${esc(p.asin)}</button>`).join('')}</div>` : ''}
                <div class="site-chip-grid">${diveSites.map((code) => `<button type="button" class="site-chip ${wf.dive.site === code ? 'active' : ''}" data-dv-site="${code}"><span>${esc(SITE_LABELS[code] || code)}</span><span class="sc-code">${code}</span></button>`).join('')}</div>
                <div class="wf-input-grid-2">
                  <label class="simple-label">测款预算 $（可选，默认按画像）<input class="input mono" id="dv-budget" type="number" min="50" placeholder="如 ${profUsd}" value="${esc(wf.dive.budgetUsd)}" /></label>
                  ${wf.dive.plat === 'temu' ? `<label class="simple-label">Temu 供货价（人民币元）<input class="input mono" id="dv-temu" value="${esc(wf.dive.temuPrice)}" placeholder="例如：28" /></label>` : '<div></div>'}
                </div>`
          }
        </div>
        ${
          wf.dive.mode === 'asin'
            ? `<div class="wf-section">
                <div class="wf-sec-title"><span>02</span>勾选串联的 Agent 步骤</div>
                <div class="check-card-list">
                  <button type="button" class="check-card ${wf.dive.supply ? 'active' : ''}" data-dv-sw="supply"><span class="cc-icon">${wfSvg('supply')}</span><span class="cc-meta"><strong>找 1688 同款算净利</strong><span>合算采购、头程、关税与平台费</span></span><span class="cc-dot">${wf.dive.supply ? '✓' : ''}</span></button>
                  <button type="button" class="check-card ${wf.dive.patent ? 'active' : ''}" data-dv-sw="patent"><span class="cc-icon">${wfSvg('cert')}</span><span class="cc-meta"><strong>查外观与发明专利</strong><span>风险初筛底稿，非法律意见</span></span><span class="cc-dot">${wf.dive.patent ? '✓' : ''}</span></button>
                  <button type="button" class="check-card ${wf.dive.reviews ? 'active' : ''}" data-dv-sw="reviews"><span class="cc-icon">${wfSvg('content')}</span><span class="cc-meta"><strong>读买家差评挖痛点</strong><span>总结差评原因和差异化改进点</span></span><span class="cc-dot">${wf.dive.reviews ? '✓' : ''}</span></button>
                </div>
                ${wf.dive.plat === 'amazon' ? `<details class="details-cmd"><summary>CLI 独有深检口（按需勾选）</summary><div class="tile-row-2" style="margin-top:8px">${CLI_DIVE_EXTRAS.map(([key, , label, desc]) => `<button type="button" class="cap-tile ${wf.dive[key] ? 'active' : ''}" data-dv-sw="${key}" title="${esc(desc)}"><span>${esc(label)}</span></button>`).join('')}</div></details>` : ''}
              </div>`
            : ''
        }
        <div class="launch-dock">
          <div class="launch-pills">
            <span class="v-chip">${wf.dive.mode === 'source' ? '1688 独立寻源' : `${esc(diveMeta.shortLabel)} · ${esc(wf.dive.site)}`}</span>
            <span class="v-chip mono">${wf.dive.mode === 'source' ? esc(wf.dive.sourceKw || (wf.dive.sourceImg ? '以图搜货' : '待填')) : esc(wf.dive.id || '待填商品编号')}</span>
          </div>
          <button class="btn-aurora" type="button" id="${wf.dive.mode === 'source' ? 'btn-src-launch' : 'btn-dv-launch'}"><span>${wf.dive.mode === 'source' ? '预览并启动 1688 寻源' : '预览并启动深挖流水线'}</span><span class="cta-chev">→</span></button>
        </div>
      </div>

      ${renderVerticalBlueprint({
        title: wf.dive.mode === 'source' ? '1688 独立寻源拓扑' : '单品深挖多智能体拓扑',
        profileInfo: state.profileInfo,
        steps:
          wf.dive.mode === 'source'
            ? [
                {code: 'AG1', label: '词 / 图解析', desc: '识别核心特征或主图 URL', tone: 'blue'},
                {code: 'AG2', label: '1688 工厂阶梯报价', desc: '拉取报价、起订量与分级', tone: 'sage'},
                {code: 'AG3', label: '分析档案与回流解读', desc: '写入选品库并支持追问', tone: 'slate'},
              ]
            : [
                {code: 'AG1', label: '商品详情探针', desc: '售价、销量、类目与变体参数', tone: 'blue'},
                {
                  code: 'AG2',
                  label: '1688 同款核价',
                  desc: '采购、头程与关税净利精算',
                  cls: wf.dive.supply ? '' : 'is-off',
                  tone: 'sage',
                },
                {
                  code: 'AG3',
                  label: '专利与合规初筛',
                  desc: '法律状态初筛，非法律意见',
                  cls: wf.dive.patent ? '' : 'is-off',
                  tone: 'slate',
                },
                ...(cliActive
                  ? [{code: 'CLI', label: 'CLI 独有深检', desc: '以图同款 / 提问 / 逐日销量', tone: 'blue'}]
                  : []),
                {code: 'AG5', label: '档案入库与解读', desc: '生成结构化单品评估卡', tone: 'slate'},
              ],
        footHtml: `<div class="bp-cap-note">${esc(diveMeta.capabilityNote)}</div>`,
        esc,
      })}
    </div>`;
}
