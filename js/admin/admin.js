/* Panel de administración: entrar, recuperar contraseña y secciones.
   Los permisos reales están en firebase/firestore.rules y storage.rules;
   aquí solo se muestran u ocultan opciones según quién entró. */
import { ADMIN } from '../config.js';
import { isConfigured, getApp, getDb, sdk } from '../modules/firebase.js';
import { say, setBusy, friendlyError } from './ui.js';
import { startSessionGuard, stopSessionGuard, markActive, clearActivity, EXPIRED_MESSAGES } from './session.js';
import { initReviewsAdmin } from './reviews-admin.js';
import { initMediaAdmin } from './media-admin.js';
import { initPhotosAdmin } from './photos-admin.js';
import { initMembersAdmin } from './members-admin.js';
import { initSocialAdmin } from './social-admin.js?v=20261227e';
import { L, lang, translatePage, initLangSwitch } from './lang.js';
import { initInstall } from './install.js';
import { initPress } from '../modules/press.js';

// Antes de mostrar nada: el HTML fijo pasa al idioma elegido (inglés por defecto)
translatePage();
initLangSwitch();

/* Anti-clickjacking: la página no puede mostrarse dentro de un marco de otro sitio
   (GitHub Pages no deja poner la cabecera frame-ancestors; esto es el respaldo). */
if (window.top !== window.self) {
  document.documentElement.hidden = true;
  throw new Error('framed');
}

const screens = [...document.querySelectorAll('[data-screen]')];
const PANEL_URL = `${location.origin}${location.pathname}`;
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let authApi = null; // { auth, a } con a = funciones del SDK de Auth
let started = false;

// Freno ante contraseñas equivocadas (Firebase también limita los intentos por su lado)
const MAX_FAILS = 5;
const LOCK_MS = 60 * 1000;
let fails = 0;
let lockedUntil = 0;

/* Pantalla de carga (admin/index.html): se va con un fundido cuando aparece la
   primera pantalla de verdad. Se queda al menos 0.9 s desde que abrió la app, para
   que la animación del logo se vea completa y no parpadee. */
let splashGone = false;
function hideSplash() {
  if (splashGone) return;
  splashGone = true;
  const splash = document.querySelector('[data-splash]');
  if (!splash) return;
  const wait = Math.max(0, 900 - performance.now());
  setTimeout(() => {
    splash.classList.add('is-out');
    document.documentElement.classList.add('splash-done');
    setTimeout(() => splash.remove(), 600);
  }, wait);
}

function show(name) {
  if (name !== 'loading') hideSplash();
  screens.forEach((screen) => {
    screen.hidden = screen.dataset.screen !== name;
  });
  const target = screens.find((screen) => screen.dataset.screen === name);
  const first = target?.querySelector('h1');
  if (first && name !== 'loading') {
    first.setAttribute('tabindex', '-1');
    first.focus({ preventScroll: true });
  }
}

function fieldError(field, message) {
  const error = document.getElementById(`${field.id}-error`);
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
  if (error) error.textContent = message || '';
}

/* ------------------------------------------------------------------ Entrar */

