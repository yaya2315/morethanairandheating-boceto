'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText, validateReview, parseOrigins, originAllowed, clientIp, checkRate } = require('../lib/review');

const ch = (code) => String.fromCharCode(code);
const OK = { name: 'Maria Lopez', rating: 5, comment: 'Excelente servicio, muy puntuales.' };

test('acepta una reseña válida y la devuelve limpia', () => {
  const r = validateReview({ ...OK, name: `  Maria${ch(0x200b)}   Lopez ` });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, OK);
});

test('rechaza lo que no es un objeto', () => {
  for (const body of [null, undefined, 'texto', 42, [], true]) {
    assert.equal(validateReview(body).ok, false);
  }
});

test('rechaza campos que no existen (nada de status ni createdAt desde el navegador)', () => {
  assert.equal(validateReview({ ...OK, status: 'approved' }).error, 'unknown_field');
  assert.equal(validateReview({ ...OK, createdAt: 1 }).error, 'unknown_field');
});

test('rechaza tipos equivocados', () => {
  assert.equal(validateReview({ ...OK, name: 123 }).error, 'invalid_text');
  assert.equal(validateReview({ ...OK, comment: { $ne: 1 } }).error, 'invalid_text');
  assert.equal(validateReview({ ...OK, rating: '5' }).error, 'invalid_rating');
  assert.equal(validateReview({ ...OK, rating: 4.5 }).error, 'invalid_rating');
  assert.equal(validateReview({ ...OK, rating: 0 }).error, 'invalid_rating');
  assert.equal(validateReview({ ...OK, rating: 6 }).error, 'invalid_rating');
});

test('rechaza textos demasiado cortos (también si solo son invisibles o espacios)', () => {
  assert.equal(validateReview({ ...OK, name: 'A' }).error, 'name_too_short');
  assert.equal(validateReview({ ...OK, name: `${ch(0x200b)}${ch(0x200b)}  ` }).error, 'name_too_short');
  assert.equal(validateReview({ ...OK, comment: 'corto' }).error, 'comment_too_short');
});

test('recorta al largo máximo en vez de aceptar textos enormes', () => {
  const r = validateReview({ ...OK, name: 'N'.repeat(500), comment: 'c'.repeat(5000) });
  assert.equal(r.value.name.length, 60);
  assert.equal(r.value.comment.length, 1000);
});

test('el campo trampa marca spam sin guardar nada', () => {
  const r = validateReview({ ...OK, website: 'http://spam.example' });
  assert.equal(r.ok, true);
  assert.equal(r.spam, true);
  assert.equal(r.value, undefined);
});

test('el HTML se deja como texto (el sitio lo muestra con textContent)', () => {
  const r = validateReview({ ...OK, comment: '<script>alert(1)</script> muy buen trabajo' });
  assert.equal(r.value.comment, '<script>alert(1)</script> muy buen trabajo');
});

test('cleanText multilínea limita los saltos de línea', () => {
  assert.equal(cleanText('a\n\n\n\n\nb', 50, { multiline: true }), 'a\n\nb');
});

test('CORS: solo orígenes exactos de la lista', () => {
  const list = parseOrigins('https://mtaheat.com, https://www.mtaheat.com/ ');
  assert.deepEqual(list, ['https://mtaheat.com', 'https://www.mtaheat.com']);
  assert.equal(originAllowed('https://mtaheat.com', list), true);
  assert.equal(originAllowed('https://www.mtaheat.com', list), true);
  assert.equal(originAllowed('https://evil.example', list), false);
  assert.equal(originAllowed('https://mtaheat.com.evil.example', list), false);
  assert.equal(originAllowed('http://mtaheat.com', list), false);
  assert.equal(originAllowed(undefined, list), false);
  assert.equal(originAllowed('null', list), false);
});

test('IP: se toma el último valor de X-Forwarded-For (el que agrega Google)', () => {
  assert.equal(clientIp('1.1.1.1, 2.2.2.2, 203.0.113.9', '10.0.0.1'), '203.0.113.9');
  assert.equal(clientIp('203.0.113.9', '10.0.0.1'), '203.0.113.9');
  assert.equal(clientIp('', '10.0.0.1'), '10.0.0.1');
  assert.equal(clientIp(undefined, undefined), 'unknown');
});

test('límite por IP: 3 por hora', () => {
  const t0 = 1_700_000_000_000;
  let hits = [];
  for (let i = 0; i < 3; i += 1) {
    const r = checkRate(hits, t0 + i * 1000);
    assert.equal(r.allowed, true);
    hits = r.hits;
  }
  const blocked = checkRate(hits, t0 + 5000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 3500 && blocked.retryAfterSec <= 3600);
});

test('límite por IP: pasada la hora vuelve a dejar, hasta 5 por día', () => {
  const H = 60 * 60 * 1000;
  const t0 = 1_700_000_000_000;
  let hits = [t0, t0 + 1000, t0 + 2000];
  let r = checkRate(hits, t0 + H + 5000);
  assert.equal(r.allowed, true);
  hits = r.hits;
  r = checkRate(hits, t0 + H + 6000);
  assert.equal(r.allowed, true);
  hits = r.hits;
  r = checkRate(hits, t0 + H + 7000);
  assert.equal(r.allowed, false); // ya van 5 en el día
  assert.ok(r.retryAfterSec > 0);
});

test('límite por IP: a las 24 h se limpia', () => {
  const t0 = 1_700_000_000_000;
  const r = checkRate([t0, t0, t0, t0, t0], t0 + 24 * 60 * 60 * 1000 + 1);
  assert.equal(r.allowed, true);
  assert.equal(r.hits.length, 1);
});

test('límite por IP: datos raros en la base no rompen nada', () => {
  assert.equal(checkRate(undefined, 1).allowed, true);
  assert.equal(checkRate([null, 'x', NaN], 1).allowed, true);
});
