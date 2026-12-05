/* Formulario de cotización: validación, preselección de servicio y envío.
   El sitio no guarda los datos: al enviar, el cliente elige WhatsApp o correo
   y se le abre el mensaje ya escrito para que lo mande desde su teléfono o
   su correo. Así la solicitud llega directo al negocio. */
import { SITE } from '../config.js';
import { goTo } from './router.js';
import { t } from './i18n.js';
import { cleanText } from './sanitize.js';
import { setFieldError, setStatus, clearStatus, focusFirstInvalid, looksLikeSpam, validateOnBlur } from './form-utils.js';

const MESSAGES = {
  get service() {
    return t('Choose the service you need.');
  },
};

// Cada función devuelve el mensaje de error, o '' si el campo está bien
const VALIDATORS = {
  name: (field) => (field.value.trim().length > 1 ? '' : t('Enter your name.')),
  phone: (field) =>
    field.checkValidity() && field.value.replace(/\D/g, '').length >= 10
      ? ''
      : t('Enter a phone number we can call, with area code.'),
  email: (field) => (field.checkValidity() ? '' : t('Enter a valid email, or leave it empty.')),
};

/** El grupo de opciones (radio) se valida aparte: comparte un solo error. */
function setServiceError(form, message) {
  const radios = form.querySelectorAll('input[name="service"]');
  radios.forEach((radio) => {
    if (message) radio.setAttribute('aria-invalid', 'true');
    else radio.removeAttribute('aria-invalid');
  });
  form.querySelector('#quote-service-error').textContent = message || '';
}

function validate(form) {
  let valid = true;

  const serviceOk = Boolean(form.elements.service.value);
  setServiceError(form, serviceOk ? '' : MESSAGES.service);
  if (!serviceOk) valid = false;

  Object.entries(VALIDATORS).forEach(([name, check]) => {
    const message = check(form.elements[name]);
    setFieldError(form.elements[name], message);
    if (message) valid = false;
  });
  return valid;
}

/**
 * Enlaces "Request an estimate": llevan al formulario y, si traen un servicio,
 * lo dejan marcado. El foco va a la opción (no abre el teclado en móvil).
 */
function initQuoteLinks(form) {
  document.querySelectorAll('[data-quote-service]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const value = link.dataset.quoteService;
      const radios = [...form.querySelectorAll('input[name="service"]')];
      const target = radios.find((radio) => radio.value === value);
      if (target) {
        target.checked = true;
        setServiceError(form, '');
      }
      // Primero se pasa a la sección de contacto; al terminar el deslizamiento
      // se lleva el foco a la opción (sin abrir el teclado en móvil)
      goTo('#contact').then(() => {
        form.scrollIntoView({ block: 'start', behavior: 'smooth' });
        (target || radios.find((radio) => radio.checked) || radios[0]).focus({ preventScroll: true });
      });
    });
  });
}

/** El mensaje que recibe el negocio, en el idioma del cliente. */
function buildMessage(form) {
  const { service, name, phone, email, message } = form.elements;
  const radio = form.querySelector(`input[name="service"][value="${CSS.escape(service.value)}"]`);
  const serviceLabel = radio ? form.querySelector(`label[for="${radio.id}"]`).textContent.trim() : service.value;
  const lines = [
    t('Hello, I would like to request an estimate.'),
    '',
    `${t('Service')}: ${serviceLabel}`,
    `${t('Name')}: ${cleanText(name.value, 80)}`,
    `${t('Phone')}: ${cleanText(phone.value, 30)}`,
  ];
  if (cleanText(email.value, 120)) lines.push(`${t('Email')}: ${cleanText(email.value, 120)}`);
  const note = cleanText(message.value, 1500, { multiline: true });
  if (note) lines.push('', note);
  return lines.join('\n');
}

/** Diálogo para elegir WhatsApp o correo. */
function initSendDialog(form) {
  const dialog = document.querySelector('[data-send-dialog]');
  if (!dialog) return null;
  const whatsapp = dialog.querySelector('[data-send="whatsapp"]');
  const email = dialog.querySelector('[data-send="email"]');

  const submit = form.querySelector('[type="submit"]');
  let doneTimer = 0;

  const chosen = (method) => {
    dialog.close();
    // Palomita en el botón unos segundos (buttons.css, data-done)
    clearTimeout(doneTimer);
    submit?.setAttribute('data-done', '');
    doneTimer = setTimeout(() => submit?.removeAttribute('data-done'), 2800);
    setStatus(form, 'success', method === 'whatsapp'
      ? t('Your message opened in WhatsApp. Press send there to finish.')
      : t('Your message opened in your email app. Send it there to finish.'));
    document.dispatchEvent(new CustomEvent('quote:sent', { detail: { service: form.elements.service.value, method } }));
  };
  whatsapp.addEventListener('click', () => chosen('whatsapp'));
  email.addEventListener('click', () => chosen('email'));
  dialog.querySelector('[data-send-cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  return function open() {
    const text = buildMessage(form);
    whatsapp.href = `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(text)}`;
    email.href = `mailto:${SITE.email}?subject=${encodeURIComponent(SITE.emailSubject)}&body=${encodeURIComponent(text)}`;
    dialog.showModal();
    whatsapp.focus();
  };
}

export function initQuoteForm() {
  const form = document.querySelector('[data-quote-form]');
  if (!form) return;

  const startedAt = Date.now();
  const openSend = initSendDialog(form);
  initQuoteLinks(form);
  validateOnBlur(form, VALIDATORS);

  // Quita el error en cuanto la persona corrige el campo
  form.addEventListener('input', (event) => {
    const field = event.target;
    if (field.name === 'service') {
      setServiceError(form, '');
      return;
    }
    const check = VALIDATORS[field.name];
    if (check && field.getAttribute('aria-invalid') === 'true' && !check(field)) {
      setFieldError(field, '');
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearStatus(form);

    if (!validate(form)) {
      focusFirstInvalid(form);
      return;
    }

    // Bot detectado: no se abre nada
    if (looksLikeSpam(form, '_gotcha', startedAt)) return;

    if (openSend) {
      openSend();
    } else {
      // Navegador sin <dialog>: va directo a WhatsApp
      window.open(`https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(buildMessage(form))}`, '_blank', 'noopener');
    }
  });
}