function initLogin() {
  const form = document.querySelector('[data-login-form]');
  const status = form.querySelector('[data-form-status]');
  const submit = form.querySelector('[type="submit"]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { email, password } = form.elements;
    const emailMsg = EMAIL_OK.test(email.value.trim()) ? '' : L('Escribe tu correo.', 'Enter your email.');
    const passMsg = password.value ? '' : L('Escribe tu contraseña.', 'Enter your password.');
    fieldError(email, emailMsg);
    fieldError(password, passMsg);
    if (emailMsg || passMsg) {
      (emailMsg ? email : password).focus();
      return;
    }
    if (Date.now() < lockedUntil) {
      const seconds = Math.ceil((lockedUntil - Date.now()) / 1000);
      say(status, L(`Demasiados intentos. Espera ${seconds} segundos y vuelve a intentar.`, `Too many attempts. Wait ${seconds} seconds and try again.`), 'error');
      return;
    }
    say(status, '');
    setBusy(submit, true);
    try {
      markActive(); // entrar cuenta como actividad: así no pesa la actividad de una sesión anterior
      await authApi.a.signInWithEmailAndPassword(authApi.auth, email.value.trim(), password.value);
      fails = 0;
      password.value = '';
    } catch (error) {
      fails += 1;
      if (fails >= MAX_FAILS) {
        fails = 0;
        lockedUntil = Date.now() + LOCK_MS;
      }
      say(status, friendlyError(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  });
}

/* ------------------------------------------------- Recuperar: pedir enlace */

function initForgot() {
  const form = document.querySelector('[data-forgot-form]');
  const status = form.querySelector('[data-form-status]');
  const submit = form.querySelector('[type="submit"]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { email } = form.elements;
    const value = email.value.trim();
    const msg = EMAIL_OK.test(value) ? '' : L('Escribe el correo de tu cuenta.', 'Enter the email of your account.');
    fieldError(email, msg);
    if (msg) {
      email.focus();
      return;
    }
    say(status, '');
    setBusy(submit, true);
    try {
      authApi.auth.languageCode = lang;
      await authApi.a.sendPasswordResetEmail(authApi.auth, value, { url: PANEL_URL });
      say(status, L(`Listo. Si ${value} tiene cuenta, te llega un correo con el enlace. Revisa también la carpeta de spam.`, `Done. If ${value} has an account, an email with the link is on its way. Please also check your spam folder.`), 'success');
    } catch (error) {
      // No se dice si el correo existe o no: así nadie puede averiguar cuentas
      if (error?.code === 'auth/user-not-found') {
        say(status, L(`Listo. Si ${value} tiene cuenta, te llega un correo con el enlace. Revisa también la carpeta de spam.`, `Done. If ${value} has an account, an email with the link is on its way. Please also check your spam folder.`), 'success');
      } else {
        say(status, friendlyError(error), 'error');
      }
    } finally {
      setBusy(submit, false);
    }
  });
}

/* ------------------------------------- Recuperar: contraseña nueva (enlace) */

async function handleResetLink(code) {
  const form = document.querySelector('[data-reset-form]');
  const status = form.querySelector('[data-form-status]');
  const submit = form.querySelector('[type="submit"]');
  const forText = document.querySelector('[data-reset-for]');
  show('reset');

  let email = '';
  try {
    email = await authApi.a.verifyPasswordResetCode(authApi.auth, code);
    forText.textContent = L(`Para la cuenta ${email}.`, `For the account ${email}.`);
  } catch (error) {
    forText.textContent = '';
    say(status, friendlyError(error), 'error');
    form.querySelectorAll('input, button').forEach((node) => { node.disabled = true; });
    return;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { password, confirm } = form.elements;
    const passMsg = password.value.length >= 8 ? '' : L('Usa al menos 8 caracteres.', 'Use at least 8 characters.');
    const confirmMsg = !passMsg && confirm.value !== password.value ? L('Las dos contraseñas no son iguales.', 'The two passwords do not match.') : '';
    fieldError(password, passMsg);
    fieldError(confirm, confirmMsg);
    if (passMsg || confirmMsg) {
      (passMsg ? password : confirm).focus();
      return;
    }
    say(status, '');
    setBusy(submit, true);
    try {
      await authApi.a.confirmPasswordReset(authApi.auth, code, password.value);
      form.reset();
      history.replaceState(null, '', PANEL_URL);
      document.querySelector('#login-email').value = email;
      show('login');
      say(document.querySelector('[data-login-form] [data-form-status]'), L('Contraseña guardada. Ya puedes entrar con ella.', 'Password saved. You can now sign in with it.'), 'success');
      document.querySelector('#login-password').focus();
    } catch (error) {
      say(status, friendlyError(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  });
}

/* ----------------------------------------------------- Ver la contraseña */

const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>';

function initPasswordToggles() {
  document.querySelectorAll('[data-eye]').forEach((toggle) => {
    const input = document.getElementById(toggle.dataset.eye);
    const set = (visible) => {
      input.type = visible ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(visible));
      toggle.setAttribute('aria-label', visible ? L('Ocultar contraseña', 'Hide password') : L('Mostrar contraseña', 'Show password'));
      toggle.innerHTML = visible ? EYE_OFF : EYE; // íconos fijos, sin datos de nadie
    };
    set(false);
    toggle.addEventListener('click', () => set(input.type === 'password'));
    // Al enviar se vuelve a ocultar (y el navegador ofrece guardarla bien)
    input.form?.addEventListener('submit', () => set(false));
  });
}

/* --------------------------------------------------------------- Pestañas */

function initTabs() {
  const tabs = [...document.querySelectorAll('.admin-tab')];
  const blob = document.querySelector('[data-tab-blob]');
  /* Píldora líquida: la burbuja sigue a la pestaña activa mientras su nombre se
     abre (la pestaña cambia de ancho), y se estira hacia donde va. */
  let current = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
  const place = () => {
    if (!blob || !current || !current.offsetWidth) return;
    blob.style.setProperty('--x', `${current.offsetLeft}px`);
    blob.style.setProperty('--w', `${current.offsetWidth}px`);
  };
  if (blob && 'ResizeObserver' in window) {
    const ro = new ResizeObserver(place);
    tabs.forEach((t) => ro.observe(t));
  }
  window.addEventListener('resize', place);
  const select = (tab, focus = true) => {
    if (blob && tab !== current) {
      blob.dataset.dir = tabs.indexOf(tab) > tabs.indexOf(current) ? 'right' : 'left';
      blob.classList.remove('is-moving');
      void blob.offsetWidth; // reinicia el estirón
      blob.classList.add('is-moving');
    }
    current = tab;
    tabs.forEach((other) => {
      const active = other === tab;
      other.setAttribute('aria-selected', String(active));
      other.tabIndex = active ? 0 : -1;
      document.getElementById(other.getAttribute('aria-controls')).hidden = !active;
    });
    place();
    tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (focus) tab.focus();
  };
  blob?.addEventListener('animationend', () => blob.classList.remove('is-moving'));
  requestAnimationFrame(place);
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (event) => {
      const visible = tabs.filter((other) => !other.hidden);
      const index = visible.indexOf(tab);
      let next = null;
      if (event.key === 'ArrowRight') next = visible[(index + 1) % visible.length];
      if (event.key === 'ArrowLeft') next = visible[(index - 1 + visible.length) % visible.length];
      if (event.key === 'Home') next = visible[0];
      if (event.key === 'End') next = visible[visible.length - 1];
      if (next) {
        event.preventDefault();
        select(next);
      }
    });
  });
}

