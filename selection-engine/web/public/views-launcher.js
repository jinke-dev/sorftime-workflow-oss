// views-launcher.js — 画像驱动 + 自由输入 + 5 平台真多智能体闭环流水线（逻辑与事件绑定；HTML 构建器见 launcher-meta.js）
import {
  AGENT_BRIDGE_ITEMS,
  CLI_DIVE_EXTRAS,
  CP_SCALES,
  CROSS_PLAT_META,
  WF_MODES,
  buildBlueoceanWorkbench,
  buildCrossplatformWorkbench,
  buildDiveWorkbench,
  renderRecentRunsSection,
} from './launcher-meta.js';

const USD_CNY_EST = 7.2;
const roundedCap = (n) => Math.max(500, Math.ceil(Number(n) / 100) * 100);
const profileSignature = (p) =>
  p ? `${p.capitalCapUsd}|${p.mode}|${p.factory ? 1 : 0}|${p.ownBrand ? 1 : 0}|${p.brandAuthorized ? 1 : 0}` : '';

const wf = {
  profileSig: '',
  bo: {
    site: 'US',
    mode: '铺货',
    budgetCny: 3600,
    want: 3,
    reuse7: true,
    customCapOn: false,
    customCap: 3500,
    profileText: '',
    reviewMax: '',
    salesMin: '',
    priceMin: '',
    priceMax: '',
    est: null,
    estSeq: 0,
    caps: {},
    directions: '',
    resumeRun: '',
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
    term: '',
    reviewMax: '',
    salesFloor: '',
    assumeWeightKg: '',
    assumeAdShare: '',
  },
  dive: {
    mode: 'asin',
    plat: 'amazon',
    site: 'US',
    id: '',
    linkNote: '',
    budgetUsd: '',
    temuPrice: '',
    sourceKw: '',
    sourceImg: '',
    supply: true,
    patent: true,
    reviews: true,
    imageSimilar: false,
    buyerQuestions: false,
    salesHistory: false,
    brandProfile: false,
  },
};

function syncFromProfile(profileInfo) {
  const p = profileInfo?.profile;
  const sig = profileSignature(p);
  if (!sig || sig === wf.profileSig) return;
  wf.profileSig = sig;
  const usd = Math.max(100, Number(p.capitalCapUsd) || 500);
  wf.bo.budgetCny = Math.round(usd * USD_CNY_EST);
  wf.bo.mode = WF_MODES.includes(p.mode) ? p.mode : '铺货';
  wf.bo.caps['supply-chain'] = Boolean(p.factory);
  wf.cp.capitalCapUsd = usd;
}

function computeBlueoceanCreditState() {
  const estCredits = Number(wf.bo.est?.expectedCredits) || null;
  const rounds = Number(wf.bo.est?.basis?.rounds) || 0;
  const autoCap = estCredits ? roundedCap(estCredits) : null;
  const activeCap = wf.bo.customCapOn ? wf.bo.customCap : autoCap;
  const underFunded = Boolean(wf.bo.customCapOn && estCredits && wf.bo.customCap < estCredits);
  return {estCredits, rounds, autoCap, activeCap, underFunded};
}

function updateCoupledBox(root, esc) {
  const box = root.querySelector('#bo-coupled-box');
  const pill = root.querySelector('#bo-cap-pill');
  if (!box) return;
  const c = computeBlueoceanCreditState();
  const mainText = c.estCredits ? `约消耗 ${c.estCredits.toLocaleString('en-US')} 积分` : '自动留 500 积分保底';
  const subText = c.estCredits
    ? `按近 ${c.rounds} 次实跑估算 · 执行前可取消`
    : '暂无同站历史样本 · 自动按「余额 − 500」封顶';
  const badge = c.underFunded
    ? '<span class="v-chip v-chip-warn">低于预估</span>'
    : c.activeCap
      ? `<span class="v-chip v-chip-pass">封顶 ${c.activeCap.toLocaleString('en-US')}</span>`
      : '<span class="v-chip v-chip-pass">留 500 护栏</span>';
  box.innerHTML = `<div class="coupled-main"><strong>${esc(mainText)}</strong>${badge}</div><div class="coupled-sub">${esc(subText)}</div>`;
  if (pill) pill.textContent = c.activeCap ? `上限 ${c.activeCap.toLocaleString('en-US')} 积分` : '留 500 保底';
}

let estTimer = 0;
async function refreshBlueoceanEstimate(root, esc, debounce = false) {
  if (debounce) {
    window.clearTimeout(estTimer);
    estTimer = window.setTimeout(() => refreshBlueoceanEstimate(root, esc, false), 280);
    return;
  }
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
  updateCoupledBox(root, esc);
}

