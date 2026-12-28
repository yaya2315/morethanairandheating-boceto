/* Mapa de la zona de servicio: MapLibre GL JS + estilo gratuito de OpenFreeMap
   (Positron), sin clave de API.
   - Se carga hasta que el mapa está cerca de la pantalla: no pesa en la carga inicial.
   - El estilo se repinta con los colores de la marca (tierra, agua, parques,
     calles y etiquetas). Las letras del mapa usan Archivo, la fuente del sitio:
     el estilo va sin "glyphs" y MapLibre dibuja cada letra con la fuente que la
     página ya cargó (por eso se espera a que Archivo esté lista).
   - Las ciudades son las mismas de la lista de la sección (dato del cliente).
     El círculo de cada una es aproximado ("y ciudades cercanas").
   - Marcador propio: círculo con el logo, sobre Phoenix. Cae con rebote.
   - Gestos cooperativos: la rueda y un dedo siguen bajando la página; se
     acerca con Ctrl + rueda, dos dedos o los botones + y −.
   - Escena al verse: cae el marcador, las zonas crecen una tras otra desde
     Phoenix hacia el oeste (WAVE) y aparecen los puntos y nombres. Con
     "reducir movimiento" el mapa aparece completo, sin animación. */
import { t } from './i18n.js';

const MAPLIBRE = 'https://unpkg.com/maplibre-gl@5.24.2/dist';
const CSS_SRI = 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK';
const JS_SRI = 'sha384-X6kbdejl82fAIaiA17OIV7LfhWyT6rQvwuUjE6h1+vcrMM+DMjVkzy6lgHDrNksF';
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

// Pilas de fuentes: el primer nombre le dice a MapLibre el grosor (Regular = 400,
// SemiBold = 600); el segundo es la familia real que carga la página (fonts.css)
const FONT = ['Archivo Regular', 'Archivo'];
const FONT_STRONG = ['Archivo SemiBold', 'Archivo'];

// Paleta del mapa, sacada de tokens.css: azul monzón para el texto, turquesa
// del logo para el agua y los parques, naranja brasa para las autopistas
const C = {
  land: '#F6F3EE',
  landDeep: '#EFEAE2',
  park: '#D3EBE2',
  wood: '#C6E4D8',
  water: '#A9DCE0',
  waterLine: '#7FC6CC',
  building: '#E8E2D8',
  road: '#FFFFFF',
  roadCase: '#E3D9CA',
  motorway: '#FCDCC4',
  motorwayCase: '#F2B285',
  rail: '#CDC5BA',
  airport: '#ECE6DC',
  ink: '#0F2A4A',
  inkSoft: '#4B5E79',
  inkMuted: '#6A7A90',
  teal: '#0B7A86',
  zone: '#2BB5B5',
  dot: '#C2410C',
  halo: '#FFFFFF',
};

// Coordenadas del centro de cada ciudad (las mismas zonas del perfil de Google
// y de la lista de la sección)
const CITIES = [
  { name: 'Phoenix', lat: 33.4484, lng: -112.074 },
  { name: 'Avondale', lat: 33.4356, lng: -112.3496 },
  { name: 'Cashion', lat: 33.4337, lng: -112.2985 },
  { name: 'Buckeye', lat: 33.3703, lng: -112.5838 },
  { name: 'Surprise', lat: 33.6292, lng: -112.3679 },
  { name: 'Tonopah', lat: 33.4753, lng: -112.9363 },
];
const NAMES = CITIES.map((city) => city.name);
const HOME = CITIES[0]; // el marcador con el logo va sobre Phoenix
const RADIUS_KM = 12;
// Orden en que crecen las zonas: de Phoenix hacia afuera
const WAVE = ['Phoenix', 'Cashion', 'Avondale', 'Surprise', 'Buckeye', 'Tonopah'];

