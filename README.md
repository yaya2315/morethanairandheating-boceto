# More Than Air and Heating LLC — sitio web

Sitio estático en HTML, CSS y JS puros que reemplaza al sitio de Wix. Publicado en https://mtaheat.com con GitHub Pages.
Diseño y desarrollo: Black Hole Code.

> **Estado: publicado.** Abierto a buscadores (`robots.txt` y `sitemap.xml`). Sin marcadores pendientes: las fotos del inicio y de servicios, la galería y las reseñas las maneja el cliente desde el panel (`/admin/`).

## Ver el sitio en local

Los módulos de JS y el sprite de íconos no funcionan abriendo el archivo con doble clic (`file://`). Hay que usar un servidor local:

```powershell
python serve.py
```

Luego abrir http://localhost:5500 (o usar la extensión Live Server de VS Code).

`serve.py` es igual que `python -m http.server 5500`, pero pide al navegador que no guarde copias (así los cambios en CSS y JS se ven al recargar) y vuelve a generar el CSS combinado cuando cambia algo en `css/`.

## CSS: se edita por partes, se publica en uno

Los estilos se editan en los archivos de `css/base`, `css/components` y `css/sections`. El sitio no los carga uno por uno: carga `css/styles.min.css`, que los junta en un solo archivo comprimido (una petición en vez de 27).

- Con `python serve.py` abierto, el archivo combinado se regenera solo al recargar.
- Si se editó el CSS sin `serve.py`, generarlo antes de subir los cambios:

```powershell
python tools/build_css.py
```

Para agregar un archivo de CSS nuevo, sumarlo con su `@import` en `css/styles.css` (ahí está el orden y la capa de cada uno).

## Cómo está organizado el sitio

Cada sección es una "página" con deslizamiento lateral, en este orden:

`Reviews ← Inicio → Services → Why us → Service area → Contact`

- **Reviews** no está en el menú: se llega con la flecha translúcida del hero (y con el paginador de cada sección).
- Cada sección tiene un banner con la misma onda del hero. La onda se desplaza en el sentido del movimiento al cambiar de sección (`js/modules/router.js`).
- **Idioma:** el botón EN / ES de la cabecera cambia el sitio. Los textos en español están en `js/i18n/es.js` (clave = texto en inglés). Para agregar un texto nuevo, escribirlo en inglés en el HTML y agregar su traducción ahí.

## Estructura

```
├── index.html               Página principal
├── privacy.html             Aviso de privacidad y cookies (inglés y español)
├── admin/                   Panel de administración (reseñas, galería, fotos, miembros),
│                            instalar.html (enlace viejo: lleva al panel), manifiesto, íconos y sw.js
├── 404.html                 Página de error (GitHub Pages y Firebase la usan solas)
├── robots.txt, sitemap.xml  Para buscadores (permitido, menos /admin/)
├── CNAME                    Dominio del sitio en GitHub Pages (mtaheat.com)
├── firebase.json            Configuración de Firebase (reglas y hosting)
├── css/
│   ├── styles.css           Índice de los parciales, en orden y por capas
│   ├── styles.min.css       Lo que carga el HTML: todo junto y comprimido (generado, no editar)
│   ├── base/                tokens (colores, tipografía, espacios), reset, tipografía, layout, utilidades
│   ├── components/          botones, credenciales, formularios, estrellas, encabezado, barra móvil, aviso de cookies
│   └── sections/            hero, credenciales, servicios, por qué elegirnos, zona, reseñas, contacto, pie
├── js/
│   ├── main.js              Punto de entrada
│   ├── config.js            Teléfono, WhatsApp, correo, endpoint del formulario, Analytics y config de Firebase
│   ├── modules/             encabezado, termostato, enlaces de contacto, formularios, reseñas,
│   │                        galería y fotos del sitio, aviso de cookies, Analytics, Firebase
│   ├── admin/               Panel: entrar, reseñas, galería, fotos del sitio, miembros
│   └── privacy.js           Idioma de la página de privacidad
├── assets/
│   ├── img/logo/            Logo nuevo: isotipo sol y copo + tipografía Archivo convertida a trazos (ver abajo),
│   │                        logo.png (720 px, para Google), og-image.png (redes) y png/ (todos los
│   │                        logos finales en PNG, ver abajo)
│   ├── img/hero|services|badges|gallery/   (para fotos reales del cliente)
│   ├── icons/               sprite.svg, favicons, manifest
│   └── fonts/               Archivo variable (latin y latin-ext), Bricolage Grotesque (titular del inicio) y sus licencias OFL
├── tools/build_css.py       Genera css/styles.min.css
├── tools/build_logo_png.py  Genera los logos en PNG (assets/img/logo/png/) desde los SVG
├── firebase/                Reglas e índices de Firestore + guía de configuración
└── pages/                   Páginas adicionales futuras
```