/* ------------------------------------------------------- Quién entró */

async function roleOf(user, { db, fs }) {
  if (user.uid === ADMIN.ownerUid) return 'owner';
  if (user.uid === ADMIN.developerUid) return 'developer';
  try {
    const snap = await fs.getDoc(fs.doc(db, 'admins', user.uid));
    return snap.exists() ? 'member' : null;
  } catch {
    return null;
  }
}

const ROLE_LABEL = { owner: L('Dueño', 'Owner'), developer: L('Desarrollador', 'Developer'), member: L('Miembro', 'Member') };

async function openApp(user, role, dbApi) {
  document.querySelector('[data-user-email]').textContent = user.email;
  document.querySelector('[data-user-role]').textContent = ROLE_LABEL[role];
  document.querySelector('[data-user-box]').hidden = false;
  document.querySelectorAll('[data-owner-only]').forEach((node) => {
    if (node.classList.contains('admin-tab')) node.hidden = role !== 'owner';
  });
  show('app');

  if (started) return;
  started = true;
  const [{ app }, storageSdk] = await Promise.all([getApp(), sdk('firebase-storage')]);
  const ctx = {
    ...dbApi,
    ...authApi,
    user,
    role,
    st: storageSdk,
    storage: storageSdk.getStorage(app),
  };
  initReviewsAdmin(ctx);
  initMediaAdmin(ctx);
  initPhotosAdmin(ctx);
  initSocialAdmin(ctx);
  if (role === 'owner') initMembersAdmin(ctx);
}

/* -------------------------------------------------------------- Arranque */

async function start() {
  // App instalable: service worker y botón de instalar dentro del panel (install.js)
  initInstall();
  initPress();
  initPasswordToggles();
  if (!isConfigured()) {
    show('unconfigured');
    return;
  }

  document.querySelectorAll('[data-go]').forEach((link) => {
    link.addEventListener('click', () => {
      if (link.dataset.go === 'forgot') {
        document.querySelector('#forgot-email').value = document.querySelector('#login-email').value;
      }
      show(link.dataset.go);
    });
  });

  const [{ app }, a, dbApi] = await Promise.all([getApp(), sdk('firebase-auth'), getDb()]);
  authApi = { auth: a.getAuth(app), a };
  authApi.auth.languageCode = lang;

  initLogin();
  initForgot();
  initTabs();

  document.querySelectorAll('[data-sign-out]').forEach((b) => {
    b.addEventListener('click', async () => {
      stopSessionGuard();
      clearActivity();
      await a.signOut(authApi.auth);
      location.replace(PANEL_URL); // recarga limpia: no queda nada del panel en memoria
    });
  });

  // La sesión venció (inactividad o tope de horas): se cierra y se avisa al volver a la pantalla de entrada
  const expireSession = async (reason) => {
    try {
      sessionStorage.setItem('mta-session-msg', EXPIRED_MESSAGES[reason] || EXPIRED_MESSAGES.expired);
    } catch { /* sin almacenamiento: se cierra igual, sin aviso */ }
    clearActivity();
    try {
      await a.signOut(authApi.auth);
    } finally {
      location.replace(PANEL_URL);
    }
  };

  try {
    const notice = sessionStorage.getItem('mta-session-msg');
    if (notice) {
      sessionStorage.removeItem('mta-session-msg');
      say(document.querySelector('[data-login-form] [data-form-status]'), notice, 'info');
    }
  } catch { /* sin almacenamiento */ }

  // Enlace del correo de recuperación (si en Firebase se puso el panel como URL de acción)
  const params = new URLSearchParams(location.search);
  if (params.get('mode') === 'resetPassword' && params.get('oobCode')) {
    handleResetLink(params.get('oobCode'));
    return;
  }

  a.onAuthStateChanged(authApi.auth, async (user) => {
    if (!user) {
      stopSessionGuard();
      document.querySelector('[data-user-box]').hidden = true;
      show('login');
      return;
    }
    show('loading');
    const role = await roleOf(user, dbApi);
    if (!role) {
      document.querySelector('[data-denied-email]').textContent = user.email;
      document.querySelector('[data-user-box]').hidden = true;
      show('denied');
      return;
    }
    openApp(user, role, dbApi);
    startSessionGuard(user, expireSession);
  });
}

start().catch((error) => {
  console.error('Panel:', error);
  document.querySelector('.admin-loading').textContent = L('No se pudo cargar el panel. Revisa tu conexión y recarga la página.', 'The panel could not be loaded. Check your connection and reload the page.');
});