function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${MAPLIBRE}/maplibre-gl.css`;
    css.integrity = CSS_SRI;
    css.crossOrigin = 'anonymous';
    document.head.append(css);

    const js = document.createElement('script');
    js.src = `${MAPLIBRE}/maplibre-gl.js`;
    js.integrity = JS_SRI;
    js.crossOrigin = 'anonymous';
    js.onload = () => (window.maplibregl ? resolve(window.maplibregl) : reject(new Error('MapLibre no cargó')));
    js.onerror = reject;
    document.head.append(js);
  });
}

/** Asegura que los dos grosores de Archivo (latín y latín extendido) estén listos
    antes de que MapLibre dibuje letras con ellos; si no, saldrían en otra fuente. */
function fontsReady() {
  if (!document.fonts?.load) return Promise.resolve();
  const sample = 'Phoenix Avondale Ñ é ā’';
  return Promise.all([
    document.fonts.load('400 24px Archivo', sample),
    document.fonts.load('600 24px Archivo', sample),
  ]).catch(() => {});
}

/** Repinta el estilo Positron de OpenFreeMap con la paleta de la marca. */
function brandStyle(style) {
  delete style.glyphs; // las letras se dibujan con Archivo (ver arriba)
  const notOurs = ['!', ['in', ['get', 'name'], ['literal', NAMES]]];

  style.layers.forEach((layer) => {
    const { id, type } = layer;
    const paint = (layer.paint ||= {});
    const set = (key, value) => { paint[key] = value; };

    if (type === 'background') set('background-color', C.land);
    else if (id === 'park') { set('fill-color', C.park); set('fill-opacity', 0.9); }
    else if (id === 'landcover_wood') { set('fill-color', C.wood); set('fill-opacity', 0.6); }
    else if (id === 'landuse_residential') { set('fill-color', C.landDeep); set('fill-opacity', 0.7); }
    else if (id === 'water') set('fill-color', C.water);
    else if (id === 'waterway') set('line-color', C.waterLine);
    else if (id === 'building') { set('fill-color', C.building); set('fill-outline-color', C.roadCase); }
    else if (id.startsWith('aeroway')) set(type === 'fill' ? 'fill-color' : 'line-color', type === 'fill' ? C.airport : C.roadCase);
    else if (id.startsWith('railway')) set('line-color', C.rail);
    else if (id.startsWith('boundary')) set('line-color', 'rgba(15, 42, 74, 0.28)');
    else if (type === 'line' && /motorway/.test(id)) set('line-color', /casing|subtle/.test(id) ? C.motorwayCase : C.motorway);
    else if (type === 'line' && /casing|subtle/.test(id)) set('line-color', C.roadCase);
    else if (type === 'line' && /highway|road|tunnel/.test(id)) set('line-color', C.road);
    else if (type === 'fill' && id.startsWith('road')) set('fill-color', C.road);

    if (type !== 'symbol') return;
    const layout = (layer.layout ||= {});
    const fonts = layout['text-font'] || [];
    layout['text-font'] = fonts.some((font) => /bold/i.test(font)) ? FONT_STRONG : FONT;

    if (/^water|^waterway/.test(id)) {
      set('text-color', C.teal);
      set('text-halo-color', 'rgba(255, 255, 255, 0.8)');
    } else if (/shield/.test(id) || id === 'road_shield_us') {
      // Los escudos de autopista traen su propio dibujo: solo cambia la letra
    } else {
      set('text-color', id.startsWith('label_') ? C.inkSoft : C.inkMuted);
      set('text-halo-color', C.halo);
      set('text-halo-width', 1.4);
      set('text-halo-blur', 0.4);
    }

    // Las ciudades de la zona llevan su propio rótulo: el del mapa base se oculta
    if (id.startsWith('label_') && layer.filter) layer.filter = ['all', layer.filter, notOurs];
  });
  return style;
}

/** Polígono aproximado de un círculo de radio km alrededor de [lng, lat]. */
function circle(lng, lat, km, steps = 72) {
  const ring = [];
  const dLat = km / 110.574;
  const dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    ring.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return ring;
}

// Estado de la escena por ciudad: z = tamaño de la zona, s = punto y nombre (0 a 1)
function zonesData(state) {
  return {
    type: 'FeatureCollection',
    features: CITIES.filter((city) => state[city.name].z > 0.001).map((city) => ({
      type: 'Feature',
      properties: { name: city.name, o: Math.min(1, state[city.name].z * 1.6) },
      geometry: { type: 'Polygon', coordinates: [circle(city.lng, city.lat, RADIUS_KM * state[city.name].z)] },
    })),
  };
}

function citiesData(state) {
  return {
    type: 'FeatureCollection',
    features: CITIES.map((city) => ({
      type: 'Feature',
      properties: { name: city.name, s: state[city.name].s, home: city === HOME },
      geometry: { type: 'Point', coordinates: [city.lng, city.lat] },
    })),
  };
}

function addOverlay(map, state) {
  map.addSource('area-zones', { type: 'geojson', data: zonesData(state) });
  map.addSource('area-cities', { type: 'geojson', data: citiesData(state) });

  map.addLayer({
    id: 'area-zones-fill',
    type: 'fill',
    source: 'area-zones',
    paint: { 'fill-color': C.zone, 'fill-opacity': ['*', 0.16, ['get', 'o']] },
  });
  map.addLayer({
    id: 'area-zones-line',
    type: 'line',
    source: 'area-zones',
    paint: { 'line-color': C.teal, 'line-width': 1.5, 'line-opacity': ['*', 0.55, ['get', 'o']] },
  });
  map.addLayer({
    id: 'area-cities-dot',
    type: 'circle',
    source: 'area-cities',
    filter: ['!', ['get', 'home']],
    paint: {
      'circle-color': C.dot,
      'circle-radius': ['*', 6, ['get', 's']],
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': ['*', 2.5, ['min', 1, ['get', 's']]],
      'circle-opacity': ['min', 1, ['get', 's']],
      'circle-stroke-opacity': ['min', 1, ['get', 's']],
    },
  });
  map.addLayer({
    id: 'area-cities-label',
    type: 'symbol',
    source: 'area-cities',
    layout: {
      'text-field': ['get', 'name'],
      'text-font': FONT_STRONG,
      'text-size': ['interpolate', ['linear'], ['zoom'], 8, 13, 12, 16],
      'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
      // Phoenix deja espacio al marcador del logo
      'text-radial-offset': ['case', ['get', 'home'], 2.3, 0.85],
      'text-justify': 'auto',
      'text-padding': 4,
    },
    paint: {
      'text-color': C.ink,
      'text-halo-color': C.halo,
      'text-halo-width': 2,
      'text-opacity': ['min', 1, ['get', 's']],
    },
  });
}

/** Marcador propio: círculo blanco con el logo y su sombra en el suelo. */
function homeMarker(maplibregl) {
  const el = document.createElement('div');
  el.className = 'map-pin';
  el.innerHTML = '<span class="map-pin__shadow"></span><span class="map-pin__ring"></span>'
    + '<span class="map-pin__body"><img src="assets/img/logo/logo-mark.svg" alt="" width="180" height="179"></span>';
  return new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([HOME.lng, HOME.lat]);
}

const ease = {
  outCubic: (x) => 1 - (1 - x) ** 3,
  outBack: (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2,
};

/** Escena: zonas que crecen en ola y luego puntos y nombres que "saltan". */
function playScene(map, state, reduced) {
  const zonesSrc = map.getSource('area-zones');
  const citiesSrc = map.getSource('area-cities');
  const paint = () => { zonesSrc.setData(zonesData(state)); citiesSrc.setData(citiesData(state)); };

  if (reduced) {
    NAMES.forEach((name) => { state[name].z = 1; state[name].s = 1; });
    paint();
    return;
  }

  const START = 520; // las zonas empiezan cuando el marcador ya va tocando el suelo
  const STEP = 150;
  const GROW = 950;
  const POP = 480;
  const start = performance.now();
  const total = START + STEP * (WAVE.length - 1) + 380 + POP;

  const frame = (now) => {
    const t0 = now - start;
    WAVE.forEach((name, i) => {
      const begin = START + i * STEP;
      const zone = Math.min(1, Math.max(0, (t0 - begin) / GROW));
      const pop = Math.min(1, Math.max(0, (t0 - begin - 380) / POP));
      state[name].z = ease.outCubic(zone);
      state[name].s = pop === 0 ? 0 : ease.outBack(pop);
    });
    paint();
    if (t0 < Math.max(total, START + STEP * (WAVE.length - 1) + GROW)) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Margen del encuadre: más justo en el teléfono, con lugar para los botones + y − */
function padding(el) {
  return el.clientWidth < 640
    ? { top: 24, bottom: 36, left: 16, right: 16 }
    : { top: 48, bottom: 56, left: 56, right: 88 };
}

function build(maplibregl, el, style) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Encuadre: todas las zonas completas (no solo los centros), para que ningún
  // círculo quede cortado por el borde
  const bounds = CITIES.reduce((b, city) => {
    circle(city.lng, city.lat, RADIUS_KM, 8).forEach((point) => b.extend(point));
    return b;
  }, new maplibregl.LngLatBounds([HOME.lng, HOME.lat], [HOME.lng, HOME.lat]));

  const map = new maplibregl.Map({
    container: el,
    style,
    bounds,
    fitBoundsOptions: { padding: padding(el) },
    minZoom: 7,
    maxZoom: 15,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    cooperativeGestures: true, // la rueda y un dedo siguen bajando la página
    attributionControl: { compact: false }, // crédito de OpenStreetMap siempre visible
    validateStyle: false,
    fadeDuration: reduced ? 0 : 300,
    locale: {
      'NavigationControl.ZoomIn': t('Zoom in'),
      'NavigationControl.ZoomOut': t('Zoom out'),
      'CooperativeGesturesHandler.WindowsHelpText': t('Use Ctrl + scroll to zoom the map'),
      'CooperativeGesturesHandler.MacHelpText': t('Use ⌘ + scroll to zoom the map'),
      'CooperativeGesturesHandler.MobileHelpText': t('Use two fingers to move the map'),
      'Marker.Title': 'More Than Air & Heating',
    },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

  // Si el mapa nació oculto o cambia de tamaño (giro del teléfono, otra vista),
  // se vuelve a encuadrar mientras la persona no lo haya movido
  let moved = false;
  const refit = () => {
    if (moved || !el.clientWidth || !el.clientHeight) return;
    map.resize();
    map.fitBounds(bounds, { padding: padding(el), duration: 0 });
  };
  map.on('movestart', (event) => { if (event.originalEvent) moved = true; });
  new ResizeObserver(() => requestAnimationFrame(refit)).observe(el);

  const state = Object.fromEntries(NAMES.map((name) => [name, { z: 0, s: 0 }]));
  const marker = homeMarker(maplibregl);

  map.on('load', () => {
    refit();
    addOverlay(map, state);
    el.classList.add('is-ready');
    playWhenSeen(el, () => {
      refit();
      marker.addTo(map);
      el.classList.add('is-live');
      playScene(map, state, reduced);
    });
  });

  map.on('error', (event) => console.warn('Mapa:', event?.error?.message || event));
  if (touch) el.classList.add('is-touch');
  return map;
}

/** Arranca la escena cuando al menos el 40 % del mapa está en pantalla. */
function playWhenSeen(el, play) {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    play();
  }, { threshold: 0.4 });
  observer.observe(el);
}

export function initServiceMap() {
  const el = document.querySelector('[data-service-map]');
  if (!el || !('IntersectionObserver' in window)) return;

  let started = false;
  const observer = new IntersectionObserver((entries) => {
    if (started || !entries.some((entry) => entry.isIntersecting)) return;
    started = true;
    observer.disconnect();
    Promise.all([
      loadMapLibre(),
      fetch(STYLE_URL).then((response) => {
        if (!response.ok) throw new Error(`Estilo ${response.status}`);
        return response.json();
      }),
      fontsReady(),
    ])
      .then(([maplibregl, style]) => build(maplibregl, el, brandStyle(style)))
      .catch((error) => {
        console.error('Mapa:', error);
        el.classList.add('is-failed');
      });
  }, { rootMargin: '300px' });
  observer.observe(el);
}
