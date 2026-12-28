/* Service worker del panel (app instalable).
   - Siempre pide primero a internet, así el panel nunca se queda con una
     versión vieja después de una actualización.
   - Guarda una copia de lo que carga para abrir la app aunque no haya señal
     (sin señal no se puede guardar nada, pero la app abre y lo avisa).
   - No toca las peticiones a Firebase ni a otros dominios. */
const CACHE = 'mta-panel-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('./')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('mta-panel-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const OFFLINE_PAGE = `<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sin conexión</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;background:#F3F6FA;color:#0F2A4A;text-align:center">
<div><h1 style="font-size:1.5rem">Sin conexión</h1><p>El panel necesita internet. Revisa tu señal o el wifi y vuelve a abrirlo.</p></div></body></html>`;

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Los archivos del panel se piden revalidando con el servidor (respuesta
  // corta si no cambiaron): así nunca se usa un archivo viejo que el
  // navegador tenía guardado con el mismo nombre.
  const fresh = request.mode === 'navigate' ? fetch(request) : fetch(request, { cache: 'no-cache' });
  event.respondWith(
    fresh
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
        return Response.error();
      }),
  );
});
