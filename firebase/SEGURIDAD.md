# Seguridad del sitio y del panel

El sitio es **estático** (GitHub Pages) y usa **Firebase** (Firestore, Auth y Storage) como único
"servidor". Eso decide qué se puede asegurar en el código y qué necesita una consola o un servidor.
Este documento dice, punto por punto, qué hay, dónde está y qué falta activar.

## Resumen

| Punto | Estado | Dónde |
|---|---|---|
| Seguridad por filas (RLS) | Hecho | `firebase/firestore.rules` y `storage.rules`: lista blanca de campos, tipos, tamaños y roles; todo lo demás cerrado |
| Validación del lado del servidor | Hecho | Las mismas reglas, y la función `functions/` (reseñas) cuando se despliegue |
| Sanitización de entradas | Hecho | `js/modules/sanitize.js` (navegador) y `functions/lib/review.js` (servidor); el HTML nunca se inserta: se muestra con `textContent` |
| Autenticación con expiración de sesión | Hecho | Panel: cierre a los 30 min sin uso y a las 12 h (`js/admin/session.js`); el servidor rechaza a las 12 h (`auth_time` en las reglas) |
| Cifrado | Hecho (lo da la plataforma) | HTTPS obligatorio (GitHub Pages + certificado); Firebase cifra en tránsito y en reposo; contraseñas con hash en Firebase Auth. La sal de las IP vive en Secret Manager |
| CORS | Hecho en la función; N/A en el sitio | La función solo responde a `mtaheat.com` y `www.mtaheat.com` (sin comodines). Un sitio estático no tiene CORS que configurar. Bucket de Storage: `firebase/cors.json` (paso 7) |
| Rate limiting / IP limiting | Listo, falta desplegar | `functions/index.js`: 3 reseñas por hora y 5 por día por IP, tope global de 200 al día. Antes de desplegar, solo hay un freno en el navegador (no detiene a un bot) |
| `.env` | Hecho | `.env.example` (raíz y `functions/`); `.gitignore` bloquea `.env`, llaves y cuentas de servicio |
| Secretos en GitHub | Nada que guardar hoy | No hay secretos en el sitio. Si algún día se automatiza algo: Settings > Secrets and variables > Actions. `python tools/scan_secrets.py` y la revisión de GitHub Actions vigilan que no se suba ninguno |
| Política de seguridad de contenido (CSP) | Hecho | `<meta>` en cada página, generado por `tools/build_csp.py` |

## Lo que un sitio estático NO puede hacer (y la alternativa real)

- **Limitar IPs o peticiones en las páginas.** GitHub Pages sirve archivos sin ejecutar código tuyo. Lo único
  que se puede abusar es Firebase (reseñas), y esas peticiones salen del navegador directo a Google, sin pasar
  por el dominio. Por eso el límite por IP está en la función, no en el sitio.
- **Cabeceras HTTP reales** (`frame-ancestors`, HSTS, etc.). Una CSP en `<meta>` no las soporta. El panel tiene
  una comprobación en JavaScript contra marcos (`js/admin/admin.js`). Si algún día el dominio pasa por Cloudflare
  con proxy, se pueden añadir con una Transform Rule; `firebase.json` ya trae la lista de cabeceras para copiar.
  Hoy el dominio apunta directo a GitHub (Cloudflare solo hace de DNS).
- **`.env` en el navegador.** Todo lo que carga una página es público. Por eso `js/config.js` solo tiene datos
  públicos. La `apiKey` de Firebase identifica el proyecto, no da acceso: el acceso lo dan las reglas.

## Pasos para activarlo (en este orden)

### 1. Publicar las reglas nuevas
Firebase Console > Firestore > Reglas: pegar `firebase/firestore.rules` y **Publicar**. Lo mismo en
Storage > Reglas con `firebase/storage.rules`.
**Luego probar:** entrar al panel, subir una foto y aprobar una reseña. Las reglas ahora exigen una sesión de
menos de 12 horas y solo aceptan fotos JPG, PNG o WebP. Si algo falla con "No tienes permiso", cerrar sesión y
volver a entrar; si sigue, quitar la función `fresh()` de las dos reglas y volver a publicar (y avisar).

