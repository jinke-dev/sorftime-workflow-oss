// patent-workbench.js — 50/50 专利附图与 FTO 证据工作台（Ramp #3/#4/#5，三层零破图）

export const PATENT_DISCLAIMER =
  '声明：以上检索与视觉复核仅为采购前初筛底稿，不保证没有漏检，不构成正式法律意见；采购/开模前请按需委托律所做正式 FTO。';

const safeHref = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);
const safeImgSrc = (u) =>
  typeof u === 'string' && (/^https?:\/\//i.test(u.trim()) || u.trim().startsWith('/api/')) ? u.trim() : null;
const numOrNull = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const defaultEsc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function googlePatentsHref(no, rawUrl) {
  const direct = safeHref(rawUrl);
  if (direct) return direct;
  const clean = String(no || '').trim();
  return clean ? `https://patents.google.com/patent/${encodeURIComponent(clean)}/en` : null;
}

function normalizeDesignItem(raw = {}) {
  const no = String(raw.no || raw.patentNo || '').trim();
  const v = raw.vision && typeof raw.vision === 'object' ? raw.vision : {};
  const photoUrl = safeImgSrc(raw.photoUrl ?? raw.photo);
  const src = String(raw.photoSource || '').toLowerCase();
  const photoSource = src === 'local' || src === 'signed' ? (photoUrl ? src : 'none') : photoUrl ? 'signed' : 'none';
  return {
    no,
    title: String(raw.title || '美国外观设计专利'),
    applicant: String(raw.applicant || '未注明申请人'),
    date: String(raw.date || raw.grantDate || raw.pubDate || '未注明'),
    similarity: numOrNull(raw.similarity),
    status: String(raw.status || raw.legalStatus || '待核'),
    photoUrl,
    photoSource,
    photoExpiresAt: raw.photoExpiresAt || null,
    googlePatentsUrl: googlePatentsHref(no, raw.googlePatentsUrl),
    visionVerdict: String(raw.visionVerdict ?? v.verdict ?? '').toUpperCase() || null,
    visionReason: String(raw.visionReason ?? v.reason ?? '').trim(),
    figuresReviewed: numOrNull(raw.figuresReviewed ?? v.figuresReviewed),
    figuresTotal: numOrNull(raw.figuresTotal ?? v.figuresTotal),
  };
}

function normalizeDossier(input) {
  const root = input && typeof input === 'object' ? input : {};
  const pd = root.patentDossier && typeof root.patentDossier === 'object' ? root.patentDossier : root;
  const site = String(root.site || pd.site || 'US').toUpperCase();
  const platform = String(root.platform || pd.platform || 'amazon').toLowerCase();
  const usPatentAvailable =
    typeof pd.usPatentAvailable === 'boolean'
      ? pd.usPatentAvailable
      : pd.status === 'not_applicable'
        ? false
        : platform === 'amazon' && site === 'US';
  const dRaw = pd.design && typeof pd.design === 'object' ? pd.design : {};
  const items = (Array.isArray(dRaw.items) ? dRaw.items : []).map(normalizeDesignItem).filter((x) => x.no);
  const kw = pd.keyword || pd.utility || {};
  return {
    asin: String(root.asin || pd.asin || ''),
    site,
    platform,
    usPatentAvailable,
    status: String(pd.status || root.patentStatus || (usPatentAvailable ? 'unknown' : 'not_applicable')),
    ftoLevel: String(pd.ftoLevel || '').toUpperCase() || null,
    ftoReason: String(pd.ftoReason || '').trim(),
    conclusionLabel: String(pd.conclusionLabel || pd.deepConclusion?.label || '').trim(),
    conclusionReason: String(pd.conclusionReason || pd.deepConclusion?.reason || '').trim(),
    flipAction: String(pd.flipAction || pd.deepConclusion?.flipAction || '').trim(),
    productImage: safeImgSrc(pd.productImage || root.image),
    supplierPhoto: safeImgSrc(pd.supplierPhoto || root.supplierPhoto || root.quote?.photo),
    supplierUrl: safeHref(pd.supplierUrl || root.supplierUrl || root.quote?.url),
    keyword: {
      checkedCount: numOrNull(kw.checkedCount ?? kw.hitsTotal),
      relevantCount: numOrNull(kw.relevantCount ?? kw.related),
      blockingCount: numOrNull(kw.blockingCount ?? kw.activeCount),
      summary: String(kw.summary || root.ipSummary?.keywordSummary || '').trim(),
      relatedRows: Array.isArray(kw.relatedRows) ? kw.relatedRows : [],
    },
    design: {
      totalHits: numOrNull(dRaw.totalHits ?? dRaw.hitsTotal) ?? items.length,
      blockingCount: numOrNull(dRaw.blockingCount) ?? items.length,
      items,
    },
    gaps: Array.isArray(pd.gaps) ? pd.gaps.filter(Boolean) : [],
    openQuestions: Array.isArray(pd.openQuestions) ? pd.openQuestions.filter(Boolean) : [],
    nextSteps: Array.isArray(pd.nextSteps) ? pd.nextSteps.filter(Boolean) : [],
    troEvidence: Array.isArray(pd.troEvidence) ? pd.troEvidence : [],
  };
}

const verdictMeta = (v) =>
  v === 'A'
    ? {cls: 'badge-bad', label: 'A 高度相似'}
    : v === 'B'
      ? {cls: 'badge-warn', label: 'B 局部相似'}
      : v === 'C'
        ? {cls: 'badge-ok', label: 'C 差异明显'}
        : {cls: 'v-chip', label: '待视觉复核'};

const statusPillCls = (s) =>
  /有效|在权|active|valid|granted/i.test(s)
    ? 'badge-warn'
    : /失效|过期|expired|lapsed|invalid/i.test(s)
      ? 'badge-ok'
      : 'v-chip';

function renderCertCard(hit, esc) {
  const vm = verdictMeta(hit.visionVerdict);
  const simStr = hit.similarity != null ? `${hit.similarity.toFixed(1)}%` : '待核';
  const figStr =
    hit.figuresReviewed != null && hit.figuresTotal != null
      ? `已核附图 ${hit.figuresReviewed}/${hit.figuresTotal} 张`
      : hit.figuresReviewed != null
        ? `已核附图 ${hit.figuresReviewed} 张`
        : '附图核查数待补';
  return `<div class="wb-card pw-cert-card wb-col" role="region" aria-label="官方专利证件卡 ${esc(hit.no)}">
    <div class="wb-between"><span class="v-chip mono">US DESIGN PATENT</span><span class="badge ${statusPillCls(hit.status)}">${esc(hit.status)}</span></div>
    <div class="pw-cert-no mono">${esc(hit.no)}</div>
    <h4 class="pw-h4">${esc(hit.title)}</h4>
    <div class="wb-grid-2 pw-cert-meta">
      <div><span class="wb-dim">申请人</span><strong>${esc(hit.applicant)}</strong></div>
      <div><span class="wb-dim">公开 / 授权日</span><strong class="mono">${esc(hit.date)}</strong></div>
      <div><span class="wb-dim">外观相似度</span><strong class="mono">${esc(simStr)}</strong></div>
      <div><span class="wb-dim">视觉复核进度</span><strong class="mono">${esc(figStr)}</strong></div>
    </div>
    <div class="wb-col" style="align-items:flex-start;gap:5px"><span class="badge ${vm.cls}">${esc(vm.label)}</span><p class="wb-txt">${esc(hit.visionReason || '已完成外观检索建档，点击下方链接可直达官方完整高清多视图附图。')}</p></div>
    ${hit.googlePatentsUrl ? `<div class="wb-end"><a class="btn btn-sm btn-ink" href="${esc(hit.googlePatentsUrl)}" target="_blank" rel="noopener noreferrer">在 Google Patents 查看官方高清附图 ↗</a></div>` : ''}
  </div>`;
}

function renderFtoDraft(data, esc) {
  const troRows = data.troEvidence
    .map((row) => {
      if (typeof row === 'string') return `<tr><td colspan="2">${esc(row)}</td></tr>`;
      const k = row.dimension || row.item || row.check || row.name || row.label || '核查项';
      const v = row.result || row.status || row.finding || row.detail || row.value || '—';
      const note = row.note || row.basis || '';
      return `<tr><td><strong>${esc(k)}</strong></td><td>${esc(v)}${note ? `<div class="wb-dim">${esc(note)}</div>` : ''}</td></tr>`;
    })
    .join('');
  const relRows = data.keyword.relatedRows
    .slice(0, 8)
    .map((r) => {
      const no = r.no || r.patentNo || r.pubNo || '';
      const href = googlePatentsHref(no, r.googlePatentsUrl || r.url);
      return `<tr><td class="mono">${href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(no)} ↗</a>` : esc(no || '—')}</td><td>${esc(r.title || r.name || '—')}</td><td>${esc(r.status || r.legalStatus || '—')}</td></tr>`;
    })
    .join('');
  return `<div class="wb-card pw-fto-paper wb-col">
    <div class="wb-between"><span class="v-chip mono">FTO TRIAGE DRAFT</span><span class="mono wb-dim">${esc(data.asin || '—')} · ${esc(data.site)}</span></div>
    ${data.ftoReason ? `<p class="wb-txt">${esc(data.ftoReason)}</p>` : ''}
    ${troRows ? `<div class="pw-fto-sec"><h5 class="pw-h4">TRO 与侵权风险证据表</h5><table class="rv-table"><tbody>${troRows}</tbody></table></div>` : ''}
    ${relRows ? `<div class="pw-fto-sec"><h5 class="pw-h4">关键词相关专利明细</h5><table class="rv-table"><thead><tr><th>专利号</th><th>名称</th><th>状态</th></tr></thead><tbody>${relRows}</tbody></table></div>` : ''}
    ${data.openQuestions.length ? `<div class="pw-fto-sec"><h5 class="pw-h4">待律所/供应商核实问题</h5><ul>${data.openQuestions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
    ${data.nextSteps.length ? `<div class="pw-fto-sec"><h5 class="pw-h4">建议下一步动作</h5><ul>${data.nextSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
    ${!troRows && !relRows && !data.openQuestions.length && !data.gaps.length ? '<div class="empty-state">当前未附带更细的 FTO 底稿记录，可派给专利 Agent 补跑完整排查。</div>' : ''}
  </div>`;
}

function renderRightNotice(data, esc) {
  if (!data.usPatentAvailable) {
    return `<div class="banner banner-warn"><strong>未调用美国专利接口 · 待核</strong><div class="wb-txt">当前商品为 ${esc(data.platform.toUpperCase())} ${esc(data.site)} 站点，未自动执行美国外观/实用专利检索；不标记“已清”，下单前请按目标销售国单独排查。</div></div>`;
  }
  if (data.ftoLevel === 'RED') {
    return `<div class="banner pw-banner-bad"><strong>高风险红牌预警（FTO RED）</strong><div>${esc(data.ftoReason || data.conclusionReason || '存在高相似度在权专利或高危侵权风险，建议规避或改款前先咨询专业律所。')}</div></div>`;
  }
  const isOk = data.status === 'cleared' || data.ftoLevel === 'GREEN';
  const title =
    data.conclusionLabel ||
    (isOk ? '专利初筛未见直接阻断（仍需下单前人工复核）' : '存在需人工复核提醒项（FTO YELLOW）');
  const detail =
    data.conclusionReason || data.ftoReason || data.keyword.summary || '请结合左侧专利附图与下方清单逐条核验。';
  return `<div class="banner ${isOk ? 'banner-ok' : 'banner-warn'}"><strong>${esc(title)}</strong><div>${esc(detail)}</div>${data.flipAction ? `<div>改款 / 规避建议：${esc(data.flipAction)}</div>` : ''}</div>`;
}

function renderStageMain({data, ui, hit, patentImgLive, tfStyle, esc}) {
  if (ui.mode === 'fto') return renderFtoDraft(data, esc);
  if (ui.mode === 'sourcing') {
    return `<div class="wb-grid-2">
      <div class="wb-col"><span class="pw-dim">Amazon 实拍主图</span>${data.productImage ? `<div class="pw-img-frame"><img loading="eager" decoding="sync" src="${esc(data.productImage)}" referrerpolicy="no-referrer" alt="Amazon 商品图" style="${tfStyle}" /></div>` : '<div class="empty-state">暂无 Amazon 主图</div>'}</div>
      <div class="wb-col"><span class="pw-dim">1688 参考货源</span>${data.supplierPhoto ? `<div class="pw-img-frame"><img loading="eager" decoding="sync" src="${esc(data.supplierPhoto)}" referrerpolicy="no-referrer" alt="1688 参考图" style="${tfStyle}" /></div>` : '<div class="empty-state">暂无 1688 货源图</div>'}</div>
    </div>${data.supplierUrl ? `<div class="wb-end"><a class="btn btn-sm btn-ink" href="${esc(data.supplierUrl)}" target="_blank" rel="noopener noreferrer">打开 1688 同款原链 ↗</a></div>` : ''}`;
  }
  if (ui.focusTarget === 'product') {
    return `<div class="wb-col"><span class="pw-dim">Amazon 实拍主图（可缩放旋转对照）</span>${data.productImage ? `<div class="pw-img-frame is-tall"><img loading="eager" decoding="sync" src="${esc(data.productImage)}" referrerpolicy="no-referrer" alt="Amazon 主图" style="${tfStyle}" /></div>` : '<div class="empty-state">暂无商品主图</div>'}</div>`;
  }
  if (!hit) {
    return `<div class="wb-col"><span class="pw-dim">Amazon 实拍主图</span>${data.productImage ? `<div class="pw-img-frame is-tall"><img loading="eager" decoding="sync" src="${esc(data.productImage)}" referrerpolicy="no-referrer" alt="Amazon 主图" style="${tfStyle}" /></div>` : '<div class="empty-state">当前无外观专利命中记录</div>'}<div class="empty-state">${data.usPatentAvailable ? '未检出高相关外观专利命中项。' : '非美站未调用美国外观专利接口，请按目标国单独核查。'}</div></div>`;
  }
  if (patentImgLive) {
    return `<div class="wb-grid-2">
      <div class="wb-col"><span class="pw-dim">Amazon 实拍主图</span>${data.productImage ? `<div class="pw-img-frame"><img loading="eager" decoding="sync" src="${esc(data.productImage)}" referrerpolicy="no-referrer" alt="Amazon 主图" style="${tfStyle}" /></div>` : '<div class="empty-state">无商品图</div>'}</div>
      <div class="wb-col"><span class="pw-dim mono">${esc(hit.no)} 专利附图</span><div class="pw-img-frame"><img loading="eager" decoding="sync" data-pw-patent-img="${esc(hit.no)}" src="${esc(hit.photoUrl)}" referrerpolicy="no-referrer" alt="专利附图 ${esc(hit.no)}" style="${tfStyle}" /></div></div>
    </div>`;
  }
  return `<div class="wb-col">
    ${renderCertCard(hit, esc)}
    ${data.productImage ? `<button type="button" class="wb-card pw-ref-strip" data-pw-focus="product" title="点击放大旋转查看商品实拍"><img loading="eager" src="${esc(data.productImage)}" referrerpolicy="no-referrer" alt="Amazon 实拍对照" /><div><strong>对照：Amazon 实拍主图</strong><span class="wb-dim">点击切换至高清缩放对照视图 →</span></div></button>` : ''}
  </div>`;
}

export function renderPatentWorkbench(host, dossier, {esc, actions, compact = false} = {}) {
  if (!host) return;
  const safeEsc = esc || defaultEsc;
  const data = normalizeDossier(dossier);
  const brokenPhotos = new Set();
  const ui = {
    mode: 'compare',
    selectedIdx: 0,
    focusTarget: data.design.items.length ? 'patent' : 'product',
    zoom: 1,
    rotate: 0,
  };
  const hasLiveImg = (h) =>
    Boolean(h && (h.photoSource === 'local' || h.photoSource === 'signed') && h.photoUrl && !brokenPhotos.has(h.no));

  function render() {
    const hits = data.design.items;
    const hit = hits[ui.selectedIdx] || null;
    const patentImgLive = hasLiveImg(hit);
    const showingRealImage =
      (ui.mode === 'compare' &&
        ((ui.focusTarget === 'product' && Boolean(data.productImage)) ||
          (ui.focusTarget === 'patent' && patentImgLive))) ||
      (ui.mode === 'sourcing' && Boolean(data.productImage || data.supplierPhoto));
    const tfStyle = `transform: scale(${ui.zoom.toFixed(2)}) rotate(${ui.rotate}deg)`;
    const stageMainHtml = renderStageMain({data, ui, hit, patentImgLive, tfStyle, esc: safeEsc});
    const kwStat = [
      data.keyword.checkedCount != null ? `检索 ${data.keyword.checkedCount} 件` : null,
      data.keyword.relevantCount != null ? `相关 ${data.keyword.relevantCount} 件` : null,
      data.keyword.blockingCount != null ? `在权阻断 ${data.keyword.blockingCount} 件` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    host.innerHTML = `<div class="pw-shell ${compact ? 'is-compact' : ''}">
      <div class="pw-left wb-col">
        <div class="pw-left-inner wb-col">
          <div class="pw-mode-bar" role="tablist" aria-label="证据视图模式">
            <button type="button" class="pw-mode-btn ${ui.mode === 'compare' ? 'active' : ''}" data-pw-mode="compare">产品与专利附图</button>
            <button type="button" class="pw-mode-btn ${ui.mode === 'sourcing' ? 'active' : ''}" data-pw-mode="sourcing">1688 货源对比</button>
            <button type="button" class="pw-mode-btn ${ui.mode === 'fto' ? 'active' : ''}" data-pw-mode="fto">FTO 原始底稿</button>
          </div>
          <div class="pw-stage-viewport wb-col">${stageMainHtml}</div>
          ${showingRealImage ? `<div class="pw-zoom-bar" role="toolbar" aria-label="图像缩放与旋转"><button type="button" data-pw-z="out">−</button><span class="mono">${Math.round(ui.zoom * 100)}%</span><button type="button" data-pw-z="in">+</button><button type="button" data-pw-z="rot">↻</button><button type="button" data-pw-z="reset">重置</button></div>` : ''}
          ${
            ui.mode === 'compare' && (data.productImage || hits.length)
              ? `<div class="pw-thumb-strip wb-row" role="tablist">${data.productImage ? `<button type="button" class="wb-pill ${ui.focusTarget === 'product' ? 'active' : ''}" data-pw-focus="product"><img src="${safeEsc(data.productImage)}" referrerpolicy="no-referrer" alt="" /><span>商品实拍</span></button>` : ''}${hits.map((h, i) => `<button type="button" class="wb-pill ${ui.focusTarget === 'patent' && ui.selectedIdx === i ? 'active' : ''}" data-pw-pick="${i}"><span class="mono">${safeEsc(h.no)}</span>${h.visionVerdict ? `<em class="badge ${verdictMeta(h.visionVerdict).cls}">${safeEsc(h.visionVerdict)}</em>` : ''}</button>`).join('')}</div>`
              : ''
          }
        </div>
      </div>
      <div class="pw-right wb-col">
        <div class="pw-right-scroll wb-col">
          ${renderRightNotice(data, safeEsc)}
          <div class="wb-col">
            <div class="wb-between"><h4 class="pw-h4">外观专利命中列表</h4><span class="mono pw-dim">${hits.length} 条命中${data.design.blockingCount != null ? ` · ${data.design.blockingCount} 在权` : ''}</span></div>
            ${
              hits.length
                ? `<div class="wb-col">${hits
                    .map((h, i) => {
                      const vm = verdictMeta(h.visionVerdict);
                      const isSel = ui.mode === 'compare' && ui.focusTarget === 'patent' && ui.selectedIdx === i;
                      const fig =
                        h.figuresReviewed != null && h.figuresTotal != null
                          ? `（已核 ${h.figuresReviewed}/${h.figuresTotal}图）`
                          : '';
                      return `<div class="pw-hit-row ${isSel ? 'is-active' : ''}" data-pw-pick="${i}" tabindex="0" role="button"><div class="wb-flex1"><div class="wb-row"><strong class="mono">${safeEsc(h.no)}</strong><span class="badge ${statusPillCls(h.status)}">${safeEsc(h.status)}</span><span class="badge ${vm.cls}">${safeEsc(vm.label)}</span>${h.similarity != null ? `<span class="pw-dim mono">${h.similarity.toFixed(0)}%</span>` : ''}</div><div class="pw-hit-title">${safeEsc(h.title)}</div>${h.visionReason ? `<div class="pw-hit-reason">${safeEsc(h.visionReason)}${safeEsc(fig)}</div>` : ''}</div>${h.googlePatentsUrl ? `<a class="btn btn-sm btn-ghost" href="${safeEsc(h.googlePatentsUrl)}" target="_blank" rel="noopener noreferrer" data-pw-ext="1" title="Google Patents">↗</a>` : ''}</div>`;
                    })
                    .join('')}</div>`
                : `<div class="empty-state">${data.usPatentAvailable ? '未检出外观专利命中记录' : '非美站未调用美国外观图搜接口'}</div>`
            }
          </div>
          <div class="wb-col">
            <div class="wb-between"><h4 class="pw-h4">FTO 风险核查表</h4>${data.troEvidence.length ? `<span class="mono pw-dim">${data.troEvidence.length} 项证据</span>` : ''}</div>
            <div class="wb-col">
              <div class="pw-fto-row"><span>关键词专利初筛</span><strong>${safeEsc(data.keyword.summary || kwStat || (data.usPatentAvailable ? '已检索并核查法律状态' : '未调用美国专利接口 · 待核'))}</strong></div>
              ${
                data.gaps.length
                  ? `<div class="pw-fto-row"><span>未解缺口 (${data.gaps.length})</span><ul>${data.gaps
                      .slice(0, 4)
                      .map((g) => `<li>${safeEsc(g)}</li>`)
                      .join('')}</ul></div>`
                  : ''
              }
              ${
                data.nextSteps.length
                  ? `<div class="pw-fto-row"><span>建议动作</span><ul>${data.nextSteps
                      .slice(0, 3)
                      .map((s) => `<li>${safeEsc(s)}</li>`)
                      .join('')}</ul></div>`
                  : ''
              }
              ${
                data.openQuestions.length
                  ? `<div class="pw-fto-row"><span>待核问题 (${data.openQuestions.length})</span><ul>${data.openQuestions
                      .slice(0, 3)
                      .map((q) => `<li>${safeEsc(q)}</li>`)
                      .join('')}</ul></div>`
                  : ''
              }
            </div>
            ${actions?.askAgent && data.asin ? `<div class="wb-end"><button type="button" class="btn btn-sm btn-ghost" data-pw-ask="1">派给专利 Agent 复核</button></div>` : ''}
          </div>
        </div>
        <div class="pw-disclaimer" role="note">${safeEsc(PATENT_DISCLAIMER)}</div>
      </div>
    </div>`;

    host.querySelectorAll('[data-pw-mode]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.mode = b.dataset.pwMode;
        ui.zoom = 1;
        ui.rotate = 0;
        render();
      }),
    );
    host.querySelectorAll('[data-pw-focus]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.mode = 'compare';
        ui.focusTarget = b.dataset.pwFocus;
        ui.zoom = 1;
        ui.rotate = 0;
        render();
      }),
    );
    host.querySelectorAll('[data-pw-pick]').forEach((el) => {
      const pick = () => {
        ui.mode = 'compare';
        ui.focusTarget = 'patent';
        ui.selectedIdx = Number(el.dataset.pwPick) || 0;
        ui.zoom = 1;
        ui.rotate = 0;
        render();
      };
      el.addEventListener('click', pick);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
    });
    host.querySelectorAll('[data-pw-ext]').forEach((a) => a.addEventListener('click', (e) => e.stopPropagation()));
    host.querySelectorAll('[data-pw-z]').forEach((b) =>
      b.addEventListener('click', () => {
        const a = b.dataset.pwZ;
        if (a === 'in') ui.zoom = Math.min(2.6, +(ui.zoom + 0.25).toFixed(2));
        else if (a === 'out') ui.zoom = Math.max(0.6, +(ui.zoom - 0.25).toFixed(2));
        else if (a === 'rot') ui.rotate = (ui.rotate + 90) % 360;
        else {
          ui.zoom = 1;
          ui.rotate = 0;
        }
        render();
      }),
    );
    host.querySelectorAll('img[data-pw-patent-img]').forEach((img) =>
      img.addEventListener(
        'error',
        () => {
          const no = img.dataset.pwPatentImg;
          if (no && !brokenPhotos.has(no)) {
            brokenPhotos.add(no);
            ui.zoom = 1;
            ui.rotate = 0;
            render();
          }
        },
        {once: true},
      ),
    );
    host.querySelector('[data-pw-ask]')?.addEventListener('click', () => {
      actions?.askAgent?.(`核查 ${data.asin} 专利和侵权风险`, 'patent');
    });
  }

  render();
}
