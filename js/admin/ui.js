/* Utilidades del panel: mensajes, confirmaciones, fechas, imágenes y YouTube */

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

const dateFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });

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
    'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
    'auth/wrong-password': 'El correo o la contraseña no son correctos.',
    'auth/user-not-found': 'El correo o la contraseña no son correctos.',
    'auth/invalid-email': 'Ese correo no es válido.',
    'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos y vuelve a intentar.',
    'auth/network-request-failed': 'No hay conexión. Revisa tu internet y vuelve a intentar.',
    'auth/user-disabled': 'Esta cuenta está desactivada.',
    'auth/expired-action-code': 'El enlace ya venció. Pide uno nuevo.',
    'auth/invalid-action-code': 'El enlace ya se usó o no es válido. Pide uno nuevo.',
    'auth/weak-password': 'La contraseña es muy débil. Usa al menos 8 caracteres.',
    'auth/email-already-in-use': 'Ese correo ya tiene cuenta. Abre "La persona ya tiene cuenta" y pon su UID.',
    'auth/admin-restricted-operation': 'Firebase no deja crear cuentas nuevas. Activa "Habilitar creación (registro)" en Authentication → Configuración → Acciones del usuario.',
    'auth/operation-not-allowed': 'El inicio de sesión con correo y contraseña está apagado en Firebase.',
    'permission-denied': 'No tienes permiso para hacer esto.',
    'storage/unauthorized': 'No tienes permiso para subir archivos.',
    'storage/quota-exceeded': 'Se llenó el espacio de Storage.',
    'storage/canceled': 'Se canceló la subida.',
    unavailable: 'No hay conexión con Firebase. Revisa tu internet.',
  };
  return map[code] || 'Algo salió mal. Vuelve a intentar.';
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
