/* Instalar el panel como app, desde el mismo panel (ya no hay página aparte).
   - Android y computadora con Chrome, Edge o Samsung Internet: un botón que
     instala con un toque (evento beforeinstallprompt).
   - iPhone y iPad: solo se instala desde Safari → Compartir → Agregar a
     pantalla de inicio; el diálogo muestra esos pasos.
   - Abierto ya como app: no se ofrece instalar.
   El enlace viejo admin/instalar.html lleva aquí con #install, que abre el diálogo. */
import { L } from './lang.js';

const ua = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
// En iPhone todos los navegadores usan el motor de Safari; estos se identifican así
const iosOther = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat/i.test(ua);
const isMacSafari = !isIOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
export const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const PANEL_URL = new URL('./', location.href).href;

const step = (title, text = '') => `<li><p class="admin-install__step">${title}</p>${text ? `<p class="admin-install__text">${text}</p>` : ''}</li>`;

function stepsHtml(canPrompt) {
  if (isIOS && !iosOther) {
    return `<ol class="admin-install__steps">
      ${step(L('Toca <strong>Compartir</strong>', 'Tap <strong>Share</strong>'), L('Es el cuadro con una flecha hacia arriba, abajo o junto a la dirección. Si no lo ves, toca primero los <strong>tres puntos (···)</strong>.', 'It is the square with an arrow pointing up, at the bottom or next to the address. If you do not see it, first tap the <strong>three dots (···)</strong>.'))}
      ${step(L('Elige <strong>Agregar a pantalla de inicio</strong>', 'Choose <strong>Add to Home Screen</strong>'), L('Desliza la lista hacia arriba para verla. En inglés dice <strong>Add to Home Screen</strong>.', 'Scroll the list up to find it. In Spanish it says <strong>Agregar a pantalla de inicio</strong>.'))}
      ${step(L('Toca <strong>Agregar</strong>', 'Tap <strong>Add</strong>'), L('Ábrelo desde el ícono <strong>Panel MTA</strong>. La primera vez te pide tu correo y contraseña otra vez.', 'Open it from the <strong>Panel MTA</strong> icon. The first time, it asks for your email and password again.'))}
    </ol>`;
  }
  if (isIOS) {
    return `<p class="admin-install__note">${L('En iPhone se instala desde <strong>Safari</strong>. Copia el enlace, ábrelo en Safari y toca este mismo botón otra vez.', 'On iPhone, it is installed from <strong>Safari</strong>. Copy the link, open it in Safari and tap this same button again.')}</p>`;
  }
  if (canPrompt) return '';
  if (isAndroid) {
    return `<ol class="admin-install__steps">
      ${step(L('Toca el menú <strong>⋮</strong>', 'Tap the <strong>⋮</strong> menu'), L('En Chrome está arriba a la derecha. En Samsung Internet es el botón de tres rayas, abajo.', 'In Chrome it is at the top right. In Samsung Internet it is the three-line button at the bottom.'))}
      ${step(L('Elige <strong>Instalar app</strong> o <strong>Agregar a la pantalla principal</strong>', 'Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>'))}
      ${step(L('Confirma con <strong>Instalar</strong>', 'Confirm with <strong>Install</strong>'), L('El ícono Panel MTA aparece en tu pantalla de inicio.', 'The Panel MTA icon appears on your home screen.'))}
    </ol>`;
  }
  if (isMacSafari) {
    return `<ol class="admin-install__steps">${step(L('Menú <strong>Archivo</strong> → <strong>Agregar al Dock</strong>', '<strong>File</strong> menu → <strong>Add to Dock</strong>'))}</ol>`;
  }
  return `<p class="admin-install__note">${L('Usa Chrome o Edge: aparece un ícono de instalar a la derecha de la barra de dirección. También puedes mandarte el enlace al teléfono e instalarlo ahí.', 'Use Chrome or Edge: an install icon appears on the right side of the address bar. You can also send the link to your phone and install it there.')}</p>`;
}

