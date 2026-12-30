// views-launcher.js — 全可视化节点工作流工作室（蓝海三元参数联动防呆 + SVG 能量连线 + 发光滑块）

const ICONS = {
  blueocean:
    '<path d="M12 3.5 19 7.5v9L12 20.5 5 16.5v-9L12 3.5Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M12 12 19 7.5M12 12v8.5M12 12 5 7.5" stroke="currentColor" stroke-width="1.35" opacity="0.72"/>',
  dive: '<circle cx="11" cy="11" r="6" stroke="currentColor" stroke-width="1.65"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
  select:
    '<rect x="4" y="4" width="6.5" height="6.5" rx="2" stroke="currentColor" stroke-width="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" stroke="currentColor" stroke-width="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" stroke="currentColor" stroke-width="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" stroke="currentColor" stroke-width="1.6"/>',
  stage:
    '<path d="M4 12h4l2.5-6 3 12L16 12h4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>',
  market:
    '<path d="M5 18V10M10 18V6M15 18v-5M20 18V8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  ops: '<path d="M13 3 5.5 13H12l-1 8 7.5-10H12l1-8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  supply:
    '<path d="M4 9h16M5 9l1.5 9h11L19 9M8 9V6.5a4 4 0 0 1 8 0V9" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
  design:
    '<path d="m12 3 2.6 5.4L20 10l-4 3.9 1 5.6-5-2.6-5 2.6 1-5.6L4 10l5.4-1.6L12 3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  content:
    '<rect x="3.5" y="5.5" width="17" height="13" rx="3" stroke="currentColor" stroke-width="1.55"/><circle cx="9" cy="10.5" r="1.5" fill="currentColor"/><path d="m4.5 16.5 4.8-4.2 4 3.5 3.2-2.6 3.5 3" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>',
  cert: '<path d="M12 3.5 18.5 6v5.2c0 4.2-2.8 7.6-6.5 9.3-3.7-1.7-6.5-5.1-6.5-9.3V6L12 3.5Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/><path d="m9.2 12 2 2 3.8-4" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>',
};

