/* Formulario de cotización: validación, preselección de servicio y envío */
import { SITE } from '../config.js';
import { setFieldError, setBusy, setStatus, clearStatus, focusFirstInvalid, looksLikeSpam } from './form-utils.js';

const MESSAGES = {
  service: 'Choose the service you need.',
  name: 'Enter your name.',
  phone: 'Enter a phone number we can call, with area code.',
  email: 'Enter a valid email, or leave it empty.',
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

  ['name', 'phone', 'email'].forEach((name) => {
    const field = form.elements[name];
    let ok = field.checkValidity();
    if (name === 'name') ok = ok && field.value.trim().length > 1;
    if (name === 'phone') ok = ok && field.value.replace(/\D/g, '').length >= 10;
    setFieldError(field, ok ? '' : MESSAGES[name]);
    if (!ok) valid = false;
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
      form.scrollIntoView({ block: 'start' });
      (target || radios.find((radio) => radio.checked) || radios[0]).focus({ preventScroll: true });
      history.replaceState(null, '', '#contact');
    });
  });
}

export function initQuoteForm() {
  const form = document.querySelector('[data-quote-form]');
  if (!form) return;

  const startedAt = Date.now();
  const button = form.querySelector('[type="submit"]');
  initQuoteLinks(form);

  // Quita el error en cuanto la persona corrige el campo
  form.addEventListener('input', (event) => {
    const field = event.target;
    if (field.name === 'service') {
      setServiceError(form, '');
      return;
    }
    if (field.getAttribute('aria-invalid') === 'true' && field.checkValidity()) {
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
      setStatus(form, 'success', "Request sent. We'll contact you soon.");
      form.reset();
      return;
    }

    if (!SITE.quoteEndpoint) {
      // [FORM_ENDPOINT] pendiente
      setStatus(form, 'info', `Online requests aren't connected yet. Please call ${SITE.phoneDisplay}.`);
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
      setStatus(form, 'success', "Request sent. We'll contact you soon.");
      form.reset();
    } catch (error) {
      console.error('Quote form:', error);
      setStatus(form, 'error', `Your request didn't go through. Try again, or call ${SITE.phoneDisplay}.`);
    } finally {
      setBusy(button, false);
    }
  });
}
