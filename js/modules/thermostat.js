/* Termostato del hero.
   Dos vistas:
   - En vivo: el dial marca la temperatura real de afuera donde está la
     persona. Los colores del sitio toman una sola temporada, la misma que
     queda marcada en el termostato: verano (brasa) desde coolFrom, invierno
     (azul hielo) por debajo. No se mezclan a medias: en días templados la
     mezcla daba un malva y un café que no eran de ninguna temporada.
   - Muestra: al elegir Summer o Winter se ve el termostato programado
     dentro de casa (76°F con aire / 70°F con calefacción).
   Arrastrar el punto (o usar las flechas del teclado) elige la temperatura
   de adentro, de 50 a 90 °F, como un termostato de verdad.
   Al usar la ubicación exacta el arco hace un barrido y el color se
   reajusta solo. La variable --mix (0 frío … 1 calor) se escribe en <html>,
   así el hero, los banners y los acentos de todo el sitio la siguen. */
import { getLiveWeather, getPreciseWeather, coolFrom } from './weather.js';
import { t } from './i18n.js';

const SEASONS = {
  summer: { inside: 76, mix: 1, caption: 'Air conditioning installation, repair and service.' },
  winter: { inside: 70, mix: 0, caption: 'Heating installation, repair and service.' },
};
const BOTH_CAPTION = 'Air conditioning and heating: installation, repair and service.';

const clamp01 = (n) => Math.max(0, Math.min(1, n));
// Lo que deja elegir el punto (rango de un termostato de casa)
const SET_MIN = 50;
const SET_MAX = 90;
// Escala del arco: 75 de 100 = arco de 270°
const toArc = (temp, min, max) => clamp01((temp - min) / (max - min)) * 75;

/* Color del dial según la temperatura elegida con el punto: azul en lo frío,
   aguamarina, un blanco tibio en medio, ámbar y naranja brasa en lo caliente. Va por escalones de color
   para no pasar por tonos lodosos. f: 0 = 50 °F … 1 = 90 °F. */
