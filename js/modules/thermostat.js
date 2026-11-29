/* Termostato del hero.
   - La temperatura de afuera es real (clima en vivo del visitante).
   - El modo (aire acondicionado / calefacción) se elige solo según esa
     temperatura, y la persona puede cambiarlo con el selector.
   - "Inside" es la temperatura de confort que programa el termostato. */
import { getLiveWeather, getPreciseWeather, coolFrom } from './weather.js';

const MODES = {
  cool: {
    inside: 76,
    caption: 'Air conditioning installation, repair and service.',
  },
  heat: {
    inside: 70,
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
  const caption = thermo.querySelector('[data-thermo-caption]');
  const live = thermo.querySelector('[data-live]');
  const liveTemp = thermo.querySelector('[data-live-temp]');
  const livePlace = thermo.querySelector('[data-live-place]');
  const liveCond = thermo.querySelector('[data-live-cond]');
  const locateBtn = thermo.querySelector('[data-locate]');
  let frame = 0;
  let userChoseMode = false;

  const countTo = (from, to) => {
    cancelAnimationFrame(frame);
    if (reducedMotion() || from === to) {
      inside.textContent = String(to);
      return;
    }
    const start = performance.now();
    const duration = 700;
    const step = (now) => {
      // t entre 0 y 1: el primer cuadro puede traer una marca anterior a "start"
      const t = Math.max(0, Math.min(1, (now - start) / duration));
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
    caption.textContent = data.caption;
    countTo(from, data.inside);
  };

  const showWeather = (weather) => {
    if (!weather) {
      live.dataset.state = 'off';
      return;
    }
    liveTemp.textContent = `${weather.temp}°F`;
    liveCond.textContent = weather.condition;
    const place = [weather.city, weather.region].filter(Boolean).join(', ');
    livePlace.textContent = place || 'Your location';
    live.dataset.state = 'ready';
    if (!userChoseMode) setMode(weather.temp >= coolFrom ? 'cool' : 'heat');
  };

  buttons.forEach((btn) => btn.addEventListener('click', () => {
    userChoseMode = true;
    setMode(btn.dataset.modeBtn);
  }));

  if (locateBtn) {
    locateBtn.addEventListener('click', async () => {
      locateBtn.disabled = true;
      live.dataset.state = 'loading';
      const weather = await getPreciseWeather();
      if (weather) {
        showWeather(weather);
        locateBtn.hidden = true;
      } else {
        // Permiso negado o sin señal: se vuelve al clima aproximado
        locateBtn.disabled = false;
        showWeather(await getLiveWeather());
      }
    });
  }

  // Único momento animado al cargar: el arco se llena una vez
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      arc.style.strokeDasharray = `${toArc(MODES.cool.inside)} 100`;
    });
  });

  live.dataset.state = 'loading';
  getLiveWeather().then(showWeather);
}
