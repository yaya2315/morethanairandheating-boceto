/* Panel → Multimedia: piezas listas para Facebook (publicaciones, reels e historias).
   - NO salen en la página web: Firestore social/{id} y Storage social/ solo los
     puede leer el panel (firebase/firestore.rules y storage.rules).
   - Cada pieza trae su fecha, su texto largo con etiquetas (#) y cómo subirla.
   - "Subir a Facebook": copia el texto y lleva la pieza a Facebook en el lugar
     correcto (publicación, reel o historia). En el celular abre el menú de
     compartir para elegir Facebook; en la computadora descarga el archivo y abre
     Meta Business Suite.
   - "Ya la subí" la quita de pendientes (se guarda para todos los del panel).
   - Agregar piezas nuevas (diseñador): se elige la carpeta "redes sociales/facebook";
     el panel lee multimedia.json (lo genera _plantillas/campana/calendario.js) y
     sube solo lo nuevo o lo que cambió. */
import { say, setBusy, el, button, friendlyError } from './ui.js';

const KINDS = {
  publicacion: {
    label: 'Publicación',
    plural: 'Publicaciones',
    help: 'Van en el muro de la página. Llevan el texto largo: al tocar "Subir a Facebook" el texto se copia solo y solo hay que pegarlo.',
    fb: 'https://business.facebook.com/latest/composer',
    fbName: 'crear publicación',
  },
  reel: {
    label: 'Reel',
    plural: 'Reels',
    help: 'Videos verticales. Se suben como Reel (no como publicación normal) y llevan el texto largo, que se copia solo.',
    fb: 'https://business.facebook.com/latest/reels_composer',
    fbName: 'crear reel',
  },
  historia: {
    label: 'Historia',
    plural: 'Historias',
    help: 'Duran 24 horas. Sin texto largo: solo se sube la imagen y se agrega el botón que dice cada una.',
    fb: 'https://business.facebook.com/latest/story_composer',
    fbName: 'crear historia',
  },
};

const DAY = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short' });
const isPhone = () => window.matchMedia('(pointer: coarse)').matches;

/** Fecha de hoy en el aparato, como AAAA-MM-DD. */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "Hoy", "Mañana", "Atrasada · mar 9 dic" o "jue 18 dic". */
function when(item) {
  if (!item.date) return { text: 'Sin fecha', state: 'none' };
  const now = today();
  if (item.date === now) return { text: 'Hoy', state: 'today' };
  if (item.date === addDays(now, 1)) return { text: 'Mañana', state: 'soon' };
  const label = DAY.format(new Date(`${item.date}T12:00:00`)).replace(/\./g, '');
  if (item.date < now) return { text: `Atrasada · ${label}`, state: 'late' };
  return { text: label, state: 'later' };
}

