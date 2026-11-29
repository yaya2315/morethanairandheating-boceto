/* ==========================================================================
   Configuración del sitio: único lugar para cambiar datos de conexión.
   Lo que está vacío es un marcador pendiente; el sitio funciona igual y
   muestra un aviso en lugar de fallar.
   ========================================================================== */
export const SITE = {
  phoneDisplay: '(602) 919-2703',
  phoneHref: 'tel:+16029192703',

  // [WHATSAPP] Solo números con código de país, sin + ni espacios. Ej.: '16029192703'
  whatsappNumber: '',
  whatsappMessage: 'Hi! I would like a quote for heating or air conditioning.',

  // [FORM_ENDPOINT] URL del servicio que recibe las cotizaciones y las manda
  // por correo (ej.: Formspree https://formspree.io/f/xxxxxx).
  quoteEndpoint: '',
};

// [FIREBASE_CONFIG] Se copia desde Firebase Console > Configuración del
// proyecto > Tus apps > App web. Estos datos son públicos por diseño: la
// seguridad la dan las reglas de firebase/firestore.rules.
export const FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export const FIREBASE_SDK_VERSION = '11.0.2';