const svgIcon = (name) => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${ICONS[name] || ICONS.ops}</svg>`;
const connector = () =>
  `<div class="flow-connector" aria-hidden="true"><svg viewBox="0 0 36 24"><line x1="0" y1="12" x2="36" y2="12"/></svg></div>`;

const SELECT_DEPTH = {
  light: {label: '轻量', markets: 3, max: 60},
  std: {label: '标准', markets: 5, max: 100},
  deep: {label: '深度', markets: 10, max: 200},
};

const wf = {
  bo: {
    site: 'US',
    mode: '',
    budgetCny: 100000,
    want: 3,
    customCapOn: false,
    customCap: 3500,
    est: null,
    estSeq: 0,
    caps: {},
    directions: '',
    resumeRun: '',
  },
  dive: {plat: 'amazon', site: 'US', id: '', kw: '', temuPrice: '', supply: true, patent: true, reviews: true},
  sel: {plat: 'amazon', preset: '', site: 'US', depth: 'std', term: ''},
  st: {stage: '', plat: 'amazon', id: '', kw: ''},
  mk: {view: 'preference', sites: ['US', 'GB', 'DE'], term: '', def: ''},
  ops: {plat: 'amazon'},
};

const roundedCap = (n) => Math.max(500, Math.ceil(Number(n) / 100) * 100);

function computeBlueoceanCreditState() {
  const estCredits = Number(wf.bo.est?.expectedCredits) || null;
  const rounds = Number(wf.bo.est?.basis?.rounds) || 0;
  const autoCap = estCredits ? roundedCap(estCredits) : null;
  const activeCap = wf.bo.customCapOn ? wf.bo.customCap : autoCap;
  const underFunded = Boolean(wf.bo.customCapOn && estCredits && wf.bo.customCap < estCredits);
  return {estCredits, rounds, autoCap, activeCap, underFunded};
}

function updateCoupledBox(canvas, esc) {
  const box = canvas.querySelector('#bo-coupled-box');
  const pill = canvas.querySelector('#bo-cap-pill');
  if (!box) return;
  const c = computeBlueoceanCreditState();
  const mainText = c.estCredits ? `折算约 ${c.estCredits.toLocaleString('en-US')} 积分` : '按「余额 − 500」自动封顶';
  const subText = c.estCredits
    ? `近 ${c.rounds} 轮实跑反推 · 调用上限由程序托管 (4000)`
    : '本地暂无同站实跑样本 · 不编造预估 · 调用上限托管 (4000)';
  const badge = c.underFunded
    ? '<span class="v-chip v-chip-warn">低于折算可能提前停</span>'
    : c.activeCap
      ? `<span class="v-chip v-chip-pass">自动封顶 ${c.activeCap.toLocaleString('en-US')}</span>`
      : '<span class="v-chip v-chip-pass">留 500 护栏</span>';
  box.innerHTML = `<div class="coupled-main"><strong>${esc(mainText)}</strong>${badge}</div><div class="coupled-sub">${esc(subText)}</div>`;
  if (pill) {
    pill.textContent = c.activeCap ? `上限 ${c.activeCap.toLocaleString('en-US')} 积分` : '余额 − 500 护栏';
  }
}

async function refreshBlueoceanEstimate(canvas, esc) {
  wf.bo.estSeq += 1;
  const seq = wf.bo.estSeq;
  try {
    const res = await fetch(
      `/api/blueocean-estimate?site=${encodeURIComponent(wf.bo.site)}&want=${encodeURIComponent(wf.bo.want)}`,
    );
    const data = await res.json().catch(() => null);
    if (seq !== wf.bo.estSeq) return;
    wf.bo.est = data?.ok ? data.estimate : null;
    if (wf.bo.est?.expectedCredits && !wf.bo.customCapOn) {
      wf.bo.customCap = Math.min(20000, roundedCap(wf.bo.est.expectedCredits));
    }
  } catch {
    if (seq !== wf.bo.estSeq) return;
    wf.bo.est = null;
  }
  updateCoupledBox(canvas, esc);
}

export function renderLauncherView(root, state, actions) {
  const esc = actions.esc;
  if (state.pendingDive) {
    wf.dive.plat = 'amazon';
    wf.dive.id = state.pendingDive.asin || '';
    wf.dive.site = state.pendingDive.site || 'US';
    state.pendingDive = null;
  }
  const active = state.launcherTab || 'blueocean';
  const catalog = state.catalog || {stages: [], presetsByPlatform: {}, marketViews: []};
  const resumable = (state.reports || []).filter((r) => r.resumable);
  if (!wf.st.stage && catalog.stages?.[0]) wf.st.stage = catalog.stages[0].key;

  const tabs = [
    ['blueocean', '蓝海选品', 'US / GB / DE'],
    ['dive', '单品深挖', 'ASIN 全检'],
    ['select', '通用选品', `${Object.values(catalog.presetsByPlatform || {}).flat().length || 38} 预设`],
    ['stage', '运营环节', `${(catalog.stages || []).length || 14} 关`],
    ['market', '市场体检', '跨站洞察'],
    ['ops', '日常心跳', '0 积分'],
  ];

  const redraw = () => renderLauncherView(root, state, actions);

  root.innerHTML = `
    <div class="studio-shell">
      <div class="wf-dock" role="tablist" aria-label="选择工作流">
        ${tabs
          .map(
            ([k, name, tag]) => `
          <button type="button" role="tab" aria-selected="${active === k}" class="wf-tab-card ${active === k ? 'active' : ''}" data-ltab="${k}">
            <span class="wf-tab-icon">${svgIcon(k)}</span>
            <span class="wf-tab-meta"><div class="wf-tab-name">${name}</div><div class="wf-tab-tag">${tag}</div></span>
          </button>`,
          )
          .join('')}
      </div>
      <div class="node-canvas" id="node-canvas"></div>
    </div>
  `;

  root.querySelectorAll('[data-ltab]').forEach((b) => {
    b.addEventListener('click', () => {
      state.launcherTab = b.dataset.ltab;
      actions.tick();
      redraw();
    });
  });

  const canvas = root.querySelector('#node-canvas');
  if (active === 'blueocean') {
    const capItems = [
      ['supply-chain', '供应链', 'supply'],
      ['design', '改款设计', 'design'],
      ['content', '拍图内容', 'content'],
      ['certification', '认证资质', 'cert'],
    ];
    const modes = [
      ['', '默认'],
      ['铺货', '铺货'],
      ['精铺', '精铺'],
      ['精品', '精品'],
      ['品牌化', '品牌'],
    ];
    const sites = [
      ['US', '全能力'],
      ['GB', '无广告率'],
      ['DE', '无广告率'],
    ];
    const activeCaps = Object.keys(wf.bo.caps).filter((k) => wf.bo.caps[k]);

    canvas.innerHTML = `
      <div class="node-chain">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>站点与打法</span><span class="flow-hint-dot">${wf.bo.site === 'US' ? '完整证据' : '跳过 USPTO'}</span></div>
          <div class="tile-row-3">
            ${sites.map(([code, sub]) => `<button type="button" class="site-tile ${wf.bo.site === code ? 'active' : ''}" data-bo-site="${code}"><span class="site-code">${code}</span><span class="site-sub">${sub}</span></button>`).join('')}
          </div>
          <div class="seg-control">
            ${modes.map(([val, lbl]) => `<button type="button" class="seg-pill ${wf.bo.mode === val ? 'active' : ''}" data-bo-mode="${val}">${lbl}</button>`).join('')}
          </div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>卖家能力</span><span class="flow-hint-dot">已选 ${activeCaps.length} 项</span></div>
          <div class="tile-row-2">
            ${capItems.map(([key, lbl, ic]) => `<button type="button" class="cap-tile ${wf.bo.caps[key] ? 'active' : ''}" data-bo-cap="${key}">${svgIcon(ic)}<span>${lbl}</span></button>`).join('')}
          </div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">3</span>目标与联动护栏</span><span class="flow-hint-dot">防呆自动计算</span></div>
          <div class="dial-group">
            <div class="dial-head"><span>目标合格品</span><strong class="dial-val" id="val-want">${wf.bo.want} 个</strong></div>
            <div class="seg-control">${[1, 3, 5, 10].map((n) => `<button type="button" class="seg-pill ${wf.bo.want === n ? 'active' : ''}" data-bo-want="${n}">${n} 个</button>`).join('')}</div>
            <input class="aurora-slider" id="sl-want" type="range" min="1" max="20" step="1" value="${wf.bo.want}" />
          </div>
          <div class="dial-group"><div class="dial-head"><span>首批商业预算</span><strong class="dial-val" id="val-budget">¥${(wf.bo.budgetCny / 10000).toFixed(1).replace(/\.0$/, '')}万</strong></div><input class="aurora-slider" id="sl-budget" type="range" min="10000" max="500000" step="5000" value="${wf.bo.budgetCny}" /></div>
          <div class="coupled-box" id="bo-coupled-box"></div>
          <label class="switch-row"><span>自定义封顶</span><input class="apple-switch" type="checkbox" id="bo-custom-sw" ${wf.bo.customCapOn ? 'checked' : ''} /></label>
          ${wf.bo.customCapOn ? `<div class="dial-group"><div class="dial-head"><span>手动积分封顶</span><strong class="dial-val" id="val-cap">${wf.bo.customCap.toLocaleString('en-US')}</strong></div><input class="aurora-slider" id="sl-cap" type="range" min="500" max="20000" step="100" value="${wf.bo.customCap}" /></div>` : ''}
        </div>
      </div>

      <details class="details-cmd" style="margin-top:14px">
        <summary>方向词 / 续跑（可选）</summary>
        <div class="two-col" style="margin-top:10px">
          <input class="input" id="bo-dirs" value="${esc(wf.bo.directions)}" placeholder="方向词（逗号分隔，留空自动）" />
          <select class="select" id="bo-resume"><option value="">全新一轮</option>${resumable.map((r) => `<option value="${esc(r.dirRel)}" ${wf.bo.resumeRun === r.dirRel ? 'selected' : ''}>${esc(r.title)}</option>`).join('')}</select>
        </div>
      </details>

      <div class="launch-dock">
        <div class="launch-pills">
          <span class="v-chip v-chip-pass">${esc(wf.bo.site)}</span>
          <span class="v-chip">${esc(wf.bo.mode || '默认蓝海')}</span>
          <span class="v-chip" id="bo-pill-want">目标 ${wf.bo.want} 个</span>
          <span class="v-chip v-chip-warn" id="bo-cap-pill">余额 − 500 护栏</span>
        </div>
        <button class="btn-aurora" type="button" id="btn-bo-launch"><span>预览并启动</span><span class="cta-chev">›</span></button>
      </div>
    `;

    updateCoupledBox(canvas, esc);
    refreshBlueoceanEstimate(canvas, esc);

    canvas.querySelectorAll('[data-bo-site]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.site = b.dataset.boSite;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-bo-mode]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.mode = b.dataset.boMode;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-bo-cap]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.caps[b.dataset.boCap] = !wf.bo.caps[b.dataset.boCap];
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-bo-want]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.want = Number(b.dataset.boWant);
        actions.tick();
        redraw();
      }),
    );
    const wantEl = canvas.querySelector('#sl-want');
    wantEl.addEventListener('input', () => {
      wf.bo.want = Number(wantEl.value);
      canvas.querySelector('#val-want').textContent = `${wf.bo.want} 个`;
      canvas.querySelector('#bo-pill-want').textContent = `目标 ${wf.bo.want} 个`;
      canvas.querySelectorAll('[data-bo-want]').forEach((p) => {
        p.classList.toggle('active', Number(p.dataset.boWant) === wf.bo.want);
      });
      refreshBlueoceanEstimate(canvas, esc);
    });
    const budgetEl = canvas.querySelector('#sl-budget');
    budgetEl.addEventListener('input', () => {
      wf.bo.budgetCny = Number(budgetEl.value);
      canvas.querySelector('#val-budget').textContent =
        `¥${(wf.bo.budgetCny / 10000).toFixed(1).replace(/\.0$/, '')}万`;
    });
    canvas.querySelector('#bo-custom-sw').addEventListener('change', (e) => {
      wf.bo.customCapOn = Boolean(e.target.checked);
      redraw();
    });
    const capEl = canvas.querySelector('#sl-cap');
    if (capEl) {
      capEl.addEventListener('input', () => {
        wf.bo.customCap = Number(capEl.value);
        canvas.querySelector('#val-cap').textContent = wf.bo.customCap.toLocaleString('en-US');
        updateCoupledBox(canvas, esc);
      });
    }
    canvas.querySelector('#btn-bo-launch').addEventListener('click', () => {
      const c = computeBlueoceanCreditState();
      const flags = {
        site: wf.bo.site,
        'budget-cny': String(wf.bo.budgetCny),
        want: String(wf.bo.want),
      };
      if (c.activeCap) flags['credit-budget'] = String(c.activeCap);
      if (wf.bo.mode) flags.mode = wf.bo.mode;
      for (const k of Object.keys(wf.bo.caps)) if (wf.bo.caps[k]) flags[k] = '1';
      const dirs = (canvas.querySelector('#bo-dirs')?.value || '').trim();
      const resume = (canvas.querySelector('#bo-resume')?.value || '').trim();
      wf.bo.directions = dirs;
      wf.bo.resumeRun = resume;
      if (dirs) flags.directions = dirs;
      if (resume) flags['resume-run'] = resume;
      actions.requestLaunch({command: 'blueocean', flags});
    });
  } else if (active === 'dive') {
    const plats = ['amazon', 'walmart', 'tiktok', 'temu', 'shopee'];
    canvas.innerHTML = `
      <div class="node-chain">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>平台与站点</span></div>
          <div class="seg-control">${plats.map((p) => `<button type="button" class="seg-pill ${wf.dive.plat === p ? 'active' : ''}" data-dv-p="${p}">${p}</button>`).join('')}</div>
          <input class="input" id="dv-site" value="${esc(wf.dive.site)}" placeholder="站点：US / GB / DE / SG" />
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>商品目标</span></div>
          <input class="input" id="dv-id" value="${esc(wf.dive.id)}" placeholder="输入 ASIN 或商品 ID" />
          <input class="input" id="dv-kw" value="${esc(wf.dive.kw)}" placeholder="主关键词（可选）" />
          ${wf.dive.plat === 'temu' ? `<input class="input" id="dv-temu" value="${esc(wf.dive.temuPrice)}" placeholder="Temu 供货价（元）" />` : ''}
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">3</span>检测支路</span><span class="flow-hint-dot">上限自动托管</span></div>
          <div class="orb-toggle-grid">
            <button type="button" class="orb-switch ${wf.dive.supply ? 'on' : ''}" data-dv-sw="supply"><span class="orb-circle">${svgIcon('supply')}</span><span>1688</span></button>
            <button type="button" class="orb-switch ${wf.dive.patent ? 'on' : ''}" data-dv-sw="patent"><span class="orb-circle">${svgIcon('cert')}</span><span>专利</span></button>
            <button type="button" class="orb-switch ${wf.dive.reviews ? 'on' : ''}" data-dv-sw="reviews"><span class="orb-circle">${svgIcon('content')}</span><span>评论</span></button>
          </div>
        </div>
      </div>
      <div class="launch-dock">
        <div class="launch-pills"><span class="v-chip v-chip-pass">${esc(wf.dive.plat)} · ${esc(wf.dive.site)}</span><span class="v-chip">${wf.dive.supply ? '1688 ✓' : '跳1688'}</span><span class="v-chip">${wf.dive.patent ? '专利 ✓' : '跳专利'}</span></div>
        <button class="btn-aurora" type="button" id="btn-dv-launch"><span>预览并启动</span><span class="cta-chev">›</span></button>
      </div>
    `;
    canvas.querySelectorAll('[data-dv-p]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.dive.plat = b.dataset.dvP;
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-dv-sw]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.dive[b.dataset.dvSw] = !wf.dive[b.dataset.dvSw];
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelector('#btn-dv-launch').addEventListener('click', () => {
      wf.dive.id = canvas.querySelector('#dv-id').value.trim();
      wf.dive.site = canvas.querySelector('#dv-site').value.trim() || 'US';
      wf.dive.kw = canvas.querySelector('#dv-kw').value.trim();
      if (!wf.dive.id) return canvas.querySelector('#dv-id').focus();
      const flags = {platform: wf.dive.plat, site: wf.dive.site, id: wf.dive.id};
      if (wf.dive.kw) flags.keyword = wf.dive.kw;
      if (!wf.dive.supply) flags['no-supply'] = true;
      if (!wf.dive.patent) flags['no-patent'] = true;
      if (!wf.dive.reviews) flags['no-reviews'] = true;
      if (wf.dive.plat === 'temu') {
        const tp = (canvas.querySelector('#dv-temu')?.value || '').trim();
        wf.dive.temuPrice = tp;
        if (tp) flags['temu-supply-price'] = tp;
      }
      actions.requestLaunch({command: 'dive', flags});
    });
  } else if (active === 'select') {
    const plats = Object.keys(catalog.presetsByPlatform || {});
    if (!plats.includes(wf.sel.plat) && plats[0]) wf.sel.plat = plats[0];
    const list = catalog.presetsByPlatform?.[wf.sel.plat] || [];
    if (!list.some((x) => x.key === wf.sel.preset) && list[0]) wf.sel.preset = list[0].key;
    const depth = SELECT_DEPTH[wf.sel.depth] || SELECT_DEPTH.std;
    canvas.innerHTML = `
      <div class="node-chain-2">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>平台与档位</span></div>
          <div class="seg-control">${plats.map((p) => `<button type="button" class="seg-pill ${wf.sel.plat === p ? 'active' : ''}" data-sel-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>
          <input class="input" id="sel-term" value="${esc(wf.sel.term)}" placeholder="方向词（可选）" />
          <div class="seg-control">
            ${Object.entries(SELECT_DEPTH)
              .map(
                ([k, v]) =>
                  `<button type="button" class="seg-pill ${wf.sel.depth === k ? 'active' : ''}" data-sel-d="${k}">${v.label} · ${v.markets}类</button>`,
              )
              .join('')}
          </div>
          <div class="coupled-box"><div class="coupled-main"><strong>联动规模</strong><span class="v-chip v-chip-pass">${depth.markets} 类目 / 上限 ${depth.max} 次</span></div></div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>选择预设策略</span><span class="flow-hint-dot">${list.length} 套</span></div>
          <div class="preset-grid">
            ${list.map((p) => `<button type="button" class="preset-tile ${wf.sel.preset === p.key ? 'active' : ''}" data-sel-k="${esc(p.key)}"><span class="v-chip">#${p.num}</span><span style="font-size:12.5px;font-weight:500">${esc(p.name)}</span></button>`).join('')}
          </div>
        </div>
      </div>
      <div class="launch-dock">
        <div class="launch-pills"><span class="v-chip v-chip-pass">${esc(wf.sel.plat)}</span><span class="v-chip">${esc(list.find((x) => x.key === wf.sel.preset)?.name || '')}</span><span class="v-chip">${depth.label}</span></div>
        <button class="btn-aurora" type="button" id="btn-sel-launch"><span>预览并启动</span><span class="cta-chev">›</span></button>
      </div>
    `;
    canvas.querySelectorAll('[data-sel-p]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.sel.plat = b.dataset.selP;
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-sel-d]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.sel.depth = b.dataset.selD;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-sel-k]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.sel.preset = b.dataset.selK;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelector('#btn-sel-launch').addEventListener('click', () => {
      wf.sel.term = canvas.querySelector('#sel-term').value.trim();
      const d = SELECT_DEPTH[wf.sel.depth] || SELECT_DEPTH.std;
      const flags = {
        platform: wf.sel.plat,
        preset: wf.sel.preset,
        site: wf.sel.site,
        markets: String(d.markets),
        max: String(d.max),
      };
      if (wf.sel.term) flags.term = wf.sel.term;
      actions.requestLaunch({command: 'select', flags});
    });
  } else if (active === 'stage') {
    const stages = catalog.stages || [];
    const cur = stages.find((s) => s.key === wf.st.stage) || stages[0];
    canvas.innerHTML = `
      <div class="flow-node" style="margin-bottom:14px">
        <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>点击选择环节</span><span class="flow-hint-dot">${cur ? `需：${esc(cur.input)}` : ''}</span></div>
        <div class="stage-matrix">
          ${stages.map((s) => `<button type="button" class="stage-tile ${wf.st.stage === s.key ? 'active' : ''}" data-st-k="${esc(s.key)}"><span class="stage-num">${String(s.num).padStart(2, '0')}</span><span class="stage-name">${esc(s.name)}</span></button>`).join('')}
        </div>
      </div>
      <div class="launch-dock" style="margin-top:0">
        <div class="launch-pills" style="flex:1">
          <input class="input" style="max-width:200px" id="st-id" value="${esc(wf.st.id)}" placeholder="ASIN / 商品 ID" />
          <input class="input" style="max-width:220px" id="st-kw" value="${esc(wf.st.kw)}" placeholder="关键词（可选）" />
        </div>
        <button class="btn-aurora" type="button" id="btn-st-launch"><span>预览并启动</span><span class="cta-chev">›</span></button>
      </div>
    `;
    canvas.querySelectorAll('[data-st-k]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.st.stage = b.dataset.stK;
        actions.tick();
        redraw();
      }),
    );
    canvas.querySelector('#btn-st-launch').addEventListener('click', () => {
      wf.st.id = canvas.querySelector('#st-id').value.trim();
      wf.st.kw = canvas.querySelector('#st-kw').value.trim();
      const flags = {stage: wf.st.stage, platform: wf.st.plat};
      if (wf.st.id) flags.id = wf.st.id;
      if (wf.st.kw) flags.keyword = wf.st.kw;
      actions.requestLaunch({command: 'stage', flags});
    });
  } else if (active === 'market') {
    const views = catalog.marketViews || [];
    const allSites = ['US', 'GB', 'DE', 'JP', 'SG'];
    canvas.innerHTML = `
      <div class="node-chain-2">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">1</span>选择视角</span></div>
          <div class="preset-grid">
            ${views.map((v) => `<button type="button" class="preset-tile ${wf.mk.view === v.key ? 'active' : ''}" data-mk-v="${esc(v.key)}"><span style="font-size:12.5px;font-weight:500">${esc(v.key)}</span></button>`).join('')}
          </div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">2</span>目标词与站点</span></div>
          <input class="input" id="mk-term" value="${esc(wf.mk.term)}" placeholder="产品词，例如 umbrella" />
          <input class="input" id="mk-def" value="${esc(wf.mk.def)}" placeholder="口径定义（偏好分析必填）" />
          <div class="subtabs">
            ${allSites.map((s) => `<button type="button" class="chip ${wf.mk.sites.includes(s) ? 'active' : ''}" data-mk-s="${s}">${s}</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="launch-dock">
        <div class="launch-pills"><span class="v-chip v-chip-pass">${esc(wf.mk.view)}</span><span class="v-chip">${esc(wf.mk.sites.join(' / '))}</span></div>
        <button class="btn-aurora" type="button" id="btn-mk-launch"><span>预览并启动</span><span class="cta-chev">›</span></button>
      </div>
    `;
    canvas.querySelectorAll('[data-mk-v]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.mk.view = b.dataset.mkV;
        redraw();
      }),
    );
    canvas.querySelectorAll('[data-mk-s]').forEach((b) =>
      b.addEventListener('click', () => {
        const s = b.dataset.mkS;
        wf.mk.sites = wf.mk.sites.includes(s) ? wf.mk.sites.filter((x) => x !== s) : [...wf.mk.sites, s];
        if (!wf.mk.sites.length) wf.mk.sites = ['US'];
        redraw();
      }),
    );
    canvas.querySelector('#btn-mk-launch').addEventListener('click', () => {
      wf.mk.term = canvas.querySelector('#mk-term').value.trim();
      wf.mk.def = canvas.querySelector('#mk-def').value.trim();
      if (!wf.mk.term) return canvas.querySelector('#mk-term').focus();
      const flags = {term: wf.mk.term, sites: wf.mk.sites.join(',')};
      if (wf.mk.def) flags.definition = wf.mk.def;
      actions.requestLaunch({command: 'market', view: wf.mk.view, flags});
    });
  } else {
    const plats = ['amazon', 'walmart', 'tiktok', 'temu', 'shopee'];
    canvas.innerHTML = `
      <div class="node-chain-2">
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">♥</span>每日心跳</span><span class="v-chip v-chip-pass">0 积分</span></div>
          <svg viewBox="0 0 280 56" style="width:100%;height:56px" aria-hidden="true"><path d="M0 32 H70 L86 12 L104 46 L120 24 L138 32 H280" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <div class="ask-row">
            <button class="btn btn-ghost btn-sm" id="btn-hb-dry" type="button">演练</button>
            <button class="btn btn-primary btn-sm" id="btn-hb-run" type="button">运行心跳</button>
            <button class="btn btn-danger btn-sm" id="btn-hb-collect" type="button">含采快照</button>
          </div>
        </div>
        ${connector()}
        <div class="flow-node">
          <div class="flow-node-head"><span class="flow-step-pill"><span class="flow-step-num">⚡</span>日常初筛</span><span class="v-chip">${esc(wf.ops.plat)}</span></div>
          <div class="seg-control">${plats.map((p) => `<button type="button" class="seg-pill ${wf.ops.plat === p ? 'active' : ''}" data-op-p="${p}">${p}</button>`).join('')}</div>
          <div class="ask-row">
            <button class="btn btn-ghost btn-sm" id="btn-daily-dry" type="button">0 积分预估</button>
            <button class="btn btn-primary btn-sm" id="btn-daily-run" type="button">跑一轮</button>
          </div>
        </div>
      </div>
    `;
    canvas.querySelectorAll('[data-op-p]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.ops.plat = b.dataset.opP;
        redraw();
      }),
    );
    canvas
      .querySelector('#btn-hb-dry')
      .addEventListener('click', () => actions.startDirect({command: 'heartbeat', flags: {dry: true}}));
    canvas
      .querySelector('#btn-hb-run')
      .addEventListener('click', () => actions.startDirect({command: 'heartbeat', flags: {}}));
    canvas
      .querySelector('#btn-hb-collect')
      .addEventListener('click', () => actions.requestLaunch({command: 'heartbeat', flags: {collect: true}}));
    canvas
      .querySelector('#btn-daily-dry')
      .addEventListener('click', () =>
        actions.startDirect({command: 'daily', flags: {platform: wf.ops.plat, dry: true}}),
      );
    canvas
      .querySelector('#btn-daily-run')
      .addEventListener('click', () => actions.requestLaunch({command: 'daily', flags: {platform: wf.ops.plat}}));
  }
}
