/* Tira de fotos reales del inicio (jobs.css).
   - Sin fin: después de la última foto viene otra vez la primera. Se copian las
     fotos las veces necesarias para llenar la pantalla y la tira da la vuelta.
   - Avanza sola, despacio, y también al bajar (hacia atrás al subir). Se detiene
     mientras el cursor está encima o una foto tiene el foco, para poder tocarla.
   - Fotos subidas desde el panel (admin → Galería): llegan con el evento
     "galleryphotos" de media.js y se ponen solas al principio, en el orden del
     panel (la más nueva primero). Después siguen las fotos fijas del HTML, menos
     las que ya están subidas en el panel (data-in-panel), para no repetirlas.
     Si el panel no carga (sin conexión), se ven todas las fijas.
   - Al tocar una foto se abre en grande en el visor (media.js).
   - Con "reducir movimiento": no se mueve sola ni se copia; se desliza con el dedo. */
import { openViewer } from './media.js';
import { t } from './i18n.js';

const SPEED = 24; // px por segundo, sola
const SCROLL = 0.4; // px de lado por cada px que se baja
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Foto fija del HTML: lo que necesita el visor. */
const fixedItem = (btn) => ({
  src: btn.dataset.full,
  width: Number(btn.dataset.w) || 1600,
  height: Number(btn.dataset.h) || 1200,
  text: () => t(btn.dataset.caption || ''),
});

/** Foto subida desde el panel: su cuadrito en la tira. */
function uploadedLi(photo) {
  const li = document.createElement('li');
  li.className = 'jobs__item';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'jobs__btn';
  const img = document.createElement('img');
  img.className = 'jobs__img';
  img.src = photo.thumb;
  img.width = 640;
  img.height = Math.round(640 * (photo.height / photo.width)) || 480;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  btn.append(img);
  const text = photo.text();
  if (text) {
    const tag = document.createElement('span');
    tag.className = 'jobs__tag';
    tag.textContent = text;
    btn.append(tag);
  }
  const hidden = document.createElement('span');
  hidden.className = 'visually-hidden';
  hidden.textContent = t('View larger photo');
  btn.append(hidden);
  li.append(btn);
  return li;
}

export function initJobs() {
  const strip = document.querySelector('[data-jobs]');
  const track = strip?.querySelector('.jobs__track');
  if (!track) return;

  const fixed = [...track.children].map((li) => ({ li, item: fixedItem(li.querySelector('button')) }));
  let uploaded = [];
  let items = [];
  let setWidth = 0;

  /** Arma la tira: subidas + fijas, y las copias para que no se acabe. */
  function build() {
    // Las fijas que ya están subidas en el panel (data-in-panel) no se repiten
    const fixedShown = uploaded.length ? fixed.filter((entry) => !('inPanel' in entry.li.dataset)) : fixed;
    const entries = [...uploaded.map((photo) => ({ li: uploadedLi(photo), item: photo })), ...fixedShown];
    items = entries.map((entry) => entry.item);
    entries.forEach((entry, index) => { entry.li.querySelector('button').dataset.index = index; });
    track.replaceChildren(...entries.map((entry) => entry.li));
    setWidth = 0;
    strip.classList.remove('is-looping');
    if (calm()) return;

    // Ancho de una vuelta: de la primera foto a su primera copia
    const copy = () => entries.map((entry) => {
      const clone = entry.li.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.dataset.noI18n = ''; // se rehace al cambiar de idioma
      clone.querySelector('button').tabIndex = -1;
      return clone;
    });
    track.append(...copy());
    const first = track.children[0];
    const firstCopy = track.children[entries.length];
    setWidth = firstCopy.offsetLeft - first.offsetLeft;
    if (setWidth <= 0) return;
    const extra = Math.ceil(strip.clientWidth / setWidth);
    for (let i = 0; i < extra; i += 1) track.append(...copy());
    strip.classList.add('is-looping');
  }

  // Tocar una foto (o su copia) la abre en grande
  track.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-index]');
    if (btn) openViewer(items, Number(btn.dataset.index), btn);
  });

  // --- Movimiento sin fin
  let x = 0;
  let last = 0;
  let lastY = window.scrollY;
  let held = false;
  let visible = false;
  let raf = 0;

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    const y = window.scrollY;
    if (setWidth > 0) {
      if (!held) x += SPEED * dt;
      x += (y - lastY) * SCROLL;
      x = ((x % setWidth) + setWidth) % setWidth;
      track.style.translate = `${(-x).toFixed(1)}px 0`;
    }
    lastY = y;
    if (visible) raf = requestAnimationFrame(frame);
  }

  const start = () => {
    if (!raf && visible && setWidth > 0) {
      last = 0;
      lastY = window.scrollY;
      raf = requestAnimationFrame(frame);
    }
  };

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    start();
  }).observe(strip);

  strip.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') held = true; });
  strip.addEventListener('pointerleave', () => { held = false; });
  strip.addEventListener('focusin', () => { held = true; });
  strip.addEventListener('focusout', () => { held = false; });

  const rebuild = () => {
    build();
    if (setWidth > 0) x %= setWidth;
    else track.style.translate = '';
    start();
  };

  document.addEventListener('galleryphotos', (event) => {
    uploaded = event.detail || [];
    rebuild();
  });
  // Las copias y las fotos del panel se rehacen con el idioma nuevo
  document.addEventListener('langchange', rebuild);
  let resizeTimer = 0;
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastWidth) return; // en el celular la barra del navegador cambia el alto
    lastWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(rebuild, 200);
  });

  rebuild();
}
