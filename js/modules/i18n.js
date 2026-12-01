/* Inglés / español.
   - El HTML está en inglés. Al elegir español se reemplazan los textos y
     atributos (aria-label, placeholder, alt, title) que están en el
     diccionario js/i18n/es.js; al volver a inglés se restauran los originales.
   - Los textos que arma el JS (mensajes, clima) usan t().
   - La elección se guarda en el navegador. */
import { ES } from '../i18n/es.js';

const STORAGE_KEY = 'mtah-lang';
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
// Se saltan los textos que ya están en español a propósito ("Hablamos español").
// <html lang="es"> no cuenta: es el idioma de toda la página.
const SKIP = 'script, style, noscript, .ph, [data-no-i18n], :not(html)[lang="es"]';

let lang = 'en';
const textOriginal = new WeakMap();
const attrOriginal = new WeakMap();
let titleOriginal = '';

export const getLang = () => lang;

/** Traduce una frase y rellena {valores}. En inglés devuelve la frase tal cual. */
export function t(key, vars) {
  let out = (lang === 'es' && ES[key]) || key;
  if (vars) out = out.replace(/\{(\w+)\}/g, (_, name) => (vars[name] === undefined ? '' : String(vars[name])));
  return out;
}

const norm = (value) => value.replace(/\s+/g, ' ').trim();

function applyText(node) {
  if (!textOriginal.has(node)) textOriginal.set(node, node.nodeValue);
  const original = textOriginal.get(node);
  const key = norm(original);
  if (lang === 'es' && ES[key]) {
    const lead = original.match(/^\s*/)[0];
    const trail = original.match(/\s*$/)[0];
    node.nodeValue = lead + ES[key] + trail;
  } else {
    node.nodeValue = original;
  }
}

function applyAttrs(el) {
  let saved = attrOriginal.get(el);
  if (!saved) {
    saved = {};
    attrOriginal.set(el, saved);
  }
  ATTRS.forEach((name) => {
    if (!el.hasAttribute(name)) return;
    if (!(name in saved)) saved[name] = el.getAttribute(name);
    const translated = lang === 'es' && ES[norm(saved[name])];
    el.setAttribute(name, translated || saved[name]);
  });
}

function applyAll() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const parent = node.parentElement;
    if (parent && !parent.closest(SKIP) && node.nodeValue.trim()) applyText(node);
    node = walker.nextNode();
  }
  document.querySelectorAll('[placeholder], [aria-label], [title], [alt]').forEach((el) => {
    if (!el.closest('[data-lang-toggle]')) applyAttrs(el);
  });
  document.title = lang === 'es' && ES[norm(titleOriginal)] ? ES[norm(titleOriginal)] : titleOriginal;
}

function syncToggle() {
  const toggle = document.querySelector('[data-lang-toggle]');
  if (!toggle) return;
  toggle.setAttribute('aria-label', lang === 'es' ? 'Switch to English' : 'Cambiar a español');
  toggle.setAttribute('lang', lang === 'es' ? 'en' : 'es');
}

export function setLang(next) {
  // Las animaciones de texto (scramble.js) terminan antes de traducir
  document.dispatchEvent(new CustomEvent('beforelangchange'));
  lang = next === 'es' ? 'es' : 'en';
  document.documentElement.lang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch { /* modo privado: no se guarda */ }
  applyAll();
  syncToggle();
  document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}

export function initI18n() {
  titleOriginal = document.title;
  let saved = 'en';
  try {
    saved = localStorage.getItem(STORAGE_KEY) || 'en';
  } catch { /* sin almacenamiento */ }

  const toggle = document.querySelector('[data-lang-toggle]');
  if (toggle) toggle.addEventListener('click', () => setLang(lang === 'es' ? 'en' : 'es'));

  lang = saved === 'es' ? 'es' : 'en';
  document.documentElement.lang = lang;
  if (lang === 'es') applyAll();
  syncToggle();
}
