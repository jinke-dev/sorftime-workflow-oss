// views-data.js — 带实图缩略图的记分牌 / 拓扑设置中心 / 结果登记抽屉（苹果圆润无文字墙）

const thumbHtml = (img, asin, esc) =>
  img
    ? `<span class="watch-thumb"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(img)}" alt="${esc(asin)}" data-fb="${esc(asin)}" /></span>`
    : `<span class="watch-thumb"><span class="watch-thumb-empty">${esc(String(asin || '').slice(-4) || '—')}</span></span>`;

function wireThumbFallback(root) {
  root.querySelectorAll('img[data-fb]').forEach((img) => {
    img.addEventListener(
      'error',
      () => {
        const sp = document.createElement('span');
        sp.className = 'watch-thumb-empty';
        sp.textContent = String(img.dataset.fb || '').slice(-4) || '—';
        img.replaceWith(sp);
      },
      {once: true},
    );
  });
}

export function renderScoreboardView(root, state, actions) {
  const esc = actions.esc;
  const sb = state.scoreboard || {summary: {}, watchlist: []};
  const s = sb.summary || {};
  const records = s.records || [];
  const labelMap = Object.fromEntries((state.catalog?.outcomeStages || []).map((x) => [x.key, x.label]));
  const countStage = (k) => records.filter((r) => r.stage === k).length;
  const funnel = [
    ['观察', s.watchlistTotal ?? 0],
    ['拿样', countStage('sampling')],
    ['下单', countStage('ordered')],
    ['上架', countStage('listed')],
    ['盈利', countStage('profitable')],
  ];

  root.innerHTML = `
    <div class="studio-shell">
      <div class="kpi-grid">
        <div class="spotlight-card"><div class="kpi-label">观察名单</div><div class="kpi-value">${s.watchlistTotal ?? 0}</div></div>
        <div class="spotlight-card"><div class="kpi-label">跟踪记录</div><div class="kpi-value">${s.trackedCount ?? 0}</div></div>
        <div class="spotlight-card"><div class="kpi-label">闭环样本</div><div class="kpi-value">${s.closedCount ?? 0} / ${s.minClosed ?? 5}</div></div>
        <div class="spotlight-card"><div class="kpi-label">真实胜率</div><div class="kpi-value">${s.winRatePct == null ? '待积累' : `${s.winRatePct}%`}</div></div>
      </div>

      <div class="funnel-bar">
        ${funnel.map(([lbl, n]) => `<div class="funnel-step"><span>${lbl}</span><strong>${n}</strong></div>`).join('')}
      </div>

      <section class="spotlight-card">
        <div class="section-head">
          <h2>真实结果</h2>
          <div class="subtabs">
            <button class="btn btn-sm btn-ghost" id="btn-sb-baseline" type="button">更新基线</button>
            <button class="btn btn-sm btn-ghost" id="btn-sb-report" type="button">重出报告</button>
            <button class="btn btn-sm btn-primary" id="btn-sb-add" type="button">＋ 登记</button>
          </div>
        </div>
        ${
          records.length
            ? `<div class="card-grid-3">${records
                .map(
                  (r) => `
              <div class="item-glass-card">
                <div class="watch-card-row">
                  ${thumbHtml(r.image, r.asin, esc)}
                  <div style="min-width:0;flex:1">
                    <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
                      <span class="v-chip">${esc(r.asin)}</span>
                      <span class="badge ${r.stage === 'profitable' ? 'badge-ok' : r.stage === 'loss' || r.stage === 'abandoned' ? 'badge-bad' : 'badge-info'}">${esc(labelMap[r.stage] || r.stage)}</span>
                    </div>
                    <div style="margin-top:5px;font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.title || r.asin)}</div>
                  </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto">
                  <span class="v-chip">${r.actual?.monthlyNetProfitUsd == null ? '净利待填' : `$${r.actual.monthlyNetProfitUsd}/月`}</span>
                  <button class="btn btn-sm btn-ghost" data-edit-asin="${esc(r.asin)}" type="button">更新</button>
                </div>
              </div>`,
                )
                .join('')}</div>`
            : '<div class="empty-state">暂无跟踪记录，从下方观察商品卡片一键登记</div>'
        }
      </section>

      <section class="spotlight-card">
        <div class="section-head"><h3>观察商品</h3></div>
        ${
          (sb.watchlist || []).length
            ? `<div class="card-grid-3">${sb.watchlist
                .slice(0, 24)
                .map(
                  (w) => `
              <div class="item-glass-card">
                <div class="watch-card-row">
                  ${thumbHtml(w.image, w.asin, esc)}
                  <div style="min-width:0;flex:1">
                    <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
                      <span class="v-chip">${esc(w.asin)}</span>
                      <span style="font-size:11px;color:var(--text-dim)">${esc(w.baselineDay || '')}</span>
                    </div>
                    <div style="margin-top:5px;font-size:12.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(w.title || '—')}</div>
                  </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto">
                  <span class="v-chip">${w.price != null ? `$${w.price}` : '—'}${w.sales != null ? ` · 月销${Math.round(w.sales)}` : ''}</span>
                  <button class="btn btn-sm btn-ghost" data-watch-asin="${esc(w.asin)}" data-watch-title="${esc(w.title || '')}" type="button">登记</button>
                </div>
              </div>`,
                )
                .join('')}</div>`
            : '<div class="empty-state">观察名单为空</div>'
        }
      </section>
    </div>
  `;

  wireThumbFallback(root);
  root.querySelector('#btn-sb-baseline').addEventListener('click', () => actions.scoreboardAction('baseline'));
  root.querySelector('#btn-sb-report').addEventListener('click', () => actions.scoreboardAction('report'));
  root.querySelector('#btn-sb-add').addEventListener('click', () => actions.openOutcomeDrawer({}));
  root
    .querySelectorAll('[data-edit-asin]')
    .forEach((b) =>
      b.addEventListener('click', () =>
        actions.openOutcomeDrawer(records.find((r) => r.asin === b.dataset.editAsin) || {asin: b.dataset.editAsin}),
      ),
    );
  root
    .querySelectorAll('[data-watch-asin]')
    .forEach((b) =>
      b.addEventListener('click', () =>
        actions.openOutcomeDrawer({asin: b.dataset.watchAsin, title: b.dataset.watchTitle}),
      ),
    );
}

