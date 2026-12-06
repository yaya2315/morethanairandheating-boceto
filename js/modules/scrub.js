/* Avance al bajar para las escenas repartidas por la página (scrollytelling).
   Cada elemento con [data-scrub] recibe --p (0 → 1) según su posición:
   - data-scrub="exit": 0 mientras está arriba del todo, 1 cuando ya salió por
     arriba (para el hero, que se ve desde el principio).
   - data-scrub="through": 0 cuando entra por abajo, 1 cuando sale por arriba
     (para la tira de fotos, que avanza de lado mientras cruza la pantalla).
   - data-scrub (por defecto): 0 cuando su parte de arriba entra por abajo de la
     pantalla, 1 cuando llega a ~35 % desde arriba. Así la escena se arma
     mientras se lee y queda completa antes de irse.
   Solo se calcula para los que están en pantalla. Con "reducir movimiento" no
   se escribe nada y el CSS muestra cada escena completa (--p: 1). */
export function initScrub() {
  const items = [...document.querySelectorAll('[data-scrub]')];
  if (!items.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    items.forEach((el) => el.style.setProperty('--p', '1'));
    return;
  }

  const visible = new Set();
  let frame = 0;

  const progress = (el) => {
    const box = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const mode = el.dataset.scrub;
    const p = mode === 'exit'
      ? -box.top / Math.max(1, box.height)
      : mode === 'through'
        ? (vh - box.top) / (vh + box.height)
        : (vh - box.top) / (vh * 0.65);
    return Math.min(1, Math.max(0, p));
  };

  function update() {
    frame = 0;
    visible.forEach((el) => el.style.setProperty('--p', progress(el).toFixed(3)));
  }

  const schedule = () => {
    if (!frame && visible.size) frame = requestAnimationFrame(update);
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    });
    schedule();
  });

  items.forEach((el) => {
    el.style.setProperty('--p', String(progress(el)));
    observer.observe(el);
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
}
