/* Firebase compartido: lo usan las reseñas, la galería y el panel.
   El SDK se carga desde el CDN de Google solo cuando hace falta, así no pesa
   en la carga inicial del sitio. */
import { FIREBASE_CONFIG, FIREBASE_SDK_VERSION } from '../config.js';

const BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

let appPromise = null;
let dbPromise = null;

export function isConfigured() {
  return Boolean(FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.apiKey);
}

/** Carga un módulo del SDK (firebase-auth, firebase-storage...). */
export function sdk(name) {
  return import(`${BASE}/${name}.js`);
}

export function getApp() {
  if (!appPromise) {
    appPromise = sdk('firebase-app').then((appSdk) => ({
      app: appSdk.initializeApp(FIREBASE_CONFIG),
      appSdk,
    }));
  }
  return appPromise;
}

/** Firestore: { db, fs } donde fs son las funciones del SDK. */
export function getDb() {
  if (!dbPromise) {
    dbPromise = Promise.all([getApp(), sdk('firebase-firestore')]).then(([{ app }, fs]) => ({
      db: fs.getFirestore(app),
      fs,
    }));
  }
  return dbPromise;
}
