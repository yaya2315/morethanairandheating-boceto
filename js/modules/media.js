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
  open.addEventListener('click', () => openViewer(index, open));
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

function photosOnly() {
  return galleryItems.filter((item) => item.type === 'image');
}

function showInViewer() {
  const dialog = document.querySelector('[data-viewer]');
  const photos = photosOnly();
  const item = photos[viewerIndex];
  if (!dialog || !item) return;
  const img = dialog.querySelector('[data-viewer-img]');
  img.src = item.fullUrl;
  img.width = item.width || 1600;
  img.height = item.height || 1200;
  img.alt = caption(item);
  const captionEl = dialog.querySelector('[data-viewer-caption]');
  captionEl.textContent = caption(item);
  const meta = metaLine(item);
  if (meta) captionEl.append(meta);
  dialog.querySelector('[data-viewer-count]').textContent = t('{n} of {total}', { n: viewerIndex + 1, total: photos.length });
  const many = photos.length > 1;
  dialog.querySelectorAll('[data-viewer-step]').forEach((b) => { b.hidden = !many; });
}

function openViewer(galleryIndex, opener) {
  const dialog = document.querySelector('[data-viewer]');
  if (!dialog?.showModal) {
    window.open(galleryItems[galleryIndex].fullUrl, '_blank', 'noopener');
    return;
  }
  viewerIndex = photosOnly().indexOf(galleryItems[galleryIndex]);
  viewerOpener = opener;
  showInViewer();
  dialog.showModal();
  dialog.querySelector('[data-viewer-close]').focus();
}

function initViewer() {
  const dialog = document.querySelector('[data-viewer]');
  if (!dialog) return;
  const step = (n) => {
    const total = photosOnly().length;
    viewerIndex = (viewerIndex + n + total) % total;
    showInViewer();
  };
  dialog.querySelector('[data-viewer-close]').addEventListener('click', () => dialog.close());
  dialog.querySelectorAll('[data-viewer-step]').forEach((b) => {
    b.addEventListener('click', () => step(Number(b.dataset.viewerStep)));
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') step(1);
    if (event.key === 'ArrowLeft') step(-1);
  });
  // Clic fuera de la foto (en el fondo) cierra
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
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