export function initInstall() {
  const dialog = document.querySelector('[data-install-dialog]');
  const body = document.querySelector('[data-install-body]');
  const openers = [...document.querySelectorAll('[data-install-open]')];
  const hint = document.querySelector('[data-install-hint]');
  if (!dialog || !body) return;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  }

  // Ya instalada: nada que ofrecer
  if (standalone) {
    openers.forEach((b) => b.remove());
    hint?.remove();
    if (location.hash === '#install') history.replaceState(null, '', location.pathname + location.search);
    return;
  }

  let deferred = null;
  let installed = false;

  const showOpeners = () => {
    openers.forEach((b) => { b.hidden = installed; });
    if (hint) hint.hidden = installed;
  };
  showOpeners();

  function render() {
    const canPrompt = Boolean(deferred);
    body.innerHTML = `
      <div class="admin-install__head">
        <img src="icons/apple-touch-icon.png" width="56" height="56" alt="">
        <div>
          <h2 class="admin-h2" id="install-title">${L('Instalar el panel como app', 'Install the panel as an app')}</h2>
          <p class="admin-muted">${L('Ábrelo con un toque desde tu pantalla de inicio. No se descarga de ninguna tienda, casi no ocupa espacio y se actualiza solo.', 'Open it with one tap from your home screen. Nothing to download from a store, it takes almost no space and it updates itself.')}</p>
        </div>
      </div>
      ${installed ? `<p class="admin-status" data-type="success">${L('Listo, el panel quedó instalado. Ábrelo desde el ícono Panel MTA.', 'Done, the panel is installed. Open it from the Panel MTA icon.')}</p>` : ''}
      ${canPrompt && !installed ? `<button class="btn btn--dark btn--block" type="button" data-install-now>${L('Instalar Panel MTA', 'Install Panel MTA')}</button>` : ''}
      ${installed ? '' : stepsHtml(canPrompt)}
      <p class="admin-status" role="status" aria-live="polite" data-install-status></p>
      <details class="admin-more admin-install__share">
        <summary>${L('Mandar el enlace a otro teléfono', 'Send the link to another phone')}</summary>
        <p class="admin-install__url">${PANEL_URL}</p>
        <div class="admin-media__actions">
          <button class="btn btn--secondary admin-btn--sm" type="button" data-copy-link>${L('Copiar enlace', 'Copy link')}</button>
          <a class="btn btn--secondary admin-btn--sm" href="https://wa.me/?text=${encodeURIComponent(`${L('Panel de More Than Air and Heating', 'More Than Air and Heating panel')}: ${PANEL_URL}`)}" target="_blank" rel="noopener">${L('Mandar por WhatsApp', 'Send by WhatsApp')}</a>
        </div>
      </details>
      <div class="admin-dialog__actions">
        <button class="btn btn--secondary" type="button" data-install-close>${L('Cerrar', 'Close')}</button>
      </div>`;

    const status = body.querySelector('[data-install-status]');
    body.querySelector('[data-install-now]')?.addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      if (outcome === 'accepted') {
        installed = true;
        render();
        showOpeners();
      } else {
        render();
        body.querySelector('[data-install-status]').textContent = L('No se instaló. Puedes intentarlo otra vez cuando quieras.', 'It was not installed. You can try again whenever you like.');
      }
    });
    body.querySelector('[data-copy-link]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(PANEL_URL);
        status.textContent = L('Enlace copiado.', 'Link copied.');
        status.dataset.type = 'success';
      } catch {
        status.textContent = L(`No se pudo copiar solo. Copia este enlace: ${PANEL_URL}`, `It could not be copied automatically. Copy this link: ${PANEL_URL}`);
        status.dataset.type = 'info';
      }
    });
    body.querySelector('[data-install-close]').addEventListener('click', () => dialog.close());
  }

  const open = () => {
    render();
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    body.querySelector('[data-install-now], [data-install-close]')?.focus();
  };

  openers.forEach((b) => b.addEventListener('click', open));
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (location.hash === '#install') history.replaceState(null, '', location.pathname + location.search);
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event;
    if (dialog.open) render();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    showOpeners();
    if (dialog.open) render();
  });

  // Viene del enlace viejo (instalar.html) o de un enlace compartido con #install
  if (location.hash === '#install') open();
}
