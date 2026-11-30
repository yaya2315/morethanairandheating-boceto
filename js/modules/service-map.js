/* Mapa de la zona de servicio (Leaflet + OpenStreetMap, sin clave).
   - Se carga hasta que el mapa se ve en pantalla: no pesa en la carga inicial.
   - Las ciudades son las mismas de la lista de la sección (dato del cliente).
     El círculo de cada una es aproximado ("y ciudades cercanas").
   - En teléfonos no se arrastra con un dedo, para que la página siga
     bajando normal; se acerca con los botones + y −. */
import { t } from './i18n.js';

const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist';
const CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
const JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

// Coordenadas del centro de cada ciudad (las mismas zonas del perfil de Google
// y de la lista de la sección). Avondale y Cashion están muy juntas: sus
// nombres van a los lados para no encimarse
const CITIES = [
  { name: 'Phoenix', lat: 33.4484, lng: -112.074, dir: 'top', offset: [0, -8] },
  { name: 'Avondale', lat: 33.4356, lng: -112.3496, dir: 'left', offset: [-8, 0] },
  { name: 'Cashion', lat: 33.4337, lng: -112.2985, dir: 'right', offset: [8, 0] },
  { name: 'Buckeye', lat: 33.3703, lng: -112.5838, dir: 'bottom', offset: [0, 8] },
  { name: 'Surprise', lat: 33.6292, lng: -112.3679, dir: 'top', offset: [0, -8] },
  { name: 'Tonopah', lat: 33.4753, lng: -112.9363, dir: 'top', offset: [0, -8] },
];
const RADIUS_M = 12000;

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${LEAFLET}/leaflet.css`;
    css.integrity = CSS_SRI;
    css.crossOrigin = '';
    document.head.append(css);

    const js = document.createElement('script');
    js.src = `${LEAFLET}/leaflet.js`;
    js.integrity = JS_SRI;
    js.crossOrigin = '';
    js.onload = () => resolve(window.L);
    js.onerror = reject;
    document.head.append(js);
  });
}

function build(L, el) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const map = L.map(el, {
    scrollWheelZoom: false, // la rueda sigue bajando la página
    dragging: !touch,
    tap: false,
    zoomControl: false,
    attributionControl: true,
  });
  L.control.zoom({ zoomInTitle: t('Zoom in'), zoomOutTitle: t('Zoom out') }).addTo(map);

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    minZoom: 8,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  const area = { color: '#0B7A86', weight: 1.5, opacity: 0.7, fillColor: '#2BB5B5', fillOpacity: 0.14 };
  CITIES.forEach((city) => L.circle([city.lat, city.lng], { ...area, radius: RADIUS_M, interactive: false }).addTo(map));

  CITIES.forEach((city) => {
    L.circleMarker([city.lat, city.lng], {
      radius: 7, color: '#fff', weight: 2.5, fillColor: '#C2410C', fillOpacity: 1,
    })
      .bindTooltip(city.name, { permanent: true, direction: city.dir, offset: city.offset, className: 'area-map__label' })
      .addTo(map);
  });

  const bounds = L.latLngBounds(CITIES.map((c) => [c.lat, c.lng])).pad(0.45);
  map.fitBounds(bounds);
  el.classList.add('is-ready');
  return map;
}

export function initServiceMap() {
  const el = document.querySelector('[data-service-map]');
  if (!el || !('IntersectionObserver' in window)) return;

  let started = false;
  const observer = new IntersectionObserver((entries) => {
    if (started || !entries.some((entry) => entry.isIntersecting)) return;
    started = true;
    observer.disconnect();
    loadLeaflet()
      .then((L) => build(L, el))
      .catch((error) => {
        console.error('Mapa:', error);
        el.classList.add('is-failed');
      });
  }, { rootMargin: '200px' });
  observer.observe(el);
}
