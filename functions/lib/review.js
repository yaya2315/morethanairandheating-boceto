/* Lógica pura de la función submitReview: sin Firebase ni red, para poder
   probarla con `npm test`. Aquí viven la limpieza del texto, la validación, el
   permiso CORS y el límite de envíos. */
'use strict';

// Caracteres de control (menos tabulador y salto de línea), de ancho cero, de
// dirección de texto, separadores de línea Unicode y BOM. Se arma con códigos
// para que el archivo no lleve caracteres invisibles escritos a mano.
const INVISIBLE_RANGES = [
  [0x00, 0x08], [0x0b, 0x0c], [0x0e, 0x1f], [0x7f, 0x9f],
  [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2064], [0x2066, 0x206f],
  [0x2028, 0x2029], [0xfeff, 0xfeff],
];
const INVISIBLE = new RegExp(
  `[${INVISIBLE_RANGES.map(([a, b]) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`).join('')}]`,
  'g',
);

const LIMITS = { nameMin: 2, nameMax: 60, commentMin: 10, commentMax: 1000 };
const ALLOWED_FIELDS = ['name', 'rating', 'comment', 'website'];

/** Misma limpieza que js/modules/sanitize.js en el navegador. */
function cleanText(value, max, { multiline = false } = {}) {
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

/**
 * Valida y limpia lo que manda el navegador. Nunca se confía en el cliente:
 * aunque el formulario ya valida, aquí se vuelve a revisar todo.
 * @returns {{ok: true, spam?: true, value?: {name: string, rating: number, comment: string}} | {ok: false, error: string}}
 */
function validateReview(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'invalid_body' };
  if (Object.keys(body).some((key) => !ALLOWED_FIELDS.includes(key))) return { ok: false, error: 'unknown_field' };

  // Campo trampa: el formulario real no lo manda; un bot que llena todo, sí
  if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true, spam: true };

  if (typeof body.name !== 'string' || typeof body.comment !== 'string') return { ok: false, error: 'invalid_text' };
  if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) return { ok: false, error: 'invalid_rating' };

  const name = cleanText(body.name, LIMITS.nameMax);
  const comment = cleanText(body.comment, LIMITS.commentMax, { multiline: true });
  if (name.length < LIMITS.nameMin) return { ok: false, error: 'name_too_short' };
  if (comment.length < LIMITS.commentMin) return { ok: false, error: 'comment_too_short' };
  return { ok: true, value: { name, rating: body.rating, comment } };
}

/** "https://a.com, https://b.com" → lista limpia. */
function parseOrigins(text) {
  return String(text || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/** CORS: solo los orígenes exactos de la lista (sin comodines). Sin Origin = no permitido. */
function originAllowed(origin, allowed) {
  return typeof origin === 'string' && allowed.includes(origin.replace(/\/+$/, ''));
}

/**
 * IP del visitante. Detrás del frente de Google, X-Forwarded-For llega como
 * "lo que mandó el cliente, IP real": el cliente puede inventar los primeros
 * valores, pero el último lo agrega Google. Por eso se toma el último.
 */
function clientIp(forwardedFor, fallback) {
  const parts = String(forwardedFor || '').split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(fallback || 'unknown');
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * Límite por IP: ventana de una hora y ventana de un día.
 * @param {number[]} hits  marcas de tiempo (ms) de envíos anteriores
 * @returns {{allowed: boolean, retryAfterSec: number, hits: number[]}}
 */
function checkRate(hits, now, { perHour = 3, perDay = 5 } = {}) {
  const recent = (Array.isArray(hits) ? hits : []).filter((t) => Number.isFinite(t) && now - t < DAY).sort((a, b) => a - b);
  const inHour = recent.filter((t) => now - t < HOUR);
  if (inHour.length >= perHour) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((inHour[0] + HOUR - now) / 1000)), hits: recent };
  }
  if (recent.length >= perDay) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + DAY - now) / 1000)), hits: recent };
  }
  return { allowed: true, retryAfterSec: 0, hits: [...recent, now] };
}

module.exports = { cleanText, validateReview, parseOrigins, originAllowed, clientIp, checkRate, LIMITS };
