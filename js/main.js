/* Punto de entrada. Cada módulo revisa si su elemento existe antes de actuar. */
import { initRouter } from './modules/router.js';
import { initHeader } from './modules/header.js';
import { initAmbient } from './modules/ambient.js';
import { initThermostat } from './modules/thermostat.js';
import { initReveal } from './modules/reveal.js';
import { initContactLinks } from './modules/contact-links.js';
import { initQuoteForm } from './modules/quote-form.js';
import { initReviews } from './modules/reviews.js';

initRouter();
initHeader();
initAmbient();
initThermostat();
initReveal();
initContactLinks();
initQuoteForm();
initReviews();

document.querySelectorAll('[data-year]').forEach((el) => {
  el.textContent = String(new Date().getFullYear());
});
