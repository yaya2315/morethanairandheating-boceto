/* Encabezado: sombra al hacer scroll, menú móvil y enlace activo */
export function initHeader() {
  const header = document.querySelector('[data-header]');
  const nav = document.querySelector('[data-nav]');
  const toggle = document.querySelector('[data-menu-toggle]');
  if (!header) return;

  // El aviso de boceto ocupa altura arriba: se mide para que el hero quepa justo
  const note = document.querySelector('.preview-note');
  const syncNote = () => document.documentElement.style.setProperty('--note-h', `${note ? note.offsetHeight : 0}px`);
  syncNote();
  if (note) new ResizeObserver(syncNote).observe(note);

  // Sombra cuando la página ya no está arriba
  const sentinel = document.createElement('div');
  sentinel.setAttribute('aria-hidden', 'true');
  sentinel.style.cssText = 'position:absolute;top:0;height:1px;width:1px;';
  document.body.prepend(sentinel);
  new IntersectionObserver(([entry]) => {
    header.classList.toggle('is-scrolled', !entry.isIntersecting);
  }).observe(sentinel);

  // Menú móvil
  if (nav && toggle) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      nav.dataset.open = String(open);
    };

    toggle.addEventListener('click', () => {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });

    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (toggle.getAttribute('aria-expanded') === 'true' && !header.contains(event.target)) {
        setOpen(false);
      }
    });

    // Con teclado: si el foco sale del encabezado (Tab después del último enlace), el menú se cierra
    header.addEventListener('focusout', (event) => {
      if (toggle.getAttribute('aria-expanded') === 'true' && event.relatedTarget && !header.contains(event.relatedTarget)) {
        setOpen(false);
      }
    });

    // Al pasar a escritorio, el panel se cierra
    window.matchMedia('(min-width: 64em)').addEventListener('change', () => setOpen(false));
  }

  // Barra de credenciales en móvil: se esconde al bajar y vuelve al subir.
  // Solo cambia una clase; el movimiento suave lo hace el CSS (top con transición),
  // así la página no salta y el cambio nunca es brusco.
  const mobile = window.matchMedia('(max-width: 63.99em)');
  let lastY = window.scrollY;
  let ticking = false;
  const THRESHOLD = 10;

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;
      if (!mobile.matches || y < 80 || header.querySelector('[data-nav][data-open="true"]')) {
        header.classList.remove('is-compact');
        lastY = y;
      } else if (Math.abs(delta) > THRESHOLD) {
        header.classList.toggle('is-compact', delta > 0);
        lastY = y;
      }
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
}
