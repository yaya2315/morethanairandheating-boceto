/* Equipo 3D del hero: se gira arrastrándolo con el dedo o el ratón.
   - De lado: gira completo (sin tope). Arriba/abajo: se inclina hasta ±24°.
   - Al soltar sigue girando con inercia y se frena solo; la inclinación vuelve
     despacio a su ángulo (la transición la hace unit3d.css).
   - En teléfonos, deslizar hacia arriba o abajo sigue moviendo la página
     (touch-action: pan-y): solo el gesto de lado gira el equipo.
   - Con "reducir movimiento" se puede girar igual, pero sin inercia.
   Escribe --drag-y / --drag-x (grados) en .unit3d; unit3d.css los suma al giro. */
const SPEED = 0.45;     // grados por píxel arrastrado
const MAX_TILT = 24;    // grados
const FRICTION = 0.94;  // por cuadro (60 fps)
const MAX_SPIN = 14;    // grados por cuadro como máximo al soltar

export function initUnitDrag() {
  const unit = document.querySelector('.unit3d');
  if (!unit) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  let spin = 0;
  let tilt = 0;
  let velocity = 0;
  let pointer = null;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let glide = 0;

  const write = () => {
    unit.style.setProperty('--drag-y', `${spin.toFixed(2)}deg`);
    unit.style.setProperty('--drag-x', `${tilt.toFixed(2)}deg`);
  };

  const stopGlide = () => {
    cancelAnimationFrame(glide);
    glide = 0;
  };

  unit.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    stopGlide();
    pointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = event.timeStamp;
    velocity = 0;
    unit.classList.add('is-dragging', 'was-dragged');
    try {
      unit.setPointerCapture(pointer);
    } catch {
      /* sin captura igual funciona mientras el dedo siga encima */
    }
  });

  unit.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    const dt = Math.max(1, event.timeStamp - lastT);
    spin += dx * SPEED;
    tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, tilt - dy * SPEED * 0.6));
    // Velocidad en grados por cuadro de 16 ms, suavizada para que la inercia no salte
    velocity = velocity * 0.6 + ((dx * SPEED) / dt) * 16 * 0.4;
    velocity = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, velocity));
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = event.timeStamp;
    write();
  });

  const release = (event) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (reduce.matches || Math.abs(velocity) < 0.2) {
      // Sin inercia: la inclinación vuelve a su ángulo con la transición del CSS
      unit.classList.remove('is-dragging');
      tilt = 0;
      write();
      return;
    }
    // Con inercia: el giro se frena y la inclinación vuelve a la par, cuadro a cuadro
    const step = () => {
      velocity *= FRICTION;
      spin += velocity;
      tilt *= 0.9;
      write();
      if (Math.abs(velocity) > 0.05 || Math.abs(tilt) > 0.1) {
        glide = requestAnimationFrame(step);
      } else {
        glide = 0;
        tilt = 0;
        write();
        unit.classList.remove('is-dragging');
      }
    };
    glide = requestAnimationFrame(step);
  };

  unit.addEventListener('pointerup', release);
  unit.addEventListener('pointercancel', release);
  // Sin menú del navegador ni arrastre de imagen al mantener presionado
  unit.addEventListener('contextmenu', (event) => event.preventDefault());
  unit.addEventListener('dragstart', (event) => event.preventDefault());
}
