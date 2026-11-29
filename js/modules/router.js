/* Secciones como "páginas": una a la vez, con deslizamiento lateral.
   Orden lineal (el mismo del menú y del paginador de cada sección):

     Reviews  ←  Inicio  →  Services  →  Why us  →  Service area  →  Contact

   - Ir a una sección a la derecha de la actual desliza el contenido a la
     izquierda; volver, a la derecha.
   - La onda del hero y de los banners comparte --wave-x: se desplaza en el
     mismo sentido, así la onda sigue fluyendo de una sección a la otra.
   - Funciona con el botón Atrás y con enlaces directos (#services, etc.).
   - Con "reducir movimiento" el cambio es un fundido, sin desplazamiento. */

export const ORDER = ['reviews', 'home', 'services', 'why-us', 'area', 'contact'];
const HOME_ANCHORS = new Set(['', '#top', '#home']);
const DURATION = 600;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const WAVE_STEP = 640; // px que se desplaza la onda en cada paso

let views = [];
let current = 'home';
let running = [];
let busy = null;
let waveX = 0;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Devuelve la vista a la que pertenece un hash, o null si no es de una vista. */
export function viewFromHash(hash) {
  if (HOME_ANCHORS.has(hash)) return 'home';
  if (hash === '#review-form') return 'reviews';
  const key = hash.replace(/^#/, '');
  return ORDER.includes(key) ? key : null;
}

const viewEl = (key) => views.find((view) => view.dataset.view === key);

function markNav() {
  document.querySelectorAll('.nav__link').forEach((link) => {
    const active = viewFromHash(link.getAttribute('href')) === current;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function focusView(view) {
  const heading = view.querySelector('h1, h2');
  if (!heading) return;
  heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}

function finishRunning() {
  running.forEach((animation) => animation.finish());
  running = [];
}

async function swap(fromKey, toKey) {
  const from = viewEl(fromKey);
  const to = viewEl(toKey);
  const dir = ORDER.indexOf(toKey) > ORDER.indexOf(fromKey) ? 1 : -1;
  const root = document.documentElement;

  // La onda fluye en el sentido del movimiento: --wave-x cambia de golpe y cada
  // onda se anima desde la posición anterior (así se anima solo la tira de la onda)
  const waveFrom = waveX;
  waveX -= dir * WAVE_STEP;
  root.style.setProperty('--wave-x', `${waveX}px`);

  // Lo que se ve al llegar no espera a un fundido: se marca visible antes del primer cuadro
  const showNow = () => {
    to.classList.add('is-slid');
    to.querySelectorAll('[data-reveal]').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in');
    });
  };

  if (reduced()) {
    to.hidden = false;
    from.hidden = true;
    window.scrollTo(0, 0);
    showNow();
    to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
    return;
  }

  // La vista que sale se fija donde estaba para poder deslizarla
  const scrollY = window.scrollY;
  from.style.cssText = `position:fixed;top:${-scrollY}px;left:0;right:0;z-index:2;will-change:transform;`;
  to.hidden = false;
  to.style.willChange = 'transform';
  root.classList.add('is-swapping');
  window.scrollTo(0, 0);
  showNow();

  // Empuje continuo: las dos vistas se mueven juntas, opacas, solo con transform
  const out = from.animate(
    [{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 100}%)` }],
    { duration: DURATION, easing: EASE, fill: 'forwards' },
  );
  const into = to.animate(
    [{ transform: `translateX(${dir * 100}%)` }, { transform: 'translateX(0)' }],
    { duration: DURATION, easing: EASE, fill: 'both' },
  );
  running = [out, into];

  [from, to].forEach((view) => {
    view.querySelectorAll('.wave').forEach((el) => {
      el.animate(
        [
          { maskPosition: `${waveFrom}px 0`, webkitMaskPosition: `${waveFrom}px 0` },
          { maskPosition: `${waveX}px 0`, webkitMaskPosition: `${waveX}px 0` },
        ],
        { duration: DURATION, easing: EASE },
      );
    });
  });

  // Seguro: si el navegador no avanza las animaciones (pestaña en segundo plano,
  // ahorro de energía), se cierran solas para que nunca queden dos vistas a la vez
  const guard = setTimeout(() => running.forEach((animation) => animation.finish()), DURATION + 400);
  try {
    await Promise.all([out.finished, into.finished]);
  } catch { /* interrumpida por otra navegación: se limpia igual */ }
  clearTimeout(guard);

  out.cancel();
  into.cancel();
  from.hidden = true;
  from.classList.remove('is-slid');
  from.style.cssText = '';
  to.style.willChange = '';
  root.classList.remove('is-swapping');
  running = [];
}

/** Va a una sección. Devuelve una promesa que se cumple al terminar el movimiento. */
export async function goTo(hash, { push = true } = {}) {
  const key = viewFromHash(hash);
  if (!key) return;

  if (busy) {
    finishRunning();
    await busy;
  }

  if (push && location.hash !== hash && !(hash === '#top' && !location.hash)) {
    history.pushState(null, '', hash === '#top' ? location.pathname + location.search : hash);
  }

  const previous = current;
  const run = (async () => {
    if (key !== previous) {
      current = key;
      document.documentElement.dataset.page = key;
      markNav();
      await swap(previous, key);
      focusView(viewEl(key));
    } else {
      window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
    }
  })();

  busy = run;
  await run;
  busy = null;
}

export function currentView() {
  return current;
}

export function initRouter() {
  views = [...document.querySelectorAll('[data-view]')];
  if (!views.length) return;

  current = viewFromHash(location.hash) || 'home';
  document.documentElement.dataset.page = current;
  views.forEach((view) => {
    view.hidden = view.dataset.view !== current;
  });
  markNav();

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (current !== 'home') {
    // El navegador salta al ancla al terminar de cargar; se vuelve arriba después de eso
    const toTop = () => window.scrollTo(0, 0);
    toTop();
    requestAnimationFrame(toTop);
    window.addEventListener('load', () => requestAnimationFrame(toTop), { once: true });
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!viewFromHash(hash)) return;
    event.preventDefault();
    goTo(hash);
  });

  window.addEventListener('popstate', () => {
    goTo(location.hash || '#top', { push: false });
  });
}
