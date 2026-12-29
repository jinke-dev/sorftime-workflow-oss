// fx-canvas.js — 60fps 跨境航线星图 Canvas + 全局光斑追踪 + 数字滚动 + 可选微音效

const NODES = [
  {code: 'CN', x: 0.72, y: 0.36, hub: true},
  {code: 'US', x: 0.18, y: 0.32, hub: true},
  {code: 'GB', x: 0.45, y: 0.24, hub: false},
  {code: 'DE', x: 0.51, y: 0.29, hub: true},
  {code: 'SG', x: 0.71, y: 0.64, hub: false},
  {code: 'JP', x: 0.84, y: 0.34, hub: false},
  {code: 'MX', x: 0.21, y: 0.54, hub: false},
  {code: 'VN', x: 0.69, y: 0.52, hub: false},
];

const ROUTES = [
  [0, 1],
  [0, 3],
  [0, 2],
  [0, 4],
  [0, 5],
  [0, 6],
  [4, 7],
  [3, 1],
];

const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initOrbitalFx() {
  const canvas = document.getElementById('orbital-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let pointerX = 0.5;
  let pointerY = 0.4;
  let phase = 0;
  const ambient = Array.from({length: 54}, (_, i) => ({
    x: ((i * 73) % 100) / 100,
    y: ((i * 41) % 100) / 100,
    r: 0.9 + (i % 3) * 0.55,
    s: 0.15 + (i % 5) * 0.08,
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

  const isLight = () => document.documentElement.dataset.theme === 'light';

  const drawFrame = () => {
    ctx.clearRect(0, 0, width, height);
    const light = isLight();
    const accent = light ? '2, 132, 199' : '34, 211, 238';
    const emerald = light ? '5, 150, 105' : '16, 185, 129';
    const px = (pointerX - 0.5) * 26;
    const py = (pointerY - 0.5) * 18;

    for (const star of ambient) {
      const sy = ((star.y + phase * star.s * 0.008) % 1) * height;
      const sx = star.x * width + px * star.s;
      ctx.fillStyle = `rgba(${accent}, ${light ? 0.18 : 0.22})`;
      ctx.beginPath();
      ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const pts = NODES.map((n) => ({
      ...n,
      x: n.x * width + px * (n.hub ? 0.85 : 0.45),
      y: n.y * height + py * (n.hub ? 0.85 : 0.45),
    }));

    for (let i = 0; i < ROUTES.length; i += 1) {
      const a = pts[ROUTES[i][0]];
      const b = pts[ROUTES[i][1]];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - Math.abs(a.x - b.x) * 0.18;

      ctx.strokeStyle = `rgba(${accent}, ${light ? 0.16 : 0.13})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();

      if (!reducedMotion()) {
        const t = (phase * 0.12 + i * 0.17) % 1;
        const inv = 1 - t;
        const tx = inv * inv * a.x + 2 * inv * t * mx + t * t * b.x;
        const ty = inv * inv * a.y + 2 * inv * t * my + t * t * b.y;
        ctx.fillStyle = `rgba(${i % 2 === 0 ? accent : emerald}, 0.88)`;
        ctx.beginPath();
        ctx.arc(tx, ty, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const p of pts) {
      const pulse = reducedMotion() ? 0 : Math.sin(phase * 1.4 + p.x * 0.01) * 2.5;
      ctx.fillStyle = `rgba(${p.hub ? accent : emerald}, ${p.hub ? 0.9 : 0.65})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.hub ? 3.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
      if (p.hub) {
        ctx.strokeStyle = `rgba(${accent}, 0.25)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10 + pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = '10px Cascadia Code, Consolas, monospace';
      ctx.fillStyle = `rgba(${light ? '15, 23, 42' : '148, 163, 184'}, ${light ? 0.55 : 0.45})`;
      ctx.fillText(p.code, p.x + 9, p.y + 3);
    }
  };

  const loop = () => {
    if (!document.hidden && !reducedMotion()) {
      phase += 0.016;
      drawFrame();
    }
    rafId = window.requestAnimationFrame(loop);
  };

  drawFrame();
  rafId = window.requestAnimationFrame(loop);

  window.addEventListener(
    'pointermove',
    (e) => {
      pointerX = e.clientX / Math.max(1, width);
      pointerY = e.clientY / Math.max(1, height);
      const target = e.target instanceof Element ? e.target.closest('.spotlight-card') : null;
      if (target) {
        const rect = target.getBoundingClientRect();
        target.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        target.style.setProperty('--my', `${e.clientY - rect.top}px`);
      }
    },
    {passive: true},
  );

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) drawFrame();
  });

  window.__sorftimeRedrawFx = drawFrame;
  return () => window.cancelAnimationFrame(rafId);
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
export function playTick(enabled) {
  if (!enabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 680;
    gain.gain.value = 0.018;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.035);
  } catch {
    /* 浏览器拦截自动播放时安静忽略 */
  }
}

initOrbitalFx();
