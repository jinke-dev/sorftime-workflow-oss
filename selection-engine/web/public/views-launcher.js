// views-launcher.js — 统一「AI 选品工作流」（亚马逊蓝海 / 全平台选品 / 单品核价排雷）状态与事件控制器
import {
  CP_SCALES,
  CROSS_PLAT_META,
  DEPTH_DIVE_EXTRAS,
  WF_MODES,
  buildBlueoceanWorkbench,
  buildCrossplatformWorkbench,
  buildDiveWorkbench,
  renderRecentRunsSection,
} from './launcher-meta.js';

const USD_CNY_EST = 7.2;
const roundedCap = (n) => Math.max(500, Math.ceil(Number(n) / 100) * 100);
const profileSig = (p) =>
  p ? `${p.capitalCapUsd}|${p.mode}|${+!!p.factory}|${+!!p.ownBrand}|${+!!p.brandAuthorized}` : '';
const TAB_TITLES = {blueocean: '亚马逊蓝海选品', crossplatform: '全平台选品 · 33 站', dive: '单品核价与排雷'};

const blanks = (s) => Object.fromEntries(s.split(',').map((k) => [k, '']));
const falses = (s) => Object.fromEntries(s.split(',').map((k) => [k, false]));
const wf = {
  profileSig: '',
  showZeroRuns: false,
  bo: {
    site: 'US',
    mode: '铺货',
    budgetCny: 3600,
    want: 3,
    reuse7: true,
    customCapOn: false,
    customCap: 3500,
    est: null,
    estSeq: 0,
    caps: {},
    ...blanks('profileText,reviewMax,salesMin,priceMin,priceMax,directions,resumeRun'),
  },
  cp: {
    plat: 'shopee',
    site: 'SG',
    preset: 'shopee-blue-ocean',
    want: 3,
    capitalCapUsd: 500,
    deepOn: true,
    markets: 5,
    maxCalls: 120,
    ...blanks('term,reviewMax,salesFloor,assumeWeightKg,assumeAdShare'),
  },
  dive: {
    mode: 'asin',
    plat: 'amazon',
    site: 'US',
    supply: true,
    patent: true,
    reviews: true,
    ...blanks('id,linkNote,budgetUsd,temuPrice,sourceKw,sourceImg'),
    ...falses('imageSimilar,buyerQuestions,salesHistory,brandProfile'),
  },
};

function syncFromProfile(profileInfo) {
  const p = profileInfo?.profile;
  const sig = profileSig(p);
  if (!sig || sig === wf.profileSig) return;
  wf.profileSig = sig;
  const usd = Math.max(100, Number(p.capitalCapUsd) || 500);
  Object.assign(wf.bo, {budgetCny: Math.round(usd * USD_CNY_EST), mode: WF_MODES.includes(p.mode) ? p.mode : '铺货'});
  wf.bo.caps['supply-chain'] = Boolean(p.factory);
  wf.cp.capitalCapUsd = usd;
}

function computeBlueoceanCreditState() {
  const estCredits = Number(wf.bo.est?.expectedCredits) || null;
  const rounds = Number(wf.bo.est?.basis?.rounds) || 0;
  const autoCap = estCredits ? roundedCap(estCredits) : null;
  const activeCap = wf.bo.customCapOn ? wf.bo.customCap : autoCap;
  return {
    estCredits,
    rounds,
    autoCap,
    activeCap,
    underFunded: Boolean(wf.bo.customCapOn && estCredits && wf.bo.customCap < estCredits),
  };
}

function updateCoupledBox(root, esc) {
  const box = root.querySelector('#bo-coupled-box');
  if (!box) return;
  const c = computeBlueoceanCreditState();
  const main = c.estCredits ? `预计约 ${c.estCredits.toLocaleString('en-US')} 积分` : '自动按「余额 − 500」封顶';
  const sub = c.estCredits
    ? `基于近 ${c.rounds} 轮同站实跑估算 · 留 500 护栏 · 启动前可取消`
    : '暂无同站历史样本 · 余额不足 500 自动保护不启动';
  const badge = c.underFunded
    ? '<span class="v-chip v-chip-warn">低于预估</span>'
    : `<span class="v-chip v-chip-pass">${c.activeCap ? `封顶 ${c.activeCap.toLocaleString('en-US')}` : '留 500 护栏'}</span>`;
  box.innerHTML = `<div class="coupled-main"><strong>${esc(main)}</strong>${badge}</div><div class="coupled-sub">${esc(sub)}</div>`;
}

