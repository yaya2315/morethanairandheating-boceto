/* Utilidades compartidas por los formularios */

/**
 * Destello de una vez en un campo: is-ok-flash (borde verde que brilla) o
 * is-bad-flash (borde rojo que brilla y vibra). Se quita y se vuelve a poner
 * para que la animación se repita cada vez (motion.css).
 */
export function flash(el, type) {
  if (!el) return;
  el.classList.remove('is-ok-flash', 'is-bad-flash');
  void el.offsetWidth;
  el.classList.add(type === 'ok' ? 'is-ok-flash' : 'is-bad-flash');
}

/** Muestra u oculta el error de un campo y lo enlaza para lectores de pantalla.
    Con error, el campo brilla en rojo y vibra (también si ya tenía error). */
export function setFieldError(field, message) {
  const errorEl = document.getElementById(`${field.id}-error`);
  if (message) {
    field.setAttribute('aria-invalid', 'true');
    field.removeAttribute('data-valid');
    flash(field, 'bad');
  } else field.removeAttribute('aria-invalid');
  if (errorEl) errorEl.textContent = message || '';
}

/** Estado de envío del botón (spinner + aria-busy). */
export function setBusy(button, busy) {
  if (!button) return;
  button.setAttribute('aria-busy', String(busy));
  button.disabled = busy;
}

/** Mensaje general del formulario. type: success | error | info */
export function setStatus(form, type, message) {
  const status = form.querySelector('[data-form-status]');
  if (!status) return;
  status.dataset.type = type;
  status.textContent = message;
}

export function clearStatus(form) {
  setStatus(form, '', '');
}

/** Lleva el foco al primer campo con error. */
export function focusFirstInvalid(form) {
  const first = form.querySelector('[aria-invalid="true"]');
  if (first) first.focus();
}

/** Sin conexión: avisa antes de intentar enviar (evita un error confuso). */
export function isOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Validación en línea: revisa un campo al salir de él, solo si ya tiene
 * texto (no regaña a quien solo pasa con Tab). validators: { nombre: fn → mensaje | '' }
 * Si el campo está bien, lleva data-valid: el CSS (forms.css) muestra una
 * palomita verde que salta. Se quita en cuanto el texto deja de ser válido.
 */
export function validateOnBlur(form, validators) {
  form.addEventListener('focusout', (event) => {
    const field = event.target;
    const check = validators[field.name];
    if (!check || field.value.trim() === '') return;
    const message = check(field);
    const wasValid = field.hasAttribute('data-valid');
    setFieldError(field, message);
    field.toggleAttribute('data-valid', !message);
    // Brilla en verde una sola vez, al quedar bien
    if (!message && !wasValid) flash(field, 'ok');
  });

  form.addEventListener('input', (event) => {
    const field = event.target;
    const check = validators[field.name];
    if (check && field.hasAttribute('data-valid') && (field.value.trim() === '' || check(field))) {
      field.removeAttribute('data-valid');
    }
  });

  form.addEventListener('reset', () => {
    form.querySelectorAll('[data-valid]').forEach((field) => field.removeAttribute('data-valid'));
  });
}

/** true si el bot llenó el campo trampa o envió demasiado rápido. */
export function looksLikeSpam(form, honeypotName, startedAt) {
  const trap = form.elements[honeypotName];
  const tooFast = Date.now() - startedAt < 2500;
  return Boolean(trap && trap.value) || tooFast;
}
