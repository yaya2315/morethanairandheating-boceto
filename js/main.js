/* Punto de entrada. Cada módulo revisa si su elemento existe antes de actuar. */
import { initHeader } from './modules/header.js';
import { initThermostat } from './modules/thermostat.js';
import { initContactLinks } from './modules/contact-links.js';
import { initQuoteForm } from './modules/quote-form.js';
import { initReviews } from './modules/reviews.js';

initHeader();
initThermostat();
initContactLinks();
initQuoteForm();
initReviews();

document.querySelectorAll('[data-year]').forEach((el) => {
  el.textContent = String(new Date().getFullYear());
});
