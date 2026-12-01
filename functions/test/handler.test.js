'use strict';
/* Rutas HTTP de submitReview que no tocan Firestore: CORS, método, tipo de
   contenido, tamaño y validación. El límite por IP se prueba en review.test.js. */
const { EventEmitter } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GCLOUD_PROJECT = 'demo-test';
process.env.IP_HASH_SALT = 'sal-de-prueba';
const { submitReview } = require('../index');

function fakeReq({ method = 'POST', origin = 'https://mtaheat.com', type = 'application/json', body = {}, size } = {}) {
  const headers = { origin, 'content-type': type };
  const raw = Buffer.from(JSON.stringify(body));
  return {
    method,
    body,
    rawBody: size ? Buffer.alloc(size) : raw,
    ip: '203.0.113.9',
    get: (name) => headers[String(name).toLowerCase()],
    is: (expected) => (type.includes(expected.split('/')[1]) ? expected : false),
  };
}

function fakeRes() {
  // Firebase envuelve el manejador y escucha eventos de la respuesta: por eso es un EventEmitter
  const res = Object.assign(new EventEmitter(), { statusCode: 200, headers: {}, payload: undefined });
  res.set = (key, value) => { if (typeof key === 'object') Object.assign(res.headers, key); else res.headers[key] = value; return res; };
  res.setHeader = res.set;
  res.getHeader = (key) => res.headers[key];
  res.end = (data) => { res.payload = res.payload ?? data; res.emit('finish'); return res; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { res.payload = data; res.emit('finish'); return res; };
  res.send = (data) => { res.payload = data; res.emit('finish'); return res; };
  return res;
}

const VALID = { name: 'Maria Lopez', rating: 5, comment: 'Excelente servicio, muy puntuales.' };

async function call(options) {
  const res = fakeRes();
  await submitReview(fakeReq(options), res);
  return res;
}

test('origen no permitido: 403 y sin cabeceras CORS', async () => {
  const res = await call({ origin: 'https://evil.example', body: VALID });
  assert.equal(res.statusCode, 403);
  assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
});

test('sin Origin: 403', async () => {
  const res = await call({ origin: null, body: VALID });
  assert.equal(res.statusCode, 403);
});

test('preflight OPTIONS desde el sitio: 204 con CORS exacto', async () => {
  const res = await call({ method: 'OPTIONS' });
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['Access-Control-Allow-Origin'], 'https://mtaheat.com');
  assert.equal(res.headers['Access-Control-Allow-Methods'], 'POST, OPTIONS');
  assert.notEqual(res.headers['Access-Control-Allow-Origin'], '*');
});

test('GET: 405', async () => {
  const res = await call({ method: 'GET' });
  assert.equal(res.statusCode, 405);
});

test('contenido que no es JSON: 415', async () => {
  const res = await call({ type: 'text/plain', body: VALID });
  assert.equal(res.statusCode, 415);
});

test('cuerpo demasiado grande: 413', async () => {
  const res = await call({ body: VALID, size: 10_000 });
  assert.equal(res.statusCode, 413);
});

test('datos inválidos: 400 con el motivo', async () => {
  const res = await call({ body: { ...VALID, rating: 99 } });
  assert.equal(res.statusCode, 400);
  assert.equal(res.payload.error, 'invalid_rating');
});

test('intento de colar campos del servidor: 400', async () => {
  const res = await call({ body: { ...VALID, status: 'approved' } });
  assert.equal(res.statusCode, 400);
  assert.equal(res.payload.error, 'unknown_field');
});

test('bot con el campo trampa: 201 sin guardar nada', async () => {
  const res = await call({ body: { ...VALID, website: 'http://spam.example' } });
  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.payload, { ok: true });
});

test('las respuestas no se guardan en caché', async () => {
  const res = await call({ method: 'GET' });
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
});
