/* Idioma del panel: inglés por defecto, con botón para cambiar a español.
   - En el código, cada texto va como L('español', 'English').
   - El HTML de admin/index.html está escrito en español; al abrir en inglés,
     translatePage() cambia cada texto y atributo con el diccionario de en.js.
   - Cambiar de idioma guarda la elección en el navegador y recarga el panel
     (así todo lo que pintan los módulos sale ya en el idioma nuevo). */
import { EN } from './en.js';

const KEY = 'mta-panel-lang';

function stored() {
  try {
    return globalThis.localStorage?.getItem(KEY);
  } catch {
    return null;
  }
}

export const lang = stored() === 'es' ? 'es' : 'en';

/** Texto en el idioma del panel. */
export const L = (es, en) => (lang === 'es' ? es : en);

/** Formato de fechas y números según el idioma. */
export const locale = lang === 'es' ? 'es' : 'en-US';

export function setLang(next) {
  try {
    localStorage.setItem(KEY, next === 'es' ? 'es' : 'en');
  } catch { /* sin almacenamiento: solo cambia esta vez */ }
  location.reload();
}

const norm = (s) => s.replace(/\s+/g, ' ').trim();
const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];

/** Pasa el HTML fijo del panel al inglés (no toca lo que pintan los módulos). */
export function translatePage(root = document) {
  document.documentElement.lang = lang;
  if (lang === 'es') return;
  if (EN[norm(document.title)]) document.title = EN[norm(document.title)];
  const walker = document.createTreeWalker(root.body || root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    if (node.parentElement?.closest('script, style, svg, [data-no-tr]')) return;
    const key = norm(node.textContent);
    const en = key && EN[key];
    if (!en) return;
    const lead = node.textContent.match(/^\s*/)[0];
    const trail = node.textContent.match(/\s*$/)[0];
    node.textContent = lead + en + trail;
  });
  (root.body || root).querySelectorAll('[aria-label], [placeholder], [title], [alt]').forEach((elm) => {
    ATTRS.forEach((name) => {
      const value = elm.getAttribute(name);
      if (value && EN[norm(value)]) elm.setAttribute(name, EN[norm(value)]);
    });
  });
}

/** Botones EN/ES: marca el idioma actual y cambia al tocar el otro. */
export function initLangSwitch(root = document) {
  root.querySelectorAll('[data-lang-switch]').forEach((group) => {
    group.querySelectorAll('[data-lang]').forEach((btn) => {
      const mine = btn.dataset.lang === lang;
      btn.setAttribute('aria-pressed', String(mine));
      btn.addEventListener('click', () => {
        if (!mine) setLang(btn.dataset.lang);
      });
    });
  });
}