`docs/research/` y `data/` existen solo en local: tienen notas internas y datos del cliente que no deben estar en un repositorio público.

## Sistema de diseño

- **Color:** azul monzón `#0F2A4A` (texto y fondos oscuros), azul del logo `#1F5FAD`, turquesa `#0B7A86`, naranja de acción `#C2410C` (solo para "Llamar"), fondo frío `#F3F6FA`. Todos con contraste AA.
- **Tipografía:** Archivo en todo el sitio (ancho expandido para títulos, normal para texto). El titular del inicio mezcla dos letras, una por frase: "Cool in summer." en Archivo ancha y fina (aire) y "Warm in winter." en Bricolage Grotesque gruesa (calor). Se enciende en color la frase de la temporada que marca el termostato.
- **Espaciado:** escala de 4/8 px en `css/base/tokens.css`.
- **Elemento distintivo:** termostato interactivo Verano/Invierno en el hero, que repite la división sol/copo de nieve del logo.

## Logo

Isotipo sol y copo, sobre fondo transparente: la mitad de arriba es un sol (calor) y la de abajo un copo de nieve (frío), separados por una franja libre que hace de horizonte. Para fondos oscuros, el copo usa un azul más claro (versiones `-white`). La línea "MORE THAN AIR" lleva un corte horizontal.

| Archivo | Uso |
|---|---|
| `logo-compact.svg` | Encabezado del sitio |
| `logo.svg` | Horizontal sin subtítulo |
| `logo-full.svg` | Horizontal con "Más que aire y calefacción" (documentos, impresos) |
| `logo-white.svg` | Horizontal para fondos oscuros |
| `logo-mono.svg` | Un solo color (sellos, bordado, fax) |
| `logo-vertical.svg` / `logo-vertical-white.svg` | Vertical (documentos, carteles) |
| `logo-mark.svg` | Solo el isotipo |
| `logo-mark-small.svg` | Isotipo simplificado para 32 px o menos (favicon) |
| `logo-nombre.svg` / `logo-nombre-full.svg` | Estilo "O del nombre": el isotipo con aro ocupa la O de MORE. Página 404 |
| `logo-nombre-white.svg` / `logo-nombre-mono.svg` | Estilo "O del nombre" para fondos oscuros (pie de página e imagen para redes) y a un color |
| `logo-o.svg` | Isotipo redondo suelto, sin aro: el aro solo va cuando hace de O dentro del nombre (fotos de perfil circulares, sellos) |

Hay dos estilos y no se mezclan en una misma pieza:

- **Sol y copo** (las dos mitades sin fondo): encabezado, favicon e íconos de la app.
- **O del nombre**: pie de página, imagen para redes, página 404, camioneta, camisas, facturas y cotizaciones.
- **Isotipo redondo suelto** (`logo-o.svg`): fotos de perfil de Facebook y Google.

Colores: calor `#FDA50F` → `#E3260E`, frío `#3DB2EA` → `#2156AE` (en fondos oscuros `#9BDCF8` → `#3DB2EA`), texto `#0F2A4A`.

### Logos en PNG (`assets/img/logo/png/`)

Cada SVG de la tabla tiene su PNG con fondo transparente y margen parejo (2000 a 2500 px de ancho; los isotipos, 1200 px), para usarlos donde no se aceptan SVG: firmas de correo, Gmail, Word, redes, impresión. Los `-white` son blancos: se ven solo sobre fondo oscuro.

