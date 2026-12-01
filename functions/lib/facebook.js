/* Recomendaciones de Facebook → reseñas del sitio (lógica pura, sin red ni Firestore,
   para poder probarla). La usa la función syncFacebookReviews de index.js.

   Facebook ya no usa estrellas: cada opinión es una "recomendación" (positive o
   negative) con texto. Las reseñas viejas, de antes de 2018, pueden traer todavía
   una calificación de 1 a 5 (campo rating).

   Qué se guarda en Firestore (colección reviews, documento fb_<id>):
     name         nombre de quien opinó, o "" si Facebook no lo entrega
     comment      el texto, limpio (sin caracteres invisibles ni espacios de más)
     rating       1 a 5 si la reseña es vieja y lo trae; si no, null (sin estrellas)
     recommended  true / false
     source       "facebook"
     createdAt    fecha de la opinión en Facebook
     status       solo al crearla: recomendaciones positivas → approved (salen solas),
                  negativas → pending (el dueño decide en el panel). Después la
                  sincronización nunca cambia el estado que haya puesto el dueño. */
'use strict';

const crypto = require('node:crypto');
const { cleanText, LIMITS } = require('./review');

/** Identificador estable de una recomendación (para no duplicarla en cada sincronización). */
function reviewId(item) {
  const story = item?.open_graph_story?.id;
  if (typeof story === 'string' && /^[\w-]{1,80}$/.test(story)) return `fb_${story}`;
  const basis = `${item?.created_time || ''}|${item?.review_text || ''}`;
  return `fb_${crypto.createHash('sha256').update(basis).digest('hex').slice(0, 24)}`;
}

/** Convierte una recomendación de la Graph API en { id, data, status } o null si no se puede mostrar. */
function toReview(item) {
  if (!item || typeof item !== 'object') return null;
  const comment = cleanText(item.review_text, LIMITS.commentMax, { multiline: true });
  // Sin texto no hay nada que mostrar en la página (solo un "sí, recomiendo")
  if (comment.length < 2) return null;

  const created = new Date(item.created_time);
  if (Number.isNaN(created.getTime())) return null;

  const legacy = Number(item.rating);
  const rating = Number.isInteger(legacy) && legacy >= 1 && legacy <= 5 ? legacy : null;
  const type = item.recommendation_type;
  const recommended = type === 'positive' || (type !== 'negative' && rating !== null && rating >= 4);
  const name = cleanText(item.reviewer?.name, LIMITS.nameMax);

  return {
    id: reviewId(item),
    data: { name, comment, rating, recommended, source: 'facebook', createdAt: created },
    status: recommended ? 'approved' : 'pending',
  };
}

/** Lista sin repetidos (la API puede devolver la misma opinión en dos páginas). */
function toReviews(items) {
  const seen = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const review = toReview(item);
    if (review && !seen.has(review.id)) seen.set(review.id, review);
  }
  return [...seen.values()];
}

module.exports = { toReview, toReviews, reviewId };
