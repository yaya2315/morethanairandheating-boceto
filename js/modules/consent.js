/* Aviso de cookies. Google Analytics solo se carga si la persona acepta.
   La elección se guarda en el navegador; "Cookie settings" en el pie
   vuelve a mostrar el aviso para cambiarla. */
import { ANALYTICS } from '../config.js';

const KEY = 'mtah-consent';

export function getConsent() {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

/** Borra las cookies de Google Analytics (_ga, _ga_XXXX) del dominio. */
function clearAnalyticsCookies() {
  const host = location.hostname;
  const domains = ['', host, `.${host}`, `.${host.replace(/^www\./, '')}`];
  document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((name) => /^_ga(_|$)/.test(name)).forEach((name) => {
    domains.forEach((domain) => {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
    });
  });
}

export function initConsent() {
  const banner = document.querySelector('[data-consent]');
  if (!banner) return;

  const open = () => {
    banner.hidden = false;
    document.documentElement.classList.add('has-consent');
  };
  const close = () => {
    banner.hidden = true;
    document.documentElement.classList.remove('has-consent');
  };

  banner.querySelectorAll('[data-consent-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      const choice = button.dataset.consentChoice;
      try {
        localStorage.setItem(KEY, choice);
      } catch { /* modo privado: vale solo por esta visita */ }
      if (choice === 'denied') {
        // Si ya estaba midiendo, se apaga desde ya y se borran sus cookies
        window[`ga-disable-${ANALYTICS.measurementId}`] = true;
        clearAnalyticsCookies();
      }
      close();
      document.dispatchEvent(new CustomEvent('consentchange', { detail: choice }));
    });
  });

  document.querySelectorAll('[data-cookie-settings]').forEach((button) => {
    button.addEventListener('click', () => {
      open();
      banner.querySelector('[data-consent-choice]').focus();
    });
  });

  if (!getConsent()) open();
}
