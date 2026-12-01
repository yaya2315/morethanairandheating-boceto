# Conectar las recomendaciones de Facebook con el sitio

La función `syncFacebookReviews` (en `functions/index.js`) lee las recomendaciones de la
página de Facebook cada 12 horas y las guarda junto a las reseñas del sitio. Trae las que
ya existen y las nuevas.

- **Las positivas** salen solas en el sitio, con la etiqueta "Recommended on Facebook".
- **Las negativas** quedan **pendientes** en el panel (`/admin/` → Reseñas) para que el dueño decida.
- Si el dueño quita una del sitio desde el panel, se respeta: la sincronización no le cambia el estado.
- Las recomendaciones sin texto no se traen, porque no hay nada que mostrar.
- Facebook no usa estrellas, así que estas reseñas no cuentan para el promedio de estrellas.

Hace falta hacer esto **una sola vez**. Toma unos 20 minutos.

---

## Antes de empezar

- La persona que haga los pasos 1 a 5 tiene que ser **administradora de la página de
  Facebook** de More Than Air and Heating (normalmente el dueño). Si no lo es, que el dueño
  la agregue en la página: **Configuración → Acceso a la página**.
- Para los pasos 6 y 7: tener instalado Firebase CLI (`npm install -g firebase-tools`) y
  haber entrado con `firebase login` con la cuenta que tiene acceso al proyecto
  `more-than-air-and-heating`.
- **Nunca** pegue el token en el código, en un chat o en un correo: solo en el paso 6.

---

## 1. Crear la app en Meta for Developers

1. Entrar a <https://developers.facebook.com/> con la cuenta de Facebook que administra la página.
   Si es la primera vez, pedirá registrarse como desarrollador (gratis).
2. **Mis apps → Crear app**.
3. En el caso de uso, elegir el que permite **administrar una página** ("Administrar todo en tu
   página" o similar). Si pregunta el tipo de app, elegir **Negocio**.
4. Nombre de la app: por ejemplo `MTA sitio web`. Correo de contacto: el del negocio.
5. Crear. **No hace falta publicar la app ni pedir revisión a Meta**: como quien genera el token es
   administrador de la app y de la página, en modo de desarrollo ya puede leer su propia página.

## 2. Conseguir el número (ID) de la página

En Facebook, abrir la página → **Información → Transparencia de la página**: ahí sale el
**ID de la página** (solo números). Anotarlo.

(Si no aparece, se ve en el paso 4: `me/accounts` muestra el `id` de cada página.)

## 3. Pedir un token con los permisos correctos

1. Abrir el **Explorador de la API Graph**: <https://developers.facebook.com/tools/explorer/>
2. Arriba a la derecha, en **App de Meta**, elegir la app del paso 1.
3. En **Usuario o página**, elegir **Obtener token de acceso de usuario**.
4. En **Permisos**, agregar:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_read_user_content`
   - Si la página está dentro de un portafolio comercial de Meta, agregar también `business_management`.
5. **Generate Access Token**. Se abre una ventana de Facebook: aceptar y **marcar la página de
   More Than Air and Heating** cuando pregunte a qué páginas dar acceso.

## 4. Convertirlo en un token que no vence

El token del paso 3 dura una hora. Para que la función funcione siempre:

1. Copiar el token del paso 3 y abrir el **Depurador de tokens**:
   <https://developers.facebook.com/tools/debug/accesstoken/>
2. Pegarlo, **Depurar**, y abajo pulsar **Ampliar token de acceso**. Copiar el token largo que
   aparece (dura 60 días; es el token de *usuario* de larga duración).
3. Volver al Explorador de la API Graph, pegar ese token largo en el campo **Token de acceso** y
   consultar: `me/accounts`
4. En la respuesta, buscar la página de More Than Air and Heating y copiar su **`access_token`**.
   Ese es el **token de la página**.
5. Comprobarlo: pegarlo en el Depurador de tokens. Debe decir **Tipo: Página** y
   **Vence: Nunca**. Si dice que vence, repetir el paso 4 desde el principio.

## 5. Probar que se pueden leer las recomendaciones

En el Explorador de la API Graph, con el **token de la página** en el campo de token, consultar
(cambiar `ID_DE_LA_PAGINA` por el número del paso 2):

```
ID_DE_LA_PAGINA/ratings?fields=created_time,recommendation_type,review_text
```

Debe devolver una lista (`data`) con las recomendaciones. Si sale un error de permisos, revisar
que en el paso 3 estén los cuatro permisos y que se haya marcado la página.

## 6. Guardar el token y el ID en Firebase

En una terminal, en la carpeta del proyecto:

```powershell
firebase functions:secrets:set FB_PAGE_TOKEN
```

Pedirá el valor: pegar el **token de la página** del paso 4 y Enter. Queda guardado en Secret
Manager de Google, no en el código.

Después, crear el archivo `functions/.env` (no se sube a GitHub) con esta línea, con el número
del paso 2:

```
FB_PAGE_ID=123456789012345
```

(Si ya existe `functions/.env`, agregar la línea al final.)

## 7. Subir la función

```powershell
cd functions
npm install
cd ..
firebase deploy --only functions:syncFacebookReviews
```

## 8. Traer las recomendaciones ahora (la primera vez)

La función corre sola cada 12 horas. Para no esperar:

1. Abrir <https://console.cloud.google.com/cloudscheduler> con el proyecto `more-than-air-and-heating`.
2. En la lista aparece `firebase-schedule-syncFacebookReviews-us-central1`: menú de tres
   puntos → **Forzar una ejecución**.
3. En un minuto, las positivas ya salen en el sitio (sección Reviews) y las negativas están en el
   panel como pendientes.

Para ver qué pasó: **Firebase Console → Functions → syncFacebookReviews → Registros**. El último
mensaje dice cuántas recibió (`received`), cuántas guardó (`saved`) y cuántas eran nuevas (`created`).

---

## Si deja de funcionar

El token de la página deja de servir si la persona que lo generó **cambia su contraseña de
Facebook**, **deja de ser administradora de la página** o **quita el permiso a la app**. En los
registros aparece un error con código `190`.

Solución: repetir los pasos **3, 4 y 6** (token nuevo y guardarlo de nuevo con
`firebase functions:secrets:set FB_PAGE_TOKEN`) y volver a subir la función (paso 7).

## Versión de la API

La función usa la versión `v23.0` de la API Graph. Meta retira cada versión unos dos años después
de lanzarla. Si un día los registros dicen que la versión ya no existe, agregar en `functions/.env`
la versión vigente (se ve en <https://developers.facebook.com/docs/graph-api/changelog>), por ejemplo:

```
GRAPH_VERSION=v25.0
```

y volver a subir la función (paso 7).
