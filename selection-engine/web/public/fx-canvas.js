// fx-canvas.js — 60fps 黑曜石极光丝绸画布 + 全球点阵站点地图 + 数字滚动 + 可选柔和音效

const PULSE_RGB = {
  mint: [79, 125, 243],
  pass: [104, 201, 138],
  warn: [245, 183, 73],
  alert: [244, 93, 115],
};

const WORLD_POLYGONS = [
  // North America
  [
    [-168, 66],
    [-150, 70],
    [-128, 70],
    [-95, 68],
    [-82, 62],
    [-66, 60],
    [-56, 52],
    [-64, 44],
    [-72, 41],
    [-76, 35],
    [-81, 25],
    [-85, 29],
    [-96, 26],
    [-97, 19],
    [-87, 21],
    [-83, 10],
    [-78, 8],
    [-87, 13],
    [-104, 19],
    [-115, 31],
    [-122, 37],
    [-125, 48],
    [-136, 58],
    [-154, 59],
    [-166, 60],
  ],
  // Greenland
  [
    [-52, 60],
    [-42, 60],
    [-22, 70],
    [-18, 80],
    [-44, 83],
    [-62, 78],
    [-55, 68],
  ],
  // South America
  [
    [-78, 9],
    [-66, 10],
    [-50, 0],
    [-36, -6],
    [-38, -16],
    [-48, -26],
    [-56, -34],
    [-65, -45],
    [-68, -54],
    [-73, -50],
    [-72, -32],
    [-71, -18],
    [-80, -4],
    [-79, 3],
  ],
  // Europe
  [
    [-9, 37],
    [-9, 43],
    [-2, 48],
    [6, 52],
    [10, 56],
    [5, 61],
    [14, 68],
    [28, 70],
    [40, 66],
    [42, 54],
    [38, 46],
    [28, 41],
    [22, 37],
    [15, 39],
    [6, 43],
    [-4, 36],
  ],
  // UK
  [
    [-6, 50],
    [2, 51],
    [1, 55],
    [-3, 58],
    [-6, 57],
    [-5, 52],
  ],
  // Africa
  [
    [-16, 15],
    [-16, 26],
    [-6, 35],
    [10, 36],
    [24, 32],
    [33, 31],
    [42, 12],
    [51, 11],
    [41, -4],
    [40, -18],
    [32, -30],
    [20, -34],
    [14, -22],
    [12, -6],
    [8, 4],
    [-6, 5],
    [-14, 10],
  ],
  // Asia
  [
    [34, 42],
    [44, 40],
    [50, 32],
    [58, 22],
    [68, 24],
    [74, 14],
    [78, 8],
    [86, 20],
    [94, 16],
    [102, 2],
    [106, 10],
    [109, 20],
    [119, 24],
    [122, 32],
    [129, 36],
    [138, 44],
    [142, 54],
    [160, 60],
    [174, 66],
    [150, 72],
    [110, 74],
    [72, 72],
    [46, 68],
    [40, 54],
  ],
  // Japan
  [
    [130, 31],
    [136, 34],
    [141, 38],
    [145, 44],
    [141, 44],
    [139, 37],
    [132, 33],
  ],
  // SE Asia Islands
  [
    [108, 2],
    [116, 6],
    [119, 1],
    [112, -4],
    [105, -6],
    [96, 4],
  ],
  // Australia
  [
    [114, -22],
    [122, -16],
    [134, -12],
    [144, -14],
    [153, -26],
    [150, -37],
    [138, -36],
    [128, -32],
    [115, -34],
  ],
];

export const SITE_BEACONS = [
  {
    code: 'US',
    label: '美国 US',
    desc: '全平台主力站',
    lon: -98,
    lat: 39,
    hub: true,
  },
  {
    code: 'MX',
    label: '墨西哥 MX',
    desc: 'Amazon 拉美站',
    lon: -102,
    lat: 23,
    hub: false,
  },
  {
    code: 'GB',
    label: '英国 GB',
    desc: 'Amazon · TikTok',
    lon: -2,
    lat: 53,
    hub: true,
  },
  {
    code: 'DE',
    label: '德国 DE',
    desc: '欧洲枢纽',
    lon: 10,
    lat: 51,
    hub: true,
  },
  {
    code: 'CN',
    label: '中国 1688',
    desc: '同款核价',
    lon: 118,
    lat: 30,
    hub: true,
  },
  {
    code: 'SG',
    label: '新加坡 SG',
    desc: 'Shopee 东南亚枢纽',
    lon: 104,
    lat: 2,
    hub: false,
  },
  {
    code: 'JP',
    label: '日本 JP',
    desc: 'Amazon · TikTok',
    lon: 138,
    lat: 36,
    hub: false,
  },
];

