/* Galería y fotos del sitio: lo que el dueño sube desde el panel (admin/).
   - Fotos del sitio (site/photos): reemplazan el fondo de color de los
     espacios con data-site-photo. La última versión se guarda en el
     navegador para mostrarla al instante en la siguiente visita.
   - Galería (media): fotos y videos de YouTube en la sección Servicios.
     Se muestra solo si hay al menos uno. El video se carga hasta que la
     persona le da play (youtube-nocookie, sin cookies antes del play). */
import { isConfigured, getDb } from './firebase.js';
import { t, getLang } from './i18n.js';
import { safeStorageUrl } from './sanitize.js';

const CACHE_KEY = 'mtah-site-photos';
let sitePhotos = {};
let galleryItems = [];

const caption = (item, en = 'captionEn', es = 'captionEs') =>
  (getLang() === 'es' ? item[es] || item[en] : item[en] || item[es]) || '';

/** Solo se muestra lo que viene de nuestro Storage (o un video de YouTube con ID válido):
    aunque alguien lograra escribir otra cosa en la base, aquí se descarta. */
function trustedItem(item) {
  if (item?.type === 'video') return /^[A-Za-z0-9_-]{11}$/.test(item.videoId || '') ? item : null;
  if (item?.type === 'image') {
    const fullUrl = safeStorageUrl(item.fullUrl);
    const thumbUrl = safeStorageUrl(item.thumbUrl);
    return fullUrl && thumbUrl ? { ...item, fullUrl, thumbUrl } : null;
  }
  return null;
}

/** "2026-11-29" → fecha en el idioma del sitio (sin cambiar de día por la zona horaria). */
function formatDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat(getLang() === 'es' ? 'es' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

/** Lugar y fecha del trabajo, como dos datos separados. */
function metaLine(item) {
  if (!item.place && !item.takenAt) return null;
  const meta = document.createElement('p');
  meta.className = 'work__meta';
  if (item.place) {
    const place = document.createElement('span');
    place.className = 'work__place';
    place.innerHTML = '<svg class="icon" aria-hidden="true"><use href="assets/icons/sprite.svg#i-pin"/></svg>';
    place.append(document.createTextNode(item.place));
    meta.append(place);
  }
  const day = formatDay(item.takenAt);
  if (day) {
    const time = document.createElement('time');
    time.className = 'work__date';
    time.dateTime = item.takenAt;
    time.textContent = day;
    meta.append(time);
  }
  return meta;
}

/* ------------------------------------------------------------ Fotos del sitio */

function applySitePhotos() {
  document.querySelectorAll('[data-site-photo]').forEach((slot) => {
    const photo = sitePhotos[slot.dataset.sitePhoto];
    const photoUrl = safeStorageUrl(photo?.url);
    let img = slot.querySelector(':scope > img');
    const decorative = slot.closest('[data-photo-a11y]');
    if (!photoUrl) {
      img?.remove();
      slot.querySelectorAll('.photo-slot__ph, .photo-slot__icon').forEach((n) => { n.hidden = false; });
      if (decorative) decorative.setAttribute('aria-hidden', 'true');
      return;
    }
    if (!img) {
      img = document.createElement('img');
      img.decoding = 'async';
      slot.prepend(img);
    }
    if (img.getAttribute('src') !== photoUrl) img.src = photoUrl;
    if (photo.width) img.width = photo.width;
    if (photo.height) img.height = photo.height;
    const alt = caption(photo, 'altEn', 'altEs');
    img.alt = alt;
    slot.querySelectorAll('.photo-slot__ph, .photo-slot__icon').forEach((n) => { n.hidden = true; });
    // Con foto y descripción deja de ser decoración: los lectores de pantalla la leen
    if (decorative) {
      if (alt) decorative.removeAttribute('aria-hidden');
      else decorative.setAttribute('aria-hidden', 'true');
    }
  });
}

/* ------------------------------------------------------------------ Galería */

function videoCard(item) {
  const cap = caption(item);
  const label = cap ? `${t('Play video')}: ${cap}` : t('Play video');
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'work__play';
  play.setAttribute('aria-label', label);

  const img = document.createElement('img');
  img.src = `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  const icon = document.createElement('span');
  icon.className = 'work__play-icon';
  icon.setAttribute('aria-hidden', 'true');
  play.append(img, icon);

  play.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1&rel=0&playsinline=1`;
    frame.title = cap || t('Video of our work');
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    play.replaceWith(frame);
    frame.focus();
  });
  return play;
}

function photoCard(item, index) {
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'work__open';
  const cap = caption(item);
  open.setAttribute('aria-label', cap ? `${t('Open photo')}: ${cap}` : t('Open photo'));
  const img = document.createElement('img');
  img.src = item.thumbUrl;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.width = 640;
  img.height = Math.round(640 * ((item.height || 3) / (item.width || 4)));
  open.append(img);
  open.addEventListener('click', () => {
    const photos = galleryItems.filter((entry) => entry.type === 'image');
    openViewer(photos.map(galleryPhoto), photos.indexOf(galleryItems[index]), open);
  });
  return open;
}

