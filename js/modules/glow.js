/* Efectos que siguen al cursor (solo con ratón y sin "reducir movimiento"):
   - Brillo en las celdas con enlace (bento de Inicio y Servicios): escribe la
     posición del cursor en --mx / --my; lo pinta bento.css (.bento__cell--link::after).
   - Inclinación de los equipos flotantes de "Trabajo real": escribe --rx / --ry
     (grados) y proof.css gira la escena hacia el cursor. En la escena fija los
     tres pasos están encimados, así que el valor va en la fila entera y lo
     heredan los tres.
   En teléfonos no hay cursor que seguir. */
const CARD = '.bento__cell--link';
const FLOAT = '.proof__media--float';
const MAX_TILT = 7; // grados

function tiltTarget(media) {
  return media.closest('.proof__stage')?.querySelector('.proof__steps') || media;
}

export function initGlow() {
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!canHover.matches || reduce.matches) return;

  let frame = 0;
  let last = null;
  let tilted = null;

  const resetTilt = () => {
    if (!tilted) return;
    tilted.style.removeProperty('--rx');
    tilted.style.removeProperty('--ry');
    tilted = null;
  };

  document.addEventListener('pointermove', (event) => {
    last = event;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const el = last.target instanceof Element ? last.target : null;

      const card = el?.closest(CARD);
      if (card) {
        const box = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${last.clientX - box.left}px`);
        card.style.setProperty('--my', `${last.clientY - box.top}px`);
      }

      const media = el?.closest(FLOAT);
      if (!media) {
        resetTilt();
        return;
      }
      const box = media.getBoundingClientRect();
      const x = (last.clientX - box.left) / box.width - 0.5; // -0.5 … 0.5
      const y = (last.clientY - box.top) / box.height - 0.5;
      const target = tiltTarget(media);
      if (tilted && tilted !== target) resetTilt();
      tilted = target;
      target.style.setProperty('--ry', `${(x * 2 * MAX_TILT).toFixed(2)}deg`);
      target.style.setProperty('--rx', `${(-y * 2 * MAX_TILT).toFixed(2)}deg`);
    });
  }, { passive: true });

  document.addEventListener('pointerleave', resetTilt);
}
