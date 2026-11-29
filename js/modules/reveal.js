/* Aparición al entrar en pantalla.
   Los elementos [data-reveal] se muestran con un fundido y un ligero ascenso,
   escalonados por su posición entre hermanos. Al cambiar de sección se
   vuelven a preparar para que la nueva vista también aparezca animada.
   Si algo falla, un temporizador de seguridad muestra todo igual. */
export function initReveal() {
  const items = [...document.querySelectorAll('[data-reveal]')];
  if (!items.length) return;

  // Retraso escalonado: según el lugar entre hermanos con data-reveal
  items.forEach((item) => {
    const siblings = [...item.parentElement.children].filter((el) => el.hasAttribute('data-reveal'));
    item.style.setProperty('--i', String(Math.min(siblings.indexOf(item), 7)));
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const el = entry.target;
        if (entry.isIntersecting) {
          el.classList.add('is-in');
        } else if (el.closest('[hidden]')) {
          // La vista se ocultó: se prepara de nuevo para la próxima entrada
          el.classList.remove('is-in');
        }
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
  );
  items.forEach((item) => observer.observe(item));

  // Red de seguridad: nada se queda invisible
  setTimeout(() => {
    document.querySelectorAll('[data-reveal]').forEach((el) => {
      if (!el.closest('[hidden]')) el.classList.add('is-in');
    });
  }, 4500);
}