function renderGallery() {
  const section = document.querySelector('[data-gallery]');
  const list = document.querySelector('[data-gallery-list]');
  if (!section || !list) return;
  section.hidden = galleryItems.length === 0;
  list.replaceChildren(...galleryItems.map((item, index) => {
    const li = document.createElement('li');
    li.className = `work__item work__item--${item.type}`;
    const figure = document.createElement('figure');
    figure.append(item.type === 'video' ? videoCard(item) : photoCard(item, index));
    const cap = caption(item);
    const meta = metaLine(item);
    if (cap || meta) {
      const figcaption = document.createElement('figcaption');
      figcaption.className = 'work__caption';
      if (cap) {
        const text = document.createElement('p');
        text.className = 'work__text';
        text.textContent = cap;
        figcaption.append(text);
      }
      if (meta) figcaption.append(meta);
      figure.append(figcaption);
    }
    li.append(figure);
    return li;
  }));
}

/* ---------------------------------------------------- Visor de fotos (<dialog>) */

let viewerIndex = 0;
let viewerOpener = null;
let viewerTurn = 0; // cada cambio de foto tiene su número: si la persona da clic rápido, gana el último

/* Rebote al cambiar de foto. dir: 1 = siguiente (entra por la derecha), -1 = anterior,
   0 = al abrir o cerrar el visor (crece o se encoge en su lugar).
   Con "reducir movimiento" activado no se anima nada. */
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function bounceOut(el, dir) {
  const x = (n) => `${n * (dir || 0)}px`;
  return el.animate([
    { opacity: 1, transform: 'none' },
    // Pequeño impulso hacia atrás antes de salir
    { opacity: 1, transform: `translateX(${x(14)}) scale(1.03)`, offset: 0.35 },
    { opacity: 0, transform: `translateX(${x(-90)}) scale(${dir ? 0.9 : 0.82})` },
  ], { duration: 280, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' });
}

function bounceIn(el, dir) {
  const x = (n) => `${n * (dir || 0)}px`;
  return el.animate([
    { opacity: 0, transform: `translateX(${x(90)}) scale(${dir ? 0.9 : 0.82})` },
    // Se pasa un poco, regresa y se asienta
    { opacity: 1, transform: `translateX(${x(-16)}) scale(1.04)`, offset: 0.55 },
    { transform: `translateX(${x(6)}) scale(0.985)`, offset: 0.78 },
    { transform: `translateX(${x(-2)}) scale(1.005)`, offset: 0.9 },
    { opacity: 1, transform: 'none' },
  ], { duration: 620, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
}

/** Espera a que la foto nueva esté lista para pintarse (máximo 1.5 s). */
function imageReady(img) {
  const ready = img.decode ? img.decode().catch(() => {}) : Promise.resolve();
  // Si tarda, entra ya el skeleton del marco y la foto aparece cuando llegue
  return Promise.race([ready, new Promise((r) => setTimeout(r, 350))]);
}

let viewerLoad = 0; // la última foto pedida; una que llega tarde no cambia el marco

/** Pone la foto en el marco: muestra el skeleton hasta que la foto termina de cargar. */
function loadIntoFrame(img, item) {
  const frame = img.closest('[data-viewer-frame]');
  const token = ++viewerLoad;
  const ratio = (w, h) => (w > 0 && h > 0 ? (w / h).toFixed(4) : null);
  frame?.style.setProperty('--ar', ratio(item.width, item.height) || '1.3333');
  frame?.removeAttribute('data-loaded');
  frame?.removeAttribute('data-error');
  const done = () => {
    if (token !== viewerLoad || !frame) return;
    const real = ratio(img.naturalWidth, img.naturalHeight);
    if (real) frame.style.setProperty('--ar', real);
    frame.setAttribute('data-loaded', '');
  };
  img.onload = done;
  // Si la foto no llega, el marco queda quieto (sin brillo) en vez de mostrar un ícono roto
  img.onerror = () => { if (token === viewerLoad) frame?.setAttribute('data-error', ''); };
  img.src = item.src;
  if (img.complete && img.naturalWidth) done();
}

/* El visor muestra una lista de fotos: las de la galería de Servicios o las de
   "Trabajos reales" del inicio. Cada una: { src, width, height, text, meta() }. */
let viewerItems = [];

const galleryPhoto = (item) => ({
  thumb: item.thumbUrl,
  src: item.fullUrl,
  width: item.width || 1600,
  height: item.height || 1200,
  text: () => caption(item),
  meta: () => metaLine(item),
});

function showInViewer() {
  const dialog = document.querySelector('[data-viewer]');
  const item = viewerItems[viewerIndex];
  if (!dialog || !item) return;
  const img = dialog.querySelector('[data-viewer-img]');
  const text = item.text();
  img.width = item.width;
  img.height = item.height;
  img.alt = text;
  loadIntoFrame(img, item);
  const captionEl = dialog.querySelector('[data-viewer-caption]');
  captionEl.textContent = text;
  const meta = item.meta?.();
  if (meta) captionEl.append(meta);
  dialog.querySelector('[data-viewer-count]').textContent = t('{n} of {total}', { n: viewerIndex + 1, total: viewerItems.length });
  const many = viewerItems.length > 1;
  dialog.querySelectorAll('[data-viewer-step]').forEach((b) => { b.hidden = !many; });
}

/** Abre el visor en la foto `index` de `items`. Lo usan la galería y el inicio. */
export function openViewer(items, index, opener) {
  const dialog = document.querySelector('[data-viewer]');
  if (!dialog?.showModal) {
    window.open(items[index].src, '_blank', 'noopener');
    return;
  }
  viewerItems = items;
  viewerIndex = index;
  viewerOpener = opener;
  viewerTurn += 1;
  showInViewer();
  dialog.showModal();
  dialog.querySelector('[data-viewer-close]').focus();
  if (!calm()) bounceIn(dialog.querySelector('.viewer__figure'), 0);
}

/** Cierra con la foto encogiéndose; sin animación si la persona la desactivó. */
async function closeViewer(dialog) {
  if (!dialog.open || dialog.dataset.closing) return;
  if (calm()) {
    dialog.close();
    return;
  }
  dialog.dataset.closing = '1';
  const figure = dialog.querySelector('.viewer__figure');
  figure.getAnimations().forEach((a) => a.cancel());
  const out = bounceOut(figure, 0);
  dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, delay: 60, easing: 'ease-in', fill: 'forwards' });
  try {
    await out.finished;
  } catch { /* cancelada */ }
  dialog.close();
  dialog.getAnimations().forEach((a) => a.cancel());
  figure.getAnimations().forEach((a) => a.cancel());
  delete dialog.dataset.closing;
}

function initViewer() {
  const dialog = document.querySelector('[data-viewer]');
  if (!dialog) return;
  const figure = dialog.querySelector('.viewer__figure');
  const img = dialog.querySelector('[data-viewer-img]');
  const step = async (n) => {
    const total = viewerItems.length;
    if (total < 2 || dialog.dataset.closing) return;
    viewerIndex = (viewerIndex + n + total) % total;
    if (calm()) {
      showInViewer();
      return;
    }
    const turn = ++viewerTurn;
    const dir = Math.sign(n);
    // La que está se va (aunque estuviera a medio entrar)
    const current = figure.getAnimations();
    const out = bounceOut(figure, dir);
    current.forEach((a) => a.cancel());
    try {
      await out.finished;
    } catch { /* cancelada por un clic más nuevo */ }
    if (turn !== viewerTurn) return;
    showInViewer();
    await imageReady(img);
    if (turn !== viewerTurn) return;
    // La nueva llega rebotando
    bounceIn(figure, dir);
    out.cancel();
  };
  dialog.querySelector('[data-viewer-close]').addEventListener('click', () => closeViewer(dialog));
  // Escape: el navegador cerraría de golpe; se cierra con la animación
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeViewer(dialog);
  });
  dialog.querySelectorAll('[data-viewer-step]').forEach((b) => {
    b.addEventListener('click', () => step(Number(b.dataset.viewerStep)));
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') step(1);
    if (event.key === 'ArrowLeft') step(-1);
  });
  // Clic fuera de la foto (en el fondo) cierra
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeViewer(dialog);
  });
  dialog.addEventListener('close', () => {
    if (viewerOpener?.isConnected) viewerOpener.focus();
  });
}

