/* Pantalla de carga: un aire acondicionado que se llena de abajo hacia arriba.
   El avance sigue etapas reales de la carga y se suaviza para que se mueva sin saltos:
     ~35 % el HTML ya llegó y este script corre
     ~55 % el documento terminó de leerse
     ~80 % las tipografías están listas
     100 % la página terminó de cargar (evento load)
   Entre etapas avanza muy despacio (hasta 92 %) para que nunca parezca trabada.
   Al llegar a 100 % la pantalla sube y se elimina.
   Pase lo que pase sale a los 4.5 s; como último recurso el CSS la oculta a los 5 s y el script del <head> libera el scroll. */
const TOP = 18;     // y (en el dibujo) donde termina el relleno completo
const BOTTOM = 196; // y donde empieza

export function initLoader() {
  const root = document.documentElement;
  const loader = document.querySelector('[data-loader]');
  if (!loader) {
    root.classList.remove('is-loading');
    return;
  }

  const clip = loader.querySelector('[data-ac-clip]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const paint = (p) => {
    if (!clip) return;
    const y = BOTTOM - (BOTTOM - TOP) * p;
    clip.setAttribute('y', y.toFixed(1));
    clip.setAttribute('height', (210 - y).toFixed(1));
  };

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    paint(1);
    root.classList.remove('is-loading');
    loader.classList.add('is-done');
    loader.setAttribute('aria-hidden', 'true');
    const remove = () => loader.remove();
    setTimeout(remove, 1200);
  };

  // Seguro para la entrada del hero (ver components/motion.css)
  setTimeout(() => root.classList.add('entrance-done'), 8000);

  // Tope: aunque algo externo (tipografías, red lenta) retrase la carga, la pantalla sale con su animación
  setTimeout(finish, 4500);

  let target = 0.35;
  let shown = 0;
  let loaded = document.readyState === 'complete';
  const raise = (value) => {
    target = Math.max(target, value);
  };

  if (document.readyState !== 'loading') raise(0.55);
  else document.addEventListener('DOMContentLoaded', () => raise(0.55), { once: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => raise(0.8));
  if (!loaded) {
    window.addEventListener('load', () => {
      loaded = true;
      raise(1);
    }, { once: true });
  } else {
    raise(1);
  }

  // Con "reducir movimiento" no se anima el llenado: aparece lleno y se va al cargar
  if (reduced) {
    paint(1);
    if (loaded) setTimeout(finish, 300);
    else window.addEventListener('load', () => setTimeout(finish, 300), { once: true });
    return;
  }

  paint(0);
  let last = performance.now();
  const tick = (now) => {
    if (finished) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!loaded) target = Math.min(0.92, target + dt * 0.03);
    shown += (target - shown) * (1 - Math.exp(-dt * 4));
    paint(shown);
    if (loaded && shown > 0.995) {
      finish();
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
