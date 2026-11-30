/* Página "Instalar el panel" (admin/instalar.html).
   - Detecta el teléfono y abre primero sus pasos.
   - En Android y computadora (Chrome, Edge, Samsung Internet) muestra un
     botón que instala con un toque. iPhone no lo permite: allí solo se
     instala desde Compartir → Agregar a pantalla de inicio, en Safari.
   - Si se abre ya instalada, lleva al panel. */
const ua = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
// En iPhone todos los navegadores usan el motor de Safari; estos se identifican así
const iosOther = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat/i.test(ua);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const PANEL_URL = new URL('./', location.href).href;
const PAGE_URL = new URL('instalar.html', location.href).href;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
}

// Abierta desde el ícono: esta página no hace falta, va directo al panel
if (standalone) {
  document.querySelector('[data-installed]').hidden = false;
  document.querySelector('[data-guides]').hidden = true;
  location.replace(PANEL_URL);
}

/* ------------------------------------------------- Pasos según el teléfono */

const guide = isIOS ? (iosOther ? 'ios-other' : 'ios-safari') : isAndroid ? 'android' : 'desktop';
const LABEL = {
  'ios-safari': 'Estás en un iPhone o iPad con Safari. Sigue estos pasos:',
  'ios-other': 'Estás en un iPhone o iPad, pero no en Safari. Lo más fácil es abrir este enlace en Safari; también puedes probar así:',
  android: 'Estás en un teléfono Android.',
  desktop: 'Estás en una computadora. Puedes instalarlo aquí, o mandarte el enlace al teléfono (abajo).',
};

const list = document.querySelector('[data-guides]');
const mine = list.querySelector(`[data-guide="${guide}"]`);
if (mine) {
  list.prepend(mine);
  mine.open = true;
  mine.classList.add('is-mine');
  const detected = document.querySelector('[data-detected]');
  detected.textContent = LABEL[guide];
  detected.hidden = false;
}
// Desde un iPhone con otro navegador, los pasos de Safari van justo después
if (guide === 'ios-other') mine.after(list.querySelector('[data-guide="ios-safari"]'));

/* ------------------------------------------------- Instalar con un toque */

const quick = document.querySelector('[data-quick]');
const installButton = document.querySelector('[data-install-button]');
const installStatus = document.querySelector('[data-install-status]');
let deferred = null;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferred = event;
  quick.hidden = false;
});

installButton.addEventListener('click', async () => {
  if (!deferred) return;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  if (outcome === 'accepted') {
    installStatus.textContent = 'Instalando… En unos segundos aparece el ícono Panel MTA.';
    installStatus.dataset.type = 'success';
    installButton.hidden = true;
  } else {
    installStatus.textContent = 'No se instaló. Puedes intentarlo otra vez cuando quieras.';
    installStatus.dataset.type = 'info';
  }
});

window.addEventListener('appinstalled', () => {
  quick.hidden = false;
  installButton.hidden = true;
  installStatus.textContent = 'Listo, el panel quedó instalado. Ábrelo desde el ícono Panel MTA.';
  installStatus.dataset.type = 'success';
});

/* ------------------------------------------------- Mandarse el enlace */

const copyStatus = document.querySelector('[data-copy-status]');
document.querySelector('[data-install-url]').textContent = PAGE_URL;
document.querySelector('[data-whatsapp-link]').href = `https://wa.me/?text=${encodeURIComponent(`Instalar el panel de More Than Air and Heating: ${PAGE_URL}`)}`;

document.querySelector('[data-copy-link]').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(PAGE_URL);
    copyStatus.textContent = 'Enlace copiado.';
    copyStatus.dataset.type = 'success';
  } catch {
    copyStatus.textContent = `No se pudo copiar solo. Copia este enlace: ${PAGE_URL}`;
    copyStatus.dataset.type = 'info';
  }
});

const shareButton = document.querySelector('[data-share-link]');
if (navigator.share) {
  shareButton.hidden = false;
  shareButton.addEventListener('click', () => {
    navigator.share({ title: 'Panel MTA', url: PAGE_URL }).catch(() => {});
  });
}
