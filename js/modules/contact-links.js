/* Enlaces de WhatsApp y correo, y enlaces marcadores del boceto */
import { SITE } from '../config.js';

export function initContactLinks() {
  const emailLinks = document.querySelectorAll('[data-email]');
  const whatsappLinks = document.querySelectorAll('[data-whatsapp]');

  if (SITE.whatsappNumber) {
    const url = `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(SITE.whatsappMessage)}`;
    whatsappLinks.forEach((link) => {
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
    });
  }

  if (SITE.email) {
    const url = `mailto:${SITE.email}?subject=${encodeURIComponent(SITE.emailSubject)}`;
    emailLinks.forEach((link) => {
      link.href = url;
    });
  } else {
    // [EMAIL] pendiente: el botón lleva al formulario en lugar de fallar
    emailLinks.forEach((link) => {
      link.href = '#contact';
      link.title = 'Correo pendiente de configurar (js/config.js)';
    });
  }

  // Enlaces que aún no tienen destino real
  document.querySelectorAll('[data-placeholder-link]').forEach((link) => {
    link.addEventListener('click', (event) => event.preventDefault());
  });
}
