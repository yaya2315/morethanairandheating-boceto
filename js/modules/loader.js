/* Pantalla de carga.
   Se muestra hasta que la página termine de cargar y haya pasado un mínimo
   (para que el anillo alcance a llenarse). Después sube y se elimina.
   Si algo falla, el CSS la oculta sola a los 5 s y el script del <head> libera el scroll. */
const MIN_VISIBLE_MS = 1100;

export function initLoader() {
  const root = document.documentElement;
  const loader = document.querySelector('[data-loader]');
  if (!loader) {
    root.classList.remove('is-loading');
    return;
  }

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    root.classList.remove('is-loading');
    loader.classList.add('is-done');
    loader.setAttribute('aria-hidden', 'true');
    const remove = () => loader.remove();
    loader.addEventListener('transitionend', remove, { once: true });
    setTimeout(remove, 1300);
  };

  const whenReady = () => setTimeout(finish, Math.max(0, MIN_VISIBLE_MS - performance.now()));

  if (document.readyState === 'complete') whenReady();
  else window.addEventListener('load', whenReady, { once: true });
}
