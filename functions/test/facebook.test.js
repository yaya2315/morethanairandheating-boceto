'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { toReview, toReviews, reviewId } = require('../lib/facebook');

const base = {
  created_time: '2025-03-10T18:22:01+0000',
  recommendation_type: 'positive',
  review_text: '  Great service,​ fast and honest.  ',
  reviewer: { name: 'Maria G.' },
  open_graph_story: { id: '123456789' },
};

test('una recomendación positiva sale aprobada, limpia y sin estrellas', () => {
  const r = toReview(base);
  assert.equal(r.id, 'fb_123456789');
  assert.equal(r.status, 'approved');
  assert.equal(r.data.comment, 'Great service, fast and honest.');
  assert.equal(r.data.name, 'Maria G.');
  assert.equal(r.data.rating, null);
  assert.equal(r.data.recommended, true);
  assert.equal(r.data.source, 'facebook');
  assert.equal(r.data.createdAt.toISOString(), '2025-03-10T18:22:01.000Z');
});

test('una negativa queda pendiente para que el dueño decida', () => {
  const r = toReview({ ...base, recommendation_type: 'negative' });
  assert.equal(r.status, 'pending');
  assert.equal(r.data.recommended, false);
});

test('las reseñas viejas conservan su calificación de 1 a 5', () => {
  const old = toReview({ ...base, recommendation_type: undefined, rating: 5 });
  assert.equal(old.data.rating, 5);
  assert.equal(old.status, 'approved');
  const low = toReview({ ...base, recommendation_type: undefined, rating: 2 });
  assert.equal(low.status, 'pending');
  assert.equal(toReview({ ...base, rating: 9 }).data.rating, null);
});

test('sin texto, sin fecha o vacía: no se guarda', () => {
  assert.equal(toReview({ ...base, review_text: '' }), null);
  assert.equal(toReview({ ...base, review_text: undefined }), null);
  assert.equal(toReview({ ...base, created_time: 'ayer' }), null);
  assert.equal(toReview(null), null);
});

test('sin nombre de Facebook, el nombre queda vacío (el sitio pone "Facebook user")', () => {
  const { reviewer, ...noName } = base;
  assert.equal(toReview(noName).data.name, '');
});

test('sin id de Facebook, el id sale del texto y la fecha, siempre igual', () => {
  const { open_graph_story, ...noId } = base;
  assert.match(reviewId(noId), /^fb_[0-9a-f]{24}$/);
  assert.equal(reviewId(noId), reviewId({ ...noId }));
  assert.match(reviewId({ ...base, open_graph_story: { id: '../bad/id' } }), /^fb_[0-9a-f]{24}$/);
});

test('toReviews quita repetidos y lo que no se puede mostrar', () => {
  const list = toReviews([base, base, { ...base, review_text: '' }, { ...base, open_graph_story: { id: '2' } }]);
  assert.deepEqual(list.map((r) => r.id), ['fb_123456789', 'fb_2']);
  assert.deepEqual(toReviews(undefined), []);
});