const RAMP = [
  [0, [59, 130, 246]],
  [0.25, [34, 184, 207]],
  [0.45, [143, 211, 232]],
  [0.53, [236, 240, 238]],
  [0.62, [255, 196, 107]],
  [0.78, [255, 138, 61]],
  [1, [232, 70, 30]],
];
const rampColor = (f) => {
  const x = clamp01(f);
  let i = 1;
  while (i < RAMP.length - 1 && x > RAMP[i][0]) i += 1;
  const [f0, c0] = RAMP[i - 1];
  const [f1, c1] = RAMP[i];
  const k = (x - f0) / (f1 - f0 || 1);
  return `rgb(${c0.map((v, n) => Math.round(v + (c1[n] - v) * k)).join(' ')})`;
};
// Desde aquí hacia arriba, el resto del sitio toma los colores de verano
// (76 °F, la muestra de verano, queda cálida; 70 °F, la de invierno, fría)
const WARM_FROM = 73;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initThermostat() {
  const hero = document.querySelector('[data-hero]');
  const thermo = document.querySelector('[data-thermo]');
  if (!hero || !thermo) return;

  const buttons = [...thermo.querySelectorAll('[data-mode-btn]')];
  const arc = thermo.querySelector('[data-thermo-arc]');
  const marker = thermo.querySelector('[data-thermo-marker]');
  const value = thermo.querySelector('[data-thermo-inside]');
  const label = thermo.querySelector('[data-thermo-label]');
  const caption = thermo.querySelector('[data-thermo-caption]');
  const live = thermo.querySelector('[data-live]');
  const livePlace = thermo.querySelector('[data-live-place]');
  const liveCond = thermo.querySelector('[data-live-cond]');
  const locateBtn = thermo.querySelector('[data-locate]');
  const backBtn = thermo.querySelector('[data-live-back]');
  const dial = thermo.querySelector('.thermo__dial');
  const knob = thermo.querySelector('[data-thermo-knob]');

  let frame = 0;
  let sweepTimer = 0;
  let weather = null;
  let userChose = false;
  let render = null; // vuelve a pintar los textos al cambiar de idioma
  let arcNow = 0;

  const setClimate = (mix) => {
    document.documentElement.style.setProperty('--mix', mix.toFixed(3));
  };

  // El arco y el punto que marca el valor se mueven juntos (el punto gira con --arc)
  const setArc = (v) => {
    arcNow = v;
    arc.style.strokeDasharray = `${v} 100`;
    thermo.style.setProperty('--arc', v.toFixed(2));
    if (knob) {
      // La agarradera dice el valor que tendría el punto en la escala de adentro
      const temp = Math.round(SET_MIN + (v / 75) * (SET_MAX - SET_MIN));
      knob.setAttribute('aria-valuenow', String(temp));
      knob.setAttribute('aria-valuetext', `${temp} ${t('degrees Fahrenheit')}`);
    }
  };

  const dialColor = (temp) => {
    if (temp == null) {
      thermo.style.removeProperty('--arc-1');
      thermo.style.removeProperty('--arc-2');
      return;
    }
    const f = (temp - SET_MIN) / (SET_MAX - SET_MIN);
    thermo.style.setProperty('--arc-1', rampColor(f - 0.35));
    thermo.style.setProperty('--arc-2', rampColor(f));
  };

  const press = (season) => {
    buttons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.modeBtn === season)));
    hero.dataset.mode = season === 'summer' ? 'cool' : season === 'winter' ? 'heat' : '';
  };

  const countTo = (from, to, duration = 800) => {
    cancelAnimationFrame(frame);
    if (reducedMotion() || from === to) {
      value.textContent = String(to);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      // t entre 0 y 1: el primer cuadro puede traer una marca anterior a "start"
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      value.textContent = String(Math.round(from + (to - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  /* El arco vuelve a cero y barre hasta su valor, con un destello en el dial */
  const sweep = (arcValue, from, to) => {
    if (!reducedMotion()) {
      arc.style.transition = 'none';
      if (marker) marker.style.transition = 'none';
      setArc(0);
      void arc.getBoundingClientRect();
      arc.style.transition = '';
      if (marker) marker.style.transition = '';
      thermo.classList.add('is-sweeping');
      clearTimeout(sweepTimer);
      sweepTimer = setTimeout(() => thermo.classList.remove('is-sweeping'), 1600);
    }
    setArc(arcValue);
    countTo(from, to, 1300);
  };

  const setPill = (data) => {
    const place = [data.city, data.region].filter(Boolean).join(', ');
    livePlace.textContent = place || t('Your location');
    liveCond.textContent = t(data.condition || 'Right now');
    live.dataset.state = 'ready';
  };

  const showDemo = (season) => {
    render = () => showDemo(season);
    const data = SEASONS[season];
    const from = Number(value.textContent) || data.inside;
    press(season);
    dialColor(null);
    label.textContent = t('Inside');
    setArc(toArc(data.inside, 50, 90));
    countTo(from, data.inside);
    setClimate(data.mix);
    caption.textContent = t(data.caption);
    backBtn.hidden = !weather;
  };

  const showLive = (data, { animate = true } = {}) => {
    render = () => showLive(data, { animate: false });
    weather = data;
    setPill(data);
    // Dentro del dial solo va "Afuera": la ciudad ya se lee en la fila del clima, y un
    // nombre largo no cabe dentro del arco en el celular
    label.textContent = t('Outside');
    backBtn.hidden = true;
    dialColor(null);

    const hot = data.temp >= coolFrom;
    press(hot ? 'summer' : 'winter');
    const between = Math.abs(data.temp - coolFrom) <= 6;
    caption.textContent = t(between ? BOTH_CAPTION : hot ? SEASONS.summer.caption : SEASONS.winter.caption);
    setClimate(hot ? SEASONS.summer.mix : SEASONS.winter.mix);

    const from = Number(value.textContent) || 0;
    const arcValue = toArc(data.temp, 30, 110);
    if (animate) sweep(arcValue, 30, data.temp);
    else {
      setArc(arcValue);
      countTo(from, data.temp);
    }
  };

  /* Temperatura elegida con el punto: se ve como "Adentro", sin animar */
  const setInside = (temp) => {
    render = () => setInside(temp);
    userChose = true;
    cancelAnimationFrame(frame);
    clearTimeout(sweepTimer);
    thermo.classList.remove('is-sweeping');
    label.textContent = t('Inside');
    value.textContent = String(temp);
    setArc(toArc(temp, SET_MIN, SET_MAX));
    // El dial cambia de color con cada grado; el sitio, al cruzar a calor o frío
    dialColor(temp);
    const warm = temp >= WARM_FROM;
    press(warm ? 'summer' : 'winter');
    caption.textContent = t(warm ? SEASONS.summer.caption : SEASONS.winter.caption);
    setClimate(warm ? SEASONS.summer.mix : SEASONS.winter.mix);
    backBtn.hidden = !weather;
  };

  if (knob && dial) {
    const knobTemp = () => Number(knob.getAttribute('aria-valuenow')) || SET_MIN;
    let lastFraction = 0;

    // Ángulo del dedo alrededor del centro → lugar en el arco (0 al inicio, 1 al final)
    const fractionAt = (event) => {
      const box = dial.getBoundingClientRect();
      const x = event.clientX - (box.left + box.width / 2);
      const y = event.clientY - (box.top + box.height / 2);
      const angle = (Math.atan2(y, x) * 180) / Math.PI;
      const along = (angle - 135 + 720) % 360; // el arco empieza abajo a la izquierda y abarca 270°
      let fraction = along <= 270 ? along / 270 : lastFraction > 0.5 ? 1 : 0;
      // Sin saltos de un extremo al otro por el hueco de abajo
      if (Math.abs(fraction - lastFraction) > 0.5) fraction = lastFraction > 0.5 ? 1 : 0;
      return fraction;
    };

    knob.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      knob.setPointerCapture(event.pointerId);
      lastFraction = clamp01(arcNow / 75);
      thermo.classList.add('is-dragging');
    });

    knob.addEventListener('pointermove', (event) => {
      if (!knob.hasPointerCapture(event.pointerId)) return;
      lastFraction = fractionAt(event);
      const temp = Math.round(SET_MIN + lastFraction * (SET_MAX - SET_MIN));
      if (temp !== Number(value.textContent) || label.textContent !== t('Inside')) setInside(temp);
    });

    const stop = () => thermo.classList.remove('is-dragging');
    knob.addEventListener('pointerup', stop);
    knob.addEventListener('pointercancel', stop);
    knob.addEventListener('lostpointercapture', stop);

    knob.addEventListener('keydown', (event) => {
      const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 };
      let temp;
      if (event.key in steps) temp = knobTemp() + steps[event.key];
      else if (event.key === 'Home') temp = SET_MIN;
      else if (event.key === 'End') temp = SET_MAX;
      else return;
      event.preventDefault();
      setInside(Math.max(SET_MIN, Math.min(SET_MAX, temp)));
    });
  }

  buttons.forEach((btn) => btn.addEventListener('click', () => {
    userChose = true;
    showDemo(btn.dataset.modeBtn);
  }));

  if (backBtn) backBtn.addEventListener('click', () => weather && showLive(weather));

  if (locateBtn) {
    locateBtn.addEventListener('click', async () => {
      locateBtn.disabled = true;
      live.dataset.state = 'loading';
      const precise = await getPreciseWeather();
      locateBtn.disabled = false;
      if (precise) {
        showLive(precise);
        locateBtn.hidden = true;
      } else {
        // Permiso negado o sin señal: se mantiene el clima aproximado
        if (weather) showLive(weather, { animate: false });
        else live.dataset.state = 'off';
      }
    });
  }

  document.addEventListener('langchange', () => {
    if (render) render();
    if (weather) setPill(weather);
  });

  // Primer cuadro: el arco se llena una vez con el valor de muestra
  setClimate(0);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      setArc(toArc(SEASONS.summer.inside, 50, 90));
    });
  });

  live.dataset.state = 'loading';
  getLiveWeather().then((data) => {
    if (data) {
      weather = data;
      if (userChose) {
        // La persona ya eligió una temporada: no se le cambia; se ofrece volver al clima real
        setPill(data);
        backBtn.hidden = false;
      } else {
        showLive(data);
      }
      if (data.source === 'gps') locateBtn.hidden = true;
    } else {
      // Sin clima: se elige la temporada por el mes (hemisferio norte), sin inventar cifras
      live.dataset.state = 'off';
      const month = new Date().getMonth();
      showDemo(month >= 4 && month <= 9 ? 'summer' : 'winter');
    }
  });
}