| Archivo | Uso |
|---|---|
| `perfil-gmail-blanco.png` / `perfil-gmail-azul.png` | Foto de perfil de Gmail, WhatsApp y Facebook (1000 × 1000, fondo blanco o azul, con margen para el recorte en círculo) |
| `logo-compact.png`, `logo.png`, `logo-full.png` | Firma de correo y documentos (fondo claro) |
| `logo-white.png`, `logo-nombre-white.png`, `logo-vertical-white.png` | Fondos oscuros |
| `logo-mark.png`, `logo-o.png` | Solo el isotipo |
| `logo-fondo-azul.png` / `logo-fondo-celeste.png` | Logo completo con fondo de color (2400 × 800, horizontal): portadas, banners, fondos de documento |

Si cambia algún SVG, se vuelven a generar con `python tools/build_logo_png.py` (necesita Pillow y Edge).

El logo anterior del cliente (el registrado, que el sitio ya no usa) se conserva solo como archivo de origen en `Logo/Logo_1.jpeg`, fuera del sitio. Su redibujo y la versión con listones de rejilla quedaron en el historial de git (commit caae6fa).

## Google Analytics

`js/modules/analytics.js` carga Google Analytics 4 (ID en `js/config.js` → `ANALYTICS`) **solo en `mtaheat.com` y solo si la persona acepta el aviso de cookies** (`js/modules/consent.js`). En el boceto de GitHub y en local no carga nada. "Cookie settings" en el pie vuelve a mostrar el aviso; la página `privacy.html` (inglés y español) explica qué se recoge.

Qué mide, sin datos personales:

| Evento | Cuándo |
|---|---|
| `page_view` | Cada sección cuenta como página: `/`, `/services`, `/why-us`, `/area`, `/contact`, `/reviews` |
| `phone_call` | Clic en un botón de llamar |
| `whatsapp_click` | Clic en un botón de WhatsApp |
| `email_click` | Clic en un enlace de correo |
| `generate_lead` | Cotización enviada (con el servicio elegido) |

En Analytics, dentro del flujo de datos **Sitio web**, entrar a **Medición mejorada (engrane) → Cambios de página según el historial del navegador** y apagarlo, para que las secciones no se cuenten dos veces. Marcar `phone_call`, `whatsapp_click` y `generate_lead` como **eventos clave** (Admin → Eventos) cuando aparezcan.

## Panel de administración (`admin/`)

En `/admin/` (no aparece en buscadores). Se entra con una cuenta de Firebase Authentication.

- **Reseñas:** aprobar, rechazar, volver a pendiente o borrar.
- **Galería:** subir varias fotos a la vez, agregar videos con el enlace de YouTube, editar descripción (español e inglés), **lugar** y **fecha**, ordenar, cambiar la foto y borrar. En el sitio sale en **Servicios**, debajo de la lista de servicios ("Our work"); mientras esté vacía no se muestra. El video se carga hasta que le dan play (`youtube-nocookie.com`).
- **Fotos del sitio:** la foto del inicio y la de servicios (`data-site-photo` en `index.html`), con su descripción para lectores de pantalla.
- **Recortador:** antes de subir, cada foto se acomoda en un recuadro con la forma exacta de su espacio (`js/admin/cropper.js`): galería horizontal 4:3 (1600 × 1200 y miniatura 640 × 480), fotos del sitio vertical 4:5 (1200 × 1500). Avisa si la foto es muy chica y nunca la agranda.
- **Miembros (solo el dueño):** agregar con el correo (se crea la cuenta y le llega un correo para elegir contraseña) o con el UID si ya tiene cuenta, y quitar acceso.
- **¿Olvidaste tu contraseña?:** manda un enlace al correo; si en Firebase se configuró el panel como URL de acción, la contraseña nueva se crea dentro del panel.

- **Ojo en la contraseña** para verla mientras se escribe.