let estTimer = 0;
async function refreshBlueoceanEstimate(root, esc, debounce = false) {
  if (debounce) {
    window.clearTimeout(estTimer);
    estTimer = window.setTimeout(() => refreshBlueoceanEstimate(root, esc, false), 280);
    return;
  }
  const seq = ++wf.bo.estSeq;
  try {
    const data = await (
      await fetch(
        `/api/blueocean-estimate?site=${encodeURIComponent(wf.bo.site)}&want=${encodeURIComponent(wf.bo.want)}`,
      )
    )
      .json()
      .catch(() => null);
    if (seq !== wf.bo.estSeq) return;
    wf.bo.est = data?.ok ? data.estimate : null;
    if (wf.bo.est?.expectedCredits && !wf.bo.customCapOn)
      wf.bo.customCap = Math.min(20000, roundedCap(wf.bo.est.expectedCredits));
  } catch {
    if (seq !== wf.bo.estSeq) return;
    wf.bo.est = null;
  }
  updateCoupledBox(root, esc);
}

function renderLiveRibbon(state, esc) {
  if (!state.jobRunning && state.streamMode !== 'done') return '';
  const dots = Array.from(
    {length: 6},
    (_, i) => `<span class="${i < state.activeNode ? 'is-done' : i === state.activeNode ? 'is-active' : ''}"></span>`,
  ).join('');
  const btns =
    state.streamMode === 'done'
      ? '<button type="button" class="btn btn-sm btn-ink" id="btn-lr-readback">让 AI 解读结果</button><button type="button" class="btn btn-sm btn-ghost" id="btn-lr-artifacts">查看选品报告</button>'
      : '<button type="button" class="btn btn-sm btn-ghost" id="btn-lr-console">查看实时日志</button>';
  return `<div class="live-ribbon ${state.jobRunning ? 'is-running' : ''}"><div class="lr-left"><span class="badge ${state.jobRunning ? 'badge-info' : state.streamTone === 'alert' ? 'badge-bad' : 'badge-ok'}">${state.jobRunning ? '运行中' : '已结束'}</span><span>${esc(state.streamTitle || '工作流执行中')}</span><div class="ag-live-dots" style="width:110px">${dots}</div></div><div class="ask-row" style="gap:6px">${btns}</div></div>`;
}