/** Las etiquetas (#) del final del texto. */
const hashtags = (caption) => [...new Set((caption || '').match(/#[\p{L}\p{N}_]+/gu) || [])];

const docId = (file) => file.replace(/[^A-Za-z0-9_-]/g, '_');

/* Apple (iPhone, iPad y Mac) o Android: cambian las palabras de las instrucciones
   y la forma de guardar. El iPad se presenta como Mac, por eso se mira el táctil. */
const UA = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const isMac = /Macintosh/.test(UA) && !isIOS;
const PASTE_KEY = isMac ? 'Cmd + V' : 'Ctrl + V';
const PASTE_TIP = isIOS
  ? 'en Facebook toca donde se escribe, vuelve a tocar y elige Pegar.'
  : 'en Facebook mantén presionado donde se escribe y toca Pegar.';

/** Copia con el método viejo (sirve aunque el navegador no tenga el nuevo, y en iPhone). */
function copyLegacy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.contentEditable = 'true';
  area.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
  document.body.append(area);
  const range = document.createRange();
  range.selectNodeContents(area);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  area.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* sin permiso */ }
  selection.removeAllRanges();
  area.remove();
  return ok;
}

/** Copia el texto. Se llama en el mismo toque: Safari solo deja copiar así. */
async function copyText(text) {
  if (!navigator.clipboard?.writeText) return copyLegacy(text);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyLegacy(text);
  }
}

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function initSocialAdmin(ctx) {
  const { db, fs, st, storage } = ctx;
  const panel = document.getElementById('panel-social');
  if (!panel) return;
  const list = panel.querySelector('[data-social-list]');
  const empty = panel.querySelector('[data-social-empty]');
  const status = panel.querySelector('[data-social-status]');
  const zoneHelp = panel.querySelector('[data-zone-help]');
  const showDone = panel.querySelector('[data-social-show-done]');
  const zones = [...panel.querySelectorAll('[data-zone]')];
  const todayBox = panel.querySelector('[data-social-today-box]');
  const todayList = panel.querySelector('[data-social-today-list]');
  const tabCount = document.querySelector('[data-social-count]');

  let items = [];
  let zone = 'publicacion';
  const blobs = new Map(); // archivo ya descargado (para compartir en el celular sin esperar)

  const pending = (item) => !item.done;
  const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.file.localeCompare(b.file);

  /* El celular solo puede compartir el archivo (y la computadora descargarlo con
     su nombre) si Storage deja leerlo desde mtaheat.com: es el CORS del bucket
     (firebase/cors.json, paso 7 de firebase/SEGURIDAD.md). Se prueba una vez al
     cargar. Si no está, la pieza se abre en otra pestaña para guardarla desde ahí. */
  let direct = null; // null = sin probar, true = se puede, false = no

  async function probe() {
    const first = items[0];
    if (!first || direct !== null) return;
    try {
      const res = await fetch(first.url, { method: 'HEAD', cache: 'no-store' });
      direct = res.ok;
    } catch {
      direct = false;
    }
  }

  async function getBlob(item) {
    if (blobs.has(item.id)) return blobs.get(item.id);
    try {
      // Sin la memoria del navegador: la copia que guardó al mostrar la miniatura
      // puede ser de antes del CORS y el navegador la rechazaría
      const res = await fetch(item.url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      blobs.set(item.id, blob);
      direct = true;
      return blob;
    } catch (error) {
      direct = false;
      throw error;
    }
  }

  /** Mensaje con un enlace real para abrir la pieza (un toque de la persona). */
  function sayWithLink(note, text, item) {
    say(note, text, 'info');
    const link = el('a', 'social-card__open', 'Abrir la pieza');
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener';
    note.append(' ', link);
  }

  const isVideo = (item) => (item.contentType || '').startsWith('video/');

  /** Cómo guardar la pieza abierta en otra pestaña, con las palabras de cada sistema. */
  const saveTip = (item) => {
    if (isIOS) {
      return isVideo(item)
        ? 'En la pestaña nueva toca el botón de compartir (el cuadro con la flecha) y elige Guardar video.'
        : 'En la pestaña nueva mantén presionada la imagen y elige Guardar en Fotos.';
    }
    if (isPhone()) {
      return isVideo(item)
        ? 'En la pestaña nueva toca los tres puntos del video y elige Descargar.'
        : 'En la pestaña nueva mantén presionada la imagen y elige Descargar imagen.';
    }
    return isVideo(item)
      ? 'En la pestaña nueva haz clic derecho en el video y elige Guardar video como.'
      : 'En la pestaña nueva haz clic derecho en la imagen y elige Guardar imagen como.';
  };

  /** El archivo listo para compartir, si ya se descargó y el celular lo acepta. */
  const shareable = (item) => {
    if (!blobs.has(item.id) || !navigator.canShare) return null;
    const blob = blobs.get(item.id);
    const file = new File([blob], item.file, { type: item.contentType || blob.type });
    return navigator.canShare({ files: [file] }) ? file : null;
  };

  /** Sin CORS: abre la pieza en otra pestaña (en el mismo toque) y copia el texto. */
  function openInstead(item, note, extra = '') {
    const copying = item.caption ? copyText(item.caption) : Promise.resolve(false);
    window.open(item.url, '_blank', 'noopener');
    copying.then((copied) => {
      const parts = [`Se abrió ${item.file} en otra pestaña. ${saveTip(item)}`];
      parts.push(`Después súbela en Facebook como ${KINDS[item.kind].label.toLowerCase()}`);
      if (item.caption) parts.push(copied ? `y pega el texto, que ya está copiado (${isPhone() ? PASTE_TIP.replace('en Facebook ', '').replace(/\.$/, '') : PASTE_KEY}).` : 'y pega el texto (botón "Copiar texto").');
      else parts.push(item.how ? `y agrega: ${item.how}.` : '.');
      if (extra) parts.push(extra);
      say(note, parts.join(' '), 'success');
    });
  }

  /* -------------------------------------------------------- Subir a Facebook */

  const textStep = (item, copied) => {
    if (!item.caption) return item.how ? `Agrega: ${item.how}.` : '';
    return copied ? `El texto ya está copiado: ${PASTE_TIP}` : 'Copia el texto con el botón "Copiar texto" y pégalo en Facebook.';
  };

  /** Abre el menú de compartir del celular (iPhone o Android) con la pieza. */
  async function shareFile(item, file, note, btn) {
    // El texto se copia en el mismo toque, antes de compartir (sin esperar: el
    // celular solo deja compartir justo al tocar). Facebook no deja que otra app
    // le escriba el texto: queda copiado para pegarlo.
    const copying = item.caption ? copyText(item.caption) : Promise.resolve(false);
    try {
      await navigator.share({ files: [file] });
      say(note, `Listo. ${textStep(item, await copying)}`, 'success');
      btn.textContent = 'Subir a Facebook';
    } catch (error) {
      if (error.name === 'AbortError') return; // la persona cerró el menú
      console.error('Multimedia:', error);
      sayWithLink(note, 'No se pudo abrir el menú de compartir. Abre la pieza, guárdala y súbela en Facebook:', item);
    }
  }

  async function sendToFacebook(item, btn, note) {
    const kind = KINDS[item.kind];

    // Celular (iPhone o Android): menú de compartir con el archivo → elegir Facebook
    if (isPhone()) {
      if (direct === false || !navigator.canShare) {
        openInstead(item, note);
        return;
      }
      const ready = shareable(item);
      if (ready) {
        await shareFile(item, ready, note, btn);
        return;
      }
      if (blobs.has(item.id)) {
        // Ya se descargó pero este celular no acepta compartir ese tipo de archivo
        openInstead(item, note);
        return;
      }
      // Primero se descarga; después basta otro toque (el celular pide un toque para compartir)
      setBusy(btn, true);
      say(note, 'Preparando el archivo…');
      try {
        await getBlob(item);
        if (!shareable(item)) {
          sayWithLink(note, 'Este celular no deja compartir este archivo directo. Ábrelo, guárdalo y súbelo en Facebook:', item);
          return;
        }
        btn.textContent = 'Compartir en Facebook';
        say(note, item.caption
          ? 'Listo. Toca "Compartir en Facebook" y elige Facebook. El texto se copia en ese mismo toque.'
          : 'Listo. Toca "Compartir en Facebook" y elige Facebook.', 'success');
      } catch (error) {
        console.error('Multimedia:', error);
        sayWithLink(note, 'No se pudo preparar el archivo. Ábrelo, guárdalo y súbelo en Facebook:', item);
      } finally {
        setBusy(btn, false);
      }
      return;
    }

    // Computadora (Windows o Mac): copia el texto, abre Meta Business Suite y descarga el archivo.
    // El texto empieza a copiarse antes de abrir la pestaña (después ya no tendría el foco)
    // y la pestaña se abre sin esperar (Safari bloquea las que se abren después de esperar).
    const copying = item.caption ? copyText(item.caption) : Promise.resolve(false);
    window.open(kind.fb, '_blank', 'noopener');
    const copied = await copying;
    const paste = item.caption
      ? (copied ? `y pega el texto con ${PASTE_KEY}.` : 'y copia el texto con el botón "Copiar texto".')
      : (item.how ? `y agrega: ${item.how}.` : '.');
    if (direct === false) {
      sayWithLink(note, `Se abrió Facebook en "${kind.fbName}". Abre la pieza, guárdala y súbela ahí ${paste}`, item);
      return;
    }
    setBusy(btn, true);
    try {
      saveBlob(await getBlob(item), item.file);
      say(note, `Se abrió Facebook en "${kind.fbName}" y se descargó ${item.file}. Sube ese archivo en Facebook ${paste}`, 'success');
    } catch (error) {
      console.error('Multimedia:', error);
      sayWithLink(note, `Se abrió Facebook en "${kind.fbName}". Abre la pieza, guárdala y súbela ahí ${paste}`, item);
    } finally {
      setBusy(btn, false);
    }
  }

  /* Descargar: en la computadora y en Android baja el archivo. En iPhone el archivo
     iría a la app Archivos, donde Facebook no lo busca: se abre el menú de compartir
     para elegir Guardar imagen o Guardar video, que lo deja en Fotos. */
  async function download(item, btn, note) {
    if (direct === false) {
      window.open(item.url, '_blank', 'noopener');
      say(note, saveTip(item), 'info');
      return;
    }
    if (isIOS) {
      const ready = shareable(item);
      if (ready) {
        try {
          await navigator.share({ files: [ready] });
          say(note, 'Listo. Si elegiste Guardar, ya está en Fotos.', 'success');
          btn.textContent = 'Descargar';
        } catch (error) {
          if (error.name !== 'AbortError') sayWithLink(note, 'No se pudo abrir el menú.', item);
        }
        return;
      }
      setBusy(btn, true);
      say(note, 'Preparando el archivo…');
      try {
        await getBlob(item);
        if (shareable(item)) {
          btn.textContent = 'Guardar en Fotos';
          say(note, `Listo. Toca "Guardar en Fotos" y elige ${isVideo(item) ? 'Guardar video' : 'Guardar imagen'}.`, 'success');
        } else {
          sayWithLink(note, saveTip(item), item);
        }
      } catch {
        sayWithLink(note, 'No se pudo preparar el archivo.', item);
      } finally {
        setBusy(btn, false);
      }
      return;
    }
    setBusy(btn, true);
    try {
      saveBlob(await getBlob(item), item.file);
      say(note, isPhone()
        ? `Se descargó ${item.file} en la carpeta Descargas del celular.`
        : `Se descargó ${item.file}.`, 'success');
    } catch {
      sayWithLink(note, 'No se pudo descargar directo.', item);
    } finally {
      setBusy(btn, false);
    }
  }

  /* Lo de hoy se deja preparado al abrir el panel (si hay acceso directo): así en el
     celular basta un toque para compartir. Máximo 4 piezas, para no gastar datos. */
  async function prefetchToday() {
    if (!direct || !isPhone()) return;
    const now = today();
    const due = items.filter((i) => pending(i) && i.date === now).slice(0, 4);
    for (const item of due) {
      try { await getBlob(item); } catch { return; }
    }
  }

  async function setDone(item, done, box, note) {
    box.disabled = true;
    try {
      await fs.updateDoc(fs.doc(db, 'social', item.id), {
        done,
        doneAt: done ? fs.serverTimestamp() : null,
        updatedAt: fs.serverTimestamp(),
      });
      item.done = done;
      render();
    } catch (error) {
      box.checked = !done;
      say(note, `No se pudo guardar. ${friendlyError(error)}`, 'error');
    } finally {
      box.disabled = false;
    }
  }

  /* ------------------------------------------------------------- Tarjetas */

  function media(item) {
    const box = el('div', 'social-card__media');
    if ((item.contentType || '').startsWith('video/')) {
      const video = el('video');
      video.src = `${item.url}#t=0.5`;
      video.controls = true;
      video.preload = 'metadata';
      video.playsInline = true;
      video.muted = true;
      box.append(video);
    } else {
      const img = el('img');
      img.src = item.url;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      box.append(img);
    }
    return box;
  }

  function card(item, { compact = false } = {}) {
    const kind = KINDS[item.kind];
    const date = when(item);
    const li = el('li', `social-card social-card--${item.kind}${compact ? ' social-card--compact' : ''}`);
    li.dataset.state = item.done ? 'done' : date.state;

    const body = el('div', 'social-card__body');
    const top = el('p', 'social-card__top');
    top.append(el('span', 'social-card__kind', kind.label), el('span', 'social-card__date', item.done ? `Subida · ${date.text}` : date.text));
    body.append(top, el('code', 'social-card__file', item.file));
    if (item.repeat) body.append(el('p', 'social-card__note', 'Ya se usó antes: se vuelve a subir.'));
    if (item.how) body.append(el('p', 'social-card__how', item.how));

    if (item.caption && !compact) {
      const details = el('details', 'social-card__text');
      details.append(el('summary', '', 'Ver texto y etiquetas'));
      details.append(el('pre', '', item.caption));
      const tags = hashtags(item.caption);
      if (tags.length) {
        const chips = el('ul', 'social-card__tags');
        chips.setAttribute('role', 'list');
        chips.setAttribute('aria-label', 'Etiquetas');
        tags.forEach((tag) => chips.append(el('li', '', tag)));
        details.append(chips);
      }
      body.append(details);
    }

    const note = el('p', 'admin-status social-card__status');
    note.setAttribute('role', 'status');
    note.setAttribute('aria-live', 'polite');

    const actions = el('div', 'social-card__actions');
    const send = button('Subir a Facebook', 'btn btn--primary admin-btn--sm social-card__send');
    send.addEventListener('click', () => sendToFacebook(item, send, note));
    actions.append(send);
    if (item.caption) {
      const copy = button('Copiar texto');
      copy.addEventListener('click', async () => {
        say(note, await copyText(item.caption) ? 'Texto copiado. Pégalo en Facebook.' : 'No se pudo copiar: abre "Ver texto y etiquetas" y cópialo a mano.', 'success');
      });
      actions.append(copy);
    }
    const save = button('Descargar');
    save.addEventListener('click', () => download(item, save, note));
    actions.append(save);

    const check = el('label', 'social-card__done');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = Boolean(item.done);
    box.addEventListener('change', () => setDone(item, box.checked, box, note));
    check.append(box, document.createTextNode(' Ya la subí'));
    actions.append(check);

    body.append(actions, note);
    li.append(media(item), body);
    return li;
  }

  /* --------------------------------------------------------------- Pintar */

  function render() {
    const now = today();
    // Hoy toca: lo de hoy y lo atrasado que falta
    const due = items.filter((i) => pending(i) && i.date && i.date <= now).sort(byDate);
    todayBox.hidden = due.length === 0;
    todayList.replaceChildren(...due.map((item) => card(item, { compact: true })));
    if (tabCount) {
      tabCount.hidden = due.length === 0;
      tabCount.textContent = String(due.length);
    }

    zones.forEach((btn) => {
      const k = btn.dataset.zone;
      const n = items.filter((i) => i.kind === k && pending(i)).length;
      btn.setAttribute('aria-pressed', String(k === zone));
      btn.querySelector('[data-zone-count]').textContent = n ? String(n) : '';
    });
    zoneHelp.textContent = KINDS[zone].help;

    const shown = items.filter((i) => i.kind === zone && (showDone.checked || pending(i))).sort(byDate);
    list.replaceChildren(...shown.map((item) => card(item)));
    empty.hidden = shown.length > 0 || !items.length;
  }

  zones.forEach((btn) => btn.addEventListener('click', () => {
    zone = btn.dataset.zone;
    render();
  }));
  showDone.addEventListener('change', render);

  async function load() {
    say(status, 'Cargando las piezas…');
    try {
      const snap = await fs.getDocs(fs.collection(db, 'social'));
      items = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() })).filter((i) => KINDS[i.kind]);
      say(status, items.length ? '' : 'Todavía no hay piezas. El diseñador las agrega abajo, en "Agregar piezas nuevas".');
      render();
      probe().then(prefetchToday);
    } catch (error) {
      console.error('Multimedia:', error);
      say(status, `No se pudieron cargar las piezas. ${friendlyError(error)}`, 'error');
    }
  }

  /* ------------------------------------------- Agregar piezas (diseñador) */

  const folder = panel.querySelector('[data-social-folder]');
  const importStatus = panel.querySelector('[data-social-import-status]');
  const progress = panel.querySelector('[data-social-progress]');

  const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4' };

  function validEntry(entry) {
    return entry && typeof entry.file === 'string' && /^[\w.-]{1,120}$/.test(entry.file)
      && TYPES[entry.file.split('.').pop().toLowerCase()]
      && KINDS[entry.kind]
      && (!entry.date || /^\d{4}-\d{2}-\d{2}$/.test(entry.date));
  }

  function upload(path, file, type, onProgress) {
    return new Promise((resolve, reject) => {
      const task = st.uploadBytesResumable(st.ref(storage, path), file, {
        contentType: type,
        cacheControl: 'private, max-age=86400',
      });
      task.on('state_changed', (snap) => onProgress(snap.bytesTransferred), reject, async () => {
        resolve(await st.getDownloadURL(task.snapshot.ref));
      });
    });
  }

  folder.addEventListener('change', async () => {
    const files = [...folder.files];
    folder.value = '';
    if (!files.length) return;
    const manifestFile = files.find((f) => f.name === 'multimedia.json');
    if (!manifestFile) {
      say(importStatus, 'No encontré multimedia.json. Elige la carpeta "redes sociales/facebook" completa.', 'error');
      return;
    }
    let entries;
    try {
      entries = (JSON.parse(await manifestFile.text()).items || []).filter(validEntry);
    } catch {
      say(importStatus, 'multimedia.json no se pudo leer. Vuelve a generarlo con calendario.js.', 'error');
      return;
    }
    // Las piezas están en la subcarpeta imagenes/
    const byName = new Map();
    files.forEach((f) => {
      if (/(^|\/)imagenes\//.test(f.webkitRelativePath || '') || !byName.has(f.name)) byName.set(f.name, f);
    });

    folder.disabled = true;
    say(importStatus, 'Revisando qué piezas ya están en el panel…');
    // Lista recién leída: así nunca se vuelve a subir algo que ya está,
    // aunque la lista de arriba no haya terminado de cargar.
    let known;
    try {
      const snap = await fs.getDocs(fs.collection(db, 'social'));
      known = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
    } catch (error) {
      folder.disabled = false;
      say(importStatus, `No pude revisar las piezas que ya están. ${friendlyError(error)}`, 'error');
      return;
    }

    const plan = await Promise.all(entries.map(async (entry) => {
      const file = byName.get(entry.file);
      const existing = known.get(docId(entry.file));
      const path = `social/${entry.file}`;
      let stored = null;
      // Sin ficha pero con el archivo ya en Storage (una subida que se cortó): se reutiliza
      if (file && !existing) {
        try {
          const ref = st.ref(storage, path);
          const m = await st.getMetadata(ref);
          if (m.size === file.size) stored = { url: await st.getDownloadURL(ref), path, size: m.size, contentType: m.contentType };
        } catch { /* no está: se sube */ }
      }
      const send = Boolean(file && !stored && (!existing || existing.size !== file.size));
      return { entry, file, existing, stored, send };
    }));
    const missing = plan.filter((p) => !p.file && !p.existing).map((p) => p.entry.file);
    const metaOf = (entry) => ({
      file: entry.file,
      kind: entry.kind,
      date: entry.date || '',
      how: String(entry.how || '').slice(0, 200),
      repeat: Boolean(entry.repeat),
      caption: String(entry.caption || '').slice(0, 5000),
    });
    const work = plan.filter((p) => {
      if (!p.file && !p.existing) return false;
      if (!p.existing || p.send) return true;
      const meta = metaOf(p.entry);
      return Object.keys(meta).some((k) => p.existing[k] !== meta[k]);
    });
    const skipped = plan.filter((p) => p.existing && !p.send).length;
    const toSend = work.filter((p) => p.send);
    const total = toSend.reduce((sum, p) => sum + p.file.size, 0) || 1;
    let sentBytes = 0;
    let added = 0;
    let changed = 0;
    let failed = 0;

    /* Atrasadas que nunca se subieron a Facebook y ya no están en el plan nuevo:
       se quitan del panel (ficha y archivo) para que no estorben. Las marcadas
       "Ya la subí" y las de fechas que todavía no llegan se quedan. */
    const inPlan = new Set(entries.map((e) => docId(e.file)));
    const now = today();
    const stale = [...known.values()].filter((i) => !i.done && !inPlan.has(i.id) && i.date && i.date < now);
    let removed = 0;
    if (stale.length) {
      const names = stale.slice(0, 6).map((i) => `• ${i.file}`).join('\n');
      const ok = window.confirm(`Hay ${stale.length} ${stale.length === 1 ? 'pieza atrasada' : 'piezas atrasadas'} que no se subieron a Facebook y ya no están en el plan:\n\n${names}${stale.length > 6 ? '\n…' : ''}\n\n¿Las quito del panel? Las que ya marcaste como subidas no se tocan.`);
      if (ok) {
        for (const item of stale) {
          say(importStatus, `Quitando atrasadas: ${removed + 1} de ${stale.length}`);
          try {
            if (item.path) await st.deleteObject(st.ref(storage, item.path)).catch(() => {});
            await fs.deleteDoc(fs.doc(db, 'social', item.id));
            removed += 1;
          } catch (error) {
            console.error('Multimedia: no se pudo quitar', item.file, error);
          }
        }
      }
    }
    const removedNote = removed ? `Se quitaron ${removed} ${removed === 1 ? 'pieza atrasada' : 'piezas atrasadas'} que no se subieron.` : '';

    if (!work.length) {
      folder.disabled = false;
      const parts = [`Todo al día: las ${skipped} piezas ya estaban en el panel, no se subió nada otra vez.`];
      if (removedNote) parts.push(removedNote);
      if (missing.length) parts.push(`Faltan en la carpeta: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}.`);
      say(importStatus, parts.join(' '), 'success');
      if (removed) await load();
      return;
    }

    progress.hidden = false;
    progress.value = 0;
    for (const [index, p] of work.entries()) {
      const { entry } = p;
      const id = docId(entry.file);
      const meta = metaOf(entry);
      say(importStatus, p.send
        ? `Subiendo ${toSend.indexOf(p) + 1} de ${toSend.length}: ${entry.file}${skipped ? ` (${skipped} ya estaban y se saltan)` : ''}`
        : `Actualizando ${index + 1} de ${work.length}: ${entry.file}`);
      try {
        let fileFields = p.stored || {};
        if (p.send) {
          const type = TYPES[entry.file.split('.').pop().toLowerCase()];
          const path = `social/${entry.file}`;
          const before = sentBytes;
          const url = await upload(path, p.file, type, (b) => {
            progress.value = Math.round(((before + b) / total) * 100);
          });
          sentBytes += p.file.size;
          fileFields = { url, path, size: p.file.size, contentType: type };
        }
        const ref = fs.doc(db, 'social', id);
        if (!p.existing) {
          await fs.setDoc(ref, { ...meta, ...fileFields, done: false, createdAt: fs.serverTimestamp(), updatedAt: fs.serverTimestamp() });
          added += 1;
        } else {
          await fs.updateDoc(ref, { ...meta, ...fileFields, updatedAt: fs.serverTimestamp() });
          changed += 1;
        }
      } catch (error) {
        console.error('Multimedia:', entry.file, error);
        failed += 1;
      }
    }
    progress.hidden = true;
    folder.disabled = false;
    const parts = [`Listo: ${added} ${added === 1 ? 'nueva' : 'nuevas'}, ${changed} ${changed === 1 ? 'actualizada' : 'actualizadas'}.`];
    const same = plan.filter((p) => p.existing && !work.includes(p)).length;
    if (same) parts.push(`${same} ya estaban igual y no se volvieron a subir.`);
    if (removedNote) parts.push(removedNote);
    if (failed) parts.push(`${failed} no se pudieron subir (vuelve a elegir la carpeta: solo se suben las que faltan).`);
    if (missing.length) parts.push(`Faltan en la carpeta: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}.`);
    say(importStatus, parts.join(' '), failed ? 'error' : 'success');
    await load();
  });

  load();
}
