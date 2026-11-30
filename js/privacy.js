/* Página de privacidad: muestra el texto en el idioma elegido en el sitio
   y permite cambiar la elección de cookies. */
const LANG_KEY = 'mtah-lang';
const CONSENT_KEY = 'mtah-consent';

function getLang() {
  try {
    return localStorage.getItem(LANG_KEY) === 'es' ? 'es' : 'en';
  } catch {
    return 'en';
  }
}

function apply(lang) {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-lang-part]').forEach((part) => {
    part.hidden = part.dataset.langPart !== lang;
  });
  const toggle = document.querySelector('[data-legal-lang]');
  toggle.textContent = lang === 'es' ? 'EN' : 'ES';
  toggle.setAttribute('lang', lang === 'es' ? 'en' : 'es');
  toggle.setAttribute('aria-label', lang === 'es' ? 'Switch to English' : 'Cambiar a español');
  document.title = lang === 'es'
    ? 'Aviso de privacidad | More Than Air and Heating LLC'
    : 'Privacy policy | More Than Air and Heating LLC';
}

let lang = getLang();
apply(lang);

document.querySelector('[data-legal-lang]').addEventListener('click', () => {
  lang = lang === 'es' ? 'en' : 'es';
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch { /* sin almacenamiento */ }
  apply(lang);
});

// "Cambiar preferencias": borra la elección y vuelve al sitio, donde reaparece el aviso
document.querySelectorAll('[data-legal-cookies]').forEach((button) => {
  button.addEventListener('click', () => {
    try {
      localStorage.removeItem(CONSENT_KEY);
    } catch { /* sin almacenamiento */ }
    location.href = './';
  });
});

document.querySelectorAll('[data-year]').forEach((el) => {
  el.textContent = String(new Date().getFullYear());
});
