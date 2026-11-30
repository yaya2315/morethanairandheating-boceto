/* Panel → Galería: subir fotos, agregar videos de YouTube, editar, ordenar y borrar.
   Firestore guarda cada elemento en media/{id}; las fotos van a Storage en
   media/{id}/ (una grande para verla completa y una chica para la cuadrícula). */
import { say, setBusy, el, button, confirmAction, friendlyError, compressImage, youTubeId, youTubeThumb } from './ui.js';

const FULL_SIDE = 1600;
const THUMB_SIDE = 640;

export function initMediaAdmin(ctx) {
  const { db, fs, st, storage } = ctx;
  const list = document.querySelector('[data-media-list]');
  const empty = document.querySelector('[data-media-empty]');
  const count = document.querySelector('[data-media-count]');
  const status = document.querySelector('[data-media-status]');
  let items = [];

  const firstOrder = () => (items.length ? Math.min(...items.map((i) => i.order)) - 1 : 0);

  /** Sube un archivo a Storage y devuelve su URL pública. onProgress(bytes) */
  function upload(path, blob, onProgress) {
    return new Promise((resolve, reject) => {
      const task = st.uploadBytesResumable(st.ref(storage, path), blob, {
        contentType: blob.type,
        cacheControl: 'public, max-age=31536000, immutable',
      });
      task.on('state_changed', (snap) => onProgress?.(snap.bytesTransferred), reject, async () => {
        resolve(await st.getDownloadURL(task.snapshot.ref));
      });
    });
  }

  async function removeFiles(...paths) {
    await Promise.all(paths.filter(Boolean).map((path) => st.deleteObject(st.ref(storage, path)).catch(() => {})));
  }

  /** Comprime y sube una foto; devuelve los campos de imagen para Firestore. */
  async function processPhoto(id, file, onProgress) {
    const [full, thumb] = await Promise.all([
      compressImage(file, FULL_SIDE, 0.82),
      compressImage(file, THUMB_SIDE, 0.78),
    ]);
    const stamp = Date.now();
    const fullPath = `media/${id}/full-${stamp}.${full.ext}`;
    const thumbPath = `media/${id}/thumb-${stamp}.${thumb.ext}`;
    const total = full.blob.size + thumb.blob.size;
    const sent = { full: 0, thumb: 0 };
    const report = () => onProgress?.((sent.full + sent.thumb) / total);
    try {
      const [fullUrl, thumbUrl] = await Promise.all([
        upload(fullPath, full.blob, (b) => { sent.full = b; report(); }),
        upload(thumbPath, thumb.blob, (b) => { sent.thumb = b; report(); }),
      ]);
      return { fullUrl, thumbUrl, fullPath, thumbPath, width: full.width, height: full.height };
    } catch (error) {
      await removeFiles(fullPath, thumbPath);
      throw error;
    }
  }

  /* ------------------------------------------------------------- Subir fotos */

  const uploadInput = document.querySelector('[data-upload-input]');
  const uploadStatus = document.querySelector('[data-upload-status]');
  const progress = document.querySelector('[data-upload-progress]');

  uploadInput.addEventListener('change', async () => {
    const files = [...uploadInput.files].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    uploadInput.value = '';
    if (!files.length) return;
    uploadInput.disabled = true;
    progress.hidden = false;
    let done = 0;
    let failed = 0;
    for (const [index, file] of files.entries()) {
      say(uploadStatus, `Subiendo foto ${index + 1} de ${files.length}…`);
      try {
        const id = fs.doc(fs.collection(db, 'media')).id;
        const photo = await processPhoto(id, file, (part) => {
          progress.value = Math.round(((index + part) / files.length) * 100);
        });
        const data = {
          type: 'image', order: firstOrder(), captionEn: '', captionEs: '', ...photo,
          createdAt: fs.serverTimestamp(), updatedAt: fs.serverTimestamp(),
        };
        try {
          await fs.setDoc(fs.doc(db, 'media', id), data);
        } catch (error) {
          await removeFiles(photo.fullPath, photo.thumbPath);
          throw error;
        }
        items.unshift({ id, ...data });
        done += 1;
        render();
      } catch (error) {
        console.error('Subir foto:', error);
        failed += 1;
        const why = error.message === 'decode'
          ? `No se pudo abrir "${file.name}". Prueba con una foto JPG o PNG.`
          : friendlyError(error);
        say(uploadStatus, why, 'error');
      }
    }
    progress.hidden = true;
    progress.value = 0;
    uploadInput.disabled = false;
    if (done) {
      const extra = failed ? ` ${failed} no se pudieron subir.` : '';
      say(uploadStatus, `${done === 1 ? 'Se subió 1 foto' : `Se subieron ${done} fotos`}. Ya salen en el sitio; agrégales una descripción abajo.${extra}`, failed ? 'info' : 'success');
    }
  });

  /* ---------------------------------------------------------- Agregar video */

  const videoForm = document.querySelector('[data-video-form]');
  const videoStatus = document.querySelector('[data-video-status]');

  videoForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { url, captionEs, captionEn } = videoForm.elements;
    const error = document.getElementById('video-url-error');
    const videoId = youTubeId(url.value);
    if (!videoId) {
      url.setAttribute('aria-invalid', 'true');
      error.textContent = 'Pega un enlace de YouTube, por ejemplo https://youtu.be/abc123XYZ00 o https://www.youtube.com/watch?v=…';
      url.focus();
      return;
    }
    url.removeAttribute('aria-invalid');
    error.textContent = '';
    const submit = videoForm.querySelector('[type="submit"]');
    setBusy(submit, true);
    try {
      const ref = fs.doc(fs.collection(db, 'media'));
      const data = {
        type: 'video', order: firstOrder(), videoId,
        captionEs: captionEs.value.trim(), captionEn: captionEn.value.trim(),
        createdAt: fs.serverTimestamp(), updatedAt: fs.serverTimestamp(),
      };
      await fs.setDoc(ref, data);
      items.unshift({ id: ref.id, ...data });
      videoForm.reset();
      say(videoStatus, 'Video agregado. Ya sale en el sitio.', 'success');
      render();
    } catch (err) {
      say(videoStatus, friendlyError(err), 'error');
    } finally {
      setBusy(submit, false);
    }
  });

  /* ------------------------------------------------------- Editar y ordenar */

  async function saveCaptions(item, es, en, trigger) {
    setBusy(trigger, true);
    try {
      await fs.updateDoc(fs.doc(db, 'media', item.id), {
        captionEs: es.value.trim(), captionEn: en.value.trim(), updatedAt: fs.serverTimestamp(),
      });
      item.captionEs = es.value.trim();
      item.captionEn = en.value.trim();
      say(status, 'Descripción guardada.', 'success');
    } catch (error) {
      say(status, friendlyError(error), 'error');
    } finally {
      setBusy(trigger, false);
    }
  }

  async function move(item, step) {
    const index = items.indexOf(item);
    const other = items[index + step];
    if (!other) return;
    const batch = fs.writeBatch(db);
    batch.update(fs.doc(db, 'media', item.id), { order: other.order, updatedAt: fs.serverTimestamp() });
    batch.update(fs.doc(db, 'media', other.id), { order: item.order, updatedAt: fs.serverTimestamp() });
    try {
      await batch.commit();
      [item.order, other.order] = [other.order, item.order];
      items.sort((a, b) => a.order - b.order);
      render();
      // El foco sigue al mismo botón en su nueva posición
      list.querySelector(`[data-id="${item.id}"] [data-move="${step}"]`)?.focus();
      say(status, 'Orden guardado.', 'success');
    } catch (error) {
      say(status, friendlyError(error), 'error');
    }
  }

  async function replacePhoto(item, file, trigger) {
    setBusy(trigger, true);
    say(status, 'Cambiando la foto…');
    try {
      const photo = await processPhoto(item.id, file);
      await fs.updateDoc(fs.doc(db, 'media', item.id), { ...photo, updatedAt: fs.serverTimestamp() });
      await removeFiles(item.fullPath, item.thumbPath);
      Object.assign(item, photo);
      say(status, 'Foto cambiada.', 'success');
      render();
    } catch (error) {
      say(status, error.message === 'decode' ? 'No se pudo abrir esa foto. Prueba con una JPG o PNG.' : friendlyError(error), 'error');
      setBusy(trigger, false);
    }
  }

  async function remove(item) {
    const what = item.type === 'video' ? 'este video' : 'esta foto';
    const ok = await confirmAction({
      title: `¿Borrar ${what}?`,
      text: `Se quita del sitio y se borra para siempre. No se puede deshacer.`,
      ok: 'Borrar',
    });
    if (!ok) return;
    try {
      await fs.deleteDoc(fs.doc(db, 'media', item.id));
      if (item.type === 'image') await removeFiles(item.fullPath, item.thumbPath);
      items = items.filter((i) => i !== item);
      say(status, item.type === 'video' ? 'Video borrado.' : 'Foto borrada.', 'success');
      render();
    } catch (error) {
      say(status, friendlyError(error), 'error');
    }
  }

  function captionField(item, lang, label) {
    const id = `cap-${lang}-${item.id}`;
    const wrap = el('div', 'field');
    const lab = el('label', 'field__label', label);
    lab.htmlFor = id;
    const input = el('input', 'input');
    input.id = id;
    input.type = 'text';
    input.maxLength = 200;
    input.value = lang === 'es' ? item.captionEs || '' : item.captionEn || '';
    wrap.append(lab, input);
    return { wrap, input };
  }

  function card(item, index) {
    const li = el('li', 'admin-media');
    li.dataset.id = item.id;
    const isVideo = item.type === 'video';

    const figure = el('div', 'admin-media__thumb');
    const img = el('img');
    img.src = isVideo ? youTubeThumb(item.videoId) : item.thumbUrl;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    figure.append(img, el('span', 'admin-media__type', isVideo ? 'Video' : 'Foto'));

    const body = el('div', 'admin-media__body');
    const es = captionField(item, 'es', 'Descripción');
    const en = captionField(item, 'en', 'En inglés');
    const save = button('Guardar descripción');
    save.addEventListener('click', () => saveCaptions(item, es.input, en.input, save));
    body.append(es.wrap, en.wrap, save);

    const actions = el('div', 'admin-media__actions');
    const before = button('Antes', 'btn btn--secondary admin-btn--sm', { 'aria-label': `Mover antes (posición ${index + 1})`, 'data-move': '-1' });
    before.disabled = index === 0;
    before.addEventListener('click', () => move(item, -1));
    const after = button('Después', 'btn btn--secondary admin-btn--sm', { 'aria-label': `Mover después (posición ${index + 1})`, 'data-move': '1' });
    after.disabled = index === items.length - 1;
    after.addEventListener('click', () => move(item, 1));
    actions.append(before, after);

    if (isVideo) {
      const watch = el('a', 'btn btn--secondary admin-btn--sm', 'Ver en YouTube');
      watch.href = `https://www.youtube.com/watch?v=${item.videoId}`;
      watch.target = '_blank';
      watch.rel = 'noopener';
      actions.append(watch);
    } else {
      const label = el('label', 'btn btn--secondary admin-btn--sm admin-file-btn', 'Cambiar foto');
      const input = el('input', 'visually-hidden');
      input.type = 'file';
      input.accept = 'image/*';
      input.addEventListener('change', () => {
        if (input.files[0]) replacePhoto(item, input.files[0], input);
      });
      label.append(input);
      actions.append(label);
    }
    const del = button('Borrar', 'btn btn--secondary admin-btn--sm admin-btn--quiet-danger');
    del.addEventListener('click', () => remove(item));
    actions.append(del);

    li.append(figure, body, actions);
    return li;
  }

  function render() {
    list.replaceChildren(...items.map(card));
    empty.hidden = items.length > 0;
    count.textContent = items.length ? `(${items.length})` : '';
  }

  async function load() {
    say(status, 'Cargando la galería…');
    try {
      const snap = await fs.getDocs(fs.query(fs.collection(db, 'media'), fs.orderBy('order', 'asc')));
      items = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      say(status, '');
      render();
    } catch (error) {
      console.error('Galería:', error);
      say(status, `No se pudo cargar la galería. ${friendlyError(error)}`, 'error');
    }
  }

  load();
}