const SITE_LINKS = [
  ['CN', 'US'],
  ['CN', 'DE'],
  ['CN', 'GB'],
  ['CN', 'JP'],
  ['CN', 'SG'],
  ['US', 'MX'],
];

const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const isLight = () => document.documentElement.dataset.theme === 'light';

const fxState = {
  mode: 'idle',
  focusX: 0.58,
  focusY: 0.56,
  targetFocusX: 0.58,
  targetFocusY: 0.56,
  pulseRGB: PULSE_RGB.mint,
  pulseStrength: 0,
  pulseStart: 0,
  pointerX: 0.5,
  pointerY: 0.45,
};

let redrawHook = null;

/** 更新全局极光画布状态与焦点坐标（平滑过渡） */
export function setFxState({mode, focusX, focusY, pulseColor} = {}) {
  if (mode) fxState.mode = mode;
  if (Number.isFinite(focusX)) fxState.targetFocusX = Math.max(0.08, Math.min(0.92, focusX));
  if (Number.isFinite(focusY)) fxState.targetFocusY = Math.max(0.16, Math.min(0.84, focusY));
  if (pulseColor && PULSE_RGB[pulseColor]) fxState.pulseRGB = PULSE_RGB[pulseColor];
  if (reducedMotion()) {
    fxState.focusX = fxState.targetFocusX;
    fxState.focusY = fxState.targetFocusY;
    redrawHook?.();
  }
}

/** 触发柔和的一次性语义能量涟漪（pass / warn / alert），900ms 内平滑衰减 */
export function triggerFxPulse(kind = 'pass') {
  const rgb = PULSE_RGB[kind] || PULSE_RGB.mint;
  fxState.pulseRGB = rgb;
  fxState.pulseStrength = kind === 'alert' ? 0.92 : kind === 'warn' ? 0.72 : 0.58;
  fxState.pulseStart = performance.now();
  if (reducedMotion()) redrawHook?.();
}

