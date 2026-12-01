/* Limpieza de entradas: todo texto que escribe una persona (o que llega de la
   base de datos) pasa por aquí antes de usarse.
   - cleanText: normaliza el texto y quita lo invisible o peligroso (caracteres
     de control, de ancho cero y de dirección de texto que sirven para
     disfrazar enlaces o nombres), junta espacios y recorta al largo máximo.
   - safeStorageUrl / safeHttpsUrl: solo se acepta una dirección https de
     nuestro Storage (o de la lista permitida); si no, se descarta.
   Esto complementa, no reemplaza, la validación del servidor: ver
   firebase/firestore.rules y functions/. */

// Control (menos tabulador y salto de línea), ancho cero, marcas y anulaciones
// bidireccionales, separadores de línea Unicode y U+FEFF
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u2028\u2029\uFEFF]/g;

/**
 * @param {unknown} value  lo que escribió la persona
 * @param {number} max     largo máximo en caracteres
 * @param {{multiline?: boolean}} [options]  multiline conserva los saltos de línea (máx. 2 seguidos)
 */
export function cleanText(value, max, { multiline = false } = {}) {
  let text = String(value ?? '').normalize('NFC').replace(INVISIBLE, '');
  text = text.replace(/\r\n?/g, '\n');
  if (multiline) {
    text = text
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');
  } else {
    text = text.replace(/\s+/g, ' ');
  }
  return text.trim().slice(0, max);
}

/** Dirección https de nuestro Storage de Firebase, o '' si no lo es. */
export function safeStorageUrl(value) {
  return safeHttpsUrl(value, ['firebasestorage.googleapis.com']);
}

/** Dirección https cuyo servidor está en la lista, o '' si no. */
export function safeHttpsUrl(value, hosts) {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'https:' && !url.username && !url.password && hosts.includes(url.hostname) ? url.href : '';
  } catch {
    return '';
  }
}
