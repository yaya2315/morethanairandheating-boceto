/* Formulario breve, paso a paso.
   Cuatro preguntas con botones (qué necesita, qué tan pronto, ciudad, cómo
   contactarle) y al final solo el nombre y el teléfono o el correo, según cómo
   prefiera que le contacten.
   - Al tocar una opción con el dedo o el ratón avanza solo. Con teclado, las
     flechas cambian la opción sin avanzar; Enter o "Next" pasan al siguiente.
   - Sin JS (o si algo falla antes de iniciar) se ven todas las preguntas juntas.
   - El sitio no guarda los datos: al enviar se abre el mensaje ya escrito en el
     medio que eligió en el paso 4 (WhatsApp, correo o mensaje de texto) para que
     lo mande. Solo si no hay forma directa (Llamada o Texto desde una
     computadora) aparece el diálogo para elegir WhatsApp o correo. */
import { SITE } from '../config.js';
import { goTo } from './router.js';
import { t } from './i18n.js';
import { cleanText } from './sanitize.js';
import { setFieldError, setStatus, clearStatus, focusFirstInvalid, looksLikeSpam, validateOnBlur, flash, isPersonName, lettersOnly } from './form-utils.js';

// Pregunta de cada paso (name del grupo de botones) y su mensaje si falta
const STEPS = [
  { name: 'need', error: () => t('Choose what you need.') },
  { name: 'when', error: () => t('Choose how soon you need us.') },
  { name: 'city', error: () => t('Choose your city.') },
  { name: 'contactBy', error: () => t('Choose how we should contact you.') },
];

// Enlaces "Request an estimate" de cada servicio → opción del paso 1
const LINK_TO_NEED = {
  Installation: 'New system or replacement',
  Sales: 'New system or replacement',
  Retrofits: 'New system or replacement',
  Service: 'Maintenance',
};

// Cada función devuelve el mensaje de error, o '' si el campo está bien
const VALIDATORS = {
  name: (field) => (isPersonName(field.value) ? '' : t('Enter your name using letters only.')),
  phone: (field) => {
    if (foreignCode(field.value)) return t('We only accept US phone numbers (+1).');
    return usDigits(field.value) ? '' : t('Enter a US phone number: 10 digits with area code.');
  },
  email: (field) => (field.value.trim() && field.checkValidity() ? '' : t('Enter a valid email.')),
};

const wantsEmail = (form) => form.elements.contactBy.value === 'Email';

/* Teléfono: solo EE. UU. (+1 fijo al lado del campo).
   - Se aceptan 10 dígitos (código de área + número), con o sin el 1 delante.
   - Si escribe otro código de país (+503, +52…) se rechaza.
   - Código de área y central no empiezan en 0 ni 1 (regla de los números de EE. UU.). */
function foreignCode(value) {
  const raw = value.trim();
  return raw.startsWith('+') && !/^\+\s*1(\D|$)/.test(raw);
}

function usDigits(value) {
  if (foreignCode(value)) return null;
  let d = value.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : null;
}

