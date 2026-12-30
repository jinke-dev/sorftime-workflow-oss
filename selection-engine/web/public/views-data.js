// views-data.js — 拓扑设置中心与实盘跟进表单（苹果圆润无文字墙）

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
