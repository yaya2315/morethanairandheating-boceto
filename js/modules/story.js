/* Historia al bajar (scrollytelling) del inicio. Estilos en css/sections/story.css.
   - Paso activo: el párrafo que cruza la "línea de lectura" (en computadora a
     la mitad de la pantalla; en teléfono justo debajo de la escena, que va arriba). Se marca con .is-active
     y se enciende su escena (.scene.is-on) y su punto de avance.
   - Avance: mientras la sección está en pantalla, en cada cuadro se calcula
     cuánto ha pasado el paso activo por la línea de lectura (0 → 1) y se
     escribe en --p de su escena. Cada escena guarda su último valor, así al
     salir no "rebobina".
   - Con "reducir movimiento" solo se cambia de escena (el CSS fija --p en 1). */
export function initStory() {
  const story = document.querySelector('[data-story]');
  if (!story) return;

  const steps = [...story.querySelectorAll('.story__step')];
  const scenes = [...story.querySelectorAll('[data-scene]')];
  const dots = [...story.querySelectorAll('.story__dots li')];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wide = window.matchMedia('(min-width: 60em)');
  let active = -1;
  let frame = 0;
  let visible = false;

  const visual = story.querySelector('.story__visual');
  const readingLine = () => (wide.matches
    ? window.innerHeight * 0.5
    : visual.getBoundingClientRect().bottom + 48);

  function activate(index) {
    if (index === active) return;
    active = index;
    steps.forEach((step, i) => step.classList.toggle('is-active', i === index));
    scenes.forEach((scene, i) => scene.classList.toggle('is-on', i === index));
    dots.forEach((dot, i) => dot.classList.toggle('is-on', i === index));
  }

  function update() {
    frame = 0;
    const line = readingLine();
    // El último paso cuya parte de arriba ya pasó la línea de lectura
    let index = 0;
    steps.forEach((step, i) => {
      if (step.getBoundingClientRect().top <= line) index = i;
    });
    activate(index);

    if (reduce.matches) return;
    const box = steps[index].getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, (line - box.top) / (box.height * 0.85)));
    scenes[index]?.style.setProperty('--p', progress.toFixed(3));
  }

  const schedule = () => {
    if (!frame && visible) frame = requestAnimationFrame(update);
  };

  // Solo se escucha el desplazamiento mientras la historia está en pantalla
  new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) schedule();
  }).observe(story);

  // Al entrar, cada escena empieza desde 0 (las piezas aparecen al bajar)
  if (!reduce.matches) scenes.forEach((scene) => scene.style.setProperty('--p', '0'));

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  activate(0);
}
