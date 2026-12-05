/* Historia al bajar (scrollytelling) del inicio. Estilos en css/sections/story.css.
   - Paso activo: el párrafo que cruza la "línea de lectura" (en computadora a la
     mitad de la pantalla; en teléfono justo debajo de la escena, que va arriba).
     Se marca con .is-active y se enciende su punto de avance.
   - --s en .story: el paso activo más cuánto ha pasado por la línea de lectura
     (0 → 5). Antes del paso 1 va de -1 a 0 (solo entra el techo; nada se adelanta). La escena 3D lo usa para que cada pieza entre, se mueva y dé paso a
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

  const list = story.querySelector('.story__steps');

  /* Teléfono: escena y texto quedan fijos; --s sale del recorrido de .story
     (un tramo por paso). Antes de fijarse va de -1 a 0 (entra el techo). */
  function mobileProgress() {
    const box = story.getBoundingClientRect();
    const travel = box.height - visual.offsetHeight - list.offsetHeight;
    // Cuánto ha pasado la sección por encima de donde se fija la escena (bajo el encabezado)
    const done = parseFloat(getComputedStyle(visual).top) - box.top;
    if (done < 0) return Math.max(-1, done / (window.innerHeight * 0.45));
    return Math.min(5, (done / Math.max(1, travel)) * 5);
  }

  function update() {
    frame = 0;
    if (!wide.matches) {
      const s = reduce.matches ? null : mobileProgress();
      const raw = s === null ? mobileProgressIndex() : s;
      const index = Math.min(steps.length - 1, Math.max(0, Math.floor(raw)));
      activate(index);
      story.style.setProperty('--s', (reduce.matches ? KEY_MOMENT[index] : s).toFixed(3));
      return;
    }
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
      if (index === 0 && box.top > line) {
        // Todavía no empieza el paso 1: de -1 a 0 mientras se acerca (entra el techo)
        s = -Math.min(1, (box.top - line) / (window.innerHeight * 0.45));
      } else {
        s = index + Math.min(1, Math.max(0, (line - box.top) / (box.height * 0.9)));
      }
    }
    story.style.setProperty('--s', s.toFixed(3));
  }

  // Con "reducir movimiento" en teléfono: el paso sale igual del recorrido
  function mobileProgressIndex() {
    const box = story.getBoundingClientRect();
    const travel = box.height - visual.offsetHeight - list.offsetHeight;
    const done = parseFloat(getComputedStyle(visual).top) - box.top;
    return Math.min(4.999, Math.max(0, (done / Math.max(1, travel)) * 5));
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
  story.style.setProperty('--s', reduce.matches ? String(KEY_MOMENT[0]) : '-1');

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
