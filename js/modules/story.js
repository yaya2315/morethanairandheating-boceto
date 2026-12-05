/* Historia al bajar (scrollytelling) del inicio. Estilos en css/sections/story.css.
   - Paso activo: el párrafo que cruza la "línea de lectura" (en computadora a la
     mitad de la pantalla; en teléfono justo debajo de la escena, que va arriba).
     Se marca con .is-active y se enciende su punto de avance.
   - --s en .story: el paso activo más cuánto ha pasado por la línea de lectura
     (0 → 5). La escena 3D lo usa para que cada pieza entre, se mueva y dé paso a
     la siguiente en el mismo orden del texto.
   - Con "reducir movimiento" --s salta al momento clave de cada paso.
   - Botones de aire (paso 5): frío o cálido. Cambian data-air de la sección, que
     colorea el aire de la escena y la tarjeta final de cotizar. Empieza en frío. */
const KEY_MOMENT = [0.5, 1.2, 2.95, 3.5, 4.7];

export function initStory() {
  const story = document.querySelector('[data-story]');
  if (!story) return;

  const steps = [...story.querySelectorAll('.story__step')];
  const dots = [...story.querySelectorAll('.story__dots li')];
  const visual = story.querySelector('.story__visual');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wide = window.matchMedia('(min-width: 60em)');
  let active = -1;
  let frame = 0;
  let visible = false;

  const readingLine = () => (wide.matches
    ? window.innerHeight * 0.5
    : visual.getBoundingClientRect().bottom + 48);

  function activate(index) {
    if (index === active) return;
    active = index;
    steps.forEach((step, i) => step.classList.toggle('is-active', i === index));
    dots.forEach((dot, i) => dot.classList.toggle('is-on', i === index));
  }

  function update() {
    frame = 0;
    const line = readingLine();
    let index = 0;
    steps.forEach((step, i) => {
      if (step.getBoundingClientRect().top <= line) index = i;
    });
    activate(index);

    let s;
    if (reduce.matches) {
      s = KEY_MOMENT[index];
    } else {
      const box = steps[index].getBoundingClientRect();
      s = index + Math.min(1, Math.max(0, (line - box.top) / (box.height * 0.9)));
    }
    story.style.setProperty('--s', s.toFixed(3));
  }

  const schedule = () => {
    if (!frame && visible) frame = requestAnimationFrame(update);
  };

  new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) schedule();
  }).observe(story);

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  activate(0);
  story.style.setProperty('--s', reduce.matches ? String(KEY_MOMENT[0]) : '0');

  initAirPick(story.closest('[data-air]'));
}

function initAirPick(section) {
  if (!section) return;
  const buttons = [...section.querySelectorAll('[data-air-pick]')];
  const set = (air) => {
    section.dataset.air = air;
    buttons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.airPick === air)));
  };
  // Empieza en aire frío (aire acondicionado); la persona puede cambiarlo
  set('cool');
  buttons.forEach((btn) => btn.addEventListener('click', () => set(btn.dataset.airPick)));
}