/** (602) 555-0123 mientras escribe (solo si no puso un código de país). */
function formatUs(value) {
  if (value.trim().startsWith('+')) return value;
  let d = value.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Error compartido de un grupo de botones. */
function setGroupError(form, name, message) {
  form.querySelectorAll(`input[name="${name}"]`).forEach((radio) => {
    if (message) radio.setAttribute('aria-invalid', 'true');
    else radio.removeAttribute('aria-invalid');
  });
  const errorEl = form.querySelector(`#qf-${name}-error`);
  if (errorEl) errorEl.textContent = message || '';
  // Sin respuesta: los botones vibran (cada vez que se intenta seguir)
  if (message) flash(form.querySelector(`input[name="${name}"]`)?.closest('.qf__options'), 'bad');
}

/** El texto visible de la opción elegida (ya traducido). */
function choiceLabel(form, name) {
  const radio = form.querySelector(`input[name="${name}"]:checked`);
  if (!radio) return '';
  return form.querySelector(`label[for="${radio.id}"]`).textContent.trim();
}

/** Muestra el campo de teléfono o el de correo según cómo prefiere que le contacten. */
function syncContactField(form) {
  const email = wantsEmail(form);
  form.querySelector('[data-qf-field="phone"]').hidden = email;
  form.querySelector('[data-qf-field="email"]').hidden = !email;
}

/** El mensaje que recibe el negocio, en el idioma del cliente. */
function buildMessage(form) {
  const { name, phone, email, interest } = form.elements;
  const lines = [
    t('Hello, I would like to request an estimate.'),
    '',
    `${t('I need')}: ${choiceLabel(form, 'need')}`,
  ];
  if (interest.value) lines.push(`${t('Service')}: ${t(interest.value)}`);
  lines.push(
    `${t('When')}: ${choiceLabel(form, 'when')}`,
    `${t('City')}: ${choiceLabel(form, 'city')}`,
    `${t('Contact me by')}: ${choiceLabel(form, 'contactBy')}`,
    `${t('Name')}: ${cleanText(name.value, 80)}`,
  );
  if (wantsEmail(form)) lines.push(`${t('Email')}: ${cleanText(email.value, 120)}`);
  else {
    const d = usDigits(phone.value) || '';
    lines.push(`${t('Phone')}: +1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`);
  }
  return lines.join('\n');
}

// Enlaces que abren el mensaje ya escrito en cada medio
const LINKS = {
  whatsapp: (text) => `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(text)}`,
  email: (text) => `mailto:${SITE.email}?subject=${encodeURIComponent(SITE.emailSubject)}&body=${encodeURIComponent(text)}`,
  // "?&body=" funciona igual en iPhone y Android
  sms: (text) => `sms:+${SITE.whatsappNumber}?&body=${encodeURIComponent(text)}`,
};

const STATUS = {
  whatsapp: () => t('Your message opened in WhatsApp. Press send there to finish.'),
  email: () => t('Your message opened in your email app. Send it there to finish.'),
  sms: () => t('Your message opened in your messages app. Press send there to finish.'),
};

// Teléfono (puede mandar mensajes de texto); en computadora no hay app de SMS
const canText = () => window.matchMedia('(pointer: coarse)').matches && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/**
 * Medio de envío según lo que eligió en el paso 4, sin volver a preguntar:
 * WhatsApp → WhatsApp; Correo → correo; Llamada o Mensaje de texto → mensaje
 * de texto al negocio (en el teléfono). Si no hay forma directa (Llamada o
 * Texto desde una computadora) devuelve null y se muestra el diálogo.
 */
function directMethod(form) {
  const by = form.elements.contactBy.value;
  if (by === 'WhatsApp') return 'whatsapp';
  if (by === 'Email') return 'email';
  if ((by === 'Call' || by === 'Text message') && canText()) return 'sms';
  return null;
}

/** Abre el medio con el mensaje ya escrito. WhatsApp en otra pestaña; correo y SMS en su app. */
function openLink(method, text) {
  const url = LINKS[method](text);
  if (method === 'whatsapp') window.open(url, '_blank', 'noopener');
  else window.location.href = url;
}

const CHANNEL = { whatsapp: 'WhatsApp', email: () => t('Email'), sms: () => t('Text message') };

/** Lo que se mandó, renglón por renglón (para la confirmación). */
function sentRows(form) {
  const rows = [
    [t('I need'), choiceLabel(form, 'need')],
    [t('When'), choiceLabel(form, 'when')],
    [t('City'), choiceLabel(form, 'city')],
    [t('Contact me by'), choiceLabel(form, 'contactBy')],
    [t('Name'), cleanText(form.elements.name.value, 80)],
  ];
  if (wantsEmail(form)) rows.push([t('Email'), cleanText(form.elements.email.value, 120)]);
  else {
    const d = usDigits(form.elements.phone.value) || '';
    rows.push([t('Phone'), `+1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`]);
  }
  return rows;
}

/** Confirmación con detalle: por dónde salió, qué dice y qué sigue. */
function renderReceipt(form, method) {
  const box = form.querySelector('[data-qf-receipt]');
  if (!box) return;
  const channel = typeof CHANNEL[method] === 'function' ? CHANNEL[method]() : CHANNEL[method];
  const h = document.createElement('p');
  h.className = 'qf-receipt__title';
  h.textContent = t('Your request is ready to send');
  const via = document.createElement('p');
  via.className = 'qf-receipt__via';
  via.textContent = STATUS[method]();
  const dl = document.createElement('dl');
  dl.className = 'qf-receipt__list';
  for (const [k, v] of sentRows(form)) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    row.append(dt, dd);
    dl.append(row);
  }
  const nextTitle = document.createElement('p');
  nextTitle.className = 'qf-receipt__next-title';
  nextTitle.textContent = t('What happens next');
  const next = document.createElement('ol');
  next.className = 'qf-receipt__next';
  [
    t('Press send in {channel} to finish.', { channel }),
    t('We reply by phone, WhatsApp or email.'),
    t('Depending on your location, a technician can typically arrive within 1 to 4 hours.'),
    t('Your estimate is free and provided on the spot.'),
  ].forEach((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    next.append(li);
  });
  box.replaceChildren(h, via, dl, nextTitle, next);
  box.hidden = false;
  box.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** Confirmación después de abrir el mensaje: palomita en el botón y resumen con detalle. */
function initDone(form) {
  const submit = form.querySelector('[type="submit"]');
  let doneTimer = 0;
  return function done(method) {
    // Palomita en el botón unos segundos (buttons.css, data-done)
    clearTimeout(doneTimer);
    submit?.setAttribute('data-done', '');
    doneTimer = setTimeout(() => submit?.removeAttribute('data-done'), 2800);
    setStatus(form, 'success', '');
    renderReceipt(form, method);
    document.dispatchEvent(new CustomEvent('quote:sent', { detail: { service: form.elements.need.value, method } }));
  };
}

/** Diálogo para elegir WhatsApp o correo (solo si no hay un medio directo). */
function initSendDialog(form, done) {
  const dialog = document.querySelector('[data-send-dialog]');
  if (!dialog) return null;
  const whatsapp = dialog.querySelector('[data-send="whatsapp"]');
  const email = dialog.querySelector('[data-send="email"]');

  const chosen = (method) => {
    dialog.close();
    done(method);
  };
  whatsapp.addEventListener('click', () => chosen('whatsapp'));
  email.addEventListener('click', () => chosen('email'));
  dialog.querySelector('[data-send-cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  return function open() {
    const text = buildMessage(form);
    whatsapp.href = LINKS.whatsapp(text);
    email.href = LINKS.email(text);
    dialog.showModal();
    whatsapp.focus();
  };
}

/** Pasos: muestra uno a la vez, con barra de avance y botones Atrás / Siguiente. */
function initSteps(form) {
  const steps = [...form.querySelectorAll('[data-qf-step]')];
  const count = form.querySelector('[data-qf-count]');
  const bar = form.querySelector('[data-qf-bar]');
  const back = form.querySelector('[data-qf-back]');
  const next = form.querySelector('[data-qf-next]');
  const send = form.querySelector('[data-qf-send]');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let advanceTimer = 0;

  form.classList.add('is-stepped');
  const answers = form.querySelector('[data-qf-answers]');

  /* Respuestas elegidas: una etiqueta por paso respondido; al tocarla vuelve a ese paso */
  function renderAnswers() {
    if (!answers) return;
    const labels = [t('I need'), t('When'), t('City'), t('Contact me by')];
    const items = STEPS.map((s, i) => [i, labels[i], choiceLabel(form, s.name)]).filter(([, , v]) => v);
    answers.replaceChildren(...items.map(([i, k, v]) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'qf-answers__chip';
      b.setAttribute('aria-label', t('{label}: {value}. Change', { label: k, value: v }));
      const kEl = document.createElement('span');
      kEl.className = 'qf-answers__k';
      kEl.textContent = k;
      const vEl = document.createElement('span');
      vEl.className = 'qf-answers__v';
      vEl.textContent = v;
      b.append(kEl, vEl);
      b.addEventListener('click', () => show(i, { dir: -1 }));
      li.append(b);
      return li;
    }));
    answers.hidden = items.length === 0;
  }
  document.addEventListener('langchange', renderAnswers);

  const updateCount = () => {
    count.textContent = t('Step {n} of {total}', { n: current + 1, total: steps.length });
  };
  // Al cambiar de idioma, el contador se vuelve a escribir en el idioma nuevo
  document.addEventListener('langchange', updateCount);

  function show(index, { focus = true, dir = 1 } = {}) {
    current = Math.max(0, Math.min(index, steps.length - 1));
    steps.forEach((step, i) => {
      step.hidden = i !== current;
    });
    const step = steps[current];
    step.dataset.dir = dir > 0 ? 'next' : 'back';
    // Reinicia la animación de entrada del paso
    step.classList.remove('is-entering');
    void step.offsetWidth;
    step.classList.add('is-entering');

    const last = current === steps.length - 1;
    back.hidden = current === 0;
    next.hidden = last;
    send.hidden = !last;
    updateCount();
    bar.style.transform = `scaleX(${(current + 1) / steps.length})`;

    if (focus) {
      const target = step.querySelector('input:checked') || step.querySelector('input');
      target?.focus({ preventScroll: true });
    }
  }

  /** Revisa que el paso actual tenga respuesta; si no, muestra el error. */
  function answered(index) {
    const { name, error } = STEPS[index];
    const ok = Boolean(form.elements[name].value);
    setGroupError(form, name, ok ? '' : error());
    return ok;
  }

  function goNext() {
    if (!answered(current)) {
      form.querySelector(`input[name="${STEPS[current].name}"]`)?.focus({ preventScroll: true });
      return;
    }
    show(current + 1);
  }

  back.addEventListener('click', () => show(current - 1, { dir: -1 }));
  next.addEventListener('click', goNext);

  // Con el dedo o el ratón: al elegir, avanza solo (una pausa breve deja ver la selección).
  // En el último paso, elegir cómo contactarle muestra los campos y lleva el foco al nombre.
  form.addEventListener('click', (event) => {
    const label = event.target.closest('.qf__opt');
    if (!label || event.detail === 0) return; // detail 0: lo activó el teclado
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => {
      if (current < steps.length - 1) show(current + 1);
      else form.elements.name.focus();
    }, reduce.matches ? 0 : 320);
  });

  // Enter sobre una opción: siguiente paso (no envía el formulario antes de tiempo)
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !event.target.matches('.qf__step input[type="radio"]')) return;
    event.preventDefault();
    if (current < steps.length - 1) goNext();
    else form.elements.name.focus();
  });

  form.addEventListener('change', (event) => {
    const step = STEPS.find((s) => s.name === event.target.name);
    if (step) setGroupError(form, step.name, '');
    if (event.target.name === 'contactBy') syncContactField(form);
    if (step) renderAnswers();
    const receipt = form.querySelector('[data-qf-receipt]');
    if (receipt) receipt.hidden = true;
  });

  show(0, { focus: false });
  return { show, answered, get current() { return current; } };
}