export function renderConfigView(root, state, actions) {
  const esc = actions.esc;
  const st = state.status || {};
  const mcp = st.mcp || {};
  const cli = st.cli || {};
  const local = st.local || {};
  const cloud = st.cloud || {};
  const localOk = Boolean(local.available && local.modelInstalled);

  root.innerHTML = `
    <div class="studio-shell">
      <div class="topo-bar" aria-label="本机通道连接拓扑">
        <span class="topo-node topo-core">本机指挥舱</span>
        <span class="plan-arrow">→</span>
        <span class="topo-node ${mcp.configured ? 'ok' : 'warn'}"><span class="beacon" data-state="${mcp.configured ? 'ok' : 'warn'}"></span>MCP ${mcp.configured ? '在线' : '待配'}</span>
        <span class="topo-node ${cli.configured ? 'ok' : ''}"><span class="beacon" data-state="${cli.configured ? 'ok' : 'unknown'}"></span>CLI ${cli.configured ? '就绪' : '可选'}</span>
        <span class="topo-node ${localOk ? 'ok' : ''}"><span class="beacon" data-state="${localOk ? 'ok' : 'unknown'}"></span>本地 AI ${localOk ? esc(local.model) : '未开'}</span>
        <span class="topo-node ${cloud.configured ? 'ok' : ''}"><span class="beacon" data-state="${cloud.configured ? 'ok' : 'unknown'}"></span>云端 AI ${cloud.configured ? '就绪' : '可选'}</span>
      </div>

      <div class="two-col">
        <section class="spotlight-card">
          <div class="section-head">
            <h2>Sorftime MCP</h2>
            <span class="badge ${mcp.configured ? 'badge-ok' : 'badge-warn'}" title="${esc(mcp.file || '')}">${mcp.configured ? '已配置' : '待配置'}</span>
          </div>
          <form id="cfg-mcp" class="field" style="gap:12px">
            <div class="pw-wrap"><input class="input" id="mcp-key" type="password" autocomplete="off" placeholder="粘贴 MCP 密钥（本机 0600 保存）" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="mcp-key">显</button></div>
            <label class="switch-row"><span>同步至 Codex</span><input class="apple-switch" type="checkbox" id="mcp-sync-codex" checked /></label>
            <div class="ask-row">
              <button class="btn btn-primary" type="submit">保存</button>
              <button class="btn btn-ghost" id="btn-test-mcp" type="button">测连通 · 0积分</button>
            </div>
          </form>
        </section>

        <section class="spotlight-card">
          <div class="section-head">
            <h2>Sorftime CLI</h2>
            <span class="badge ${cli.configured ? 'badge-ok' : 'badge-info'}" title="${esc(cli.file || '')}">${cli.configured ? esc(cli.currentProfile || '已配') : '可选'}</span>
          </div>
          <form id="cfg-cli" class="field" style="gap:12px">
            <input class="input" id="cli-profile" value="${esc(cli.currentProfile || 'myaccount')}" placeholder="Profile 名称" required />
            <div class="pw-wrap"><input class="input" id="cli-sk" type="password" autocomplete="off" placeholder="粘贴 Account-SK" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="cli-sk">显</button></div>
            <div class="ask-row"><button class="btn btn-primary" type="submit">保存</button></div>
          </form>
        </section>

        <section class="spotlight-card">
          <div class="section-head">
            <h2>本地 AI</h2>
            <span class="badge ${localOk ? 'badge-ok' : 'badge-info'}">${localOk ? esc(local.model) : '未启动'}</span>
          </div>
          <div class="launch-pills" style="margin-bottom:14px">
            <span class="v-chip">1688 初筛</span>
            <span class="v-chip">常识闸</span>
            <span class="v-chip">外观初核</span>
          </div>
          <div class="ask-row"><button class="btn btn-ghost" id="btn-reprobe-env" type="button">重新探测</button></div>
        </section>

        <section class="spotlight-card">
          <div class="section-head">
            <h2>云端 AI</h2>
            <span class="badge ${cloud.configured ? 'badge-ok' : 'badge-info'}">${cloud.configured ? esc(cloud.model || '已配') : '可选'}</span>
          </div>
          <form id="cfg-ai" class="field" style="gap:12px">
            <input class="input" id="ai-url" placeholder="Base URL（例如 https://api.deepseek.com/v1）" required />
            <input class="input" id="ai-model" placeholder="模型名（例如 deepseek-chat）" required />
            <div class="pw-wrap"><input class="input" id="ai-key" type="password" autocomplete="off" placeholder="API Key" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="ai-key">显</button></div>
            <div class="ask-row"><button class="btn btn-primary" type="submit">保存</button></div>
          </form>
        </section>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-toggle-pw]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const input = root.querySelector(`#${btn.dataset.togglePw}`);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? '隐' : '显';
    }),
  );
  root.querySelector('#cfg-mcp').addEventListener('submit', async (e) => {
    e.preventDefault();
    const keyEl = root.querySelector('#mcp-key');
    await actions.saveConfig('/api/config/mcp', {
      authorization: keyEl.value,
      syncCodex: root.querySelector('#mcp-sync-codex').checked,
    });
    keyEl.value = '';
  });
  root.querySelector('#btn-test-mcp').addEventListener('click', () => actions.testMcp());
  root.querySelector('#cfg-cli').addEventListener('submit', async (e) => {
    e.preventDefault();
    const skEl = root.querySelector('#cli-sk');
    await actions.saveConfig('/api/config/cli', {
      profileName: root.querySelector('#cli-profile').value,
      accountSK: skEl.value,
      setCurrent: true,
    });
    skEl.value = '';
  });
  root.querySelector('#cfg-ai').addEventListener('submit', async (e) => {
    e.preventDefault();
    const keyEl = root.querySelector('#ai-key');
    await actions.saveConfig('/api/config/ai', {
      baseUrl: root.querySelector('#ai-url').value,
      model: root.querySelector('#ai-model').value,
      apiKey: keyEl.value,
    });
    keyEl.value = '';
  });
  root.querySelector('#btn-reprobe-env').addEventListener('click', () => actions.reloadStatus());
}