/* ------------------------------------------------------------------ Arranque */

async function load() {
  try {
    const { db, fs } = await getDb();
    const [photosSnap, mediaSnap] = await Promise.all([
      fs.getDoc(fs.doc(db, 'site', 'photos')),
      fs.getDocs(fs.query(fs.collection(db, 'media'), fs.orderBy('order', 'asc'))),
    ]);
    sitePhotos = photosSnap.exists() ? photosSnap.data() : {};
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(sitePhotos));
    } catch { /* sin almacenamiento */ }
    applySitePhotos();
    galleryItems = mediaSnap.docs.map((doc) => trustedItem(doc.data())).filter(Boolean);
    renderGallery();
    // Las fotos de la galería también van en la tira de fotos del inicio (jobs.js)
    document.dispatchEvent(new CustomEvent('galleryphotos', {
      detail: galleryItems.filter((item) => item.type === 'image').map(galleryPhoto),
    }));
  } catch (error) {
    // Sin conexión o sin permiso: el sitio sigue con lo que ya tenía
    console.error('Galería:', error);
  }
}

export function initMedia() {
  try {
    sitePhotos = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    applySitePhotos();
  } catch { /* nada guardado */ }
  initViewer();
  document.addEventListener('langchange', () => {
    applySitePhotos();
    renderGallery();
  });
  if (!isConfigured()) return;
  const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1200));
  idle(load, { timeout: 3000 });
}