function renderLiveRibbon(state, esc) {
  if (!state.jobRunning && state.streamMode !== 'done') return '';
  const dots = Array.from(
    {length: 6},
    (_, i) => `<span class="${i < state.activeNode ? 'is-done' : i === state.activeNode ? 'is-active' : ''}"></span>`,
  ).join('');
  return `
    <div class="live-ribbon ${state.jobRunning ? 'is-running' : ''}">
      <div class="lr-left">
        <span class="badge ${state.jobRunning ? 'badge-info' : state.streamTone === 'alert' ? 'badge-bad' : 'badge-ok'}">${state.jobRunning ? '运行中' : '已结束'}</span>
        <span>${esc(state.streamTitle || '流水线执行中')}</span>
        <div class="ag-live-dots" style="width:110px">${dots}</div>
      </div>
      <div class="ask-row" style="gap:6px">
        ${state.streamMode === 'done' ? '<button type="button" class="btn btn-sm btn-primary" id="btn-lr-readback">让 Agent 解读结果</button><button type="button" class="btn btn-sm btn-ghost" id="btn-lr-artifacts">打开分析档案</button>' : '<button type="button" class="btn btn-sm btn-ghost" id="btn-lr-console">查看实时日志</button>'}
      </div>
    </div>`;
}

export function renderLauncherView(root, state, actions) {
  const esc = actions.esc;
  syncFromProfile(state.profileInfo);
  if (state.pendingResume) {
    wf.bo.resumeRun = state.pendingResume;
    state.pendingResume = null;
  }
  if (state.pendingDive) {
    wf.dive.mode = 'asin';
    wf.dive.plat = state.pendingDive.platform || 'amazon';
    wf.dive.id = state.pendingDive.asin || '';
    wf.dive.site = state.pendingDive.site || 'US';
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
        <div>
          <div class="rh-crumb">Sorftime · Multi-Agent Orchestration</div>
          <h1 class="rh-title">自动流水线</h1>
        </div>
        <div class="rh-header-right">
          <button type="button" class="rh-btn rh-btn-secondary" id="btn-ab-heartbeat">0 积分系统体检</button>
          <button type="button" class="rh-btn rh-btn-secondary" id="btn-wf-ask-ai">召唤 Agent 团队</button>
        </div>
      </header>
      ${renderLiveRibbon(state, esc)}
      <div class="rh-tabs wf-underline-tabs" role="tablist" aria-label="选择编排通道">
        <button type="button" role="tab" aria-selected="${active === 'blueocean'}" class="rh-tab ${active === 'blueocean' ? 'active' : ''}" data-ltab="blueocean">蓝海全自动编排<span>美/英/德 6 关</span></button>
        <button type="button" role="tab" aria-selected="${active === 'crossplatform'}" class="rh-tab ${active === 'crossplatform' ? 'active' : ''}" data-ltab="crossplatform">5 平台策略编排<span>33 站闭环</span></button>
        <button type="button" role="tab" aria-selected="${active === 'dive'}" class="rh-tab ${active === 'dive' ? 'active' : ''}" data-ltab="dive">单品深挖与 1688 寻源<span>CLI 深检</span></button>
      </div>
      ${workbenchHtml}
      <div class="agent-bridge-bar">
        <span class="ab-label">协同切换 Agent：</span>
        <div class="ab-left">${AGENT_BRIDGE_ITEMS.map(([id, label]) => `<button type="button" class="hero-chip" data-ab-agent="${id}">${label}</button>`).join('')}</div>
      </div>
      ${renderRecentRunsSection(state.reports, esc)}
    </div>`;

  // Global bindings
  root.querySelector('#btn-lr-readback')?.addEventListener('click', () => actions.readbackLastJob?.());
  root.querySelector('#btn-lr-artifacts')?.addEventListener('click', () => actions.switchTab('artifacts'));
  root.querySelector('#btn-lr-console')?.addEventListener('click', () => {
    document.getElementById('console-drawer').hidden = false;
  });
  root.querySelector('#btn-bp-edit-profile')?.addEventListener('click', () => actions.openProfileModal?.());
  root.querySelectorAll('[data-ltab]').forEach((b) =>
    b.addEventListener('click', () => {
      state.launcherTab = b.dataset.ltab;
      actions.tick();
      redraw();
    }),
  );
  root.querySelector('#btn-wf-ask-ai').addEventListener('click', () => actions.askAgent?.('', 'orchestrator'));
  root
    .querySelectorAll('[data-ab-agent]')
    .forEach((b) => b.addEventListener('click', () => actions.askAgent?.('', b.dataset.abAgent)));
  root
    .querySelector('#btn-ab-heartbeat')
    .addEventListener('click', () => actions.startDirect({command: 'heartbeat', flags: {}}));
  root.querySelector('[data-goto-batches]')?.addEventListener('click', () => {
    state.hubMode = 'batches';
    actions.switchTab('reports');
  });
  root.querySelectorAll('[data-run-resume]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      actions.resumeBlueocean?.(b.dataset.runResume);
    }),
  );
  root.querySelectorAll('[data-run-btn], tr[data-run-open]').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-run-resume]')) return;
      const p = el.dataset.runBtn || el.dataset.runOpen || '';
      const seedId = el.dataset.runSeed || '';
      if (p || seedId) actions.openReportViewer?.({path: p, seedId});
    }),
  );

  // Channel-specific bindings
  if (active === 'blueocean') {
    updateCoupledBox(root, esc);
    refreshBlueoceanEstimate(root, esc);
    const syncPill = () => {
      const el = root.querySelector('#bo-pill-summary');
      if (el) el.textContent = `¥${Number(wf.bo.budgetCny || 0).toLocaleString('en-US')} · ${wf.bo.want} 个`;
    };
    root.querySelector('#btn-bo-to-cross')?.addEventListener('click', () => {
      state.launcherTab = 'crossplatform';
      actions.tick();
      redraw();
    });
    root.querySelectorAll('[data-bo-site]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.site = b.dataset.boSite;
        actions.tick();
        redraw();
      }),
    );
    root.querySelectorAll('[data-bo-mode]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.mode = b.dataset.boMode;
        actions.tick();
        redraw();
      }),
    );
    root.querySelector('#bo-budget')?.addEventListener('input', (e) => {
      wf.bo.budgetCny = Math.max(0, Number(e.target.value) || 0);
      syncPill();
    });
    root.querySelectorAll('[data-bo-bset]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.budgetCny = Number(b.dataset.boBset);
        const inp = root.querySelector('#bo-budget');
        if (inp) inp.value = String(wf.bo.budgetCny);
        syncPill();
        actions.tick();
      }),
    );
    root.querySelector('#bo-want')?.addEventListener('input', (e) => {
      wf.bo.want = Math.max(1, Math.min(30, Number(e.target.value) || 1));
      syncPill();
      refreshBlueoceanEstimate(root, esc, true);
    });
    root.querySelectorAll('[data-bo-wset]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.want = Number(b.dataset.boWset);
        const inp = root.querySelector('#bo-want');
        if (inp) inp.value = String(wf.bo.want);
        syncPill();
        refreshBlueoceanEstimate(root, esc, false);
        actions.tick();
      }),
    );
    root.querySelector('#bo-reuse-sw')?.addEventListener('change', (e) => {
      wf.bo.reuse7 = Boolean(e.target.checked);
      redraw();
    });
    root.querySelector('#bo-resume')?.addEventListener('change', (e) => {
      wf.bo.resumeRun = e.target.value;
      const lbl = root.querySelector('#bo-resume-val');
      if (lbl) lbl.textContent = e.target.options[e.target.selectedIndex]?.text || e.target.value;
    });
    root.querySelectorAll('[data-bo-dir]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.directions = b.dataset.boDir;
        const inp = root.querySelector('#bo-dirs');
        if (inp) inp.value = wf.bo.directions;
        actions.tick();
      }),
    );
    root.querySelectorAll('[data-bo-cap]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.bo.caps[b.dataset.boCap] = !wf.bo.caps[b.dataset.boCap];
        actions.tick();
        redraw();
      }),
    );
    root.querySelector('#bo-custom-sw')?.addEventListener('change', (e) => {
      wf.bo.customCapOn = Boolean(e.target.checked);
      redraw();
    });
    root.querySelector('#sl-cap')?.addEventListener('input', (e) => {
      wf.bo.customCap = Number(e.target.value);
      const v = root.querySelector('#val-cap');
      if (v) v.textContent = wf.bo.customCap.toLocaleString('en-US');
      updateCoupledBox(root, esc);
    });
    root.querySelector('#btn-bo-launch')?.addEventListener('click', () => {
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
      ]) {
        const val = (root.querySelector(sel)?.value ?? wf.bo[key]).trim();
        wf.bo[key] = val;
        if (val) flags[flag] = val;
      }
      const dirs = (root.querySelector('#bo-dirs')?.value || '').trim();
      const ptxt = (root.querySelector('#bo-profile-text')?.value || '').trim();
      const resume = (root.querySelector('#bo-resume')?.value || '').trim();
      wf.bo.directions = dirs;
      wf.bo.profileText = ptxt;
      wf.bo.resumeRun = resume;
      if (dirs) flags.directions = dirs;
      if (ptxt) flags['profile-text'] = ptxt;
      if (resume) flags['resume-run'] = resume;
      actions.requestLaunch({command: 'blueocean', flags});
    });
  } else if (active === 'crossplatform') {
    const keep = () => {
      wf.cp.term = (root.querySelector('#cp-term')?.value ?? wf.cp.term).trim();
      wf.cp.want = Math.max(1, Math.min(20, Number(root.querySelector('#cp-want')?.value) || wf.cp.want));
      wf.cp.capitalCapUsd = Math.max(50, Number(root.querySelector('#cp-cap')?.value) || wf.cp.capitalCapUsd);
      wf.cp.markets = Math.max(1, Number(root.querySelector('#cp-markets')?.value) || wf.cp.markets);
      wf.cp.maxCalls = Math.max(20, Number(root.querySelector('#cp-max')?.value) || wf.cp.maxCalls);
      wf.cp.reviewMax = (root.querySelector('#cp-rev-max')?.value ?? wf.cp.reviewMax).trim();
      wf.cp.salesFloor = (root.querySelector('#cp-sales-min')?.value ?? wf.cp.salesFloor).trim();
      wf.cp.assumeWeightKg = (root.querySelector('#cp-weight')?.value ?? wf.cp.assumeWeightKg).trim();
      wf.cp.assumeAdShare = (root.querySelector('#cp-adshare')?.value ?? wf.cp.assumeAdShare).trim();
    };
    root.querySelectorAll('[data-cp-p]').forEach((b) =>
      b.addEventListener('click', () => {
        keep();
        wf.cp.plat = b.dataset.cpP;
        wf.cp.site = CROSS_PLAT_META[wf.cp.plat].defaultSite;
        wf.cp.preset = CROSS_PLAT_META[wf.cp.plat].strategies[0][0];
        actions.tick();
        redraw();
      }),
    );
    root.querySelectorAll('[data-cp-site]').forEach((b) =>
      b.addEventListener('click', () => {
        keep();
        wf.cp.site = b.dataset.cpSite;
        actions.tick();
        redraw();
      }),
    );
    root.querySelectorAll('[data-cp-preset]').forEach((b) =>
      b.addEventListener('click', () => {
        keep();
        wf.cp.preset = b.dataset.cpPreset;
        actions.tick();
        redraw();
      }),
    );
    root.querySelector('#cp-deep-sw')?.addEventListener('change', (e) => {
      keep();
      wf.cp.deepOn = Boolean(e.target.checked);
      redraw();
    });
    root.querySelectorAll('[data-cp-cset]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.cp.capitalCapUsd = Number(b.dataset.cpCset);
        const inp = root.querySelector('#cp-cap');
        if (inp) inp.value = String(wf.cp.capitalCapUsd);
        actions.tick();
      }),
    );
    root.querySelectorAll('[data-cp-scale]').forEach((b) =>
      b.addEventListener('click', () => {
        const s = CP_SCALES.find((x) => x.key === b.dataset.cpScale);
        if (!s) return;
        wf.cp.markets = s.markets;
        wf.cp.maxCalls = s.max;
        const m = root.querySelector('#cp-markets');
        const mx = root.querySelector('#cp-max');
        if (m) m.value = String(s.markets);
        if (mx) mx.value = String(s.max);
        actions.tick();
      }),
    );
    root.querySelectorAll('[data-cp-sample]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.cp.term = b.dataset.cpSample;
        const inp = root.querySelector('#cp-term');
        if (inp) inp.value = wf.cp.term;
        actions.tick();
      }),
    );
    root.querySelector('#btn-cp-launch')?.addEventListener('click', () => {
      keep();
      const meta = CROSS_PLAT_META[wf.cp.plat] || CROSS_PLAT_META.shopee;
      const activeStrat = meta.strategies.find((s) => s[0] === wf.cp.preset) || meta.strategies[0];
      if (activeStrat[4] && !wf.cp.term) return root.querySelector('#cp-term')?.focus();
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
      if (wf.cp.term) flags.term = wf.cp.term;
      if (wf.cp.reviewMax) flags['review-max'] = wf.cp.reviewMax;
      if (wf.cp.salesFloor) flags['sales-floor'] = wf.cp.salesFloor;
      if (wf.cp.plat !== 'amazon' && wf.cp.assumeWeightKg) flags['assume-weight-kg'] = wf.cp.assumeWeightKg;
      if (wf.cp.plat !== 'amazon' && wf.cp.assumeAdShare) flags['assume-ad-share'] = wf.cp.assumeAdShare;
      actions.requestLaunch({command: 'select', flags});
    });
  } else {
    root.querySelectorAll('[data-dm]').forEach((b) =>
      b.addEventListener('click', () => {
        wf.dive.mode = b.dataset.dm;
        actions.tick();
        redraw();
      }),
    );
    if (wf.dive.mode === 'source') {
      root.querySelector('#btn-src-launch')?.addEventListener('click', () => {
        wf.dive.sourceKw = (root.querySelector('#src-kw')?.value || '').trim();
        wf.dive.sourceImg = (root.querySelector('#src-img')?.value || '').trim();
        if (!wf.dive.sourceKw && !wf.dive.sourceImg) return root.querySelector('#src-kw')?.focus();
        actions.requestLaunch({
          command: 'dive',
          flags: wf.dive.sourceImg ? {image: wf.dive.sourceImg} : {'source-keyword': wf.dive.sourceKw},
        });
      });
    } else {
      const idInput = root.querySelector('#dv-id');
      const tryParseLink = async () => {
        const val = (idInput?.value || '').trim();
        if (!/^https?:\/\//i.test(val)) return;
        const parsed = await actions.parseLink?.(val);
        if (parsed?.ok && parsed.id) {
          wf.dive.plat = parsed.platform || wf.dive.plat;
          if (parsed.site) wf.dive.site = parsed.site;
          wf.dive.id = parsed.id;
          wf.dive.linkNote = `已识别 ${CROSS_PLAT_META[wf.dive.plat]?.shortLabel || wf.dive.plat} · ${wf.dive.site} · ${wf.dive.id}`;
          redraw();
        } else if (parsed?.note) {
          wf.dive.linkNote = parsed.note;
          redraw();
        }
      };
      idInput?.addEventListener('blur', tryParseLink);
      idInput?.addEventListener('paste', () => window.setTimeout(tryParseLink, 40));
      root.querySelectorAll('[data-dv-p]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive.plat = b.dataset.dvP;
          const next = (CROSS_PLAT_META[wf.dive.plat] || CROSS_PLAT_META.amazon).diveSites;
          if (!next.includes(wf.dive.site)) wf.dive.site = wf.dive.plat === 'shopee' ? 'SG' : 'US';
          actions.tick();
          redraw();
        }),
      );
      root.querySelectorAll('[data-dv-site]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive.id = (idInput?.value ?? wf.dive.id).trim();
          wf.dive.site = b.dataset.dvSite;
          actions.tick();
          redraw();
        }),
      );
      root.querySelectorAll('[data-dv-pick]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive.plat = 'amazon';
          wf.dive.id = b.dataset.dvPick;
          wf.dive.site = b.dataset.dvPsite || 'US';
          wf.dive.linkNote = '';
          actions.tick();
          redraw();
        }),
      );
      root.querySelectorAll('[data-dv-sw]').forEach((b) =>
        b.addEventListener('click', () => {
          wf.dive[b.dataset.dvSw] = !wf.dive[b.dataset.dvSw];
          actions.tick();
          redraw();
        }),
      );
      root.querySelector('#btn-dv-launch')?.addEventListener('click', () => {
        wf.dive.id = (idInput?.value || '').trim();
        wf.dive.budgetUsd = (root.querySelector('#dv-budget')?.value || '').trim();
        if (!wf.dive.id) return idInput?.focus();
        const flags = {platform: wf.dive.plat, site: wf.dive.site, id: wf.dive.id};
        if (wf.dive.budgetUsd) flags.budget = wf.dive.budgetUsd;
        if (!wf.dive.supply) flags['no-supply'] = true;
        if (!wf.dive.patent) flags['no-patent'] = true;
        if (!wf.dive.reviews) flags['no-reviews'] = true;
        if (wf.dive.plat === 'amazon') for (const [k, f] of CLI_DIVE_EXTRAS) if (wf.dive[k]) flags[f] = true;
        if (wf.dive.plat === 'temu') {
          const tp = (root.querySelector('#dv-temu')?.value || '').trim();
          wf.dive.temuPrice = tp;
          if (tp) flags['temu-supply-price'] = tp;
        }
        actions.requestLaunch({command: 'dive', flags});
      });
    }
  }
}