**App instalable:** el panel se instala como app (`admin/manifest.webmanifest`, íconos en `admin/icons/`, `admin/sw.js`). El botón **Install app** (arriba en el panel, y en la pantalla de entrar) abre una ventana que detecta el teléfono (`js/admin/install.js`): en Android y computadora instala con un toque; en iPhone muestra los pasos de Safari → Compartir → Agregar a pantalla de inicio (Apple no permite un botón de instalar). Tiene botones para copiar el enlace o mandarlo por WhatsApp. El enlace viejo `admin/instalar.html` lleva al panel con esa ventana abierta. **Idioma:** el panel abre en inglés; los botones EN/ES de arriba lo cambian y la elección se guarda en el navegador (`js/admin/lang.js`, textos fijos en `js/admin/en.js`).md`.

## Mapa de la zona de servicio

`js/modules/service-map.js`: Leaflet 1.9.4 (desde unpkg, con verificación de integridad) y mapas de OpenStreetMap, sin clave. Se carga cuando el mapa aparece en pantalla. Las ciudades y sus coordenadas están en `CITIES`; si cambian las zonas, editar ahí y la lista de `index.html`. En teléfono no se arrastra con un dedo (para no atrapar el scroll); se acerca con + y −.

## Formulario de cotización

El sitio no guarda los datos. Al enviar, el cliente elige **WhatsApp** o **correo** y se le abre el mensaje ya escrito (servicio, nombre, teléfono, correo y lo que escribió), dirigido al (602) 919-2703 o a `info@mtaheat.com` (`js/config.js` → `SITE`).

## Marcadores

Buscar todos los pendientes:

```powershell
Select-String -Path index.html, js\config.js -Pattern "\[[A-ZÁÉÍÓÚ_ ]+"
```

## Dominio (mtaheat.com)

El sitio se sirve con GitHub Pages desde la rama `main`; el archivo `CNAME` de la raíz le dice a GitHub que el dominio es `mtaheat.com`. El dominio está en Cloudflare, que también guarda los registros del correo (Google Workspace). Registros del sitio, todos en **DNS only** (nube gris), para que GitHub pueda emitir el certificado HTTPS:

| Tipo | Nombre | Contenido |
|---|---|---|
| A | `@` | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (cuatro registros) |
| AAAA | `@` | `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153` (opcionales, para IPv6) |
| CNAME | `www` | `yaya2315.github.io` |

No tocar los registros MX, SPF, DKIM, DMARC ni de verificación de Google: son del correo. En GitHub: Settings → Pages → Custom domain `mtaheat.com` y, cuando el certificado esté listo, **Enforce HTTPS**.

El sitio está abierto a buscadores. Falta darlo de alta en Google Search Console (con la cuenta del negocio) y enviar `https://mtaheat.com/sitemap.xml`.

## Publicación (hecha)

1. Marcadores reemplazados: ROC con enlace al registro oficial de Arizona, Trane confirmado por el cliente (sin logo: falta permiso por escrito), correo y WhatsApp, configuración de Firebase.
2. `noindex` y aviso de boceto quitados del inicio y de la página de privacidad; `404.html` y `admin/` mantienen `noindex` a propósito.
3. `css/components/placeholder.css` borrado (ya no hay marcadores amarillos).
4. `robots.txt` permite buscadores (menos `/admin/`) y apunta a `sitemap.xml`.
5. `[DOMINIO]` reemplazado por `https://mtaheat.com/` (canonical, Open Graph y Schema.org).

Pendientes de la cuenta del negocio:

- Google Search Console: verificar `mtaheat.com` y enviar el sitemap.
- Firebase → Authentication → Plantillas → Restablecimiento de contraseña: URL de acción `https://mtaheat.com/admin/`.
- Instalar de nuevo la app del panel desde `https://mtaheat.com/admin/` (la instalada desde otra dirección queda atada a ella).
- Logo de Trane: solo con permiso por escrito y los archivos oficiales de la marca.
- Fotos reales: las sube el cliente desde el panel (Fotos del sitio y Galería).
- Antes de cambiar el contenido, volver a verificar que la licencia ROC 330581 siga activa.

## Seguridad

Reglas de Firestore y Storage con validación en el servidor, sesión del panel con vencimiento, política de
seguridad de contenido (CSP) en cada página, limpieza de entradas y una función con límite por IP para las
reseñas. Qué hay, qué falta activar y los comandos: [`firebase/SEGURIDAD.md`](firebase/SEGURIDAD.md).

Antes de subir cambios: `python tools/scan_secrets.py`, `python tools/build_csp.py --check`,
`node --test tests/*.test.mjs` y, en `functions/`, `npm test`.

## Subir cambios

```powershell
git add .
```

```powershell
git commit -m "Describe el cambio"
```

```powershell
git push
```
