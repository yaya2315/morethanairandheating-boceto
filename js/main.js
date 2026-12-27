/* Punto de entrada. Cada módulo revisa si su elemento existe antes de actuar. */
import { initLoader } from './modules/loader.js';
import { initI18n } from './modules/i18n.js';
import { initRouter } from './modules/router.js';
import { initHeader } from './modules/header.js';
import { initThermostat } from './modules/thermostat.js';
import { initReveal } from './modules/reveal.js';
import { initScramble } from './modules/scramble.js';
import { initContactLinks } from './modules/contact-links.js';
import { initQuoteForm } from './modules/quote-form.js';
import { initReviews } from './modules/reviews.js';
import { initAnalytics } from './modules/analytics.js';
import { initConsent } from './modules/consent.js';
import { initMedia } from './modules/media.js';
import { initServiceMap } from './modules/service-map.js';
import { initGlow } from './modules/glow.js';
import { initStory } from './modules/story.js';
import { initScrub } from './modules/scrub.js';
import { initJobs } from './modules/jobs.js';
import { initUnitDrag } from './modules/unit-drag.js';
import { initPress } from './modules/press.js';

initLoader();
initI18n();
initRouter();
initAnalytics(); // después del router: necesita saber en qué sección se abrió
initHeader();
initThermostat();
initReveal();
initScramble(); // después de i18n: anima el texto ya traducido
initContactLinks();
initQuoteForm();
initReviews();
initMedia();
initServiceMap();
initGlow();
initStory();
initScrub();
initJobs();
initUnitDrag();
initPress();
initConsent();

document.querySelectorAll('[data-year]').forEach((el) => {
  el.textContent = String(new Date().getFullYear());
});
