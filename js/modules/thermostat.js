/* Termostato del hero: alterna Verano (frío) e Invierno (calor) */
const MODES = {
  cool: {
    inside: 76,
    outside: '115°F',
    caption: 'Air conditioning installation, repair and service.',
  },
  heat: {
    inside: 70,
    outside: '38°F',
    caption: 'Heating installation, repair and service.',
  },
};

// Escala del arco: 50°F = vacío, 90°F = lleno (75 de 100 = arco de 270°)
const toArc = (temp) => Math.max(0, Math.min(1, (temp - 50) / 40)) * 75;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initThermostat() {
  const hero = document.querySelector('[data-hero]');
  const thermo = document.querySelector('[data-thermo]');
  if (!hero || !thermo) return;

  const buttons = [...thermo.querySelectorAll('[data-mode-btn]')];
  const arc = thermo.querySelector('[data-thermo-arc]');
  const inside = thermo.querySelector('[data-thermo-inside]');
  const outside = thermo.querySelector('[data-thermo-outside]');
  const caption = thermo.querySelector('[data-thermo-caption]');
  let frame = 0;

  const countTo = (from, to) => {
    cancelAnimationFrame(frame);
    if (reducedMotion() || from === to) {
      inside.textContent = String(to);
      return;
    }
    const start = performance.now();
    const duration = 700;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      inside.textContent = String(Math.round(from + (to - from) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const setMode = (mode) => {
    const data = MODES[mode];
    if (!data) return;
    const from = Number(inside.textContent) || data.inside;
    hero.dataset.mode = mode;
    buttons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.modeBtn === mode)));
    arc.style.strokeDasharray = `${toArc(data.inside)} 100`;
    outside.textContent = data.outside;
    caption.textContent = data.caption;
    countTo(from, data.inside);
  };

  buttons.forEach((btn) => btn.addEventListener('click', () => setMode(btn.dataset.modeBtn)));

  // Único momento animado al cargar: el arco se llena una vez
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      arc.style.strokeDasharray = `${toArc(MODES.cool.inside)} 100`;
    });
  });
}
