// views-data.js — 报告中心 / 记分牌与胜率 / 一键配置中心视图

export function renderReportsView(root, state, actions) {
  const esc = actions.esc;
  const filter = state.reportFilter || 'all';
  const all = state.reports || [];
  const filtered = filter === 'all' ? all : all.filter((r) => r.kind === filter);
  const kinds = [
    ['all', '全部'],
    ['blueocean', '蓝海'],
    ['select', '通用选品'],
    ['dive', '单品深挖'],
    ['stage', '环节诊断'],
    ['boards', '日报汇总'],
    ['heartbeat', '心跳'],
  ];

  root.innerHTML = `
    <section class="spotlight-card" style="--i:0">
      <div class="section-head">
        <div>
          <h2>报告中心</h2>
          <p>安全只读预览 out/ 目录产物；HTML 报告在隔离沙箱内打开。</p>
        </div>
        <div class="subtabs">
          ${kinds.map(([k, l]) => `<button type="button" class="chip ${filter === k ? 'active' : ''}" data-rf="${k}">${l}</button>`).join('')}
          <button type="button" class="btn btn-sm btn-ghost" id="btn-reload-reports">刷新</button>
        </div>
      </div>
      <div class="reports-split">
        <div class="report-list" id="report-list">
          ${
            filtered.length
              ? filtered
                  .map(
                    (r) => `
                <button type="button" class="report-item ${state.selectedReportId === r.id ? 'active' : ''}" data-rid="${esc(r.id)}">
                  <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                    <span class="badge badge-info">${esc(r.kind)}</span>
                    <span class="mono" style="font-size:11px;color:var(--text-dim)">${esc(r.day || '')}</span>
                  </div>
                  <div style="margin-top:6px;font-weight:600;font-size:13px">${esc(r.title)}</div>
                  <div style="margin-top:3px;font-size:11.5px;color:var(--text-muted)">${esc(r.summary || '')}</div>
                </button>`,
                  )
                  .join('')
              : '<div class="empty-state">暂无该类型报告</div>'
          }
        </div>
        <div id="report-preview" class="spotlight-card" style="padding:14px">
          <div class="empty-state">点击左侧任意报告查看内容。</div>
        </div>
      </div>
    </section>
  `;

  root.querySelectorAll('[data-rf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reportFilter = btn.dataset.rf;
      renderReportsView(root, state, actions);
    });
  });
  root.querySelector('#btn-reload-reports').addEventListener('click', () => actions.reloadReports());

  const showPreview = async (r) => {
    state.selectedReportId = r.id;
    const box = root.querySelector('#report-preview');
    const rel = r.htmlRel || r.mdRel;
    if (!rel) {
      box.innerHTML = '<div class="empty-state">该记录没有可预览文件。</div>';
      return;
    }
    const url = `/api/reports/file?path=${encodeURIComponent(rel)}`;
    box.innerHTML = `
      <div class="section-head" style="margin-bottom:10px">
        <div>
          <h3>${esc(r.title)}</h3>
          <p>${r.calls !== null ? `调用 ${r.calls} 次` : ''}${r.credits !== null ? ` · 约 ${r.credits} 积分` : ''}</p>
        </div>
        <div class="subtabs">
          <a class="btn btn-sm btn-ghost" href="${url}" target="_blank" rel="noopener">新标签打开</a>
          ${!r.hasHtml && r.kind === 'blueocean' ? `<button class="btn btn-sm btn-primary" id="btn-gen-html" type="button">补生成 HTML</button>` : ''}
        </div>
      </div>
      ${r.hasHtml ? `<iframe class="report-frame" sandbox="allow-scripts" src="${url}" title="${esc(r.title)}"></iframe>` : `<div class="md-view" id="md-body">加载中…</div>`}
    `;
    const genBtn = box.querySelector('#btn-gen-html');
    if (genBtn) {
      genBtn.addEventListener('click', () => actions.generateHtml(r.dirRel));
    }
    if (!r.hasHtml) {
      try {
        const res = await fetch(url);
        box.querySelector('#md-body').textContent = await res.text();
      } catch (err) {
        box.querySelector('#md-body').textContent = `加载失败：${err.message}`;
      }
    }
  };

  root.querySelectorAll('[data-rid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.report-item').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      const hit = filtered.find((r) => r.id === btn.dataset.rid);
      if (hit) showPreview(hit);
    });
  });

  const activeItem = filtered.find((r) => r.id === state.selectedReportId) || filtered[0];
  if (activeItem) showPreview(activeItem);
}

