/* Pantalla de carga (la misma del panel): el logo se arma y la barra avanza.
   El avance sigue etapas reales de la carga y se suaviza para que se mueva sin saltos:
     ~35 % el HTML ya llegó y este script corre
     ~55 % el documento terminó de leerse
     ~80 % las tipografías están listas
     100 % la página terminó de cargar (evento load)
   Entre etapas avanza muy despacio (hasta 92 %) para que nunca parezca trabada.
   Al llegar a 100 % (y tras ~1.2 s, para que se vea armarse el logo) la barra
   se llena, el contenido sube y la pantalla se levanta como cortina.
   Pase lo que pase sale a los 4.5 s; como último recurso el CSS la oculta a los 5 s y el script del <head> libera el scroll. */
const MIN_MS = 1200; // tiempo mínimo en pantalla (desde que empezó a cargar la página)

export function initLoader() {
  const root = document.documentElement;
  const loader = document.querySelector('[data-loader]');
  if (!loader) {
    root.classList.remove('is-loading');
    return;
  }

  const bar = loader.querySelector('[data-loader-bar]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const paint = (p) => {
    if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
  };

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    paint(1);
    // Una pausa breve deja ver la barra llena antes de que suba la cortina
    setTimeout(() => {
      root.classList.remove('is-loading');
      loader.classList.add('is-done');
      loader.setAttribute('aria-hidden', 'true');
      setTimeout(() => loader.remove(), 1100);
    }, reduced ? 0 : 160);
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
    // El primer cuadro puede traer una hora anterior a "last": nunca negativo
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!loaded) target = Math.min(0.92, target + dt * 0.03);
    shown = Math.min(1, Math.max(shown, shown + (target - shown) * (1 - Math.exp(-dt * 4))));
    paint(shown);
    if (loaded && shown > 0.995 && now >= MIN_MS) {
      finish();
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
