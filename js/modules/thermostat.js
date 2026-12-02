/* Termostato del hero.
   Dos vistas:
   - En vivo: el dial marca la temperatura real de afuera donde está la
     persona. Los colores del sitio toman una sola temporada, la misma que
     queda marcada en el termostato: verano (brasa) desde coolFrom, invierno
     (azul hielo) por debajo. No se mezclan a medias: en días templados la
     mezcla daba un malva y un café que no eran de ninguna temporada.
   - Muestra: al elegir Summer o Winter se ve el termostato programado
     dentro de casa (76°F con aire / 70°F con calefacción).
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
// Escala del arco: 75 de 100 = arco de 270°
const toArc = (temp, min, max) => clamp01((temp - min) / (max - min)) * 75;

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

  let frame = 0;
  let sweepTimer = 0;
  let weather = null;
  let userChose = false;
  let render = null; // vuelve a pintar los textos al cambiar de idioma

  const setClimate = (mix) => {
    document.documentElement.style.setProperty('--mix', mix.toFixed(3));
  };

  // El arco y el punto que marca el valor se mueven juntos (el punto gira con --arc)
  const setArc = (v) => {
    arc.style.strokeDasharray = `${v} 100`;
    thermo.style.setProperty('--arc', v.toFixed(2));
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
