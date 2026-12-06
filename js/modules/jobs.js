/* "Trabajos reales" del inicio: fotos de trabajos propios (sin caras).
   Al tocar una foto se abre en grande en el visor de fotos (media.js), y desde
   ahí se puede pasar a la siguiente o a la anterior.
   Cada botón [data-job-photo] trae la foto grande en data-full, su tamaño en
   data-w y data-h, y el texto en inglés en data-caption (se traduce con t()). */
import { openViewer } from './media.js';
import { t } from './i18n.js';

export function initJobs() {
  const buttons = [...document.querySelectorAll('[data-job-photo]')];
  if (!buttons.length) return;
  const items = buttons.map((btn) => ({
    src: btn.dataset.full,
    width: Number(btn.dataset.w) || 1600,
    height: Number(btn.dataset.h) || 1200,
    text: () => t(btn.dataset.caption || ''),
  }));
  buttons.forEach((btn, index) => {
    btn.addEventListener('click', () => openViewer(items, index, btn));
  });
}
