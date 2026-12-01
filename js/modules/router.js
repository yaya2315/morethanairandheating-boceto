/* Secciones como "páginas": una a la vez, con deslizamiento lateral.
   Orden lineal (el mismo del menú y del paginador de cada sección):

     Reviews  ←  Inicio  →  Services  →  Why us  →  Service area  →  Contact

   - Ir a una sección a la derecha de la actual: ocho listones de rejilla barren la
     pantalla de derecha a izquierda; con todo cubierto se cambia de sección y los
     listones salen por la izquierda. Volver es al revés.
   - La onda del hero y de los banners comparte --wave-x: se desplaza en el
     mismo sentido, así la onda sigue fluyendo de una sección a la otra.
   - Funciona con el botón Atrás y con enlaces directos (#services, etc.).
   - Con "reducir movimiento" el cambio es un fundido, sin desplazamiento. */

export const ORDER = ['reviews', 'home', 'services', 'why-us', 'area', 'contact'];
const HOME_ANCHORS = new Set(['', '#top', '#home']);
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const SLAT_MS = 700;      // duración de cada listón (cierra, sostiene, abre)
const SLAT_STAGGER = 20; // retraso entre un listón y el siguiente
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
  const overlay = document.querySelector('[data-louvers]');
  const animate = !reduced() && overlay;

  // La onda fluye en el sentido del movimiento: --wave-x cambia de golpe y la onda
  // de la sección que llega se anima desde la posición anterior
  const waveFrom = waveX;
  waveX -= dir * WAVE_STEP;
  root.style.setProperty('--wave-x', `${waveX}px`);

  // Cambio de sección (ocurre con los listones cerrados; se ejecuta una sola vez)
  let swapped = false;
  const doSwap = () => {
    if (swapped) return;
    swapped = true;
    to.hidden = false;
    from.hidden = true;
    from.classList.remove('is-slid');
    to.classList.add('is-slid');
    // "instant": el sitio tiene scroll-behavior suave y subir animado se vería como un tirón
    window.scrollTo({ top: 0, behavior: 'instant' });
    to.querySelectorAll('[data-reveal]').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in');
    });
    if (animate) {
      // El borde rasgado vive en dos capas (::before fibra, ::after papel), cada una con su máscara
      to.querySelectorAll('.wave').forEach((el) => {
        ['::before', '::after'].forEach((pseudoElement) => {
          el.animate(
            [
              { maskPosition: `${waveFrom}px 0`, webkitMaskPosition: `${waveFrom}px 0` },
              { maskPosition: `${waveX}px 0`, webkitMaskPosition: `${waveX}px 0` },
            ],
            { duration: SLAT_MS * 0.5, easing: EASE, pseudoElement },
          );
        });
      });
    }
  };

  if (!animate) {
    doSwap();
    to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
    return;
  }

  // Listones: llegan en el sentido del movimiento, se sostienen cerrados y salen por el lado contrario
  root.classList.add('is-swapping');
  overlay.hidden = false;
  const slats = [...overlay.children];
  const anims = slats.map((el, i) => el.animate(
    [
      { transform: `translateX(${dir * 101}%)`, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
      { transform: 'translateX(0)', offset: 0.35 },
      { transform: 'translateX(0)', offset: 0.65, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)' },
      { transform: `translateX(${-dir * 101}%)` },
    ],
    { duration: SLAT_MS, delay: i * SLAT_STAGGER, fill: 'both' },
  ));
  running = anims;

  // Momento en que todos los listones están cerrados a la vez
  const swapAt = SLAT_MS * 0.5 + ((slats.length - 1) * SLAT_STAGGER) / 2;
  const timer = setTimeout(doSwap, swapAt);
  // Seguro: si el navegador no avanza las animaciones (pestaña en segundo plano), se cierran solas
  const guard = setTimeout(() => anims.forEach((a) => a.finish()), SLAT_MS + slats.length * SLAT_STAGGER + 400);
  try {
    await Promise.all(anims.map((a) => a.finished));
  } catch { /* interrumpida por otra navegación: se limpia igual */ }
  clearTimeout(timer);
  clearTimeout(guard);
  doSwap();

  anims.forEach((a) => a.cancel());
  overlay.hidden = true;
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
      // Aviso para otros módulos (Analytics cuenta la sección como una página)
      document.dispatchEvent(new CustomEvent('viewchange', { detail: { view: key } }));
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
    const toTop = () => window.scrollTo({ top: 0, behavior: 'instant' });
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