function drawSilkRibbon(ctx, w, h, t, light, opts) {
  const {yBase, amp, freq, strands, spread, alphaBase, phaseOffset, slope, rgb, bandThickness = 0.14} = opts;
  ctx.save();
  ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
  const steps = 54;
  const samplePoint = (u, ratio = 0, yOffset = 0) => {
    const x = -w * 0.06 + u * w * 1.12;
    const diagonal = (0.5 - u) * slope * h;
    const waveA = Math.sin(u * freq + t * opts.speed + phaseOffset + ratio * 1.7) * amp * h;
    const waveB = Math.cos(u * freq * 0.58 - t * opts.speed * 0.48 + ratio * 2.2) * amp * 0.42 * h;
    const twist = Math.sin(u * Math.PI * 1.55 + phaseOffset) * spread * ratio * h;
    const focusPull = Math.exp(-Math.pow((u - fxState.focusX) / 0.28, 2)) * 0.045 * h * (0.5 - Math.abs(ratio));
    return {x, y: yBase * h + diagonal + waveA + waveB + twist - focusPull + yOffset};
  };

  if (!light) {
    const upper = [];
    const lower = [];
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const pinch = 0.58 + 0.42 * Math.sin(u * Math.PI);
      const half = bandThickness * h * pinch * 0.5;
      upper.push(samplePoint(u, -0.35, -half));
      lower.push(samplePoint(u, 0.35, half));
    }
    ctx.beginPath();
    ctx.moveTo(upper[0].x, upper[0].y);
    for (let i = 1; i <= steps; i += 1) ctx.lineTo(upper[i].x, upper[i].y);
    for (let i = steps; i >= 0; i -= 1) ctx.lineTo(lower[i].x, lower[i].y);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, h * 0.72, w, h * 0.16);
    const core = `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
    fill.addColorStop(0, `rgba(${core}, 0)`);
    fill.addColorStop(0.28, `rgba(${core}, ${alphaBase * 0.55})`);
    fill.addColorStop(Math.max(0.32, Math.min(0.76, fxState.focusX)), `rgba(232, 242, 255, ${alphaBase * 0.88})`);
    fill.addColorStop(0.84, `rgba(${core}, ${alphaBase * 0.42})`);
    fill.addColorStop(1, `rgba(${core}, 0)`);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  for (let s = 0; s < strands; s += 1) {
    const ratio = strands === 1 ? 0 : s / (strands - 1) - 0.5;
    const strandAlpha = alphaBase * (1 - Math.abs(ratio) * 1.4);
    if (strandAlpha <= 0.002) continue;

    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const p = samplePoint(i / steps, ratio, 0);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    const grad = ctx.createLinearGradient(0, h * 0.74, w, h * 0.14);
    const core = `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
    const crest = light ? '33, 75, 194' : '232, 242, 255';
    grad.addColorStop(0, `rgba(${core}, 0)`);
    grad.addColorStop(0.24, `rgba(${core}, ${strandAlpha * 0.62})`);
    grad.addColorStop(Math.max(0.28, Math.min(0.78, fxState.focusX)), `rgba(${crest}, ${strandAlpha * 1.55})`);
    grad.addColorStop(0.84, `rgba(${core}, ${strandAlpha * 0.48})`);
    grad.addColorStop(1, `rgba(${core}, 0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = s === 0 || s === strands - 1 ? 1.5 : s % 3 === 0 ? 1.15 : 0.8;
    ctx.stroke();
  }
  ctx.restore();
}

export function initAuroraFx() {
  const canvas = document.getElementById('aurora-canvas');
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let phase = 0;

  const motes = Array.from({length: 24}, (_, i) => ({
    x: ((i * 67 + 13) % 100) / 100,
    y: ((i * 37 + 29) % 100) / 100,
    r: 0.55 + (i % 3) * 0.28,
    v: 0.005 + (i % 4) * 0.003,
    drift: i * 1.1,
  }));

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize, {passive: true});

  const drawFrame = (now = performance.now()) => {
    ctx.clearRect(0, 0, width, height);
    const light = isLight();
    fxState.focusX += (fxState.targetFocusX - fxState.focusX) * (reducedMotion() ? 1 : 0.08);
    fxState.focusY += (fxState.targetFocusY - fxState.focusY) * (reducedMotion() ? 1 : 0.08);

    let ripple = 0;
    if (fxState.pulseStrength > 0.005) {
      const elapsed = now - fxState.pulseStart;
      if (elapsed >= 920) fxState.pulseStrength = 0;
      else ripple = fxState.pulseStrength * Math.sin((elapsed / 920) * Math.PI);
    }

    const baseMint = light ? [59, 106, 232] : [79, 125, 243];
    const mixRGB = (base, pulse, k) => [
      Math.round(base[0] + (pulse[0] - base[0]) * k),
      Math.round(base[1] + (pulse[1] - base[1]) * k),
      Math.round(base[2] + (pulse[2] - base[2]) * k),
    ];
    const activeRGB = mixRGB(baseMint, fxState.pulseRGB, ripple * 0.72);
    const runningBoost = fxState.mode === 'running' ? 1.38 : fxState.mode === 'planning' ? 1.18 : 1;

    // 焦点体积光晕
    const fx = fxState.focusX * width + (fxState.pointerX - 0.5) * 18;
    const fy = fxState.focusY * height + (fxState.pointerY - 0.5) * 14;
    const halo = ctx.createRadialGradient(fx, fy, 10, fx, fy, Math.max(width, height) * 0.36);
    const hAlpha = (light ? 0.14 : 0.2) * runningBoost + ripple * 0.14;
    halo.addColorStop(0, `rgba(${activeRGB[0]}, ${activeRGB[1]}, ${activeRGB[2]}, ${hAlpha})`);
    halo.addColorStop(0.45, `rgba(${activeRGB[0]}, ${activeRGB[1]}, ${activeRGB[2]}, ${hAlpha * 0.26})`);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    // 右上斜升柔和极光柱
    const plume = ctx.createRadialGradient(width * 0.68, height * 0.14, 20, width * 0.66, height * 0.28, width * 0.44);
    plume.addColorStop(0, `rgba(${light ? '59, 106, 232' : '122, 162, 255'}, ${light ? 0.09 : 0.11})`);
    plume.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = plume;
    ctx.fillRect(0, 0, width, height);

    // 3 层黑曜石体积丝绸极光帷幕（西南向东北斜升，冷钻钴蓝层次）
    const speedScale = fxState.mode === 'running' ? 1.65 : fxState.mode === 'planning' ? 1.2 : 0.62;
    drawSilkRibbon(ctx, width, height, phase, light, {
      yBase: 0.5,
      slope: 0.36,
      amp: 0.088,
      freq: 3.7,
      strands: 16,
      spread: 0.22,
      bandThickness: 0.24,
      speed: 0.68 * speedScale,
      alphaBase: (light ? 0.068 : 0.125) * runningBoost + ripple * 0.04,
      phaseOffset: 0.35,
      rgb: activeRGB,
    });
    drawSilkRibbon(ctx, width, height, phase, light, {
      yBase: 0.39,
      slope: 0.56,
      amp: 0.072,
      freq: 4.6,
      strands: 13,
      spread: 0.17,
      bandThickness: 0.18,
      speed: -0.48 * speedScale,
      alphaBase: (light ? 0.052 : 0.105) * runningBoost + ripple * 0.032,
      phaseOffset: 1.95,
      rgb: light ? [79, 125, 243] : [122, 162, 255],
    });
    drawSilkRibbon(ctx, width, height, phase, light, {
      yBase: 0.63,
      slope: 0.28,
      amp: 0.085,
      freq: 2.9,
      strands: 10,
      spread: 0.19,
      bandThickness: 0.2,
      speed: 0.4 * speedScale,
      alphaBase: (light ? 0.045 : 0.088) * runningBoost,
      phaseOffset: 4.1,
      rgb: [37, 99, 235],
    });

    // 极克制微光浮尘（最多 24 颗，不抢丝绸层次）
    for (const m of motes) {
      const mx = ((m.x + phase * m.v * (fxState.mode === 'running' ? 1.6 : 0.35)) % 1) * width;
      const my = m.y * height + Math.sin(phase * 0.8 + m.drift) * 14;
      const fade = 0.09 + 0.15 * Math.sin(phase * 1.1 + m.drift);
      ctx.fillStyle = `rgba(${activeRGB[0]}, ${activeRGB[1]}, ${activeRGB[2]}, ${light ? fade * 0.4 : fade})`;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 脉冲能量环（事件触发时柔和扩开）
    if (ripple > 0.02) {
      const elapsed = now - fxState.pulseStart;
      const ringR = 26 + (elapsed / 920) * Math.min(width, height) * 0.34;
      ctx.strokeStyle = `rgba(${fxState.pulseRGB[0]}, ${fxState.pulseRGB[1]}, ${fxState.pulseRGB[2]}, ${ripple * 0.52})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(fx, fy, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const loop = (now) => {
    if (!document.hidden && !reducedMotion()) {
      phase += 0.014;
      drawFrame(now);
    }
    rafId = window.requestAnimationFrame(loop);
  };

  drawFrame();
  rafId = window.requestAnimationFrame(loop);

  window.addEventListener(
    'pointermove',
    (e) => {
      fxState.pointerX = e.clientX / Math.max(1, width);
      fxState.pointerY = e.clientY / Math.max(1, height);
      const card = e.target instanceof Element ? e.target.closest('.spotlight-card') : null;
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
      }
    },
    {passive: true},
  );

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) drawFrame();
  });

  redrawHook = () => drawFrame();
  window.__sorftimeRedrawFx = redrawHook;
  return () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };
}