export function renderScoreboardView(root, state, actions) {
  const esc = actions.esc;
  const sb = state.scoreboard || {summary: {}, watchlist: []};
  const s = sb.summary || {};
  const records = s.records || [];
  const labelMap = Object.fromEntries((state.catalog?.outcomeStages || []).map((x) => [x.key, x.label]));

  root.innerHTML = `
    <div class="kpi-grid">
      <div class="spotlight-card" style="--i:0"><div class="kpi-label">观察名单</div><div class="kpi-value">${s.watchlistTotal ?? 0}</div><div class="kpi-hint">历史基线品（0 积分登记）</div></div>
      <div class="spotlight-card" style="--i:1"><div class="kpi-label">已跟踪结果</div><div class="kpi-value">${s.trackedCount ?? 0}</div><div class="kpi-hint">拿样 / 下单 / 上架 / 闭环</div></div>
      <div class="spotlight-card" style="--i:2"><div class="kpi-label">已闭环样本</div><div class="kpi-value">${s.closedCount ?? 0} / ${s.minClosed ?? 5}</div><div class="kpi-hint">满门槛才计算真实胜率</div></div>
      <div class="spotlight-card" style="--i:3"><div class="kpi-label">真实胜率</div><div class="kpi-value">${s.winRatePct == null ? '待积累' : `${s.winRatePct}%`}</div><div class="kpi-hint">${s.calibrationReady ? `95% 区间 ${s.winInterval[0]}–${s.winInterval[1]}%` : '样本不足不造假胜率'}</div></div>
    </div>

    <section class="spotlight-card" style="--i:2">
      <div class="section-head">
        <div>
          <h2>真实卖货结果沉淀</h2>
          <p>${esc(s.summaryLine || '登记真实拿样/下单/上架盈亏，慢慢攒出你的真实选品胜率。')}</p>
        </div>
        <div class="subtabs">
          <button class="btn btn-sm btn-ghost" id="btn-sb-baseline" type="button">更新基线 (0 积分)</button>
          <button class="btn btn-sm btn-ghost" id="btn-sb-report" type="button">重出记分牌 (0 积分)</button>
          <button class="btn btn-sm btn-primary" id="btn-sb-add" type="button">新增跟踪记录</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ASIN</th><th>品名</th><th>阶段</th><th>等级</th><th>实测净利/月</th><th>备注</th><th>操作</th></tr></thead>
          <tbody>
            ${
              records.length
                ? records
                    .map(
                      (r) => `
                  <tr>
                    <td class="mono">${esc(r.asin)}</td>
                    <td>${esc((r.title || '').slice(0, 36) || '—')}</td>
                    <td><span class="badge ${r.stage === 'profitable' ? 'badge-ok' : r.stage === 'loss' || r.stage === 'abandoned' ? 'badge-bad' : 'badge-info'}">${esc(labelMap[r.stage] || r.stage)}</span></td>
                    <td>${esc(r.predicted?.grade || '—')}</td>
                    <td class="mono">${r.actual?.monthlyNetProfitUsd == null ? '缺' : `$${r.actual.monthlyNetProfitUsd}`}</td>
                    <td>${esc((r.note || '').slice(0, 40) || '—')}</td>
                    <td><button class="btn btn-sm btn-ghost" data-edit-asin="${esc(r.asin)}" type="button">更新</button></td>
                  </tr>`,
                    )
                    .join('')
                : `<tr><td colspan="7"><div class="empty-state">还没录入真实卖货结果。先点右上角「新增跟踪记录」，或从下方观察名单一键登记。</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="spotlight-card" style="--i:3">
      <div class="section-head"><div><h3>观察名单（前 40 条）</h3><p>点击「登记结果」即可把选出来的品推进到拿样 / 下单 / 上架 / 盈利。</p></div></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ASIN</th><th>分组</th><th>标题</th><th>基线日</th><th>操作</th></tr></thead>
          <tbody>
            ${
              (sb.watchlist || []).length
                ? sb.watchlist
                    .slice(0, 40)
                    .map(
                      (w) => `
                  <tr>
                    <td class="mono">${esc(w.asin)}</td>
                    <td>${esc(w.group || '—')}</td>
                    <td>${esc((w.title || '').slice(0, 44) || '—')}</td>
                    <td class="mono">${esc(w.baselineDay || '—')}</td>
                    <td><button class="btn btn-sm btn-ghost" data-watch-asin="${esc(w.asin)}" data-watch-title="${esc(w.title || '')}" type="button">登记结果</button></td>
                  </tr>`,
                    )
                    .join('')
                : `<tr><td colspan="5"><div class="empty-state">观察名单为空，先点上方「更新基线」登记历史选品。</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;

  root.querySelector('#btn-sb-baseline').addEventListener('click', () => actions.scoreboardAction('baseline'));
  root.querySelector('#btn-sb-report').addEventListener('click', () => actions.scoreboardAction('report'));
  root.querySelector('#btn-sb-add').addEventListener('click', () => actions.openOutcomeDrawer({}));
  root.querySelectorAll('[data-edit-asin]').forEach((b) => {
    b.addEventListener('click', () => {
      const rec = records.find((r) => r.asin === b.dataset.editAsin);
      actions.openOutcomeDrawer(rec || {asin: b.dataset.editAsin});
    });
  });
  root.querySelectorAll('[data-watch-asin]').forEach((b) => {
    b.addEventListener('click', () =>
      actions.openOutcomeDrawer({asin: b.dataset.watchAsin, title: b.dataset.watchTitle}),
    );
  });
}

export function renderConfigView(root, state, actions) {
  const esc = actions.esc;
  const st = state.status || {};
  const mcp = st.mcp || {};
  const cli = st.cli || {};
  const local = st.local || {};
  const cloud = st.cloud || {};

  root.innerHTML = `
    <div class="banner banner-info">
      密钥只写入你本机配置文件（权限 0600），<strong>绝不回显、不上传、不写入日志</strong>。保存后输入框会自动清空。
    </div>
    <div class="two-col">
      <section class="spotlight-card" style="--i:0">
        <div class="section-head">
          <div><h2>Sorftime MCP 密钥（主力必需）</h2><p>去 sorftime.com → Enterprise Solutions → 激活 MCP 服务获取</p></div>
          <span class="badge ${mcp.configured ? 'badge-ok' : 'badge-warn'}">${mcp.configured ? `已配置 (${esc(mcp.source || 'local')})` : '未配置'}</span>
        </div>
        <form id="cfg-mcp" class="field" style="gap:12px">
          <div class="field"><label for="mcp-key">MCP Authorization Key</label>
            <div class="pw-wrap"><input class="input mono" id="mcp-key" type="password" autocomplete="off" placeholder="粘贴你的 MCP 秘钥" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="mcp-key">显示</button></div>
          </div>
          <label class="chip" style="align-self:start"><input type="checkbox" id="mcp-sync-codex" checked /> 同步写入 Codex 配置 (${esc(mcp.codexFile || '~/.codex/config.toml')})</label>
          <div class="ask-row">
            <button class="btn btn-primary" type="submit">保存 MCP 密钥</button>
            <button class="btn btn-ghost" id="btn-test-mcp" type="button">0 积分测连通与余额</button>
          </div>
          <div style="font-size:11.5px;color:var(--text-dim)">保存路径：${esc(mcp.file || '~/.sorftime/mcp.json')}</div>
        </form>
      </section>

      <section class="spotlight-card" style="--i:1">
        <div class="section-head">
          <div><h2>Sorftime CLI Account-SK（可选增强）</h2><p>补齐实时搜索结果页、日销历史与批量查询能力</p></div>
          <span class="badge ${cli.configured ? 'badge-ok' : 'badge-warn'}">${cli.configured ? `已配 (${esc(cli.currentProfile || 'myaccount')})` : cli.installed ? '已装未配' : '未装 CLI'}</span>
        </div>
        <form id="cfg-cli" class="field" style="gap:12px">
          <div class="field"><label for="cli-profile">Profile 名称</label><input class="input mono" id="cli-profile" value="${esc(cli.currentProfile || 'myaccount')}" required /></div>
          <div class="field"><label for="cli-sk">Account-SK</label>
            <div class="pw-wrap"><input class="input mono" id="cli-sk" type="password" autocomplete="off" placeholder="粘贴 Sorftime Account-SK" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="cli-sk">显示</button></div>
          </div>
          <div class="ask-row"><button class="btn btn-primary" type="submit">保存 CLI 密钥</button></div>
          <div style="font-size:11.5px;color:var(--text-dim)">保存路径：${esc(cli.file || '~/.sorftime/config.json')}｜现有 Profile：${esc((cli.profiles || []).map((p) => p.name).join('、') || '无')}</div>
        </form>
      </section>

      <section class="spotlight-card" style="--i:2">
        <div class="section-head">
          <div><h2>本地 AI 模型（可选）</h2><p>默认连接本机 llama-server qwen4，帮你省云端 Token</p></div>
          <span class="badge ${local.available && local.modelInstalled ? 'badge-ok' : 'badge-info'}">${local.available && local.modelInstalled ? `在线 (${esc(local.model)})` : '未检测到'}</span>
        </div>
        <p style="color:var(--text-muted);font-size:12.5px;margin:0 0 12px">${local.available && local.modelInstalled ? '本机模型服务运行正常，1688 筛选、常识闸和视觉初核会自动优先走本机。' : `当前未连接：${esc(local.reason || '未启动 llama-server')}。不启动也能跑，或改配右侧云端 AI。`}</p>
        <button class="btn btn-ghost btn-sm" id="btn-reprobe-env" type="button">重新检测环境</button>
      </section>

      <section class="spotlight-card" style="--i:3">
        <div class="section-head">
          <div><h2>云端 OpenAI 兼容 AI（可选）</h2><p>没有本地模型时，可填入 DeepSeek / OpenAI 等兼容接口</p></div>
          <span class="badge ${cloud.configured ? 'badge-ok' : 'badge-info'}">${cloud.configured ? `已配 (${esc(cloud.model || '')})` : '未配置'}</span>
        </div>
        <form id="cfg-ai" class="field" style="gap:12px">
          <div class="field"><label for="ai-url">Base URL</label><input class="input mono" id="ai-url" placeholder="https://api.deepseek.com/v1" required /></div>
          <div class="field"><label for="ai-model">模型名</label><input class="input mono" id="ai-model" placeholder="deepseek-chat" required /></div>
          <div class="field"><label for="ai-key">API Key</label>
            <div class="pw-wrap"><input class="input mono" id="ai-key" type="password" autocomplete="off" placeholder="粘贴 API Key" required /><button class="btn btn-ghost btn-sm" type="button" data-toggle-pw="ai-key">显示</button></div>
          </div>
          <button class="btn btn-primary" type="submit">保存云端 AI 配置</button>
        </form>
      </section>
    </div>
  `;

  root.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = root.querySelector(`#${btn.dataset.togglePw}`);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? '隐藏' : '显示';
    });
  });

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
