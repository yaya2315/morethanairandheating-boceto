/* Respuesta al tocar (web y panel): lo que se presiona se hunde un poco y, al
   soltar, vuelve con un rebote suave. Funciona igual con el dedo y con el ratón.
   - Usa clases (is-pressed / is-released) en vez de :active porque en iPhone
     :active no se activa con el dedo, y así el rebote se ve también al soltar.
   - Los botones .btn y las opciones .choice ya tienen su efecto en motion.css.
   - Con "reducir movimiento" no hace nada (lo controla press.css). */
const PRESSABLE = [
  // Web
  '.qf__opt', '.qf__next', '.qf__back', '.jobs__btn', '.nav__link', '.menu-toggle',
  '.header__call', '.header__quote', '.footer__link-btn', '.send-dialog__cancel',
  '.send-dialog__options a', '.qf-answers__chip', '.air-pick__btn', '.thermo__mode',
  '.mobile-bar a', '.contact-item a', '.bento__cell--link', '.work__grid button',
  // Panel
  '.admin-tab', '.admin-chip', '.admin-link', '.admin-eye', '.admin-file',
  '.admin-lang button', '.admin-more', '.social-card__open', '.social-card__done',
  '.social-show-done', '.admin-media__thumb', '.admin-slot__preview',
].join(',');

export function initPress() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let current = null;

  const release = () => {
    if (!current) return;
    const el = current;
    current = null;
    el.classList.remove('is-pressed');
    el.classList.add('is-released');
    el.addEventListener('animationend', () => el.classList.remove('is-released'), { once: true });
    setTimeout(() => el.classList.remove('is-released'), 600);
  };

  document.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const el = event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
    if (!el || el.matches(':disabled, [aria-disabled="true"]')) return;
    release();
    current = el;
    el.classList.remove('is-released');
    el.classList.add('is-pressed');
  }, { passive: true });

  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  // Si el dedo se va a desplazar la página, se suelta sin esperar
  document.addEventListener('scroll', release, { passive: true, capture: true });
  // En iPhone, :active de .btn solo funciona si la página escucha el toque
  document.addEventListener('touchstart', () => {}, { passive: true });
}
