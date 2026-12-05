/* Scramble: los titulares y cifras gruesos aparecen "descifrándose".
   Cada letra muestra caracteres al azar (de su mismo tipo: mayúscula, minúscula o
   número, para que el ancho cambie poco) y se va fijando de izquierda a derecha
   hasta quedar el texto real. Es una animación calmada: dura entre 1,4 y 3 s
   según el largo, y al principio todo el texto se ve revuelto un momento.
   Cómo respeta el resto del sitio:
   - Traducción: se anima sobre el mismo nodo de texto, y si se cambia de idioma
     a mitad de la animación se termina al instante (evento beforelangchange de
     i18n.js), así el traductor nunca ve letras al azar.
   - Lectores de pantalla: mientras dura, el encabezado lleva aria-label con el
     texto real.
   - Diseño: se fija la altura del elemento mientras anima, para que nada salte.
   - "Reducir movimiento": no se anima; el texto aparece completo.
   - Se espera a que la pantalla de carga se vaya, y se repite cada vez que una
     sección vuelve a mostrarse, igual que la aparición de js/modules/reveal.js. */

// Solo los titulares de cada sección y las cifras grandes: si se anima todo, nada
// destaca. Los subtítulos (h3) y los títulos de las celdas aparecen sin efecto
const SELECTOR = [
  'main h1', 'main h2',
  '.bento__num', '.why__year',
].join(',');
// Largo máximo (en caracteres) de un texto que se anima: "1994", "Reviews",
// "Who you are hiring." sí; los titulares de dos líneas y las frases de las celdas, no
const MAX_CHARS = 24;
// Lo que no se anima: diálogos, avisos y el visor de fotos
const EXCLUDE = 'dialog, .consent, .viewer, [data-no-scramble]';

const POOLS = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digit: '0123456789',
};
const STEP_MS = 70; // cada cuánto cambian los caracteres al azar (más espaciado: se alcanzan a ver)

const running = new Map(); // elemento → { nodes, raf, settle }
const done = new WeakSet(); // elementos ya animados en esta visita a su sección

function poolOf(char) {
  if (/[0-9]/.test(char)) return POOLS.digit;
  if (char.toLowerCase() === char.toUpperCase()) return null; // espacio o signo: se queda igual
  return char === char.toUpperCase() ? POOLS.upper : POOLS.lower;
}

function randomLike(char) {
  const pool = poolOf(char);
  return pool ? pool[Math.floor(Math.random() * pool.length)] : char;
}

function textNodes(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let node = walker.nextNode();
  while (node) {
    if (node.nodeValue.trim()) nodes.push(node);
    node = walker.nextNode();
  }
  return nodes;
}

/** Termina una animación al instante dejando el texto real. */
function settle(el) {
  const job = running.get(el);
  if (!job) return;
  job.dead = true; // un cuadro ya pedido no debe volver a escribir texto viejo
  cancelAnimationFrame(job.raf);
  clearTimeout(job.timer);
  job.nodes.forEach(({ node, final }) => { node.nodeValue = final; });
  el.style.minHeight = '';
  if (job.labelled) el.removeAttribute('aria-label');
  running.delete(el);
}

function scramble(el) {
  settle(el);
  // Solo textos cortos: en frases largas las letras al azar se ven como ruido.
  // Se mide al animar (no al iniciar) porque el largo cambia con el idioma.
  if (el.textContent.replace(/\s+/g, ' ').trim().length > MAX_CHARS) return;
  const nodes = textNodes(el).map((node) => ({ node, final: node.nodeValue }));
  const letters = nodes.reduce((sum, { final }) => sum + [...final].filter((c) => poolOf(c)).length, 0);
  if (!letters) return;

  const duration = Math.min(3000, 1100 + letters * 40);
  // Primero todo el texto se ve revuelto un momento; luego cada letra se fija en su turno,
  // de izquierda a derecha, con un poco de azar
  const lead = duration * 0.2;
  let order = 0;
  nodes.forEach((entry) => {
    entry.chars = [...entry.final];
    entry.fixAt = entry.chars.map((c) => {
      if (!poolOf(c)) return 0;
      const at = lead + (order / letters) * duration * 0.58 + Math.random() * duration * 0.22;
      order += 1;
      return at;
    });
  });

  const height = el.offsetHeight;
  if (height) el.style.minHeight = `${height}px`;
  const labelled = /^H[1-6]$/.test(el.tagName) && !el.hasAttribute('aria-label');
  if (labelled) el.setAttribute('aria-label', nodes.map(({ final }) => final).join(' ').replace(/\s+/g, ' ').trim());

  const job = { nodes, labelled, raf: 0, timer: 0, dead: false };
  running.set(el, job);
  // Seguro: en una pestaña en segundo plano el navegador pausa los cuadros de animación;
  // este temporizador deja siempre el texto real, pase lo que pase
  job.timer = setTimeout(() => settle(el), duration + 300);
  const start = performance.now();
  let lastPaint = 0;

  const paint = (t) => {
    nodes.forEach((entry) => {
      entry.node.nodeValue = entry.chars.map((c, i) => (t >= entry.fixAt[i] ? c : randomLike(c))).join('');
    });
  };

  const frame = (now) => {
    if (job.dead) return;
    const t = now - start;
    if (t >= duration) {
      settle(el);
      return;
    }
    if (t - lastPaint >= STEP_MS) {
      lastPaint = t;
      paint(t);
    }
    job.raf = requestAnimationFrame(frame);
  };

  // Primer cuadro ya con letras al azar (si no, se vería el texto real un instante)
  paint(0);
  job.raf = requestAnimationFrame(frame);
}

/** Espera a que la pantalla de carga salga; las animaciones no corren detrás de ella. */
function whenReady(callback) {
  const root = document.documentElement;
  if (!root.classList.contains('is-loading')) {
    callback();
    return;
  }
  const timer = setInterval(() => {
    if (!root.classList.contains('is-loading')) {
      clearInterval(timer);
      callback();
    }
  }, 100);
}

export function initScramble() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) return;

  const targets = [...document.querySelectorAll(SELECTOR)].filter((el) => !el.closest(EXCLUDE));
  if (!targets.length) return;

  // Antes de traducir, cualquier animación en curso se termina: el traductor lee texto real
  document.addEventListener('beforelangchange', () => [...running.keys()].forEach(settle));

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const el = entry.target;
        if (entry.isIntersecting) {
          if (done.has(el)) return;
          done.add(el);
          whenReady(() => scramble(el));
        } else if (el.closest('[hidden]')) {
          // La sección se ocultó: la próxima vez que se muestre, vuelve a animar
          settle(el);
          done.delete(el);
        }
      });
    },
    { threshold: 0.35, rootMargin: '0px 0px -6% 0px' },
  );
  targets.forEach((el) => observer.observe(el));
}
