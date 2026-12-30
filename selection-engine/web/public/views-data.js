// views-data.js — 设置与连接（委派对话式 AI 配置助手）+ 实盘登记抽屉
import {renderSetupChatView} from './views-setup-chat.js';

const CHEV_SVG =
  '<svg class="ramp-select-chev" viewBox="0 0 12 12" width="11" height="11" fill="none" aria-hidden="true"><path d="M2.5 4.25 6 7.75l3.5-3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function rampSelectHtml({id, name, value, options, esc}) {
  const cur = options.find((o) => o[0] === value) || options[0];
  return `
    <div class="ramp-select">
      <span class="ramp-select-val" data-sel-val="${esc(id)}">${esc(cur[1])}</span>${CHEV_SVG}
      <select class="rh-sel-native" id="${esc(id)}" name="${esc(name)}">
        ${options.map(([v, t]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}
      </select>
    </div>`;
}

export function renderConfigView(root, state, actions) {
  return renderSetupChatView(root, state, actions);
}

export function renderOutcomeDrawerForm(form, rec, stages, esc, {onCancel, onSubmit}) {
  const stageOpts = stages.map((st) => [st.key, st.label]);
  const gradeOpts = [
    ['', '未定'],
    ['A', 'A 级'],
    ['B', 'B 级'],
    ['C', 'C 级'],
  ];
  form.innerHTML = `
    <div class="form-grid">
      <div class="field"><label for="oc-asin">ASIN</label><input class="input mono" id="oc-asin" name="asin" required value="${esc(rec.asin || '')}" /></div>
      <div class="field"><label for="oc-stage">阶段</label>${rampSelectHtml({id: 'oc-stage', name: 'stage', value: rec.stage || stageOpts[0]?.[0] || '', options: stageOpts, esc})}</div>
      <div class="field"><label for="oc-grade">等级</label>${rampSelectHtml({id: 'oc-grade', name: 'grade', value: rec.predicted?.grade || '', options: gradeOpts, esc})}</div>
      <div class="field"><label for="oc-title">品名</label><input class="input" id="oc-title" name="title" value="${esc(rec.title || '')}" /></div>
      <div class="field"><label for="oc-landed">到岸 ($)</label><input class="input mono" id="oc-landed" name="realLandedUsd" type="number" step="0.01" value="${rec.actual?.realLandedUsd ?? ''}" /></div>
      <div class="field"><label for="oc-profit">月净利 ($)</label><input class="input mono" id="oc-profit" name="monthlyNetProfitUsd" type="number" step="0.01" value="${rec.actual?.monthlyNetProfitUsd ?? ''}" /></div>
    </div>
    <input class="input" id="oc-note" name="note" value="${esc(rec.note || '')}" placeholder="备注（可选）" />
    <div style="display:flex;justify-content:flex-end;gap:7px;padding-top:8px;border-top:1px solid var(--border-soft)">
      <button class="btn btn-ghost" type="button" id="oc-cancel">取消</button>
      <button class="btn btn-primary" type="submit">保存</button>
    </div>
  `;
  form.querySelectorAll('select.rh-sel-native').forEach((sel) => {
    sel.addEventListener('change', () => {
      const span = form.querySelector(`[data-sel-val="${sel.id}"]`);
      if (span) span.textContent = sel.options[sel.selectedIndex]?.text || sel.value;
    });
  });
  form.querySelector('#oc-cancel').onclick = onCancel;
  form.onsubmit = onSubmit;
}
