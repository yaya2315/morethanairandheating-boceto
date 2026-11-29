/* Secciones como "páginas": una a la vez, con deslizamiento lateral.
   - Inicio = hero + reseñas. Las demás secciones son vistas aparte.
   - La dirección del deslizamiento sigue el orden del menú.
   - Funciona con el botón Atrás y con enlaces directos (#services, etc.).
   - Con "reducir movimiento" el cambio es un fundido, sin desplazamiento. */

const ORDER = ['home', 'services', 'why-us', 'area', 'contact'];
// "#" a secas y #review-form no se toman: los resuelven los enlaces marcador y reviews.js
const HOME_ANCHORS = new Set(['', '#top', '#home', '#reviews']);
const DURATION = 720;
const EASE = 'cubic-bezier(0.77, 0, 0.18, 1)';

let views = [];
let current = 'home';
let running = [];
let busy = null;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Devuelve la vista a la que pertenece un hash, o null si no es de una vista. */
export function viewFromHash(hash) {
  if (HOME_ANCHORS.has(hash)) return 'home';
  const key = hash.replace(/^#/, '');
  return ORDER.includes(key) ? key : null;
}

const viewEl = (key) => views.find((view) => view.dataset.view === key);

function markNav(hash) {
  document.querySelectorAll('.nav__link').forEach((link) => {
    const target = link.getAttribute('href');
    const active = target === hash || (current !== 'home' && viewFromHash(target) === current);
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function scrollToAnchor(hash) {
  if (current !== 'home') return;
  const id = hash.replace(/^#/, '');
  const target = id && id !== 'home' && id !== 'top' ? document.getElementById(id) : null;
  if (target) target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  else window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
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

  to.hidden = false;

  if (reduced()) {
    from.hidden = true;
    window.scrollTo(0, 0);
    to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    return;
  }

  // La vista que sale se fija en pantalla donde estaba para poder deslizarla
  const scrollY = window.scrollY;
  from.style.cssText = `position:fixed;top:${-scrollY}px;left:0;right:0;z-index:2;`;
  root.classList.add('is-swapping');
  window.scrollTo(0, 0);

  const out = from.animate(
    [
      { transform: 'translateX(0)', opacity: 1, filter: 'blur(0px)' },
      { transform: `translateX(${-dir * 38}%)`, opacity: 0, filter: 'blur(6px)' },
    ],
    { duration: DURATION, easing: EASE, fill: 'forwards' },
  );
  const into = to.animate(
    [
      { transform: `translateX(${dir * 100}%)`, opacity: 0.4 },
      { transform: 'translateX(0)', opacity: 1 },
    ],
    { duration: DURATION, easing: EASE, fill: 'both' },
  );
  running = [out, into];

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
  from.style.cssText = '';
  root.classList.remove('is-swapping');
  running = [];
}

/** Va a una vista (o ancla de Inicio). Devuelve una promesa que se cumple al terminar. */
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
      markNav(hash);
      await swap(previous, key);
      focusView(viewEl(key));
    } else {
      markNav(hash);
    }
    scrollToAnchor(hash);
  })();

  busy = run;
  await run;
  busy = null;
}

export function initRouter() {
  views = [...document.querySelectorAll('[data-view]')];
  if (!views.length) return;

  current = viewFromHash(location.hash) || 'home';
  document.documentElement.dataset.page = current;
  views.forEach((view) => {
    view.hidden = view.dataset.view !== current;
  });
  markNav(location.hash);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (current !== 'home') {
    // El navegador salta al ancla al terminar de cargar; se vuelve arriba después de eso
    const toTop = () => window.scrollTo(0, 0);
    toTop();
    requestAnimationFrame(toTop);
    window.addEventListener('load', () => requestAnimationFrame(toTop), { once: true });
  }
  if (current === 'home' && location.hash && !['#', '#top', '#home'].includes(location.hash)) {
    requestAnimationFrame(() => scrollToAnchor(location.hash));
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
