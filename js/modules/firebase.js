/* Firebase compartido: lo usan las reseñas, la galería y el panel.
   El SDK se carga desde el CDN de Google solo cuando hace falta, así no pesa
   en la carga inicial del sitio. */
import { FIREBASE_CONFIG, FIREBASE_SDK_VERSION, APP_CHECK } from '../config.js';

const BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

let appPromise = null;
let dbPromise = null;
let appCheck = null;

export function isConfigured() {
  return Boolean(FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.apiKey);
}

/** Carga un módulo del SDK (firebase-auth, firebase-storage...). */
export function sdk(name) {
  return import(`${BASE}/${name}.js`);
}

export function getApp() {
  if (!appPromise) {
    appPromise = sdk('firebase-app').then(async (appSdk) => {
      const app = appSdk.initializeApp(FIREBASE_CONFIG);
      // App Check: solo si hay clave de sitio en config.js. Si falla, el sitio sigue
      // (con la protección obligatoria activada en Firebase, esas peticiones se rechazan).
      if (APP_CHECK.siteKey) {
        try {
          const ac = await sdk('firebase-app-check');
          appCheck = {
            ac,
            instance: ac.initializeAppCheck(app, {
              provider: new ac.ReCaptchaV3Provider(APP_CHECK.siteKey),
              isTokenAutoRefreshEnabled: true,
            }),
          };
        } catch (error) {
          console.error('App Check:', error);
        }
      }
      return { app, appSdk };
    });
  }
  return appPromise;
}

/** Token de App Check para las peticiones a nuestra propia función; '' si no está activo. */
export async function getAppCheckToken() {
  if (!APP_CHECK.siteKey) return '';
  await getApp();
  if (!appCheck) return '';
  try {
    return (await appCheck.ac.getToken(appCheck.instance)).token;
  } catch {
    return '';
  }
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
