/* Vencimiento de la sesión del panel.
   Dos topes, los dos configurables en js/config.js (ADMIN.session):
   - Inactividad: sin tocar nada durante N minutos, la sesión se cierra.
   - Máximo absoluto: pasadas M horas desde que se escribió la contraseña, se
     cierra aunque se esté usando. El servidor aplica el mismo tope de 12 h
     (auth_time) en firebase/firestore.rules y storage.rules, así que aunque
     alguien se saltara este código, el servidor rechazaría las operaciones.
   La inactividad se guarda en el navegador (localStorage): abrir la app
   instalada horas después también pide la contraseña. */
import { ADMIN } from '../config.js';
import { L } from './lang.js';

const ACTIVE_KEY = 'mta-panel-last-active';
const CHECK_EVERY_MS = 20 * 1000;
const WRITE_EVERY_MS = 15 * 1000;

/**
 * Decide si la sesión sigue valiendo. Pura (sin DOM) para poder probarla.
 * @returns {'ok' | 'idle' | 'expired'}
 */
export function evaluateSession({ now, authTimeMs, lastActiveMs, idleMs, maxMs }) {
  if (Number.isFinite(authTimeMs) && now - authTimeMs >= maxMs) return 'expired';
  // Lo último que cuenta es la actividad más reciente o el momento de entrar
  const last = Math.max(Number.isFinite(lastActiveMs) ? lastActiveMs : 0, Number.isFinite(authTimeMs) ? authTimeMs : 0);
  if (last > 0 && now - last >= idleMs) return 'idle';
  return 'ok';
}

export const EXPIRED_MESSAGES = {
  idle: L('Cerramos tu sesión por seguridad: estuvo mucho tiempo sin usarse. Escribe tu contraseña para volver a entrar.', 'We signed you out for security: the panel was not used for a long time. Enter your password to sign in again.'),
  expired: L('Cerramos tu sesión por seguridad: ya pasó el tiempo máximo. Escribe tu contraseña para volver a entrar.', 'We signed you out for security: the maximum session time has passed. Enter your password to sign in again.'),
};

function limits() {
  const { idleMinutes = 30, maxHours = 12 } = ADMIN.session || {};
  return { idleMs: idleMinutes * 60 * 1000, maxMs: maxHours * 60 * 60 * 1000 };
}

function readLastActive() {
  try {
    return Number(localStorage.getItem(ACTIVE_KEY)) || 0;
  } catch {
    return 0;
  }
}

/** Anota actividad ahora (al entrar y al interactuar). */
export function markActive() {
  try {
    localStorage.setItem(ACTIVE_KEY, String(Date.now()));
  } catch { /* sin almacenamiento: queda el tope absoluto */ }
}

export function clearActivity() {
  try {
    localStorage.removeItem(ACTIVE_KEY);
  } catch { /* nada que borrar */ }
}

/** Momento (ms) en que la persona escribió su contraseña, según el token de Firebase. */
async function signInTime(user) {
  try {
    const result = await user.getIdTokenResult();
    const fromToken = Date.parse(result.authTime);
    if (Number.isFinite(fromToken)) return fromToken;
  } catch { /* se prueba con los metadatos */ }
  const fromMeta = Date.parse(user.metadata?.lastSignInTime);
  return Number.isFinite(fromMeta) ? fromMeta : NaN;
}

let timer = null;
let stopListening = null;

export function stopSessionGuard() {
  clearInterval(timer);
  timer = null;
  if (stopListening) stopListening();
  stopListening = null;
}

/**
 * Vigila la sesión mientras el panel está abierto. Si ya venció (por ejemplo,
 * al abrir la app horas después), llama a onExpire de inmediato.
 * @param {object} user usuario de Firebase Auth
 * @param {(reason: 'idle' | 'expired') => void} onExpire
 */
export async function startSessionGuard(user, onExpire) {
  stopSessionGuard();
  const { idleMs, maxMs } = limits();
  const authTimeMs = await signInTime(user);
  let lastWrite = 0;

  let over = false;
  const check = () => {
    if (over) return;
    const state = evaluateSession({ now: Date.now(), authTimeMs, lastActiveMs: readLastActive(), idleMs, maxMs });
    if (state !== 'ok') {
      over = true;
      stopSessionGuard();
      onExpire(state);
    }
  };

  // La primera revisión usa lo guardado: si la app estuvo cerrada horas, vence aquí
  check();
  if (over) return;

  const touch = () => {
    const now = Date.now();
    if (now - lastWrite < WRITE_EVERY_MS) return;
    // Si ya venció, la interacción no la revive
    const state = evaluateSession({ now, authTimeMs, lastActiveMs: readLastActive(), idleMs, maxMs });
    if (state !== 'ok') return;
    lastWrite = now;
    markActive();
  };

  const events = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'focus'];
  events.forEach((name) => window.addEventListener(name, touch, { passive: true, capture: true }));
  const onVisible = () => {
    if (!document.hidden) check();
  };
  document.addEventListener('visibilitychange', onVisible);
  stopListening = () => {
    events.forEach((name) => window.removeEventListener(name, touch, { capture: true }));
    document.removeEventListener('visibilitychange', onVisible);
  };

  timer = setInterval(check, CHECK_EVERY_MS);
  touch();
}
