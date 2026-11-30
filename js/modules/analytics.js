/* Google Analytics 4: visitas por sección y contactos (llamada, WhatsApp,
   correo, cotización enviada).

   - Solo se activa en los dominios de ANALYTICS.hosts y si la persona aceptó
     las cookies (consent.js). En el boceto y en local no carga nada.
   - Las secciones no cambian de URL (son #services, #contact...), así que cada
     cambio se manda como una página virtual: /services, /contact, etc.
     En Analytics hay que apagar "Cambios de página según el historial del
     navegador" (medición mejorada) para que no se cuenten dos veces.
   - No se manda ningún dato personal: ni nombre, ni teléfono, ni correo. */
import { ANALYTICS } from '../config.js';
import { currentView } from './router.js';
import { getConsent } from './consent.js';

let gtag = null;

function pageView(view) {
  const path = view === 'home' ? '/' : `/${view}`;
  gtag('event', 'page_view', {
    page_location: `${location.origin}${path}`,
    page_path: path,
    page_title: document.title,
  });
}

/** Qué contacto es un enlace, o null si no es de contacto. */
function contactType(link) {
  const href = link.getAttribute('href') || '';
  if (link.closest('[data-send-dialog]')) return null; // eso ya cuenta como generate_lead
  if (href.startsWith('tel:')) return 'phone_call';
  if (link.hasAttribute('data-whatsapp')) return 'whatsapp_click';
  if (href.startsWith('mailto:')) return 'email_click';
  return null;
}

export function initAnalytics() {
  const { measurementId, hosts } = ANALYTICS;
  if (!measurementId || !hosts.includes(location.hostname)) return;

  if (getConsent() === 'granted') start();
  // Si acepta después (o cambia de opinión desde "Cookie settings")
  document.addEventListener('consentchange', (event) => {
    if (event.detail === 'granted') {
      window[`ga-disable-${measurementId}`] = false;
      start();
    }
  });
}

function start() {
  if (gtag) return;
  const { measurementId } = ANALYTICS;
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.append(script);

  window.dataLayer = window.dataLayer || [];
  gtag = function gtagShim() {
    window.dataLayer.push(arguments); // gtag necesita el objeto arguments, no un arreglo
  };
  gtag('js', new Date());
  gtag('config', measurementId, { send_page_view: false });

  pageView(currentView());
  document.addEventListener('viewchange', (event) => pageView(event.detail.view));

  // Contactos: en fase de captura, para contarlos aunque otro módulo detenga el clic
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    const type = link && contactType(link);
    if (type) gtag('event', type, { section: currentView() });
  }, true);

  document.addEventListener('quote:sent', (event) => {
    gtag('event', 'generate_lead', { service: event.detail.service || '', method: event.detail.method || '' });
  });
}
