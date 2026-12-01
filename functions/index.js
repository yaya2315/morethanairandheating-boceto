/* Función submitReview: recibe las reseñas del sitio y las guarda como
   "pending" en Firestore. Existe para poner del lado del servidor lo que un
   sitio estático no puede hacer solo:
   - Validación y limpieza del texto (lib/review.js), sin confiar en el navegador.
   - Límite por IP (3 por hora y 5 por día) y tope global diario.
   - CORS: solo responde a los orígenes de ALLOWED_ORIGINS, sin comodines.
   - App Check opcional (REQUIRE_APP_CHECK=true).
   - La IP nunca se guarda tal cual: se guarda su hash con una sal secreta
     (IP_HASH_SALT, en Secret Manager), que no se puede revertir.
   Para activarla: firebase/SEGURIDAD.md. */
'use strict';

const crypto = require('node:crypto');
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { validateReview, parseOrigins, originAllowed, clientIp, checkRate } = require('./lib/review');

admin.initializeApp();
const db = admin.firestore();

const DEFAULT_ORIGINS = 'https://mtaheat.com,https://www.mtaheat.com';
const IP_HASH_SALT = defineSecret('IP_HASH_SALT');
const ALLOWED_ORIGINS = defineString('ALLOWED_ORIGINS', { default: DEFAULT_ORIGINS });
const REQUIRE_APP_CHECK = defineString('REQUIRE_APP_CHECK', { default: 'false' });

const MAX_BODY_BYTES = 4096;
const GLOBAL_PER_DAY = 200; // tope general: si algo se sale de control, no crece la factura ni la bandeja

function cors(req, res, origins) {
  const origin = req.get('origin');
  res.set('Vary', 'Origin');
  if (!originAllowed(origin, origins)) return false;
  res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, X-Firebase-AppCheck');
  res.set('Access-Control-Max-Age', '3600');
  return true;
}

/** Cuenta este envío contra la IP y contra el total del día, en una transacción. */
async function consumeRate(ipHash) {
  const now = Date.now();
  const ipRef = db.collection('rateLimits').doc(ipHash);
  const globalRef = db.collection('rateLimits').doc('_global');
  return db.runTransaction(async (tx) => {
    const [ipSnap, globalSnap] = await Promise.all([tx.get(ipRef), tx.get(globalRef)]);
    const ip = checkRate(ipSnap.exists ? ipSnap.data().hits : [], now);
    if (!ip.allowed) return { allowed: false, retryAfterSec: ip.retryAfterSec };
    const total = checkRate(globalSnap.exists ? globalSnap.data().hits : [], now, { perHour: GLOBAL_PER_DAY, perDay: GLOBAL_PER_DAY });
    if (!total.allowed) return { allowed: false, retryAfterSec: total.retryAfterSec };
    // expireAt: con una política TTL en Firestore (campo expireAt) los registros se borran solos
    const expireAt = new Date(now + 25 * 60 * 60 * 1000);
    tx.set(ipRef, { hits: ip.hits, expireAt });
    tx.set(globalRef, { hits: total.hits, expireAt });
    return { allowed: true, retryAfterSec: 0 };
  });
}

exports.submitReview = onRequest(
  { region: 'us-central1', secrets: [IP_HASH_SALT], maxInstances: 5, memory: '256MiB', timeoutSeconds: 15, cors: false },
  async (req, res) => {
    // Si el parámetro llegara vacío, se usa la lista del sitio: nunca queda abierta a cualquiera
    const origins = parseOrigins(ALLOWED_ORIGINS.value() || DEFAULT_ORIGINS);
    const corsOk = cors(req, res, origins);
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');

    if (!corsOk) {
      res.status(403).json({ error: 'origin_not_allowed' });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.set('Allow', 'POST, OPTIONS').status(405).json({ error: 'method_not_allowed' });
      return;
    }
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'unsupported_media_type' });
      return;
    }
    if ((req.rawBody ? req.rawBody.length : 0) > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'payload_too_large' });
      return;
    }

    try {
      if (REQUIRE_APP_CHECK.value() === 'true') {
        const token = req.get('X-Firebase-AppCheck');
        if (!token) {
          res.status(401).json({ error: 'app_check_required' });
          return;
        }
        try {
          await admin.appCheck().verifyToken(token);
        } catch {
          res.status(401).json({ error: 'app_check_invalid' });
          return;
        }
      }

      const result = validateReview(req.body);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      if (result.spam) {
        // Al bot se le responde "ok" para que no sepa que fue detectado; no se guarda nada
        res.status(201).json({ ok: true });
        return;
      }

      const ip = clientIp(req.get('x-forwarded-for'), req.ip);
      const ipHash = crypto.createHash('sha256').update(`${IP_HASH_SALT.value()}:${ip}`).digest('hex');
      const rate = await consumeRate(ipHash);
      if (!rate.allowed) {
        res.set('Retry-After', String(rate.retryAfterSec)).status(429).json({ error: 'rate_limited' });
        return;
      }

      await db.collection('reviews').add({
        ...result.value,
        status: 'pending',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      res.status(201).json({ ok: true });
    } catch (error) {
      // Sin datos de la persona en el registro: solo el tipo de error
      logger.error('submitReview failed', { message: error && error.message });
      res.status(500).json({ error: 'server_error' });
    }
  },
);

