/* Ambiente del hero: copos de nieve (frío) y brasas (calor).
   El valor "mix" va de 0 (todo frío) a 1 (todo calor); los dos tipos de
   partícula se funden según ese valor, igual que los fondos de color.
   Se pausa fuera de pantalla y con la pestaña oculta. Con "reducir
   movimiento" dibuja un solo cuadro quieto. */

let targetMix = 0;
let shownMix = 0;

export function setAmbientMix(value) {
  targetMix = Math.max(0, Math.min(1, value));
}

function sprite(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function initAmbient() {
  const canvas = document.querySelector('[data-ambient]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const snowSprite = sprite(48, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(214,240,250,0.8)'], [1, 'rgba(190,230,245,0)']]);
  const emberSprite = sprite(48, [[0, 'rgba(255,236,190,1)'], [0.3, 'rgba(255,154,77,0.85)'], [1, 'rgba(226,80,26,0)']]);

  let w = 0;
  let h = 0;
  let dpr = 1;
  let particles = [];
  let raf = 0;
  let visible = true;
  let last = 0;

  const make = (type, spread = true) => ({
    type,
    x: Math.random() * w,
    y: spread ? Math.random() * h : type === 'snow' ? -10 : h + 10,
    r: type === 'snow' ? 1.5 + Math.random() * 3.5 : 1 + Math.random() * 2.6,
    speed: type === 'snow' ? 14 + Math.random() * 26 : 18 + Math.random() * 34,
    sway: 8 + Math.random() * 22,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.35 + Math.random() * 0.55,
  });

  const populate = () => {
    const area = w * h;
    const count = Math.max(24, Math.min(70, Math.round(area / 22000)));
    particles = [];
    for (let i = 0; i < count; i += 1) particles.push(make(i % 2 ? 'snow' : 'ember'));
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width;
    h = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    populate();
  };

  const draw = (time) => {
    const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    shownMix += (targetMix - shownMix) * Math.min(1, dt * 2.2);

    ctx.clearRect(0, 0, w, h);
    const t = time / 1000;
    particles.forEach((p) => {
      const weight = p.type === 'snow' ? 1 - shownMix : shownMix;
      if (!reduced.matches) {
        const dir = p.type === 'snow' ? 1 : -1;
        p.y += dir * p.speed * dt;
        p.x += Math.sin(t * 0.8 + p.phase) * p.sway * dt;
        const off = p.type === 'snow' ? p.y > h + 12 : p.y < -12;
        if (off) Object.assign(p, make(p.type, false));
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;
      }
      const flicker = p.type === 'ember' ? 0.75 + 0.25 * Math.sin(t * 5 + p.phase * 3) : 1;
      const a = p.alpha * weight * flicker;
      if (a < 0.02) return;
      ctx.globalAlpha = a;
      const size = p.r * (p.type === 'snow' ? 4.5 : 5.5);
      ctx.drawImage(p.type === 'snow' ? snowSprite : emberSprite, p.x - size / 2, p.y - size / 2, size, size);
    });
    ctx.globalAlpha = 1;
  };

  const frame = (time) => {
    draw(time);
    raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (raf || reduced.matches || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else stop();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  reduced.addEventListener('change', () => {
    stop();
    if (reduced.matches) draw(performance.now());
    else start();
  });

  resize();
  if (reduced.matches) draw(performance.now());
  else start();
}
