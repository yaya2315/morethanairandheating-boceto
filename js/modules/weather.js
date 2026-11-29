/* Clima en vivo del visitante.
   Orden: ubicación aproximada por IP → zona de servicio (Phoenix).
   La ubicación exacta del navegador solo se pide si la persona la solicita.
   El resultado se guarda 10 minutos en sessionStorage para no repetir llamadas. */
import { WEATHER } from '../config.js';

const CACHE_KEY = 'mtah-weather-v1';
const CACHE_MS = 10 * 60 * 1000;

// Códigos WMO de Open-Meteo → texto corto
const CONDITIONS = [
  [[0], 'Clear'],
  [[1, 2], 'Mostly clear'],
  [[3], 'Cloudy'],
  [[45, 48], 'Fog'],
  [[51, 53, 55, 56, 57], 'Drizzle'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'Rain'],
  [[71, 73, 75, 77, 85, 86], 'Snow'],
  [[95, 96, 99], 'Thunderstorms'],
];

function describe(code, isDay) {
  if (code === 0 && !isDay) return 'Clear night';
  const hit = CONDITIONS.find(([codes]) => codes.includes(code));
  return hit ? hit[1] : '';
}

const withTimeout = async (url, ms = 5000) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

async function locateByIp() {
  if (!WEATHER.ipLookup) return null;
  try {
    const data = await withTimeout(WEATHER.ipLookupUrl);
    if (!data.success || typeof data.latitude !== 'number') return null;
    return {
      city: data.city || '',
      region: data.region_code || '',
      latitude: data.latitude,
      longitude: data.longitude,
    };
  } catch {
    return null;
  }
}

async function fetchTemperature({ latitude, longitude }) {
  const url = `${WEATHER.forecastUrl}?latitude=${latitude.toFixed(3)}&longitude=${longitude.toFixed(3)}`
    + '&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit&timezone=auto';
  const data = await withTimeout(url);
  const now = data.current;
  if (!now || typeof now.temperature_2m !== 'number') throw new Error('no data');
  return {
    temp: Math.round(now.temperature_2m),
    condition: describe(now.weather_code, now.is_day === 1),
  };
}

const readCache = () => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
    return raw && Date.now() - raw.at < CACHE_MS ? raw.value : null;
  } catch {
    return null;
  }
};

const writeCache = (value) => {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), value }));
  } catch { /* modo privado: se ignora */ }
};

/* Devuelve { temp, condition, city, region, source } o null si no hay red. */
export async function getLiveWeather() {
  const cached = readCache();
  if (cached) return cached;

  const place = (await locateByIp()) || WEATHER.fallback;
  const source = place === WEATHER.fallback ? 'service-area' : 'ip';
  try {
    const value = { ...(await fetchTemperature(place)), city: place.city, region: place.region, source };
    writeCache(value);
    return value;
  } catch {
    return null;
  }
}

/* Ubicación exacta: solo después de que la persona toque el botón. */
export function getPreciseWeather() {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const place = { latitude: coords.latitude, longitude: coords.longitude, city: '', region: '' };
        try {
          const rev = await withTimeout(
            `${WEATHER.reverseUrl}?latitude=${place.latitude.toFixed(3)}&longitude=${place.longitude.toFixed(3)}&localityLanguage=en`,
          );
          place.city = rev.city || rev.locality || '';
          place.region = (rev.principalSubdivisionCode || '').split('-')[1] || '';
        } catch { /* sin nombre de ciudad: se muestra "Your location" */ }
        try {
          const value = { ...(await fetchTemperature(place)), city: place.city, region: place.region, source: 'gps' };
          writeCache(value);
          resolve(value);
        } catch {
          resolve(null);
        }
      },
      () => resolve(null),
      { timeout: 8000, maximumAge: 5 * 60 * 1000 },
    );
  });
}

export const coolFrom = WEATHER.coolFrom;
