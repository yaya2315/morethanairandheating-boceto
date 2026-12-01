// Pruebas de la lógica de vencimiento de js/admin/session.js
import test from 'node:test';
import assert from 'node:assert/strict';

// session.js importa config.js (navegador); aquí solo se prueba la función pura
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { evaluateSession } = await import('../js/admin/session.js');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const base = { idleMs: 30 * MIN, maxMs: 12 * HOUR };
const t0 = Date.UTC(2026, 11, 1, 12, 0, 0);

test('recién entró: vigente', () => {
  assert.equal(evaluateSession({ ...base, now: t0 + MIN, authTimeMs: t0, lastActiveMs: 0 }), 'ok');
});

test('activo hace poco: vigente aunque entró hace horas', () => {
  assert.equal(evaluateSession({ ...base, now: t0 + 5 * HOUR, authTimeMs: t0, lastActiveMs: t0 + 5 * HOUR - 2 * MIN }), 'ok');
});

test('30 min sin actividad: cierra por inactividad', () => {
  assert.equal(evaluateSession({ ...base, now: t0 + 40 * MIN, authTimeMs: t0, lastActiveMs: t0 + 5 * MIN }), 'idle');
});

test('12 h desde que entró: vence aunque haya actividad', () => {
  assert.equal(evaluateSession({ ...base, now: t0 + 12 * HOUR, authTimeMs: t0, lastActiveMs: t0 + 12 * HOUR - MIN }), 'expired');
});

test('actividad vieja de una sesión anterior no cuenta si entró de nuevo', () => {
  // Última actividad de ayer, pero acaba de escribir su contraseña
  assert.equal(evaluateSession({ ...base, now: t0 + MIN, authTimeMs: t0, lastActiveMs: t0 - 20 * HOUR }), 'ok');
});

test('sin datos de actividad ni de entrada: no se bloquea por error', () => {
  assert.equal(evaluateSession({ ...base, now: t0, authTimeMs: NaN, lastActiveMs: 0 }), 'ok');
});