export function renderLauncherView(root, state, actions) {
  const esc = actions.esc;
  syncFromProfile(state.profileInfo);
  if (state.pendingResume) {
    wf.bo.resumeRun = state.pendingResume;
    state.pendingResume = null;
  }
  if (state.pendingDive) {
    Object.assign(wf.dive, {
      mode: 'asin',
      plat: state.pendingDive.platform || 'amazon',
      id: state.pendingDive.asin || '',
      site: state.pendingDive.site || 'US',
    });
    state.pendingDive = null;
  }
  if (state.launcherTab === 'market') {
    state.launcherTab = 'blueocean';
    actions.askAgent?.('', 'insight');
    return;
  }
  if (state.launcherTab === 'select') state.launcherTab = 'crossplatform';
  if (state.launcherTab === 'stage' || state.launcherTab === 'ops') state.launcherTab = 'blueocean';

  const active =
    state.launcherTab === 'dive' ? 'dive' : state.launcherTab === 'crossplatform' ? 'crossplatform' : 'blueocean';
  const resumable = (state.reports || []).filter((r) => r.resumable);
  const redraw = () => renderLauncherView(root, state, actions);
  const profUsd = Math.max(100, Number(state.profileInfo?.profile?.capitalCapUsd) || 500);
  const profCny = Math.round(profUsd * USD_CNY_EST);

  actions.syncNavSub?.();
  const workbenchHtml =
    active === 'blueocean'
      ? buildBlueoceanWorkbench({wf, state, resumable, profCny, esc})
      : active === 'crossplatform'
        ? buildCrossplatformWorkbench({wf, state, profUsd, esc})
        : buildDiveWorkbench({wf, state, profUsd, esc});

  root.innerHTML = `
    <div class="ramp-home studio-shell">
      <header class="rh-header" style="margin-bottom:0">
        <div><div class="rh-crumb">Sorftime · AI 选品工作流</div><h1 class="rh-title">${esc(TAB_TITLES[active])}</h1></div>
        <div class="rh-header-right"><button type="button" class="rh-btn rh-btn-secondary" id="btn-wf-ask-ai">问 AI 帮我配</button></div>
      </header>
      ${renderLiveRibbon(state, esc)}
      <div class="rh-tabs wf-underline-tabs" role="tablist" aria-label="切换选品工作流">
        <button type="button" role="tab" aria-selected="${active === 'blueocean'}" class="rh-tab ${active === 'blueocean' ? 'active' : ''}" data-ltab="blueocean">亚马逊蓝海<span>美/英/德</span></button>
        <button type="button" role="tab" aria-selected="${active === 'crossplatform'}" class="rh-tab ${active === 'crossplatform' ? 'active' : ''}" data-ltab="crossplatform">全平台选品<span>5 平台 33 站</span></button>
        <button type="button" role="tab" aria-selected="${active === 'dive'}" class="rh-tab ${active === 'dive' ? 'active' : ''}" data-ltab="dive">单品核价排雷<span>核价 / 1688</span></button>
      </div>
      ${workbenchHtml}
      ${renderRecentRunsSection(state.reports, wf.showZeroRuns, esc)}
    </div>`;

  const q = (s) => root.querySelector(s);
  const on = (s, ev, fn) => q(s)?.addEventListener(ev, fn);
  const onAll = (s, fn) => root.querySelectorAll(s).forEach((el) => el.addEventListener('click', (e) => fn(el, e)));
  const valOf = (s, fb = '') => (q(s)?.value ?? fb).trim();
  const setVal = (s, v) => {
    const el = q(s);
    if (el) el.value = String(v);
  };
  const onPick = (s, fn) => onAll(s, (b) => (fn(b), actions.tick(), redraw()));

  on('#btn-lr-readback', 'click', () => actions.readbackLastJob?.());
  on('#btn-lr-artifacts', 'click', () => actions.switchTab('artifacts'));
  on('#btn-lr-console', 'click', () => (document.getElementById('console-drawer').hidden = false));
  on('#btn-bp-edit-profile', 'click', () => actions.openProfileModal?.());
  on('#btn-wf-ask-ai', 'click', () => actions.askAgent?.('', 'orchestrator'));
  on('#wf-toggle-zero-runs', 'change', (e) => ((wf.showZeroRuns = Boolean(e.target.checked)), redraw()));
  on('[data-goto-batches]', 'click', () => {
    Object.assign(state, {hubMode: 'batches', reportSubTab: 'batches'});
    actions.switchTab('reports');
  });
  onAll('[data-edit-profile]', () => actions.openProfileModal?.());
  onPick('[data-ltab]', (b) => (state.launcherTab = b.dataset.ltab));
  onAll('[data-run-resume]', (b, e) => (e.stopPropagation(), actions.resumeBlueocean?.(b.dataset.runResume)));
  onAll('[data-run-btn], tr[data-run-open]', (el, e) => {
    if (e.target.closest('[data-run-resume]')) return;
    const p = el.dataset.runBtn || el.dataset.runOpen || '';
    const seedId = el.dataset.runSeed || '';
    if (p || seedId) actions.openReportViewer?.({path: p, seedId});
  });

  if (active === 'blueocean') {
    updateCoupledBox(root, esc);
    refreshBlueoceanEstimate(root, esc);
    const syncBo = () => {
      const [s0, s2] = [q('[data-step-desc="0"]'), q('[data-step-desc="2"]')];
      if (s0)
        s0.textContent = `${wf.bo.directions ? `围绕「${wf.bo.directions}」` : '自动发现方向'}，目标筛出 ${wf.bo.want} 款`;
      if (s2)
        s2.textContent = `按预算 ¥${Number(wf.bo.budgetCny || 0).toLocaleString('en-US')} · ${wf.bo.mode}打法算清头程关税与广告账`;
    };
    onPick('#btn-bo-to-cross', () => (state.launcherTab = 'crossplatform'));
    onPick('[data-bo-site]', (b) => (wf.bo.site = b.dataset.boSite));
    onPick('[data-bo-mode]', (b) => (wf.bo.mode = b.dataset.boMode));
    onPick('[data-bo-cap]', (b) => (wf.bo.caps[b.dataset.boCap] = !wf.bo.caps[b.dataset.boCap]));
    on('#bo-budget', 'input', (e) => ((wf.bo.budgetCny = Math.max(0, Number(e.target.value) || 0)), syncBo()));
    onAll('[data-bo-bset]', (b) => {
      wf.bo.budgetCny = Number(b.dataset.boBset);
      setVal('#bo-budget', wf.bo.budgetCny);
      syncBo();
      actions.tick();
    });
    on('#bo-want', 'input', (e) => {
      wf.bo.want = Math.max(1, Math.min(30, Number(e.target.value) || 1));
      syncBo();
      refreshBlueoceanEstimate(root, esc, true);
    });
    onAll('[data-bo-wset]', (b) => {
      wf.bo.want = Number(b.dataset.boWset);
      setVal('#bo-want', wf.bo.want);
      syncBo();
      refreshBlueoceanEstimate(root, esc, false);
      actions.tick();
    });
    on('#bo-dirs', 'input', (e) => ((wf.bo.directions = e.target.value.trim()), syncBo()));
    onAll('[data-bo-dir]', (b) => {
      wf.bo.directions = b.dataset.boDir;
      setVal('#bo-dirs', wf.bo.directions);
      syncBo();
      actions.tick();
    });
    on('#bo-reuse-sw', 'change', (e) => ((wf.bo.reuse7 = Boolean(e.target.checked)), redraw()));
    on('#bo-custom-sw', 'change', (e) => ((wf.bo.customCapOn = Boolean(e.target.checked)), redraw()));
    on('#bo-resume', 'change', (e) => {
      wf.bo.resumeRun = e.target.value;
      const lbl = q('#bo-resume-val');
      if (lbl) lbl.textContent = e.target.options[e.target.selectedIndex]?.text || e.target.value;
    });
    on('#sl-cap', 'input', (e) => {
      wf.bo.customCap = Number(e.target.value);
      const v = q('#val-cap');
      if (v) v.textContent = wf.bo.customCap.toLocaleString('en-US');
      updateCoupledBox(root, esc);
    });
    on('#btn-bo-launch', 'click', () => {
      const c = computeBlueoceanCreditState();
      const flags = {
        site: wf.bo.site,
        'budget-cny': String(Math.max(1000, Number(wf.bo.budgetCny) || profCny)),
        want: String(Math.max(1, Math.min(30, Number(wf.bo.want) || 3))),
        mode: wf.bo.mode,
        'reuse-days': wf.bo.reuse7 ? '7' : '0',
      };
      if (c.activeCap) flags['credit-budget'] = String(c.activeCap);
      for (const k of Object.keys(wf.bo.caps)) if (wf.bo.caps[k]) flags[k] = '1';
      for (const [sel, key, flag] of [
        ['#bo-rev-max', 'reviewMax', 'review-max'],
        ['#bo-sales-min', 'salesMin', 'sales-min'],
        ['#bo-price-min', 'priceMin', 'price-min'],
        ['#bo-price-max', 'priceMax', 'price-max'],
        ['#bo-dirs', 'directions', 'directions'],
        ['#bo-profile-text', 'profileText', 'profile-text'],
        ['#bo-resume', 'resumeRun', 'resume-run'],
      ]) {
        wf.bo[key] = valOf(sel, wf.bo[key]);
        if (wf.bo[key]) flags[flag] = wf.bo[key];
      }
      actions.requestLaunch({command: 'blueocean', flags});
    });
  } else if (active === 'crossplatform') {
    const keep = () => {
      Object.assign(wf.cp, {
        term: valOf('#cp-term', wf.cp.term),
        want: Math.max(1, Math.min(20, Number(q('#cp-want')?.value) || wf.cp.want)),
        capitalCapUsd: Math.max(50, Number(q('#cp-cap')?.value) || wf.cp.capitalCapUsd),
        markets: Math.max(1, Number(q('#cp-markets')?.value) || wf.cp.markets),
        maxCalls: Math.max(20, Number(q('#cp-max')?.value) || wf.cp.maxCalls),
        reviewMax: valOf('#cp-rev-max', wf.cp.reviewMax),
        salesFloor: valOf('#cp-sales-min', wf.cp.salesFloor),
        assumeWeightKg: valOf('#cp-weight', wf.cp.assumeWeightKg),
        assumeAdShare: valOf('#cp-adshare', wf.cp.assumeAdShare),
      });
    };
    const syncCp = () => {
      const s1 = q('[data-step-desc="1"]');
      if (s1) s1.textContent = `按单品上限 ≤$${wf.cp.capitalCapUsd} 筛除不适配品类`;
    };
    on(
      '#cp-cap',
      'input',
      (e) => ((wf.cp.capitalCapUsd = Math.max(50, Number(e.target.value) || wf.cp.capitalCapUsd)), syncCp()),
    );
    onPick('[data-cp-p]', (b) => {
      keep();
      wf.cp.plat = b.dataset.cpP;
      wf.cp.site = CROSS_PLAT_META[wf.cp.plat].defaultSite;
      wf.cp.preset = CROSS_PLAT_META[wf.cp.plat].strategies[0][0];
    });
    onPick('[data-cp-site]', (b) => (keep(), (wf.cp.site = b.dataset.cpSite)));
    onPick('[data-cp-preset]', (b) => (keep(), (wf.cp.preset = b.dataset.cpPreset)));
    on('#cp-deep-sw', 'change', (e) => (keep(), (wf.cp.deepOn = Boolean(e.target.checked)), redraw()));
    onAll('[data-cp-cset]', (b) => {
      wf.cp.capitalCapUsd = Number(b.dataset.cpCset);
      setVal('#cp-cap', wf.cp.capitalCapUsd);
      syncCp();
      actions.tick();
    });
    onAll('[data-cp-scale]', (b) => {
      const s = CP_SCALES.find((x) => x.key === b.dataset.cpScale);
      if (!s) return;
      Object.assign(wf.cp, {markets: s.markets, maxCalls: s.max});
      setVal('#cp-markets', s.markets);
      setVal('#cp-max', s.max);
      actions.tick();
    });
    onAll('[data-cp-sample]', (b) => {
      wf.cp.term = b.dataset.cpSample;
      setVal('#cp-term', wf.cp.term);
      actions.tick();
    });
    on('#btn-cp-launch', 'click', () => {
      keep();
      const meta = CROSS_PLAT_META[wf.cp.plat] || CROSS_PLAT_META.shopee;
      const strat = meta.strategies.find((s) => s[0] === wf.cp.preset) || meta.strategies[0];
      if (strat[3] && !wf.cp.term) return q('#cp-term')?.focus();
      const flags = {
        platform: wf.cp.plat,
        site: wf.cp.site,
        preset: wf.cp.preset,
        want: String(wf.cp.want),
        deep: wf.cp.deepOn ? String(wf.cp.want) : '0',
        'capital-cap': String(wf.cp.capitalCapUsd),
        markets: String(wf.cp.markets),
        max: String(wf.cp.maxCalls),
      };
      for (const [k, f] of [
        ['term', 'term'],
        ['reviewMax', 'review-max'],
        ['salesFloor', 'sales-floor'],
      ]) {
        if (wf.cp[k]) flags[f] = wf.cp[k];
      }
      if (wf.cp.plat !== 'amazon') {
        if (wf.cp.assumeWeightKg) flags['assume-weight-kg'] = wf.cp.assumeWeightKg;
        if (wf.cp.assumeAdShare) flags['assume-ad-share'] = wf.cp.assumeAdShare;
      }
      actions.requestLaunch({command: 'select', flags});
    });
  } else {
    onPick('[data-dm]', (b) => (wf.dive.mode = b.dataset.dm));
    if (wf.dive.mode === 'source') {
      on('#btn-src-launch', 'click', () => {
        wf.dive.sourceKw = valOf('#src-kw');
        wf.dive.sourceImg = valOf('#src-img');
        if (!wf.dive.sourceKw && !wf.dive.sourceImg) return q('#src-kw')?.focus();
        actions.requestLaunch({
          command: 'dive',
          flags: wf.dive.sourceImg ? {image: wf.dive.sourceImg} : {'source-keyword': wf.dive.sourceKw},
        });
      });
    } else {
      const idInput = q('#dv-id');
      const tryParseLink = async () => {
        const val = valOf('#dv-id');
        if (!/^https?:\/\//i.test(val)) return;
        const parsed = await actions.parseLink?.(val);
        if (parsed?.ok && parsed.id) {
          Object.assign(wf.dive, {
            plat: parsed.platform || wf.dive.plat,
            site: parsed.site || wf.dive.site,
            id: parsed.id,
          });
          wf.dive.linkNote = `已识别 ${CROSS_PLAT_META[wf.dive.plat]?.shortLabel || wf.dive.plat} · ${wf.dive.site} · ${wf.dive.id}`;
          redraw();
        } else if (parsed?.note) {
          wf.dive.linkNote = parsed.note;
          redraw();
        }
      };
      idInput?.addEventListener('input', () => {
        wf.dive.id = idInput.value.trim();
        const s0 = q('[data-step-desc="0"]');
        if (s0) s0.textContent = wf.dive.id ? `目标 ${wf.dive.id} · 售价、销量与类目` : '待粘贴链接或编号';
      });
      idInput?.addEventListener('blur', tryParseLink);
      idInput?.addEventListener('paste', () => window.setTimeout(tryParseLink, 40));
      onPick('[data-dv-p]', (b) => {
        wf.dive.plat = b.dataset.dvP;
        const next = (CROSS_PLAT_META[wf.dive.plat] || CROSS_PLAT_META.amazon).diveSites;
        if (!next.includes(wf.dive.site)) wf.dive.site = wf.dive.plat === 'shopee' ? 'SG' : 'US';
      });
      onPick('[data-dv-site]', (b) => ((wf.dive.id = valOf('#dv-id', wf.dive.id)), (wf.dive.site = b.dataset.dvSite)));
      onPick('[data-dv-pick]', (b) =>
        Object.assign(wf.dive, {plat: 'amazon', id: b.dataset.dvPick, site: b.dataset.dvPsite || 'US', linkNote: ''}),
      );
      onPick('[data-dv-sw]', (b) => (wf.dive[b.dataset.dvSw] = !wf.dive[b.dataset.dvSw]));
      on('#btn-dv-launch', 'click', () => {
        wf.dive.id = valOf('#dv-id');
        wf.dive.budgetUsd = valOf('#dv-budget');
        if (!wf.dive.id) return idInput?.focus();
        const flags = {platform: wf.dive.plat, site: wf.dive.site, id: wf.dive.id};
        if (wf.dive.budgetUsd) flags.budget = wf.dive.budgetUsd;
        for (const [k, f] of [
          ['supply', 'no-supply'],
          ['patent', 'no-patent'],
          ['reviews', 'no-reviews'],
        ]) {
          if (!wf.dive[k]) flags[f] = true;
        }
        if (wf.dive.plat === 'amazon') for (const [k, f] of DEPTH_DIVE_EXTRAS) if (wf.dive[k]) flags[f] = true;
        if (wf.dive.plat === 'temu' && (wf.dive.temuPrice = valOf('#dv-temu')))
          flags['temu-supply-price'] = wf.dive.temuPrice;
        actions.requestLaunch({command: 'dive', flags});
      });
    }
  }
}
