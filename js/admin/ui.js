/* Utilidades del panel: mensajes, confirmaciones, fechas, imágenes y YouTube */
import { L, locale } from './lang.js';

/** Mensaje en una zona de estado. type: '' | success | error | info */
export function say(el, message, type = 'info') {
  if (!el) return;
  el.textContent = message || '';
  el.dataset.type = message ? type : '';
}

export function setBusy(button, busy) {
  if (!button) return;
  button.setAttribute('aria-busy', String(busy));
  button.disabled = busy;
}

/** Crea un elemento con clase y texto (nunca innerHTML con datos de usuarios). */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

export function button(label, className = 'btn btn--secondary admin-btn--sm', attrs = {}) {
  const b = el('button', className, label);
  b.type = 'button';
  Object.entries(attrs).forEach(([key, value]) => b.setAttribute(key, value));
  return b;
}

const dateFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export function formatDate(timestamp) {
  if (!timestamp?.toDate) return '';
  return dateFmt.format(timestamp.toDate());
}

/**
 * Pide confirmación con un diálogo propio (foco atrapado y Esc por ser <dialog>).
 * Devuelve true si la persona confirma.
 */
export function confirmAction({ title, text, ok }) {
  const dialog = document.querySelector('[data-confirm]');
  if (!dialog?.showModal) return Promise.resolve(window.confirm(`${title}\n\n${text}`));
  dialog.querySelector('#confirm-title').textContent = title;
  dialog.querySelector('#confirm-text').textContent = text;
  dialog.querySelector('[data-confirm-ok]').textContent = ok;
  const opener = document.activeElement;
  dialog.returnValue = 'cancel';
  dialog.showModal();
  dialog.querySelector('[data-confirm-cancel]').focus();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      if (opener && opener.isConnected) opener.focus();
      resolve(dialog.returnValue === 'ok');
    }, { once: true });
  });
}

/** Mensajes de Firebase traducidos a algo que se entienda. */
export function friendlyError(error) {
  const code = error?.code || '';
  const map = {
    'auth/invalid-credential': L('El correo o la contraseña no son correctos.', 'The email or password is not correct.'),
    'auth/wrong-password': L('El correo o la contraseña no son correctos.', 'The email or password is not correct.'),
    'auth/user-not-found': L('El correo o la contraseña no son correctos.', 'The email or password is not correct.'),
    'auth/invalid-email': L('Ese correo no es válido.', 'That email is not valid.'),
    'auth/too-many-requests': L('Demasiados intentos. Espera unos minutos y vuelve a intentar.', 'Too many attempts. Wait a few minutes and try again.'),
    'auth/network-request-failed': L('No hay conexión. Revisa tu internet y vuelve a intentar.', 'No connection. Check your internet and try again.'),
    'auth/user-disabled': L('Esta cuenta está desactivada.', 'This account is disabled.'),
    'auth/expired-action-code': L('El enlace ya venció. Pide uno nuevo.', 'The link has expired. Request a new one.'),
    'auth/invalid-action-code': L('El enlace ya se usó o no es válido. Pide uno nuevo.', 'The link was already used or is not valid. Request a new one.'),
    'auth/weak-password': L('La contraseña es muy débil. Usa al menos 8 caracteres.', 'The password is too weak. Use at least 8 characters.'),
    'auth/email-already-in-use': L('Ese correo ya tiene cuenta. Abre "La persona ya tiene cuenta" y pon su UID.', 'That email already has an account. Open "They already have an account" and enter their UID.'),
    'auth/admin-restricted-operation': L('Firebase no deja crear cuentas nuevas. Activa "Habilitar creación (registro)" en Authentication → Configuración → Acciones del usuario.', 'Firebase does not allow new accounts. Turn on "Enable create (sign-up)" in Authentication → Settings → User actions.'),
    'auth/operation-not-allowed': L('El inicio de sesión con correo y contraseña está apagado en Firebase.', 'Email and password sign-in is turned off in Firebase.'),
    'permission-denied': L('No tienes permiso para hacer esto.', 'You do not have permission to do this.'),
    'storage/unauthorized': L('No tienes permiso para subir archivos.', 'You do not have permission to upload files.'),
    'storage/quota-exceeded': L('Se llenó el espacio de Storage.', 'Storage is full.'),
    'storage/canceled': L('Se canceló la subida.', 'The upload was canceled.'),
    unavailable: L('No hay conexión con Firebase. Revisa tu internet.', 'No connection to Firebase. Check your internet.'),
  };
  return map[code] || L('Algo salió mal. Vuelve a intentar.', 'Something went wrong. Please try again.');
}

/* ------------------------------------------------------------------ Imágenes */

/** Abre la imagen respetando la orientación de la cámara. */
async function decode(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch { /* algunos navegadores no aceptan opciones: se intenta con <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Achica una imagen a un lado máximo y la convierte a WebP (JPEG si el
 * navegador no sabe hacer WebP). Devuelve { blob, width, height, type }.
 */
export async function compressImage(file, maxSide, quality = 0.82) {
  let source;
  try {
    source = await decode(file);
  } catch {
    throw new Error('decode');
  }
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const width = Math.round(source.width * scale);
  const height = Math.round(source.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  source.close?.();

  let blob = await toBlob(canvas, 'image/webp', quality);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality);
  return { blob, width, height, type: blob.type, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' };
}

/* ------------------------------------------------------------------- YouTube */

/** Saca el ID de 11 caracteres de un enlace de YouTube, o null. */
export function youTubeId(input) {
  const value = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const match = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      if (match) id = match[1];
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export const youTubeThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** Esqueleto de carga: tarjetas grises con un brillo que pasa, con la forma de
    lo que va a aparecer (en lugar de un texto "Cargando…" o un círculo girando).
    kind: 'card' (con foto), 'row' (renglón de lista). Lo reemplaza el render. */
export function skeleton(list, { count = 3, kind = 'card' } = {}) {
  if (!list) return;
  const tag = /^(UL|OL)$/.test(list.tagName) ? 'li' : 'div';
  const items = Array.from({ length: count }, () => {
    const item = document.createElement(tag);
    item.className = `admin-skel admin-skel--${kind}`;
    item.setAttribute('aria-hidden', 'true');
    if (kind === 'card') item.append(Object.assign(document.createElement('span'), { className: 'admin-skel__media' }));
    for (const mod of ['title', '', 'short']) {
      item.append(Object.assign(document.createElement('span'), { className: `admin-skel__line${mod ? ` admin-skel__line--${mod}` : ''}` }));
    }
    return item;
  });
  list.replaceChildren(...items);
  list.setAttribute('aria-busy', 'true');
}

/** Quita el estado de carga de la lista (el render ya puso lo real). */
export function loaded(list) {
  list?.removeAttribute('aria-busy');
  list?.querySelectorAll('.admin-skel').forEach((s) => s.remove());
  // Entrada escalonada solo en la primera carga (al filtrar o guardar no se repite)
  if (!list || list.dataset.entered) return;
  list.dataset.entered = '';
  list.classList.add('is-entering');
  setTimeout(() => list.classList.remove('is-entering'), 900);
}
