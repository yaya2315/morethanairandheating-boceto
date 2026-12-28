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
import { say, setBusy, el, button, friendlyError, skeleton, loaded, confirmAction } from './ui.js';
import { L, locale } from './lang.js';

const KINDS = {
  publicacion: {
    label: L('Publicación', 'Post'),
    plural: L('Publicaciones', 'Posts'),
    help: L('Van en el muro de la página. Llevan el texto largo: al tocar "Subir a Facebook" el texto se copia solo y solo hay que pegarlo.', 'They go on the page feed. They carry the long text: when you tap "Post to Facebook", the text is copied automatically and you only need to paste it.'),
    fb: 'https://business.facebook.com/latest/composer',
    fbName: L('crear publicación', 'create post'),
  },
  reel: {
    label: 'Reel',
    plural: 'Reels',
    help: L('Videos verticales. Se suben como Reel (no como publicación normal) y llevan el texto largo, que se copia solo.', 'Vertical videos. They are posted as a Reel (not as a regular post) and carry the long text, which is copied automatically.'),
    fb: 'https://business.facebook.com/latest/reels_composer',
    fbName: L('crear reel', 'create reel'),
  },
  historia: {
    label: L('Historia', 'Story'),
    plural: L('Historias', 'Stories'),
    help: L('Duran 24 horas. Sin texto largo: solo se sube la imagen y se agrega el botón que dice cada una.', 'They last 24 hours. No long text: just upload the image and add the button each one indicates.'),
    fb: 'https://business.facebook.com/latest/story_composer',
    fbName: L('crear historia', 'create story'),
  },
};

/* "Cómo subirla" viene en español en multimedia.json: estas son sus versiones en inglés */
const HOW_EN = {
  'Pegar el texto largo': 'Paste the long text',
  'Subir como Reel y pegar el texto largo': 'Post as a Reel and paste the long text',
  'Botón: WhatsApp': 'Button: WhatsApp',
  'Botón: Más información → https://mtaheat.com': 'Button: Learn more → https://mtaheat.com',
  'Sin botón': 'No button',
};
const howText = (how) => L(how, HOW_EN[how] || how);

const DAY = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' });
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
  if (!item.date) return { text: L('Sin fecha', 'No date'), state: 'none' };
  const now = today();
  if (item.date === now) return { text: L('Hoy', 'Today'), state: 'today' };
  if (item.date === addDays(now, 1)) return { text: L('Mañana', 'Tomorrow'), state: 'soon' };
  const label = DAY.format(new Date(`${item.date}T12:00:00`)).replace(/\./g, '');
  if (item.date < now) return { text: L(`Atrasada · ${label}`, `Overdue · ${label}`), state: 'late' };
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
  ? L('en Facebook toca donde se escribe, vuelve a tocar y elige Pegar.', 'in Facebook, tap where you type, tap again and choose Paste.')
  : L('en Facebook mantén presionado donde se escribe y toca Pegar.', 'in Facebook, press and hold where you type and tap Paste.');
