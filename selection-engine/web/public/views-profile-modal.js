// views-profile-modal.js — 1:1 Ramp 全局共享「卖家能力画像」弹窗（零原生粗箭头，一次保存全端共用）

const CHEV_SVG =
  '<svg class="ramp-select-chev" viewBox="0 0 12 12" width="11" height="11" fill="none" aria-hidden="true"><path d="M2.5 4.25 6 7.75l3.5-3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const TIERS = [
  {usd: 500, label: '试水 ≤$500', sub: '轻小件 / 无认证'},
  {usd: 2000, label: '小卖 $2,000', sub: '精铺测 3–5 款'},
  {usd: 5000, label: '中卖 $5,000', sub: '可备货中高客单'},
  {usd: 15000, label: '大卖 $15,000', sub: '规模化 / 品牌化'},
];

const MODES = ['铺货', '精铺', '精品', '品牌化'];
const PLATS = ['amazon', 'tiktok', 'temu', 'shopee', 'walmart'];

function rampSelectHtml({id, value, options, esc}) {
  const cur = options.find((o) => o[0] === value) || options[0];
  return `
    <div class="ramp-select">
      <span class="ramp-select-val" data-sel-val="${esc(id)}">${esc(cur[1])}</span>${CHEV_SVG}
      <select class="rh-sel-native" id="${esc(id)}">
        ${options.map(([v, t]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}
      </select>
    </div>`;
}

export function renderProfileModal(modal, info, esc, {onSave, onReset}) {
  const p = info?.profile || {};
  const currentUsd = Number(p.capitalCapUsd) || 500;
  const currentMode = p.mode || '铺货';
  const currentPlat = p.platform || 'amazon';
  const body = modal.querySelector('#profile-modal-body');

  body.innerHTML = `
    <div class="field" style="gap:13px">
      <div class="simple-label">首批商业预算（决定可触达客单价与认证门槛）</div>
      <div class="profile-tier-grid">
        ${TIERS.map(
          (t) =>
            `<button type="button" class="tier-card ${currentUsd === t.usd ? 'active' : ''}" data-pm-usd="${t.usd}"><strong>${t.label}</strong><span>${t.sub}</span></button>`,
        ).join('')}
      </div>
      <div class="form-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <label class="simple-label">自定义预算（美元 USD）<input class="input mono" id="pm-usd" type="number" min="100" step="100" value="${esc(currentUsd)}" /></label>
        <div class="field"><label for="pm-mode">偏好打法</label>${rampSelectHtml({id: 'pm-mode', value: currentMode, options: MODES.map((m) => [m, m]), esc})}</div>
        <div class="field"><label for="pm-plat">常用平台</label>${rampSelectHtml({id: 'pm-plat', value: currentPlat, options: PLATS.map((k) => [k, k]), esc})}</div>
        <label class="simple-label">常用站点<input class="input mono" id="pm-site" value="${esc(p.site || 'US')}" placeholder="US / GB / DE / JP / SG" /></label>
      </div>
      <div class="tile-row-3">
        <label class="switch-row profile-sw"><span>有工厂 / 供应链</span><input class="apple-switch" type="checkbox" id="pm-factory" ${p.factory ? 'checked' : ''} /></label>
        <label class="switch-row profile-sw"><span>有自有品牌</span><input class="apple-switch" type="checkbox" id="pm-brand" ${p.ownBrand ? 'checked' : ''} /></label>
        <label class="switch-row profile-sw"><span>有品牌授权</span><input class="apple-switch" type="checkbox" id="pm-auth" ${p.brandAuthorized ? 'checked' : ''} /></label>
      </div>
      ${
        info?.reasons?.length
          ? `<div class="outcome-preview"><div class="op-title">当前生效的硬门策略（${esc(info.tier?.label || '新手')}）</div>${info.reasons.map((r) => `<div class="op-item">${esc(r)}</div>`).join('')}</div>`
          : ''
      }
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:10px;border-top:1px solid var(--border-soft)">
        <button type="button" class="btn btn-link-quiet btn-sm" id="pm-reset">恢复默认画像</button>
        <div style="display:flex;gap:7px">
          <button type="button" class="btn btn-ghost" id="pm-cancel">取消</button>
          <button type="button" class="btn btn-primary" id="pm-save">保存并全端共享</button>
        </div>
      </div>
    </div>
  `;

  body.querySelectorAll('select.rh-sel-native').forEach((sel) => {
    sel.addEventListener('change', () => {
      const span = body.querySelector(`[data-sel-val="${sel.id}"]`);
      if (span) span.textContent = sel.options[sel.selectedIndex]?.text || sel.value;
    });
  });
  body.querySelectorAll('[data-pm-usd]').forEach((b) =>
    b.addEventListener('click', () => {
      body.querySelectorAll('[data-pm-usd]').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      body.querySelector('#pm-usd').value = b.dataset.pmUsd;
    }),
  );
  body.querySelector('#pm-usd')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    body
      .querySelectorAll('[data-pm-usd]')
      .forEach((x) => x.classList.toggle('active', Number(x.dataset.pmUsd) === val));
  });
  body.querySelector('#pm-cancel').onclick = () => modal.close();
  body.querySelector('#pm-reset').onclick = async () => {
    await onReset();
    modal.close();
  };
  body.querySelector('#pm-save').onclick = async () => {
    await onSave({
      capitalCapUsd: Number(body.querySelector('#pm-usd').value) || 500,
      mode: body.querySelector('#pm-mode').value,
      platform: body.querySelector('#pm-plat').value,
      site: (body.querySelector('#pm-site').value || 'US').trim().toUpperCase(),
      factory: body.querySelector('#pm-factory').checked,
      ownBrand: body.querySelector('#pm-brand').checked,
      brandAuthorized: body.querySelector('#pm-auth').checked,
    });
    modal.close();
  };
  modal.showModal();
}
