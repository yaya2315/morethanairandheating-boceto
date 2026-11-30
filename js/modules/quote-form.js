/* Formulario de cotización: validación, preselección de servicio y envío */
import { SITE } from '../config.js';
import { goTo } from './router.js';
import { t } from './i18n.js';
import { setFieldError, setBusy, setStatus, clearStatus, focusFirstInvalid, looksLikeSpam, isOffline, validateOnBlur } from './form-utils.js';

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
 * Enlaces "Request a quote": llevan al formulario y, si traen un servicio,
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

export function initQuoteForm() {
  const form = document.querySelector('[data-quote-form]');
  if (!form) return;

  const startedAt = Date.now();
  const button = form.querySelector('[type="submit"]');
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

    // Bot detectado: se finge éxito y no se envía nada
    if (looksLikeSpam(form, '_gotcha', startedAt)) {
      setStatus(form, 'success', t("Request sent. We'll contact you soon."));
      form.reset();
      return;
    }

    if (!SITE.quoteEndpoint) {
      // [FORM_ENDPOINT] pendiente
      setStatus(form, 'info', t("Online requests aren't connected yet. Please call {phone}.", { phone: SITE.phoneDisplay }));
      return;
    }

    if (isOffline()) {
      setStatus(form, 'error', t("You're offline. Check your connection and try again, or call {phone}.", { phone: SITE.phoneDisplay }));
      return;
    }

    setBusy(button, true);
    try {
      const response = await fetch(SITE.quoteEndpoint, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new FormData(form),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      // Aviso para Analytics: solo el servicio elegido, ningún dato personal
      document.dispatchEvent(new CustomEvent('quote:sent', { detail: { service: form.elements.service.value } }));
      setStatus(form, 'success', t("Request sent. We'll contact you soon."));
      form.reset();
    } catch (error) {
      console.error('Quote form:', error);
      setStatus(form, 'error', t("Your request didn't go through. Try again, or call {phone}.", { phone: SITE.phoneDisplay }));
    } finally {
      setBusy(button, false);
    }
  });
}