// La misma indicación, sin "en Facebook" (para frases que ya lo dicen)
const PASTE_SHORT = isIOS
  ? L('toca donde se escribe, vuelve a tocar y elige Pegar', 'tap where you type, tap again and choose Paste')
  : L('mantén presionado donde se escribe y toca Pegar', 'press and hold where you type and tap Paste');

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
    const link = el('a', 'social-card__open', L('Abrir la pieza', 'Open the piece'));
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
        ? L('En la pestaña nueva toca el botón de compartir (el cuadro con la flecha) y elige Guardar video.', 'In the new tab, tap the share button (the square with the arrow) and choose Save Video.')
        : L('En la pestaña nueva mantén presionada la imagen y elige Guardar en Fotos.', 'In the new tab, press and hold the image and choose Save to Photos.');
    }
    if (isPhone()) {
      return isVideo(item)
        ? L('En la pestaña nueva toca los tres puntos del video y elige Descargar.', 'In the new tab, tap the three dots on the video and choose Download.')
        : L('En la pestaña nueva mantén presionada la imagen y elige Descargar imagen.', 'In the new tab, press and hold the image and choose Download image.');
    }
    return isVideo(item)
      ? L('En la pestaña nueva haz clic derecho en el video y elige Guardar video como.', 'In the new tab, right-click the video and choose Save video as.')
      : L('En la pestaña nueva haz clic derecho en la imagen y elige Guardar imagen como.', 'In the new tab, right-click the image and choose Save image as.');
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
      const parts = [L(`Se abrió ${item.file} en otra pestaña. ${saveTip(item)}`, `${item.file} opened in another tab. ${saveTip(item)}`)];
      parts.push(L(`Después súbela en Facebook como ${KINDS[item.kind].label.toLowerCase()}`, `Then post it on Facebook as a ${KINDS[item.kind].label.toLowerCase()}`));
      const how = isPhone() ? PASTE_SHORT : PASTE_KEY;
      if (item.caption) parts.push(copied ? L(`y pega el texto, que ya está copiado (${how}).`, `and paste the text, which is already copied (${how}).`) : L('y pega el texto (botón "Copiar texto").', 'and paste the text ("Copy text" button).'));
      else parts.push(item.how ? L(`y agrega: ${item.how}.`, `and add: ${howText(item.how)}.`) : '.');
      if (extra) parts.push(extra);
      say(note, parts.join(' '), 'success');
    });
  }

  /* -------------------------------------------------------- Subir a Facebook */

  const textStep = (item, copied) => {
    if (!item.caption) return item.how ? L(`Agrega: ${item.how}.`, `Add: ${howText(item.how)}.`) : '';
    return copied ? L(`El texto ya está copiado: ${PASTE_TIP}`, `The text is already copied: ${PASTE_TIP}`) : L('Copia el texto con el botón "Copiar texto" y pégalo en Facebook.', 'Copy the text with the "Copy text" button and paste it in Facebook.');
  };

  /** Abre el menú de compartir del celular (iPhone o Android) con la pieza. */
  async function shareFile(item, file, note, btn) {
    // El texto se copia en el mismo toque, antes de compartir (sin esperar: el
    // celular solo deja compartir justo al tocar). Facebook no deja que otra app
    // le escriba el texto: queda copiado para pegarlo.
    const copying = item.caption ? copyText(item.caption) : Promise.resolve(false);
    try {
      await navigator.share({ files: [file] });
      say(note, L(`Listo. ${textStep(item, await copying)}`, `Done. ${textStep(item, await copying)}`), 'success');
      btn.textContent = L('Subir a Facebook', 'Post to Facebook');
    } catch (error) {
      if (error.name === 'AbortError') return; // la persona cerró el menú
      console.error('Multimedia:', error);
      sayWithLink(note, L('No se pudo abrir el menú de compartir. Abre la pieza, guárdala y súbela en Facebook:', 'The share menu could not be opened. Open the piece, save it and post it on Facebook:'), item);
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
      say(note, L('Preparando el archivo…', 'Preparing the file…'));
      try {
        await getBlob(item);
        if (!shareable(item)) {
          sayWithLink(note, L('Este celular no deja compartir este archivo directo. Ábrelo, guárdalo y súbelo en Facebook:', 'This phone cannot share this file directly. Open it, save it and post it on Facebook:'), item);
          return;
        }
        btn.textContent = L('Compartir en Facebook', 'Share to Facebook');
        say(note, item.caption
          ? L('Listo. Toca "Compartir en Facebook" y elige Facebook. El texto se copia en ese mismo toque.', 'Ready. Tap "Share to Facebook" and choose Facebook. The text is copied with that same tap.')
          : L('Listo. Toca "Compartir en Facebook" y elige Facebook.', 'Ready. Tap "Share to Facebook" and choose Facebook.'), 'success');
      } catch (error) {
        console.error('Multimedia:', error);
        sayWithLink(note, L('No se pudo preparar el archivo. Ábrelo, guárdalo y súbelo en Facebook:', 'The file could not be prepared. Open it, save it and post it on Facebook:'), item);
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
      ? (copied ? L(`y pega el texto con ${PASTE_KEY}.`, `and paste the text with ${PASTE_KEY}.`) : L('y copia el texto con el botón "Copiar texto".', 'and copy the text with the "Copy text" button.'))
      : (item.how ? L(`y agrega: ${item.how}.`, `and add: ${howText(item.how)}.`) : '.');
    if (direct === false) {
      sayWithLink(note, L(`Se abrió Facebook en "${kind.fbName}". Abre la pieza, guárdala y súbela ahí ${paste}`, `Facebook opened on "${kind.fbName}". Open the piece, save it and upload it there ${paste}`), item);
      return;
    }
    setBusy(btn, true);
    try {
      saveBlob(await getBlob(item), item.file);
      say(note, L(`Se abrió Facebook en "${kind.fbName}" y se descargó ${item.file}. Sube ese archivo en Facebook ${paste}`, `Facebook opened on "${kind.fbName}" and ${item.file} was downloaded. Upload that file on Facebook ${paste}`), 'success');
    } catch (error) {
      console.error('Multimedia:', error);
      sayWithLink(note, L(`Se abrió Facebook en "${kind.fbName}". Abre la pieza, guárdala y súbela ahí ${paste}`, `Facebook opened on "${kind.fbName}". Open the piece, save it and upload it there ${paste}`), item);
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
          say(note, L('Listo. Si elegiste Guardar, ya está en Fotos.', 'Done. If you chose Save, it is now in Photos.'), 'success');
          btn.textContent = L('Descargar', 'Download');
        } catch (error) {
          if (error.name !== 'AbortError') sayWithLink(note, L('No se pudo abrir el menú.', 'The menu could not be opened.'), item);
        }
        return;
      }
      setBusy(btn, true);
      say(note, L('Preparando el archivo…', 'Preparing the file…'));
      try {
        await getBlob(item);
        if (shareable(item)) {
          btn.textContent = L('Guardar en Fotos', 'Save to Photos');
          say(note, L(`Listo. Toca "Guardar en Fotos" y elige ${isVideo(item) ? 'Guardar video' : 'Guardar imagen'}.`, `Ready. Tap "Save to Photos" and choose ${isVideo(item) ? 'Save Video' : 'Save Image'}.`), 'success');
        } else {
          sayWithLink(note, saveTip(item), item);
        }
      } catch {
        sayWithLink(note, L('No se pudo preparar el archivo.', 'The file could not be prepared.'), item);
      } finally {
        setBusy(btn, false);
      }
      return;
    }
    setBusy(btn, true);
    try {
      saveBlob(await getBlob(item), item.file);
      say(note, isPhone()
        ? L(`Se descargó ${item.file} en la carpeta Descargas del celular.`, `${item.file} was downloaded to the phone’s Downloads folder.`)
        : L(`Se descargó ${item.file}.`, `${item.file} was downloaded.`), 'success');
    } catch {
      sayWithLink(note, L('No se pudo descargar directo.', 'It could not be downloaded directly.'), item);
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
      say(note, L(`No se pudo guardar. ${friendlyError(error)}`, `It could not be saved. ${friendlyError(error)}`), 'error');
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
    top.append(el('span', 'social-card__kind', kind.label), el('span', 'social-card__date', item.done ? L(`Subida · ${date.text}`, `Posted · ${date.text}`) : date.text));
    body.append(top, el('code', 'social-card__file', item.file));
    if (item.repeat) body.append(el('p', 'social-card__note', L('Ya se usó antes: se vuelve a subir.', 'Used before: it is posted again.')));
    if (item.how) body.append(el('p', 'social-card__how', howText(item.how)));

    if (item.caption && !compact) {
      const details = el('details', 'social-card__text');
      details.append(el('summary', '', L('Ver texto y etiquetas', 'See text and hashtags')));
      details.append(el('pre', '', item.caption));
      const tags = hashtags(item.caption);
      if (tags.length) {
        const chips = el('ul', 'social-card__tags');
        chips.setAttribute('role', 'list');
        chips.setAttribute('aria-label', L('Etiquetas', 'Hashtags'));
        tags.forEach((tag) => chips.append(el('li', '', tag)));
        details.append(chips);
      }
      body.append(details);
    }

    const note = el('p', 'admin-status social-card__status');
    note.setAttribute('role', 'status');
    note.setAttribute('aria-live', 'polite');

    const actions = el('div', 'social-card__actions');
    const send = button(L('Subir a Facebook', 'Post to Facebook'), 'btn btn--primary admin-btn--sm social-card__send');
    send.addEventListener('click', () => sendToFacebook(item, send, note));
    actions.append(send);
    if (item.caption) {
      const copy = button(L('Copiar texto', 'Copy text'));
      copy.addEventListener('click', async () => {
        say(note, await copyText(item.caption) ? L('Texto copiado. Pégalo en Facebook.', 'Text copied. Paste it in Facebook.') : L('No se pudo copiar: abre "Ver texto y etiquetas" y cópialo a mano.', 'It could not be copied: open "See text and hashtags" and copy it by hand.'), 'success');
      });
      actions.append(copy);
    }
    const save = button(L('Descargar', 'Download'));
    save.addEventListener('click', () => download(item, save, note));
    actions.append(save);

    const check = el('label', 'social-card__done');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = Boolean(item.done);
    box.addEventListener('change', () => setDone(item, box.checked, box, note));
    check.append(box, document.createTextNode(L(' Ya la subí', ' Posted')));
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
    say(status, '');
    skeleton(list, { count: 4 });
    try {
      const snap = await fs.getDocs(fs.collection(db, 'social'));
      items = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() })).filter((i) => KINDS[i.kind]);
      say(status, items.length ? '' : L('Todavía no hay piezas. El diseñador las agrega abajo, en "Agregar piezas nuevas".', 'There are no pieces yet. The designer adds them below, in "Add new pieces".'));
      render();
      loaded(list);
      probe().then(prefetchToday);
    } catch (error) {
      loaded(list);
      console.error('Multimedia:', error);
      say(status, L(`No se pudieron cargar las piezas. ${friendlyError(error)}`, `The pieces could not be loaded. ${friendlyError(error)}`), 'error');
    }
  }

  /* ------------------------------------------- Agregar piezas (diseñador) */

  const folder = panel.querySelector('[data-social-folder]');
  const filesInput = panel.querySelector('[data-social-files]');
  const setPickers = (disabled) => { folder.disabled = disabled; if (filesInput) filesInput.disabled = disabled; };
  const importStatus = panel.querySelector('[data-social-import-status]');
  const progress = panel.querySelector('[data-social-progress]');
  const queueBox = panel.querySelector('[data-social-queue]');
  const queueHead = panel.querySelector('[data-social-queue-head]');
  const queueList = panel.querySelector('[data-social-queue-list]');
  const importBox = panel.querySelector('[data-social-import]');
  let queueUrls = [];

  /* Botón flotante: abre el selector de carpeta; mientras sube muestra el
     avance en un anillo y, al tocarlo, lleva a la cola. */
  const fab = document.querySelector('[data-social-fab]');
  const fabBar = fab?.querySelector('[data-social-fab-bar]');
  const fabPct = fab?.querySelector('[data-social-fab-pct]');
  const fabLabel = L('Subir piezas nuevas', 'Upload new pieces');
  let fabTimer = 0;
  const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  function setFab(state, pct = null) {
    if (!fab) return;
    clearTimeout(fabTimer);
    if (state !== 'idle' && fabMenu && !fabMenu.hidden) setMenu(false);
    fab.dataset.state = state;
    fab.toggleAttribute('data-indeterminate', state === 'busy' && pct === null);
    if (state === 'busy') {
      const value = pct === null ? null : Math.max(0, Math.min(100, Math.round(pct)));
      fabBar.style.strokeDashoffset = value === null ? '' : String(100 - value);
      fabPct.textContent = value === null ? '' : `${value}%`;
      const label = value === null
        ? L('Revisando la carpeta… Toca para ver la cola', 'Checking the folder… Tap to see the queue')
        : L(`Subiendo piezas: ${value} %. Toca para ver la cola`, `Uploading pieces: ${value}%. Tap to see the queue`);
      fab.setAttribute('aria-label', label);
      fab.title = label;
      return;
    }
    fabBar.style.strokeDashoffset = '';
    fabPct.textContent = '';
    const label = state === 'done' ? L('Listo', 'Done') : state === 'error' ? L('Hubo un problema: toca para ver', 'There was a problem: tap to see') : fabLabel;
    fab.setAttribute('aria-label', label);
    fab.title = label;
    if (state === 'done' || state === 'error') fabTimer = setTimeout(() => setFab('idle'), state === 'done' ? 3200 : 6000);
  }
  function showImport(target = importBox) {
    importBox.open = true;
    target.scrollIntoView({ block: target === importBox ? 'start' : 'center', behavior: smooth() });
  }
  /* En el celular el botón abre un menú corto (Carpeta completa / Archivos
     sueltos): según el teléfono y la app, a veces solo se puede una de las
     dos. En la computadora abre directo el selector de carpeta. */
  const fabMenu = document.querySelector('[data-social-fab-menu]');
  function setMenu(open) {
    if (!fabMenu) return;
    fabMenu.hidden = !open;
    fab.setAttribute('aria-expanded', String(open));
    if (open) {
      fab.setAttribute('aria-controls', 'social-fab-menu');
      fab.setAttribute('aria-label', L('Cerrar', 'Close'));
      fab.title = L('Cerrar', 'Close');
      fabMenu.querySelector('button')?.focus({ preventScroll: true });
    } else {
      fab.setAttribute('aria-label', fabLabel);
      fab.title = fabLabel;
    }
  }
  function pick(kind) {
    setMenu(false);
    importBox.open = true;
    (kind === 'files' && filesInput ? filesInput : folder).click();
  }
  fabMenu?.addEventListener('click', (event) => {
    const item = event.target.closest('[data-pick]');
    if (item) pick(item.dataset.pick);
  });
  document.addEventListener('pointerdown', (event) => {
    if (fabMenu && !fabMenu.hidden && !fabMenu.contains(event.target) && !fab.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && fabMenu && !fabMenu.hidden) { setMenu(false); fab.focus(); }
  });
  // Al salir de Multimedia el menú se cierra
  document.querySelectorAll('.admin-tab').forEach((tab) => tab.addEventListener('click', () => setMenu(false)));
  fab?.addEventListener('click', () => {
    const state = fab.dataset.state;
    if (state === 'busy') { showImport(queueBox.hidden ? importStatus : queueBox); return; }
    if (state === 'error') { setFab('idle'); showImport(importStatus); return; }
    if (fabMenu && !fabMenu.hidden) { setMenu(false); return; }
    if (matchMedia('(pointer: coarse)').matches && fabMenu && filesInput) { setMenu(true); return; }
    pick('folder');
  });

  /* Cola visible: una fila por pieza que se va a subir o actualizar, con su
     miniatura y su estado (en cola → subiendo con % → lista). */
  const QSTATE = {
    queued: L('En cola', 'Queued'),
    update: L('Actualizar texto', 'Update text'),
    done: L('Lista', 'Done'),
    error: L('No se pudo', 'Failed'),
  };
  function buildQueue(work) {
    queueUrls.forEach((u) => URL.revokeObjectURL(u));
    queueUrls = [];
    queueList.replaceChildren();
    const rows = work.map((p, i) => {
      const li = document.createElement('li');
      li.className = 'social-queue__item';
      li.dataset.state = p.send ? 'queued' : 'update';
      li.style.setProperty('--i', String(Math.min(i, 14)));
      const thumb = document.createElement('span');
      thumb.className = 'social-queue__thumb';
      const isVideo = /\.mp4$/i.test(p.entry.file);
      if (p.file && !isVideo) {
        const img = document.createElement('img');
        const url = URL.createObjectURL(p.file);
        queueUrls.push(url);
        img.src = url;
        img.alt = '';
        img.decoding = 'async';
        thumb.append(img);
      } else {
        thumb.textContent = isVideo ? '▶' : '✎';
      }
      const body = document.createElement('span');
      body.className = 'social-queue__body';
      const name = document.createElement('span');
      name.className = 'social-queue__name';
      name.textContent = p.entry.file;
      const meta = document.createElement('span');
      meta.className = 'social-queue__meta';
      const kind = KINDS[p.entry.kind]?.label || '';
      const stateText = document.createElement('span');
      stateText.textContent = QSTATE[li.dataset.state];
      meta.append(kind ? `${kind} · ` : '', stateText);
      body.append(name, meta);
      const mark = document.createElement('span');
      mark.className = 'social-queue__mark';
      mark.setAttribute('aria-hidden', 'true');
      li.append(thumb, body, mark);
      queueList.append(li);
      return { li, stateText };
    });
    queueBox.hidden = false;
    return rows;
  }
  function setRow(row, state, pct) {
    row.li.dataset.state = state;
    if (state === 'active') {
      row.li.style.setProperty('--p', `${pct}%`);
      row.stateText.textContent = L(`Subiendo ${pct} %`, `Uploading ${pct}%`);
    } else {
      row.stateText.textContent = QSTATE[state] || '';
    }
  }
  function queueCount(rows, current) {
    const done = rows.filter((r) => r.li.dataset.state === 'done').length;
    const waiting = rows.filter((r) => ['queued', 'update'].includes(r.li.dataset.state)).length;
    queueHead.textContent = L(
      `${done} de ${rows.length} listas${waiting ? ` · ${waiting} en cola` : ''}`,
      `${done} of ${rows.length} done${waiting ? ` · ${waiting} queued` : ''}`,
    );
    if (current) current.li.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4' };

  function validEntry(entry) {
    return entry && typeof entry.file === 'string' && /^[\w.-]{1,120}$/.test(entry.file)
      && TYPES[entry.file.split('.').pop().toLowerCase()]
      && KINDS[entry.kind]
      && (!entry.date || /^\d{4}-\d{2}-\d{2}$/.test(entry.date));
  }

  // Sin reintentos eternos: si algo no se puede leer o subir, se avisa pronto
  try { storage.maxUploadRetryTime = 60000; storage.maxOperationRetryTime = 20000; } catch { /* sin cambio */ }

  const STALL_MS = 75000;
  function upload(path, file, type, onProgress) {
    return new Promise((resolve, reject) => {
      const task = st.uploadBytesResumable(st.ref(storage, path), file, {
        contentType: type,
        cacheControl: 'private, max-age=86400',
      });
      // Vigilante: si en 75 s no avanza nada (el celular no logra leer el
      // archivo de OneDrive, o se cayó la señal), se cancela y se sigue.
      let stalled = false;
      let timer = 0;
      const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => { stalled = true; try { task.cancel(); } catch { /* ya terminó */ } }, STALL_MS);
      };
      arm();
      task.on('state_changed', (snap) => { arm(); onProgress(snap.bytesTransferred); }, (error) => {
        clearTimeout(timer);
        reject(stalled ? Object.assign(new Error('stalled'), { code: 'mta/stalled' }) : error);
      }, async () => {
        clearTimeout(timer);
        try { resolve(await st.getDownloadURL(task.snapshot.ref)); } catch (error) { reject(error); }
      });
    });
  }

  const withTimeout = (promise, ms, code) => Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error(code), { code })), ms)),
  ]);

  /* Hace tareas de pocas en pocas (para no lanzar 100 consultas a la vez
     desde el celular) y avisa cuántas van. */
  async function inBatches(list, size, fn, onStep) {
    const out = new Array(list.length);
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i], i);
        done += 1;
        onStep?.(done);
      }
    };
    await Promise.all(Array.from({ length: Math.min(size, list.length) }, worker));
    return out;
  }

  function reasonOf(error) {
    if (error?.code === 'mta/stalled') return L('el celular no logró leer el archivo (¿OneDrive lo está descargando?) o se fue la señal', 'the phone could not read the file (is OneDrive still downloading it?) or the signal dropped');
    if (error?.code === 'mta/read-timeout') return L('el archivo tardó demasiado en leerse', 'the file took too long to read');
    if (error?.name === 'NotReadableError' || error?.name === 'NotFoundError') return L('el celular no dejó leer el archivo', 'the phone did not allow reading the file');
    return friendlyError(error);
  }

  folder.addEventListener('change', () => {
    const files = [...folder.files];
    folder.value = '';
    importFiles(files);
  });
  filesInput?.addEventListener('change', () => {
    const files = [...filesInput.files];
    filesInput.value = '';
    importFiles(files);
  });

  /* La lista de piezas. En el celular puede llegar con otro nombre
     ("multimedia (1).json", sin extensión o con otro tipo), así que también
     se prueba cualquier archivo que no sea pieza y se lea como la lista. */
  async function findManifest(files) {
    const exact = files.find((f) => f.name === 'multimedia.json');
    if (exact) return exact;
    const candidates = files
      .filter((f) => f.size < 5e6 && !TYPES[f.name.split('.').pop().toLowerCase()])
      .sort((a, b) => Number(/multimedia|\.json$/i.test(b.name)) - Number(/multimedia|\.json$/i.test(a.name)));
    for (const f of candidates) {
      try {
        const data = JSON.parse(await f.text());
        if (data && Array.isArray(data.items)) return f;
      } catch { /* no es la lista */ }
    }
    return null;
  }

  let importing = false;
  async function importFiles(files) {
    if (!files.length || importing) return;
    importing = true;
    setPickers(true);
    try {
      await runImport(files);
    } catch (error) {
      console.error('Multimedia: la subida se detuvo', error);
      progress.hidden = true;
      say(importStatus, L(`La subida se detuvo: ${reasonOf(error)}. Vuelve a elegir: solo se sube lo que falta.`, `The upload stopped: ${reasonOf(error)}. Choose again: only what is missing is uploaded.`), 'error');
      setFab('error');
    } finally {
      importing = false;
      setPickers(false);
    }
  }

  async function runImport(files) {
    queueBox.hidden = true;
    showImport();
    setFab('busy');
    say(importStatus, L(`Leyendo la lista de piezas (${files.length} ${files.length === 1 ? 'archivo elegido' : 'archivos elegidos'})…`, `Reading the list of pieces (${files.length} ${files.length === 1 ? 'file' : 'files'} chosen)…`));
    const manifestFile = await withTimeout(findManifest(files), 45000, 'mta/read-timeout');
    if (!manifestFile) {
      // Qué llegó en realidad, para saber qué falta
      const media = files.filter((f) => TYPES[f.name.split('.').pop().toLowerCase()]).length;
      const others = files.filter((f) => !TYPES[f.name.split('.').pop().toLowerCase()]).map((f) => f.name).slice(0, 4);
      const got = L(
        `Llegaron ${files.length} ${files.length === 1 ? 'archivo' : 'archivos'}: ${media} ${media === 1 ? 'pieza' : 'piezas'}${others.length ? ` y ${others.join(', ')}` : ' y ningún otro archivo'}.`,
        `${files.length} ${files.length === 1 ? 'file' : 'files'} arrived: ${media} ${media === 1 ? 'piece' : 'pieces'}${others.length ? ` and ${others.join(', ')}` : ' and no other file'}.`,
      );
      say(importStatus, `${L('No encontré multimedia.json.', 'multimedia.json was not found.')} ${got} ${L('En la computadora elige la carpeta "redes sociales/facebook" completa; en el celular, dentro de facebook/imagenes, marca también multimedia.json (si no aparece, todavía no termina de sincronizarse en OneDrive).', 'On a computer, choose the complete "redes sociales/facebook" folder; on a phone, inside facebook/imagenes, also select multimedia.json (if it is not listed, OneDrive has not finished syncing it yet).')}`, 'error');
      setFab('error');
      return;
    }
    let entries;
    try {
      entries = (JSON.parse(await withTimeout(manifestFile.text(), 45000, 'mta/read-timeout')).items || []).filter(validEntry);
    } catch {
      say(importStatus, L('multimedia.json no se pudo leer. Vuelve a generarlo con calendario.js.', 'multimedia.json could not be read. Generate it again with calendario.js.'), 'error');
      setFab('error');
      return;
    }
    // Las piezas están en la subcarpeta imagenes/
    const byName = new Map();
    files.forEach((f) => {
      if (/(^|\/)imagenes\//.test(f.webkitRelativePath || '') || !byName.has(f.name)) byName.set(f.name, f);
    });

    say(importStatus, L('Revisando qué piezas ya están en el panel…', 'Checking which pieces are already in the panel…'));
    // Lista recién leída: así nunca se vuelve a subir algo que ya está,
    // aunque la lista de arriba no haya terminado de cargar.
    let known;
    try {
      const snap = await fs.getDocs(fs.collection(db, 'social'));
      known = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
    } catch (error) {
      setFab('error');
      say(importStatus, L(`No pude revisar las piezas que ya están. ${friendlyError(error)}`, `The existing pieces could not be checked. ${friendlyError(error)}`), 'error');
      return;
    }

    const plan = await inBatches(entries, 6, async (entry) => {
      const file = byName.get(entry.file);
      const existing = known.get(docId(entry.file));
      const path = `social/${entry.file}`;
      let stored = null;
      // Sin ficha pero con el archivo ya en Storage (una subida que se cortó): se reutiliza
      if (file && !existing) {
        try {
          const ref = st.ref(storage, path);
          const m = await withTimeout(st.getMetadata(ref), 25000, 'mta/meta-timeout');
          if (m.size === file.size) stored = { url: await withTimeout(st.getDownloadURL(ref), 25000, 'mta/meta-timeout'), path, size: m.size, contentType: m.contentType };
        } catch { /* no está: se sube */ }
      }
      const send = Boolean(file && !stored && (!existing || existing.size !== file.size));
      return { entry, file, existing, stored, send };
    }, (n) => {
      if (n % 3 === 0 || n === entries.length) say(importStatus, L(`Revisando piezas: ${n} de ${entries.length}…`, `Checking pieces: ${n} of ${entries.length}…`));
    });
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
    let firstReason = '';

    /* Atrasadas que nunca se subieron a Facebook y ya no están en el plan nuevo:
       se quitan del panel (ficha y archivo) para que no estorben. Las marcadas
       "Ya la subí" y las de fechas que todavía no llegan se quedan. */
    const inPlan = new Set(entries.map((e) => docId(e.file)));
    const now = today();
    const stale = [...known.values()].filter((i) => !i.done && !inPlan.has(i.id) && i.date && i.date < now);
    let removed = 0;
    if (stale.length) {
      const names = stale.slice(0, 6).map((i) => i.file).join(', ') + (stale.length > 6 ? '…' : '');
      // Ventana propia del panel (el aviso del sistema puede quedar oculto en la app instalada)
      const ok = await confirmAction({
        title: L(`¿Quito ${stale.length} ${stale.length === 1 ? 'pieza atrasada' : 'piezas atrasadas'}?`, `Remove ${stale.length} overdue ${stale.length === 1 ? 'piece' : 'pieces'}?`),
        text: L(`No se subieron a Facebook y ya no están en el plan: ${names}. Las que ya marcaste como subidas no se tocan.`, `They were never posted on Facebook and are no longer in the plan: ${names}. Pieces you marked as posted are not touched.`),
        ok: L('Quitar', 'Remove'),
      });
      if (ok) {
        for (const item of stale) {
          say(importStatus, L(`Quitando atrasadas: ${removed + 1} de ${stale.length}`, `Removing overdue pieces: ${removed + 1} of ${stale.length}`));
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
    const removedNote = removed ? L(`Se quitaron ${removed} ${removed === 1 ? 'pieza atrasada' : 'piezas atrasadas'} que no se subieron.`, `${removed} overdue ${removed === 1 ? 'piece that was' : 'pieces that were'} never posted ${removed === 1 ? 'was' : 'were'} removed.`) : '';

    if (!work.length) {
      const parts = [L(`Todo al día: las ${skipped} piezas ya estaban en el panel, no se subió nada otra vez.`, `All up to date: the ${skipped} pieces were already in the panel, nothing was uploaded again.`)];
      if (removedNote) parts.push(removedNote);
      if (missing.length) parts.push(L(`No vinieron en lo que elegiste: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}.`, `Not in what you chose: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}.`));
      say(importStatus, parts.join(' '), 'success');
      setFab('done');
      if (removed) await load();
      return;
    }

    progress.hidden = false;
    progress.value = 0;
    setFab('busy', 0);
    const rows = buildQueue(work);
    queueCount(rows);
    for (const [index, p] of work.entries()) {
      const row = rows[index];
      setRow(row, p.send ? 'active' : 'update', 0);
      queueCount(rows, row);
      const { entry } = p;
      const id = docId(entry.file);
      const meta = metaOf(entry);
      say(importStatus, p.send
        ? L(`Subiendo ${toSend.indexOf(p) + 1} de ${toSend.length}: ${entry.file}${skipped ? ` (${skipped} ya estaban y se saltan)` : ''}`, `Uploading ${toSend.indexOf(p) + 1} of ${toSend.length}: ${entry.file}${skipped ? ` (${skipped} already there are skipped)` : ''}`)
        : L(`Actualizando ${index + 1} de ${work.length}: ${entry.file}`, `Updating ${index + 1} of ${work.length}: ${entry.file}`));
      try {
        let fileFields = p.stored || {};
        if (p.send) {
          const type = TYPES[entry.file.split('.').pop().toLowerCase()];
          const path = `social/${entry.file}`;
          const before = sentBytes;
          const url = await upload(path, p.file, type, (b) => {
            progress.value = Math.round(((before + b) / total) * 100);
            setFab('busy', progress.value);
            setRow(row, 'active', Math.min(100, Math.round((b / p.file.size) * 100)));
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
        setRow(row, 'done');
        if (!toSend.length) setFab('busy', ((index + 1) / work.length) * 100);
      } catch (error) {
        console.error('Multimedia:', entry.file, error);
        failed += 1;
        if (!firstReason) firstReason = `${entry.file}: ${reasonOf(error)}`;
        setRow(row, 'error');
      }
      queueCount(rows);
    }
    progress.hidden = true;
    const parts = [L(`Listo: ${added} ${added === 1 ? 'nueva' : 'nuevas'}, ${changed} ${changed === 1 ? 'actualizada' : 'actualizadas'}.`, `Done: ${added} new, ${changed} updated.`)];
    const same = plan.filter((p) => p.existing && !work.includes(p)).length;
    if (same) parts.push(L(`${same} ya estaban igual y no se volvieron a subir.`, `${same} were unchanged and not uploaded again.`));
    if (removedNote) parts.push(removedNote);
    if (failed) parts.push(L(`${failed} no se pudieron subir (vuelve a elegirlas: solo se suben las que faltan). Motivo de la primera: ${firstReason}.`, `${failed} could not be uploaded (choose them again: only the missing ones are uploaded). Reason for the first: ${firstReason}.`));
    if (missing.length) parts.push(L(`No vinieron en lo que elegiste: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}.`, `Not in what you chose: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}.`));
    say(importStatus, parts.join(' '), failed ? 'error' : 'success');
    setFab(failed ? 'error' : 'done');
    await load();
  }

  load();
}
