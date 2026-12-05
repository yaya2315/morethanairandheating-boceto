/* Brillo que sigue al cursor en las celdas con enlace (bento de Inicio y Servicios).
   Solo escribe la posición del cursor en --mx / --my; el brillo lo pinta el CSS
   (bento.css, .bento__cell--link::after). Solo con ratón y sin "reducir
   movimiento": en teléfonos no hay cursor que seguir. */
const CARD = '.bento__cell--link';

export function initGlow() {
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!canHover.matches || reduce.matches) return;

  let frame = 0;
  let last = null;
  document.addEventListener('pointermove', (event) => {
    last = event;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const card = last.target instanceof Element ? last.target.closest(CARD) : null;
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${last.clientX - box.left}px`);
      card.style.setProperty('--my', `${last.clientY - box.top}px`);
    });
  }, { passive: true });
}