/**
 * Enlaces "Request an estimate": llevan al formulario y, si traen un servicio
 * que corresponde a una opción, la dejan marcada y pasan al paso 2.
 */
function initQuoteLinks(form, steps) {
  document.querySelectorAll('[data-quote-service]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const service = link.dataset.quoteService;
      form.elements.interest.value = service || '';
      const need = LINK_TO_NEED[service];
      const radio = need && form.querySelector(`input[name="need"][value="${CSS.escape(need)}"]`);
      if (radio) {
        radio.checked = true;
        setGroupError(form, 'need', '');
      }
      goTo('#contact').then(() => {
        form.scrollIntoView({ block: 'start', behavior: 'smooth' });
        steps.show(radio ? 1 : 0);
      });
    });
  });
}

export function initQuoteForm() {
  const form = document.querySelector('[data-quote-form]');
  if (!form) return;

  const startedAt = Date.now();
  const done = initDone(form);
  const openSend = initSendDialog(form, done);
  const steps = initSteps(form);
  initQuoteLinks(form, steps);
  validateOnBlur(form, VALIDATORS);

  // Teléfono: le da formato (602) 555-0123 mientras escribe
  lettersOnly(form.elements.name);

  form.elements.phone.addEventListener('input', (event) => {
    const field = event.target;
    const atEnd = field.selectionStart === field.value.length;
    const next = formatUs(field.value);
    if (next !== field.value && atEnd) field.value = next;
  });

  // Quita el error en cuanto la persona corrige el campo
  form.addEventListener('input', (event) => {
    const field = event.target;
    const check = VALIDATORS[field.name];
    if (check && field.getAttribute('aria-invalid') === 'true' && !check(field)) {
      setFieldError(field, '');
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearStatus(form);

    // Una pregunta sin responder: vuelve a ese paso
    const missing = STEPS.findIndex((_, i) => !steps.answered(i));
    if (missing !== -1) {
      steps.show(missing);
      return;
    }

    const fields = ['name', wantsEmail(form) ? 'email' : 'phone'];
    let valid = true;
    fields.forEach((name) => {
      const message = VALIDATORS[name](form.elements[name]);
      setFieldError(form.elements[name], message);
      if (message) valid = false;
    });
    if (!valid) {
      focusFirstInvalid(form);
      return;
    }

    // Bot detectado: no se abre nada
    if (looksLikeSpam(form, '_gotcha', startedAt)) return;

    // Ya eligió cómo contactarle: se abre ese medio directo, sin volver a preguntar
    const method = directMethod(form) || (openSend ? null : 'whatsapp');
    if (method) {
      openLink(method, buildMessage(form));
      done(method);
    } else {
      openSend();
    }
  });
}
