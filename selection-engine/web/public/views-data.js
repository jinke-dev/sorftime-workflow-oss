// views-data.js — 1:1 Ramp 设置与连接中心 + 实盘登记抽屉（零原生粗箭头）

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
  const esc = actions.esc;
  const st = state.status || {};
  const mcp = st.mcp || {};
  const cli = st.cli || {};
  const local = st.local || {};
  const cloud = st.cloud || {};
  const localOk = Boolean(local.available && local.modelInstalled);

  root.innerHTML = `
    <div class="ramp-home studio-shell">
      <header class="rh-header" style="margin-bottom:4px">
        <div>
          <div class="rh-crumb">Sorftime · 本机通道与密钥</div>
          <h1 class="rh-title">设置与连接</h1>
        </div>
        <div class="rh-header-right">
          <button class="rh-btn rh-btn-secondary" id="btn-reprobe-top" type="button">重新探测</button>
          <button class="rh-btn rh-btn-primary" id="btn-test-mcp-top" type="button">测 MCP 连通</button>
        </div>
      </header>

      <div class="topo-bar" aria-label="本机通道连接拓扑">
        <span class="topo-node topo-core">本机指挥台</span>
        <span class="plan-arrow">→</span>
        <span class="topo-node ${mcp.configured ? 'ok' : 'warn'}"><span class="beacon" data-state="${mcp.configured ? 'ok' : 'warn'}"></span>MCP ${mcp.configured ? '在线' : '待配'}</span>
        <span class="topo-node ${cli.configured ? 'ok' : ''}"><span class="beacon" data-state="${cli.configured ? 'ok' : 'unknown'}"></span>CLI ${cli.configured ? '就绪' : '可选'}</span>
        <span class="topo-node ${localOk ? 'ok' : ''}"><span class="beacon" data-state="${localOk ? 'ok' : 'unknown'}"></span>本地 AI ${localOk ? esc(local.model) : '未开'}</span>
        <span class="topo-node ${cloud.configured ? 'ok' : ''}"><span class="beacon" data-state="${cloud.configured ? 'ok' : 'unknown'}"></span>云端 AI ${cloud.configured ? '就绪' : '可选'}</span>
      </div>

      <div class="two-col">
        <section class="spotlight-card">
          <div class="section-head">
            <div>
              <h2>Sorftime MCP</h2>
              <p>核心数据与多 Agent 工具通道（本机 0600 权限存储）</p>
            </div>
            <span class="badge ${mcp.configured ? 'badge-ok' : 'badge-warn'}" title="${esc(mcp.file || '')}">${mcp.configured ? '已配置' : '待配置'}</span>
          </div>
          <form id="cfg-mcp" class="field" style="gap:10px">
            <div class="pw-wrap"><input class="input" id="mcp-key" type="password" autocomplete="off" placeholder="粘贴 MCP 密钥（不会回显或上传）" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="mcp-key">显</button></div>
            <label class="switch-row"><span>同步至 Codex 配置</span><input class="apple-switch" type="checkbox" id="mcp-sync-codex" checked /></label>
            <div class="ask-row">
              <button class="btn btn-ink" type="submit">保存</button>
              <button class="btn btn-ghost" id="btn-test-mcp" type="button">测连通 · 0 积分</button>
            </div>
          </form>
        </section>

        <section class="spotlight-card">
          <div class="section-head">
            <div>
              <h2>Sorftime CLI</h2>
              <p>逐日销量、Alexa 提问与品牌画像深检通道</p>
            </div>
            <span class="badge ${cli.configured ? 'badge-ok' : 'badge-info'}" title="${esc(cli.file || '')}">${cli.configured ? esc(cli.currentProfile || '已配') : '可选'}</span>
          </div>
          <form id="cfg-cli" class="field" style="gap:10px">
            <input class="input" id="cli-profile" value="${esc(cli.currentProfile || 'myaccount')}" placeholder="Profile 名称" required />
            <div class="pw-wrap"><input class="input" id="cli-sk" type="password" autocomplete="off" placeholder="粘贴 Account-SK" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="cli-sk">显</button></div>
            <div class="ask-row"><button class="btn btn-ink" type="submit">保存</button></div>
          </form>
        </section>

        <section class="spotlight-card">
          <div class="section-head">
            <div>
              <h2>本地 AI（Ollama）</h2>
              <p>0 积分运行 1688 初筛、常识闸与外观视觉初核</p>
            </div>
            <span class="badge ${localOk ? 'badge-ok' : 'badge-info'}">${localOk ? esc(local.model) : '未启动'}</span>
          </div>
          <div class="confirm-params" style="margin-bottom:12px">
            <span class="v-chip">1688 同款初筛</span>
            <span class="v-chip">常识闸过滤</span>
            <span class="v-chip">外观视觉初核</span>
          </div>
          <div class="ask-row"><button class="btn btn-ghost" id="btn-reprobe-env" type="button">重新探测</button></div>
        </section>

        <section class="spotlight-card">
          <div class="section-head">
            <div>
              <h2>云端 AI（可选）</h2>
              <p>驱动 ReAct Tool-Calling 多智能体对话与回流解读</p>
            </div>
            <span class="badge ${cloud.configured ? 'badge-ok' : 'badge-info'}">${cloud.configured ? esc(cloud.model || '已配') : '可选'}</span>
          </div>
          <form id="cfg-ai" class="field" style="gap:10px">
            <input class="input" id="ai-url" placeholder="Base URL（例如 https://api.deepseek.com/v1）" required />
            <input class="input" id="ai-model" placeholder="模型名（例如 deepseek-chat）" required />
            <div class="pw-wrap"><input class="input" id="ai-key" type="password" autocomplete="off" placeholder="API Key" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="ai-key">显</button></div>
            <div class="ask-row"><button class="btn btn-ink" type="submit">保存</button></div>
          </form>
        </section>
      </div>

      <section class="rh-table-section wf-recent-section" aria-label="本机配置与安全边界">
        <div class="rh-table-head">
          <div class="rh-tabs">
            <span class="rh-tab active">本机配置与安全边界<span>5</span></span>
          </div>
          <span class="rh-more-link" style="cursor:default">严禁打印或回显原始密钥</span>
        </div>
        <div class="rh-table-wrap">
          <table class="rh-table cfg-audit-table">
            <thead>
              <tr>
                <th>通道 / 组件</th>
                <th>状态</th>
                <th>配置文件 / 模型口径</th>
                <th class="is-right">权限与边界</th>
              </tr>
            </thead>
            <tbody>
              <tr class="rh-row" style="cursor:default">
                <td class="rh-cell-prod"><div class="rh-prod-text"><div class="rh-prod-title">Sorftime MCP</div><div class="rh-prod-meta">主数据面与多 Agent 工具通道</div></div></td>
                <td><span class="badge ${mcp.configured ? 'badge-ok' : 'badge-warn'}">${mcp.configured ? '已配置' : '待配置'}</span></td>
                <td class="rh-num mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(mcp.file || '~/.codex/config.toml')}</td>
                <td class="rh-cell-patent rh-muted">0600 · 不回显密钥</td>
              </tr>
              <tr class="rh-row" style="cursor:default">
                <td class="rh-cell-prod"><div class="rh-prod-text"><div class="rh-prod-title">Sorftime CLI</div><div class="rh-prod-meta">逐日销量 / Alexa 提问 / 品牌画像</div></div></td>
                <td><span class="badge ${cli.configured ? 'badge-ok' : 'badge-info'}">${cli.configured ? '已就绪' : '可选'}</span></td>
                <td class="rh-num mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(cli.file || '~/.sorftime/config.json')}${cli.profiles?.length ? ` · ${cli.profiles.length} 个 Profile` : ''}</td>
                <td class="rh-cell-patent rh-muted">0600 · 禁用 list 命令</td>
              </tr>
              <tr class="rh-row" style="cursor:default">
                <td class="rh-cell-prod"><div class="rh-prod-text"><div class="rh-prod-title">本地 AI（Ollama）</div><div class="rh-prod-meta">0 积分常识闸与外观初核</div></div></td>
                <td><span class="badge ${localOk ? 'badge-ok' : 'badge-info'}">${localOk ? '在线' : '未启动'}</span></td>
                <td class="rh-num mono">${localOk ? esc(local.model || '已安装') : '未检测到运行中的本地模型'}</td>
                <td class="rh-cell-patent rh-muted">仅本机回环推理</td>
              </tr>
              <tr class="rh-row" style="cursor:default">
                <td class="rh-cell-prod"><div class="rh-prod-text"><div class="rh-prod-title">云端 AI（可选）</div><div class="rh-prod-meta">ReAct Tool-Calling 与回流解读</div></div></td>
                <td><span class="badge ${cloud.configured ? 'badge-ok' : 'badge-info'}">${cloud.configured ? '已配置' : '可选'}</span></td>
                <td class="rh-num mono">${cloud.configured ? esc(cloud.model || '已配置模型') : '未配置（可回退本地/规则）'}</td>
                <td class="rh-cell-patent rh-muted">0600 · 仅对话调用</td>
              </tr>
              <tr class="rh-row" style="cursor:default">
                <td class="rh-cell-prod"><div class="rh-prod-text"><div class="rh-prod-title">控制台安全边界</div><div class="rh-prod-meta">CSRF Token + Origin 校验 + 防路径穿越</div></div></td>
                <td><span class="badge badge-ok">受保护</span></td>
                <td class="rh-num mono">http://127.0.0.1:3848</td>
                <td class="rh-cell-patent rh-muted">仅本机可访问 · 离线字体</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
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
  root.querySelector('#btn-test-mcp-top').addEventListener('click', () => actions.testMcp());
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
  root.querySelector('#btn-reprobe-top').addEventListener('click', () => actions.reloadStatus());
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
