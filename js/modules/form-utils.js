/* Utilidades compartidas por los formularios */

/** Muestra u oculta el error de un campo y lo enlaza para lectores de pantalla. */
export function setFieldError(field, message) {
  const errorEl = document.getElementById(`${field.id}-error`);
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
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

/** true si el bot llenó el campo trampa o envió demasiado rápido. */
export function looksLikeSpam(form, honeypotName, startedAt) {
  const trap = form.elements[honeypotName];
  const tooFast = Date.now() - startedAt < 2500;
  return Boolean(trap && trap.value) || tooFast;
}
