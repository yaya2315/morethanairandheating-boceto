/* Panel → Fotos del sitio: las fotos fijas del diseño (inicio y servicios).
   Firestore: un documento site/photos con un campo por espacio.
   Storage: site/{espacio}-{fecha}.webp */
import { say, setBusy, el, button, confirmAction, friendlyError, compressImage } from './ui.js';

// Los mismos espacios que tienen data-site-photo en index.html
export const SLOTS = [
  { key: 'hero', label: 'Inicio', where: 'Junto al termostato, en la primera pantalla.', tip: 'Vertical (4:5). Por ejemplo: el técnico trabajando, un equipo instalado o la camioneta.' },
  { key: 'services', label: 'Servicios', where: 'Al lado de la lista de servicios.', tip: 'Vertical (4:5). Por ejemplo: un trabajo terminado.' },
];
const MAX_SIDE = 1400;

export function initPhotosAdmin({ db, fs, st, storage }) {
  const list = document.querySelector('[data-photos-list]');
  const status = document.querySelector('[data-photos-status]');
  const ref = fs.doc(db, 'site', 'photos');
  let photos = {};

  async function upload(slot, file, trigger) {
    setBusy(trigger, true);
    say(status, `Subiendo la foto de ${slot.label}…`);
    try {
      const img = await compressImage(file, MAX_SIDE, 0.82);
      const path = `site/${slot.key}-${Date.now()}.${img.ext}`;
      const fileRef = st.ref(storage, path);
      await st.uploadBytes(fileRef, img.blob, { contentType: img.type, cacheControl: 'public, max-age=31536000, immutable' });
      const url = await st.getDownloadURL(fileRef);
      const old = photos[slot.key];
      const next = { url, path, width: img.width, height: img.height, altEs: old?.altEs || '', altEn: old?.altEn || '' };
      await fs.setDoc(ref, { [slot.key]: next }, { merge: true });
      if (old?.path) await st.deleteObject(st.ref(storage, old.path)).catch(() => {});
      photos[slot.key] = next;
      say(status, `Foto de ${slot.label} lista. Ya sale en el sitio; revisa que tenga descripción.`, 'success');
      render();
    } catch (error) {
      say(status, error.message === 'decode' ? 'No se pudo abrir esa foto. Prueba con una JPG o PNG.' : friendlyError(error), 'error');
      setBusy(trigger, false);
    }
  }

  async function saveAlt(slot, es, en, trigger) {
    setBusy(trigger, true);
    try {
      await fs.setDoc(ref, { [slot.key]: { altEs: es.value.trim(), altEn: en.value.trim() } }, { merge: true });
      Object.assign(photos[slot.key], { altEs: es.value.trim(), altEn: en.value.trim() });
      say(status, 'Descripción guardada.', 'success');
    } catch (error) {
      say(status, friendlyError(error), 'error');
    } finally {
      setBusy(trigger, false);
    }
  }

  async function remove(slot) {
    const ok = await confirmAction({
      title: `¿Quitar la foto de ${slot.label}?`,
      text: 'El espacio vuelve a mostrar el fondo de color. La foto se borra para siempre.',
      ok: 'Quitar foto',
    });
    if (!ok) return;
    const old = photos[slot.key];
    try {
      await fs.updateDoc(ref, { [slot.key]: fs.deleteField() });
      if (old?.path) await st.deleteObject(st.ref(storage, old.path)).catch(() => {});
      delete photos[slot.key];
      say(status, `Se quitó la foto de ${slot.label}.`, 'success');
      render();
    } catch (error) {
      say(status, friendlyError(error), 'error');
    }
  }

  function altField(slot, lang, label, value) {
    const id = `alt-${lang}-${slot.key}`;
    const wrap = el('div', 'field');
    const lab = el('label', 'field__label', label);
    lab.htmlFor = id;
    const input = el('input', 'input');
    input.id = id;
    input.type = 'text';
    input.maxLength = 160;
    input.value = value || '';
    input.setAttribute('aria-describedby', `alt-hint-${slot.key}`);
    wrap.append(lab, input);
    return { wrap, input };
  }

  function card(slot) {
    const photo = photos[slot.key];
    const li = el('li', 'admin-card admin-slot');

    const preview = el('div', 'admin-slot__preview');
    if (photo) {
      const img = el('img');
      img.src = photo.url;
      img.alt = '';
      img.decoding = 'async';
      preview.append(img);
    } else {
      preview.append(el('span', 'admin-slot__empty', 'Sin foto'));
    }

    const body = el('div', 'admin-slot__body');
    body.append(el('h2', 'admin-h2', slot.label), el('p', 'admin-muted', `${slot.where} ${slot.tip}`));

    const actions = el('div', 'admin-media__actions');
    const label = el('label', 'btn btn--dark admin-btn--sm admin-file-btn', photo ? 'Cambiar foto' : 'Subir foto');
    const input = el('input', 'visually-hidden');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => {
      if (input.files[0]) upload(slot, input.files[0], input);
    });
    label.append(input);
    actions.append(label);

    if (photo) {
      const es = altField(slot, 'es', 'Descripción de la foto', photo.altEs);
      const en = altField(slot, 'en', 'En inglés', photo.altEn);
      const hint = el('p', 'admin-hint', 'La leen los lectores de pantalla y Google. Describe lo que se ve, por ejemplo: "Técnico revisando un condensador en un techo".');
      hint.id = `alt-hint-${slot.key}`;
      const save = button('Guardar descripción');
      save.addEventListener('click', () => saveAlt(slot, es.input, en.input, save));
      body.append(es.wrap, en.wrap, hint, save);

      const del = button('Quitar foto', 'btn btn--secondary admin-btn--sm admin-btn--quiet-danger');
      del.addEventListener('click', () => remove(slot));
      actions.append(del);
    }
    body.append(actions);
    li.append(preview, body);
    return li;
  }

  function render() {
    list.replaceChildren(...SLOTS.map(card));
  }

  async function load() {
    try {
      const snap = await fs.getDoc(ref);
      photos = snap.exists() ? snap.data() : {};
      render();
    } catch (error) {
      console.error('Fotos del sitio:', error);
      say(status, `No se pudieron cargar las fotos. ${friendlyError(error)}`, 'error');
    }
  }

  load();
}
