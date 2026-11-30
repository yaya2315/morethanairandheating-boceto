/* Panel → Fotos del sitio: las fotos fijas del diseño (inicio y servicios).
   Firestore: un documento site/photos con un campo por espacio.
   Storage: site/{espacio}-{fecha}.webp */
import { say, setBusy, el, button, confirmAction, friendlyError } from './ui.js';
import { cropImage } from './cropper.js';

// Los mismos espacios que tienen data-site-photo en index.html. Los dos son
// marcos verticales 4:5 (css/components/photo-slot.css)
const PORTRAIT = { ratio: [4, 5], shape: 'Vertical 4:5', outputs: [{ width: 1200, height: 1500, quality: 0.82 }] };
export const SLOTS = [
  { key: 'hero', label: 'Inicio', where: 'Foto grande a la derecha de la primera pantalla, detrás del termostato (solo se ve en computadora y laptop).', tip: 'Lo importante, hacia arriba y a la derecha: el termostato tapa la parte de abajo a la izquierda. Por ejemplo: el técnico trabajando, un equipo instalado o la camioneta.', ...PORTRAIT },
  { key: 'services', label: 'Servicios', where: 'Al lado de la lista de servicios (solo se ve en computadora).', tip: 'Por ejemplo: un trabajo terminado.', ...PORTRAIT },
];

export function initPhotosAdmin({ db, fs, st, storage }) {
  const list = document.querySelector('[data-photos-list]');
  const status = document.querySelector('[data-photos-status]');
  const ref = fs.doc(db, 'site', 'photos');
  let photos = {};

  async function upload(slot, file, trigger) {
    let crop;
    try {
      crop = await cropImage(file, slot);
    } catch {
      say(status, 'No se pudo abrir esa foto. Prueba con una JPG o PNG.', 'error');
      return;
    }
    if (!crop || crop === 'skip') return;
    const [img] = crop;
    setBusy(trigger, true);
    say(status, `Subiendo la foto de ${slot.label}…`);
    try {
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
      say(status, friendlyError(error), 'error');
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
    body.append(
      el('h2', 'admin-h2', slot.label),
      el('p', 'admin-muted', `${slot.where} ${slot.tip}`),
      el('p', 'admin-size', `Medidas: ${slot.shape.toLowerCase()}, se guarda en ${slot.outputs[0].width} × ${slot.outputs[0].height} px. Al subirla eliges qué parte queda.`),
    );

    const actions = el('div', 'admin-media__actions');
    const label = el('label', 'btn btn--dark admin-btn--sm admin-file-btn', photo ? 'Cambiar foto' : 'Subir foto');
    const input = el('input', 'visually-hidden');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => {
      const file = input.files[0];
      input.value = '';
      if (file) upload(slot, file, input);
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