/* ------------------------------------------------------------------------
   Función syncFacebookReviews: trae las recomendaciones de la página de
   Facebook (las que ya están y las nuevas) y las guarda en reviews, junto a
   las del sitio. Corre sola cada 12 horas; la primera vez se puede forzar
   desde Cloud Scheduler. Guía paso a paso: firebase/FACEBOOK.md
   - FB_PAGE_TOKEN: token de la página (Secret Manager, nunca en el código).
   - FB_PAGE_ID: número de la página (functions/.env).
   - Positivas salen solas; negativas quedan pendientes en el panel. El estado
     que ponga el dueño (aprobar, quitar) no se pisa en las siguientes vueltas.
   ------------------------------------------------------------------------ */
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { toReviews } = require('./lib/facebook');

const FB_PAGE_TOKEN = defineSecret('FB_PAGE_TOKEN');
const FB_PAGE_ID = defineString('FB_PAGE_ID', { default: '' });
const GRAPH_VERSION = defineString('GRAPH_VERSION', { default: 'v23.0' });
const FB_MAX_PAGES = 10; // 10 × 100 opiniones: de sobra para un negocio local

/** Pide todas las recomendaciones, página por página. Si Facebook no deja leer el
    nombre de quien opinó, se vuelve a pedir sin ese campo. */
async function fetchRatings(pageId, token, version) {
  const base = ['created_time', 'recommendation_type', 'review_text', 'rating', 'open_graph_story{id}'];
  const attempt = async (fields) => {
    const items = [];
    let url = `https://graph.facebook.com/${version}/${encodeURIComponent(pageId)}/ratings?`
      + new URLSearchParams({ fields: fields.join(','), limit: '100', access_token: token });
    for (let page = 0; url && page < FB_MAX_PAGES; page += 1) {
      const response = await fetch(url);
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body.error) {
        const error = new Error(body.error?.message || `HTTP ${response.status}`);
        error.code = body.error?.code;
        throw error;
      }
      items.push(...(Array.isArray(body.data) ? body.data : []));
      url = body.paging?.next || '';
    }
    return items;
  };
  try {
    return await attempt([...base, 'reviewer{name}']);
  } catch (error) {
    // 100 = campo no permitido, 200/10 = permiso: se intenta sin el nombre
    if ([100, 200, 10].includes(error.code)) return attempt(base);
    throw error;
  }
}

exports.syncFacebookReviews = onSchedule(
  { schedule: 'every 12 hours', region: 'us-central1', secrets: [FB_PAGE_TOKEN], maxInstances: 1, memory: '256MiB', timeoutSeconds: 120 },
  async () => {
    const pageId = FB_PAGE_ID.value().trim();
    const token = FB_PAGE_TOKEN.value().trim();
    if (!/^\d{5,25}$/.test(pageId) || !token) {
      logger.warn('syncFacebookReviews: falta FB_PAGE_ID o FB_PAGE_TOKEN (ver firebase/FACEBOOK.md)');
      return;
    }

    let items;
    try {
      items = await fetchRatings(pageId, token, GRAPH_VERSION.value() || 'v23.0');
    } catch (error) {
      // 190 = token vencido o revocado: hay que generar uno nuevo (FACEBOOK.md, paso 5)
      logger.error('syncFacebookReviews: Facebook respondió con error', { code: error.code, message: error.message });
      return;
    }

    const reviews = toReviews(items);
    if (!reviews.length) {
      logger.info('syncFacebookReviews: sin recomendaciones con texto', { received: items.length });
      return;
    }

    const refs = reviews.map((r) => db.collection('reviews').doc(r.id));
    const snaps = await db.getAll(...refs);
    const batch = db.batch();
    let created = 0;
    reviews.forEach((review, i) => {
      if (snaps[i].exists) {
        // Ya estaba: se actualiza el texto (si la persona lo editó), nunca el estado
        batch.set(refs[i], review.data, { merge: true });
      } else {
        batch.set(refs[i], { ...review.data, status: review.status });
        created += 1;
      }
    });
    await batch.commit();
    logger.info('syncFacebookReviews: listo', { received: items.length, saved: reviews.length, created });
  },
);
