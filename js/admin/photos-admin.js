/* Panel → Fotos del sitio: las fotos fijas del diseño (inicio y servicios).
   Firestore: un documento site/photos con un campo por espacio.
   Storage: site/{espacio}-{fecha}.webp */
import { say, setBusy, el, button, confirmAction, friendlyError } from './ui.js';
import { cropImage } from './cropper.js';
import { L } from './lang.js';

// Los mismos espacios que tienen data-site-photo en index.html. Los dos son
// marcos verticales 4:5 (css/components/photo-slot.css)
const PORTRAIT = { ratio: [4, 5], shape: L('Vertical 4:5', 'Portrait 4:5'), outputs: [{ width: 1200, height: 1500, quality: 0.82 }] };
export const SLOTS = [
  { key: 'hero', label: L('Inicio', 'Home'), where: L('Foto grande a la derecha de la primera pantalla, detrás del termostato (solo se ve en computadora y laptop).', 'Large photo on the right of the first screen, behind the thermostat (only shown on desktop and laptop).'), tip: L('Lo importante, hacia arriba y a la derecha: el termostato tapa la parte de abajo a la izquierda. Por ejemplo: el técnico trabajando, un equipo instalado o la camioneta.', 'Keep the important part toward the top right: the thermostat covers the lower left. For example: the technician at work, an installed unit or the truck.'), ...PORTRAIT },
  { key: 'services', label: L('Servicios', 'Services'), where: L('Al lado de la lista de servicios (solo se ve en computadora).', 'Next to the list of services (only shown on desktop).'), tip: L('Por ejemplo: un trabajo terminado.', 'For example: a finished job.'), ...PORTRAIT },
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
      say(status, L('No se pudo abrir esa foto. Prueba con una JPG o PNG.', 'That photo could not be opened. Try a JPG or PNG.'), 'error');
      return;
    }
    if (!crop || crop === 'skip') return;
    const [img] = crop;
    setBusy(trigger, true);
    say(status, L(`Subiendo la foto de ${slot.label}…`, `Uploading the ${slot.label} photo…`));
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
      say(status, L(`Foto de ${slot.label} lista. Ya sale en el sitio; revisa que tenga descripción.`, `${slot.label} photo ready. It now appears on the site; check that it has a description.`), 'success');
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
      say(status, L(`Descripción de ${slot.label} guardada: "${es.value.trim() || '—'}" (español) y "${en.value.trim() || '—'}" (inglés). La leen los lectores de pantalla y Google.`, `${slot.label} description saved: "${en.value.trim() || '—'}" (English) and "${es.value.trim() || '—'}" (Spanish). Screen readers and Google read it.`), 'success');
    } catch (error) {
      say(status, friendlyError(error), 'error');
    } finally {
      setBusy(trigger, false);
    }
  }

  async function remove(slot) {
    const ok = await confirmAction({
      title: L(`¿Quitar la foto de ${slot.label}?`, `Remove the ${slot.label} photo?`),
      text: L('El espacio vuelve a mostrar el fondo de color. La foto se borra para siempre.', 'The space goes back to its background color. The photo is deleted permanently.'),
      ok: L('Quitar foto', 'Remove photo'),
    });
    if (!ok) return;
    const old = photos[slot.key];
    try {
      await fs.updateDoc(ref, { [slot.key]: fs.deleteField() });
      if (old?.path) await st.deleteObject(st.ref(storage, old.path)).catch(() => {});
      delete photos[slot.key];
      say(status, L(`Se quitó la foto de ${slot.label}.`, `The ${slot.label} photo was removed.`), 'success');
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
      preview.append(el('span', 'admin-slot__empty', L('Sin foto', 'No photo')));
    }

    const body = el('div', 'admin-slot__body');
    body.append(
      el('h2', 'admin-h2', slot.label),
      el('p', 'admin-muted', `${slot.where} ${slot.tip}`),
      el('p', 'admin-size', L(`Medidas: ${slot.shape.toLowerCase()}, se guarda en ${slot.outputs[0].width} × ${slot.outputs[0].height} px. Al subirla eliges qué parte queda.`, `Size: ${slot.shape.toLowerCase()}, saved at ${slot.outputs[0].width} × ${slot.outputs[0].height} px. When you upload it, you choose which part to keep.`)),
    );

    const actions = el('div', 'admin-media__actions');
    const label = el('label', 'btn btn--dark admin-btn--sm admin-file-btn', photo ? L('Cambiar foto', 'Change photo') : L('Subir foto', 'Upload photo'));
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
      const es = altField(slot, 'es', L('Descripción de la foto', 'Photo description in Spanish'), photo.altEs);
      const en = altField(slot, 'en', L('En inglés', 'In English'), photo.altEn);
      const hint = el('p', 'admin-hint', L('La leen los lectores de pantalla y Google. Describe lo que se ve, por ejemplo: "Técnico revisando un condensador en un techo".', 'Screen readers and Google read it. Describe what is shown, for example: "Technician checking a condenser on a roof".'));
      hint.id = `alt-hint-${slot.key}`;
      const save = button(L('Guardar descripción', 'Save description'));
      save.addEventListener('click', () => saveAlt(slot, es.input, en.input, save));
      body.append(es.wrap, en.wrap, hint, save);

      const del = button(L('Quitar foto', 'Remove photo'), 'btn btn--secondary admin-btn--sm admin-btn--quiet-danger');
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
      say(status, L(`No se pudieron cargar las fotos. ${friendlyError(error)}`, `The photos could not be loaded. ${friendlyError(error)}`), 'error');
    }
  }

  load();
}