### 2. Restringir la llave web de Firebase (muy recomendable)
Google Cloud Console > APIs y servicios > Credenciales > la llave "Browser key" del proyecto > Restricciones de
aplicaciones: **Sitios web (referentes HTTP)** y agregar `https://mtaheat.com/*`, `https://www.mtaheat.com/*` y
`http://localhost:5500/*` (solo para probar). Así la llave no sirve en otros sitios.

### 3. Presupuesto y alertas
Google Cloud Console > Facturación > Presupuestos y alertas: crear uno bajo (por ejemplo 5 USD al mes) con avisos
al 50 %, 90 % y 100 %. Es la protección real contra un uso abusivo del plan Blaze.

### 4. Desplegar la función de reseñas (límite por IP)
Una sola vez, en PowerShell, desde la carpeta del proyecto:

```powershell
npm install -g firebase-tools
firebase login
firebase use more-than-air-and-heating
```

Guardar la sal secreta de las IP. El comando genera un valor al azar y lo manda directo a Secret Manager (nadie
lo ve ni queda en archivos):

```powershell
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))" | firebase functions:secrets:set IP_HASH_SALT --data-file -
```

Desplegar la función y las reglas:

```powershell
firebase deploy --only functions
```

Al terminar, Firebase muestra la dirección de `submitReview`. Copiarla en `js/config.js`, en
`REVIEWS.endpoint`. Probar enviando una reseña desde el sitio. Cuando funcione, cerrar la creación directa:
en `firebase/firestore.rules`, en `match /reviews`, cambiar la condición de `allow create` por
`allow create: if false;` y publicar las reglas. Desde ahí, las reseñas solo entran por la función
(con límite por IP y validación del servidor).

Después, en Firebase Console > Firestore > TTL: crear una política en la colección `rateLimits`, campo
`expireAt`. Así los contadores de IP se borran solos.

### 5. App Check (opcional, suma protección contra bots)
Crear una clave reCAPTCHA v3 para `mtaheat.com`, registrarla en Firebase Console > App Check, poner la **clave
de sitio** en `js/config.js` (`APP_CHECK.siteKey`) y, cuando el sitio ya la use, activar "Aplicar" para
Firestore y Storage. Para que la función también la exija: `REQUIRE_APP_CHECK=true` en `functions/.env`.
La clave secreta de reCAPTCHA se queda en Firebase; nunca va en el código.

### 6. GitHub
Settings > Code security: activar **Secret scanning** y **Push protection**. Activar verificación en dos pasos en
la cuenta de GitHub y en la de Google/Firebase del dueño.

### 7. CORS del bucket de Storage (opcional)
Solo importa si algún día el sitio lee archivos del bucket con `fetch` (hoy solo los muestra en `<img>`).

```powershell
gcloud storage buckets update gs://more-than-air-and-heating.firebasestorage.app --cors-file=firebase/cors.json
```

### 8. Ajuste opcional de Firebase Auth
En Authentication > Configuración > Acciones del usuario, "Habilitar creación (registro)" está activo porque el
panel crea cuentas de miembros. Se puede dejar apagado y encenderlo solo al agregar a alguien: una cuenta nueva
no da ningún permiso por sí sola (el permiso es estar en `admins` o ser dueño), pero apagarlo evita cuentas basura.

## Mantenimiento

- Editar un `<script>` escrito dentro de un HTML, o agregar un servicio externo (otro mapa, otro análisis):
  correr `python tools/build_csp.py` (los permisos están en `PROFILES` de ese archivo) y revisar la consola del
  navegador: un bloqueo aparece como "Refused to load… Content Security Policy".
- Antes de subir: `python tools/scan_secrets.py`, `node --test tests/*.test.mjs` y, en `functions/`, `npm test`.
  GitHub Actions corre lo mismo en cada subida (`.github/workflows/checks.yml`).
- Si una llave o contraseña llegó a subirse a git, se considera expuesta aunque se borre después: cambiarla en el
  servicio de origen.