export function renderOutcomeDrawerForm(form, rec, stages, esc, {onCancel, onSubmit}) {
  form.innerHTML = `
    <div class="form-grid">
      <div class="field"><label for="oc-asin">ASIN</label><input class="input" id="oc-asin" name="asin" required value="${esc(rec.asin || '')}" /></div>
      <div class="field"><label for="oc-stage">阶段</label><select class="select" id="oc-stage" name="stage">${stages.map((st) => `<option value="${esc(st.key)}" ${rec.stage === st.key ? 'selected' : ''}>${esc(st.label)}</option>`).join('')}</select></div>
      <div class="field"><label for="oc-grade">等级</label><select class="select" id="oc-grade" name="grade"><option value="">未定</option><option value="A" ${rec.predicted?.grade === 'A' ? 'selected' : ''}>A</option><option value="B" ${rec.predicted?.grade === 'B' ? 'selected' : ''}>B</option><option value="C" ${rec.predicted?.grade === 'C' ? 'selected' : ''}>C</option></select></div>
      <div class="field"><label for="oc-title">品名</label><input class="input" id="oc-title" name="title" value="${esc(rec.title || '')}" /></div>
      <div class="field"><label for="oc-landed">到岸 ($)</label><input class="input" id="oc-landed" name="realLandedUsd" type="number" step="0.01" value="${rec.actual?.realLandedUsd ?? ''}" /></div>
      <div class="field"><label for="oc-profit">月净利 ($)</label><input class="input" id="oc-profit" name="monthlyNetProfitUsd" type="number" step="0.01" value="${rec.actual?.monthlyNetProfitUsd ?? ''}" /></div>
    </div>
    <input class="input" id="oc-note" name="note" value="${esc(rec.note || '')}" placeholder="备注（可选）" />
    <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:6px">
      <button class="btn btn-ghost" type="button" id="oc-cancel">取消</button>
      <button class="btn btn-primary" type="submit">保存</button>
    </div>
  `;
  form.querySelector('#oc-cancel').onclick = onCancel;
  form.onsubmit = onSubmit;
}
