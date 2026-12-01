/* ==========================================================================
   Configuración del sitio: único lugar para cambiar datos de conexión.
   Lo que está vacío es un marcador pendiente; el sitio funciona igual y
   muestra un aviso en lugar de fallar.
   ========================================================================== */
export const SITE = {
  phoneDisplay: '(602) 919-2703',
  phoneHref: 'tel:+16029192703',

  // WhatsApp: el mismo número del teléfono (solo dígitos, con el 1 de EE. UU.)
  whatsappNumber: '16029192703',
  whatsappMessage: 'Hello, I would like to request an estimate for heating or air conditioning.',

  // Correo del negocio (Google Workspace). También recibe las cotizaciones
  // que el cliente elige mandar por correo.
  email: 'info@mtaheat.com',
  emailSubject: 'Estimate request: heating or air conditioning',
};

// Panel de administración (admin/). Solo para mostrar u ocultar opciones en
// pantalla: los permisos reales los dan firebase/firestore.rules y storage.rules.
export const ADMIN = {
  ownerUid: 'oUzP5Xdb9db5J1pzxKcbCbIsog63',
  developerUid: '13Sb3Gp4rPMDCRAeJ2DfGwJefBg2',
  // Vencimiento de la sesión del panel (js/admin/session.js): se cierra sola
  // tras estos minutos sin tocar nada, y en todo caso a las horas indicadas
  // desde que se escribió la contraseña. El servidor aplica el mismo tope de
  // 12 h en firebase/firestore.rules y storage.rules: si se cambia aquí,
  // cambiarlo allá también.
  session: { idleMinutes: 30, maxHours: 12 },
};

// Reseñas. Con endpoint vacío el formulario guarda directo en Firestore
// (validado por las reglas). Con la dirección de la función submitReview
// (functions/, ver firebase/SEGURIDAD.md) pasa por ella: límite por IP,
// validación en el servidor y CORS. La dirección no es secreta.
export const REVIEWS = {
  endpoint: '',
};

// Firebase App Check (reCAPTCHA v3): comprueba que las peticiones vienen de este
// sitio y no de un script. La clave de sitio es pública; vacía = desactivado.
// Se obtiene en Google reCAPTCHA y se registra en Firebase > App Check.
export const APP_CHECK = {
  siteKey: '',
};

// Google Analytics 4. Solo mide en el dominio real (hosts): en el boceto de
// GitHub y en local no se carga nada, para no mezclar pruebas con visitas.
// El ID de medición no es secreto: se ve en el código de cualquier sitio.
export const ANALYTICS = {
  measurementId: 'G-ZSDNDX1NP7',
  hosts: ['mtaheat.com', 'www.mtaheat.com'],
};

// Clima en vivo del hero (Open-Meteo: gratis, sin clave). Para ubicar al
// visitante se consulta ipwho.is (solo envía su IP, devuelve ciudad y
// coordenadas). Pon ipLookup en false para no usar ningún servicio externo
// de ubicación: entonces se muestra el clima de la zona de servicio.
export const WEATHER = {
  ipLookup: true,
  ipLookupUrl: 'https://ipwho.is/?fields=success,city,region_code,country_code,latitude,longitude',
  forecastUrl: 'https://api.open-meteo.com/v1/forecast',
  reverseUrl: 'https://api.bigdatacloud.net/data/reverse-geocode-client',
  // Zona de servicio usada si falla la ubicación del visitante
  fallback: { city: 'Phoenix', region: 'AZ', latitude: 33.4484, longitude: -112.074 },
  // A partir de esta temperatura (°F) el hero abre en modo aire acondicionado
  coolFrom: 70,
};

// Firebase Console > Configuración del proyecto > Tus apps > App web.
// Estos datos son públicos por diseño: la seguridad la dan las reglas de
// firebase/firestore.rules. Sin measurementId a propósito: Analytics se
// carga aparte (ANALYTICS, arriba) y solo en el dominio real.
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCDRyx2AfBeYfYku-oyYVaE7FI3WRrC78Q',
  authDomain: 'more-than-air-and-heating.firebaseapp.com',
  projectId: 'more-than-air-and-heating',
  storageBucket: 'more-than-air-and-heating.firebasestorage.app',
  messagingSenderId: '877418949705',
  appId: '1:877418949705:web:af2233448f772699df2398',
};

export const FIREBASE_SDK_VERSION = '11.0.2';