function pointInPoly(lon, lat, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const projectLonLat = (lon, lat, w, h) => ({
  x: ((lon + 178) / 356) * w,
  y: ((84 - lat) / 146) * h,
});

const WORLD_DOTS = (() => {
  const dots = [];
  for (let lat = -54; lat <= 78; lat += 6.2) {
    for (let lon = -168; lon <= 174; lon += 6.6) {
      if (WORLD_POLYGONS.some((poly) => pointInPoly(lon, lat, poly))) {
        dots.push([lon, lat]);
      }
    }
  }
  return dots;
})();

/** 在右下底座 Canvas 上渲染零外部图片的全球点阵地图与覆盖站点信标 */
export function drawWorldDotMap(canvas, {activeSites = ['US', 'GB', 'DE', 'CN'], hoveredSite = null} = {}) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(200, Math.round(rect.width || 280));
  const h = Math.max(84, Math.round(rect.height || 104));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const light = isLight();
  const dotColor = light ? 'rgba(33, 75, 194, 0.22)' : 'rgba(166, 194, 255, 0.32)';
  ctx.fillStyle = dotColor;
  for (const [lon, lat] of WORLD_DOTS) {
    const p = projectLonLat(lon, lat, w, h);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.05, 0, Math.PI * 2);
    ctx.fill();
  }

  const byCode = new Map(SITE_BEACONS.map((b) => [b.code, {...b, ...projectLonLat(b.lon, b.lat, w, h)}]));
  ctx.strokeStyle = light ? 'rgba(59, 106, 232, 0.28)' : 'rgba(79, 125, 243, 0.30)';
  ctx.lineWidth = 0.85;
  for (const [aCode, bCode] of SITE_LINKS) {
    const a = byCode.get(aCode);
    const b = byCode.get(bCode);
    if (!a || !b) continue;
    const mx = (a.x + b.x) / 2;
    const my = Math.min(a.y, b.y) - 10;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
  }

  for (const b of byCode.values()) {
    const active = activeSites.includes(b.code);
    const hot = hoveredSite === b.code;
    const rOuter = hot ? 9.5 : b.hub ? 7 : 5;
    const g = ctx.createRadialGradient(b.x, b.y, 0.5, b.x, b.y, rOuter);
    if (light) {
      g.addColorStop(0, active || hot ? 'rgba(59, 106, 232, 0.52)' : 'rgba(122, 162, 255, 0.36)');
      g.addColorStop(1, 'rgba(59, 106, 232, 0)');
    } else {
      g.addColorStop(0, active ? 'rgba(147, 184, 255, 0.92)' : 'rgba(79, 125, 243, 0.65)');
      g.addColorStop(1, 'rgba(79, 125, 243, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, rOuter, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = light
      ? hot
        ? '#214bc2'
        : active
          ? '#3b6ae8'
          : '#7aa2ff'
      : hot
        ? '#ffffff'
        : active
          ? '#bfd8ff'
          : '#7aa2ff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, hot ? 2.8 : b.hub ? 2.1 : 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function bindWorldMapHover(canvas, tooltipEl, activeSites = ['US', 'GB', 'DE', 'CN']) {
  if (!canvas || !tooltipEl) return;
  const onMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let nearest = null;
    let best = 18;
    for (const b of SITE_BEACONS) {
      const p = projectLonLat(b.lon, b.lat, rect.width, rect.height);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < best) {
        best = d;
        nearest = b;
      }
    }
    if (nearest) {
      tooltipEl.hidden = false;
      tooltipEl.textContent = `${nearest.label} · ${nearest.desc}`;
      drawWorldDotMap(canvas, {activeSites, hoveredSite: nearest.code});
    } else {
      tooltipEl.hidden = true;
      drawWorldDotMap(canvas, {activeSites, hoveredSite: null});
    }
  };
  canvas.addEventListener('pointermove', onMove, {passive: true});
  canvas.addEventListener('pointerleave', () => {
    tooltipEl.hidden = true;
    drawWorldDotMap(canvas, {activeSites, hoveredSite: null});
  });
}

export function animateNumber(el, target, {duration = 560, suffix = ''} = {}) {
  if (!el || !Number.isFinite(target)) {
    if (el) el.textContent = '—';
    return;
  }
  if (reducedMotion()) {
    el.textContent = `${Math.round(target).toLocaleString('en-US')}${suffix}`;
    return;
  }
  const startVal = Number(String(el.textContent ?? '').replace(/[^0-9.-]/g, '')) || 0;
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = Math.round(startVal + (target - startVal) * eased);
    el.textContent = `${val.toLocaleString('en-US')}${suffix}`;
    if (p < 1) window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

let audioCtx = null;
function playTone(enabled, freq, duration = 0.04, gainVal = 0.016) {
  if (!enabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration + 0.01);
  } catch {
    /* 浏览器拦截自动播放时安静忽略 */
  }
}

export const playTick = (enabled) => playTone(enabled, 660, 0.032, 0.014);

export function playPhaseChime(enabled, kind = 'pass') {
  if (kind === 'alert') playTone(enabled, 220, 0.14, 0.022);
  else if (kind === 'warn') playTone(enabled, 440, 0.09, 0.016);
  else playTone(enabled, 740, 0.075, 0.014);
}
