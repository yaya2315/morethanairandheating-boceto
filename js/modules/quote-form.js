/* Formulario de cotización: validación, estado de carga y envío */
import { SITE } from '../config.js';
import { setFieldError, setBusy, setStatus, clearStatus, focusFirstInvalid, looksLikeSpam } from './form-utils.js';

const MESSAGES = {
  name: 'Enter your name.',
  phone: 'Enter a phone number we can call, with area code.',
  email: 'Enter a valid email, or leave it empty.',
  service: 'Choose the service you need.',
};

function validate(form) {
  let valid = true;
  ['name', 'phone', 'email', 'service'].forEach((name) => {
    const field = form.elements[name];
    let ok = field.checkValidity();
    if (name === 'name') ok = ok && field.value.trim().length > 1;
    if (name === 'phone') ok = ok && field.value.replace(/\D/g, '').length >= 10;
    setFieldError(field, ok ? '' : MESSAGES[name]);
    if (!ok) valid = false;
  });
  return valid;
}

export function initQuoteForm() {
  const form = document.querySelector('[data-quote-form]');
  if (!form) return;

  const startedAt = Date.now();
  const button = form.querySelector('[type="submit"]');

  // Quita el error en cuanto la persona corrige el campo
  form.addEventListener('input', (event) => {
    if (event.target.getAttribute('aria-invalid') === 'true' && event.target.checkValidity()) {
      setFieldError(event.target, '');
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
