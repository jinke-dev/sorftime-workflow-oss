// views-launcher.js — 选品与启动台视图（Blueocean / Dive / Select / Stage / Market / Daily）

export function renderLauncherView(root, state, actions) {
  const active = state.launcherTab || 'blueocean';
  const catalog = state.catalog || {stages: [], presetsByPlatform: {}, marketViews: []};
  const resumable = (state.reports || []).filter((r) => r.resumable);
  const esc = actions.esc;

  const tabs = [
    ['blueocean', '蓝海选品主线'],
    ['dive', '单品深挖'],
    ['select', '通用选品 (38预设)'],
    ['stage', '运营环节 (14关)'],
    ['market', '市场体检'],
    ['ops', '日常 / 心跳'],
  ];

  root.innerHTML = `
    <section class="spotlight-card" style="--i:0">
      <div class="section-head">
        <div>
          <h2>选品与工作流启动台</h2>
          <p>填完条件先点「预览命令并确认开跑」，确认预算上限后才会真正扣积分。</p>
        </div>
        <div class="subtabs" id="launcher-tabs">
          ${tabs.map(([k, label]) => `<button type="button" class="chip ${active === k ? 'active' : ''}" data-ltab="${k}">${label}</button>`).join('')}
        </div>
      </div>
      <div id="launcher-body"></div>
    </section>
  `;

  root.querySelectorAll('[data-ltab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.launcherTab = btn.dataset.ltab;
      actions.tick();
      renderLauncherView(root, state, actions);
    });
  });

  const body = root.querySelector('#launcher-body');
  if (active === 'blueocean') {
    body.innerHTML = `
      <form id="bo-form" class="field" style="gap:16px">
        <div class="banner banner-info">
          蓝海主线仅支持 <strong>Amazon US / GB / DE</strong>；开跑前自动免费查余额。未填预算上限时按「余额 − 留 500」封顶，不足 500 不跑。
        </div>
        <div id="bo-site-warn" class="banner banner-warn" hidden>
          英/德站数据源没有广告转化率，且跳过 USPTO 商标（请改查 EUIPO / DPMA）。广告证据缺口会记入等级继续披露。
        </div>
        <div class="form-grid">
          <div class="field"><label for="bo-site">目标站点</label>
            <select class="select" id="bo-site" name="site"><option value="US">Amazon US（全能力）</option><option value="GB">Amazon GB（无广告转化）</option><option value="DE">Amazon DE（无广告转化）</option></select>
          </div>
          <div class="field"><label for="bo-mode">打法档位（可选）</label>
            <select class="select" id="bo-mode" name="mode"><option value="">默认蓝海线</option><option value="铺货">铺货</option><option value="精铺">精铺</option><option value="精品">精品</option><option value="品牌化">品牌化</option></select>
          </div>
          <div class="field"><label for="bo-budget">首批商业预算（人民币）</label>
            <input class="input mono" id="bo-budget" name="budget-cny" type="number" min="5000" step="5000" value="100000" />
          </div>
          <div class="field"><label for="bo-credit">积分硬预算上限</label>
            <input class="input mono" id="bo-credit" name="credit-budget" type="number" min="500" step="100" value="3500" />
          </div>
          <div class="field"><label for="bo-want">目标合格候选数</label>
            <input class="input mono" id="bo-want" name="want" type="number" min="1" max="50" value="3" />
          </div>
          <div class="field"><label for="bo-max">最大调用次数</label>
            <input class="input mono" id="bo-max" name="max" type="number" min="20" max="6000" value="400" />
          </div>
        </div>
        <div class="field"><label>卖家能力（勾选你具备的）</label>
          <div class="subtabs">
            <label class="chip"><input type="checkbox" name="supply-chain" value="1" /> 有供应链</label>
            <label class="chip"><input type="checkbox" name="design" value="1" /> 能改款设计</label>
            <label class="chip"><input type="checkbox" name="content" value="1" /> 能拍图内容</label>
            <label class="chip"><input type="checkbox" name="certification" value="1" /> 能做认证</label>
          </div>
        </div>
        <div class="form-grid">
          <div class="field"><label for="bo-dirs">自定义方向词（逗号分隔，留空自动抽）</label>
            <input class="input" id="bo-dirs" name="directions" placeholder="例如：cat litter mat, spice rack" />
          </div>
          <div class="field"><label for="bo-resume">断点续跑上一轮（可选）</label>
            <select class="select" id="bo-resume" name="resume-run">
              <option value="">全新 / 默认自动</option>
              ${resumable.map((r) => `<option value="${esc(r.dirRel)}">${esc(r.title)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="ask-row">
          <button class="btn btn-primary" type="submit">预览命令并确认开跑</button>
        </div>
      </form>
    `;
    const siteEl = body.querySelector('#bo-site');
    const warnEl = body.querySelector('#bo-site-warn');
    siteEl.addEventListener('change', () => {
      warnEl.hidden = siteEl.value === 'US';
    });
    body.querySelector('#bo-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const flags = {};
      for (const [k, v] of fd.entries()) {
        if (String(v).trim() !== '') flags[k] = String(v).trim();
      }
      actions.requestLaunch({command: 'blueocean', flags});
    });
  } else if (active === 'dive') {
    body.innerHTML = `
      <form id="dive-form" class="field" style="gap:14px">
        <div class="form-grid">
          <div class="field"><label for="dv-plat">平台</label>
            <select class="select" id="dv-plat" name="platform"><option value="amazon">Amazon</option><option value="walmart">Walmart</option><option value="tiktok">TikTok Shop</option><option value="temu">Temu（供货价账）</option><option value="shopee">Shopee</option></select>
          </div>
          <div class="field"><label for="dv-site">站点</label><input class="input" id="dv-site" name="site" value="US" /></div>
          <div class="field"><label for="dv-id">商品编号（ASIN / 商品 ID）</label><input class="input mono" id="dv-id" name="id" required placeholder="例如：B0GCDJQZPV" /></div>
          <div class="field"><label for="dv-kw">主关键词（可选）</label><input class="input" id="dv-kw" name="keyword" placeholder="用于查同款与专利" /></div>
          <div class="field"><label for="dv-max">调用上限</label><input class="input mono" id="dv-max" name="max" type="number" min="5" max="120" value="30" /></div>
          <div class="field"><label for="dv-temu">Temu 全托管供货价（仅 Temu）</label><input class="input mono" id="dv-temu" name="temu-supply-price" placeholder="选填，元" /></div>
        </div>
        <div class="subtabs">
          <label class="chip"><input type="checkbox" name="no-patent" value="true" /> 跳过专利初筛（省积分）</label>
          <label class="chip"><input type="checkbox" name="no-supply" value="true" /> 跳过 1688 找货</label>
          <label class="chip"><input type="checkbox" name="no-reviews" value="true" /> 跳过评论原文</label>
        </div>
        <div><button class="btn btn-primary" type="submit">预览深挖命令</button></div>
      </form>
    `;
    body.querySelector('#dive-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const flags = {};
      for (const [k, v] of fd.entries()) {
        if (String(v).trim() !== '') flags[k] = v === 'true' ? true : String(v).trim();
      }
      actions.requestLaunch({command: 'dive', flags});
    });
  } else if (active === 'select') {
    const plats = Object.keys(catalog.presetsByPlatform || {});
    body.innerHTML = `
      <form id="sel-form" class="field" style="gap:14px">
        <div class="form-grid">
          <div class="field"><label for="sel-plat">平台</label>
            <select class="select" id="sel-plat" name="platform">${plats.map((p) => `<option value="${esc(p)}">${esc(p)}（${catalog.presetsByPlatform[p].length}）</option>`).join('')}</select>
          </div>
          <div class="field"><label for="sel-preset">预设打法</label><select class="select" id="sel-preset" name="preset"></select></div>
          <div class="field"><label for="sel-site">站点</label><input class="input" id="sel-site" name="site" value="US" /></div>
          <div class="field"><label for="sel-markets">最多验证类目数</label><input class="input mono" id="sel-markets" name="markets" type="number" min="1" max="30" value="5" /></div>
          <div class="field"><label for="sel-max">调用上限</label><input class="input mono" id="sel-max" name="max" type="number" min="10" max="600" value="80" /></div>
          <div class="field"><label for="sel-term">方向词（可选）</label><input class="input" id="sel-term" name="term" placeholder="例如：storage organizer" /></div>
        </div>
        <div id="sel-basis" class="banner banner-info"></div>
        <div><button class="btn btn-primary" type="submit">预览通用选品命令</button></div>
      </form>
    `;
    const platEl = body.querySelector('#sel-plat');
    const preEl = body.querySelector('#sel-preset');
    const basisEl = body.querySelector('#sel-basis');
    const syncPresets = () => {
      const list = catalog.presetsByPlatform[platEl.value] || [];
      preEl.innerHTML = list.map((p) => `<option value="${esc(p.key)}">No.${p.num} ${esc(p.name)}</option>`).join('');
      basisEl.textContent = list[0]?.basis || '按真实接口能力筛选，缺失项如实标待核。';
    };
    platEl.addEventListener('change', syncPresets);
    preEl.addEventListener('change', () => {
      const list = catalog.presetsByPlatform[platEl.value] || [];
      const hit = list.find((p) => p.key === preEl.value);
      basisEl.textContent = hit?.basis || '按真实接口能力筛选。';
    });
    syncPresets();
    body.querySelector('#sel-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const flags = {};
      for (const [k, v] of fd.entries()) if (String(v).trim() !== '') flags[k] = String(v).trim();
      actions.requestLaunch({command: 'select', flags});
    });
  } else if (active === 'stage') {
    body.innerHTML = `
      <form id="st-form" class="field" style="gap:14px">
        <div class="form-grid">
          <div class="field"><label for="st-stage">运营环节</label>
            <select class="select" id="st-stage" name="stage">${(catalog.stages || []).map((s) => `<option value="${esc(s.key)}">${s.num}. ${esc(s.name)}（要：${esc(s.input)}）</option>`).join('')}</select>
          </div>
          <div class="field"><label for="st-plat">平台</label>
            <select class="select" id="st-plat" name="platform"><option value="amazon">Amazon</option><option value="walmart">Walmart</option><option value="tiktok">TikTok Shop</option><option value="temu">Temu</option><option value="shopee">Shopee</option></select>
          </div>
          <div class="field"><label for="st-id">商品编号（ASIN / ID）</label><input class="input mono" id="st-id" name="id" placeholder="10/12/13 环节可只填词" /></div>
          <div class="field"><label for="st-kw">关键词（可选）</label><input class="input" id="st-kw" name="keyword" placeholder="例如：silicone cat litter mat" /></div>
          <div class="field"><label for="st-max">调用上限</label><input class="input mono" id="st-max" name="max" type="number" min="5" max="80" value="15" /></div>
        </div>
        <div class="banner banner-warn">证据不足的环节会诚实判「待核」，不会装样子给通过结论。</div>
        <div><button class="btn btn-primary" type="submit">预览诊断命令</button></div>
      </form>
    `;
    body.querySelector('#st-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const flags = {};
      for (const [k, v] of fd.entries()) if (String(v).trim() !== '') flags[k] = String(v).trim();
      actions.requestLaunch({command: 'stage', flags});
    });
  } else if (active === 'market') {
    body.innerHTML = `
      <form id="mk-form" class="field" style="gap:14px">
        <div class="form-grid">
          <div class="field"><label for="mk-view">市场视角（共 ${(catalog.marketViews || []).length} 个）</label>
            <select class="select" id="mk-view" name="view">${(catalog.marketViews || []).map((v) => `<option value="${esc(v.key)}">${esc(v.key)} — ${esc(v.about)}</option>`).join('')}</select>
          </div>
          <div class="field"><label for="mk-term">产品词 / 品类词</label><input class="input" id="mk-term" name="term" required placeholder="例如：umbrella" /></div>
          <div class="field"><label for="mk-def">定义（偏好分析必填）</label><input class="input" id="mk-def" name="definition" placeholder="例如：折叠还是长柄雨伞" /></div>
          <div class="field"><label for="mk-sites">对比站点（逗号分隔）</label><input class="input" id="mk-sites" name="sites" value="US,GB,DE" /></div>
        </div>
        <div><button class="btn btn-primary" type="submit">预览体检命令</button></div>
      </form>
    `;
    body.querySelector('#mk-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const view = String(fd.get('view') || 'preference');
      const flags = {};
      for (const [k, v] of fd.entries()) {
        if (k !== 'view' && String(v).trim() !== '') flags[k] = String(v).trim();
      }
      actions.requestLaunch({command: 'market', view, flags});
    });
  } else {
    body.innerHTML = `
      <div class="two-col">
        <div class="spotlight-card" style="padding:16px">
          <h3>每日心跳（默认 0 积分）</h3>
          <p style="color:var(--text-muted);font-size:12.5px">检查知识库保质期、快照新鲜度、记分牌复查提醒并生成今日日报。</p>
          <div class="ask-row">
            <button class="btn btn-ghost btn-sm" id="btn-hb-dry" type="button">演练预览 (0 积分)</button>
            <button class="btn btn-primary btn-sm" id="btn-hb-run" type="button">运行心跳 (0 积分)</button>
            <button class="btn btn-danger btn-sm" id="btn-hb-collect" type="button">含采快照 (花积分)</button>
          </div>
        </div>
        <div class="spotlight-card" style="padding:16px">
          <h3>日常初筛预估</h3>
          <p style="color:var(--text-muted);font-size:12.5px">按平台查看一轮日常初筛预计消耗，确认后再执行。</p>
          <div class="ask-row">
            <select class="select" id="daily-plat" style="max-width:160px"><option value="amazon">amazon</option><option value="walmart">walmart</option><option value="tiktok">tiktok</option><option value="temu">temu</option><option value="shopee">shopee</option></select>
            <button class="btn btn-ghost btn-sm" id="btn-daily-dry" type="button">预估 (0 积分)</button>
            <button class="btn btn-primary btn-sm" id="btn-daily-run" type="button">跑一轮</button>
          </div>
        </div>
      </div>
    `;
    body
      .querySelector('#btn-hb-dry')
      .addEventListener('click', () => actions.startDirect({command: 'heartbeat', flags: {dry: true}}));
    body
      .querySelector('#btn-hb-run')
      .addEventListener('click', () => actions.startDirect({command: 'heartbeat', flags: {}}));
    body
      .querySelector('#btn-hb-collect')
      .addEventListener('click', () => actions.requestLaunch({command: 'heartbeat', flags: {collect: true}}));
    body
      .querySelector('#btn-daily-dry')
      .addEventListener('click', () =>
        actions.startDirect({command: 'daily', flags: {platform: body.querySelector('#daily-plat').value, dry: true}}),
      );
    body
      .querySelector('#btn-daily-run')
      .addEventListener('click', () =>
        actions.requestLaunch({command: 'daily', flags: {platform: body.querySelector('#daily-plat').value}}),
      );
  }
}
