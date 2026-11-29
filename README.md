# More Than Air and Heating LLC — sitio web (boceto)

Sitio estático en HTML, CSS y JS puros que reemplaza al sitio de Wix.
Diseño y desarrollo: Black Hole Code.

> **Estado: boceto para aprobación del cliente.** Los datos pendientes están resaltados en amarillo con la forma `[MARCADOR]`. El sitio tiene `noindex` para que Google no lo indexe hasta publicarlo con dominio propio.

## Ver el sitio en local

Los módulos de JS y el sprite de íconos no funcionan abriendo el archivo con doble clic (`file://`). Hay que usar un servidor local:

```powershell
python serve.py
```

Luego abrir http://localhost:5500 (o usar la extensión Live Server de VS Code).

`serve.py` es igual que `python -m http.server 5500`, pero pide al navegador que no guarde copias: así los cambios en CSS y JS se ven al recargar. Con el servidor normal el navegador puede seguir mostrando archivos viejos (si pasa, recargar con Ctrl + F5).

## Cómo está organizado el sitio

Cada sección es una "página" con deslizamiento lateral, en este orden:

`Reviews ← Inicio → Services → Why us → Service area → Contact`

- **Reviews** no está en el menú: se llega con la flecha translúcida del hero (y con el paginador de cada sección).
- Cada sección tiene un banner con la misma onda del hero. La onda se desplaza en el sentido del movimiento al cambiar de sección (`js/modules/router.js`).
- **Idioma:** el botón EN / ES de la cabecera cambia el sitio. Los textos en español están en `js/i18n/es.js` (clave = texto en inglés). Para agregar un texto nuevo, escribirlo en inglés en el HTML y agregar su traducción ahí.

## Estructura

```
├── index.html               Página principal
├── 404.html                 Página de error (GitHub Pages y Firebase la usan solas)
├── robots.txt               Bloquea buscadores mientras es boceto
├── firebase.json            Configuración de Firebase (reglas y hosting)
├── css/
│   ├── styles.css           Único CSS que carga el HTML (importa los parciales por capas)
│   ├── base/                tokens (colores, tipografía, espacios), reset, tipografía, layout, utilidades
│   ├── components/          botones, credenciales, formularios, estrellas, encabezado, barra móvil, marcadores
│   └── sections/            hero, credenciales, servicios, por qué elegirnos, zona, reseñas, contacto, pie
├── js/
│   ├── main.js              Punto de entrada
│   ├── config.js            Teléfono, WhatsApp, endpoint del formulario y config de Firebase
│   └── modules/             encabezado, termostato, enlaces de contacto, formularios, reseñas
├── assets/
│   ├── img/logo/            logo transparente (360 y 720 px), marca, imagen para redes (og-image.png), original
│   ├── img/hero|services|badges|gallery/   (para fotos reales del cliente)
│   ├── icons/               sprite.svg, favicons, manifest
│   └── fonts/               Archivo variable (latin y latin-ext) y su licencia OFL
├── firebase/                Reglas e índices de Firestore + guía de configuración
└── pages/                   Páginas adicionales futuras
```

`docs/research/` y `data/` existen solo en local: tienen notas internas y datos del cliente que no deben estar en un repositorio público.

## Sistema de diseño

- **Color:** azul monzón `#0F2A4A` (texto y fondos oscuros), azul del logo `#1F5FAD`, turquesa `#0B7A86`, naranja de acción `#C2410C` (solo para "Llamar"), fondo frío `#F3F6FA`. Todos con contraste AA.
- **Tipografía:** una sola familia, Archivo. Ancho expandido para títulos y normal para texto.
- **Espaciado:** escala de 4/8 px en `css/base/tokens.css`.
- **Elemento distintivo:** termostato interactivo Verano/Invierno en el hero, que repite la división sol/copo de nieve del logo.

## Marcadores

Buscar todos los pendientes:

```powershell
Select-String -Path index.html, js\config.js -Pattern "\[[A-ZÁÉÍÓÚ_ ]+"
```

## Antes de publicar con dominio propio

1. Reemplazar todos los `[MARCADOR]` del HTML y llenar `js/config.js`.
2. Verificar la licencia ROC 330581 en el registro oficial.
3. Quitar `<meta name="robots" content="noindex, nofollow">` y el aviso `.preview-note` del HTML.
4. Borrar `css/components/placeholder.css` y su `@import`.
5. Cambiar `robots.txt` (instrucciones dentro del archivo) y crear `sitemap.xml`.
6. Reemplazar `[DOMINIO]` en las etiquetas canonical, Open Graph y Schema.org.
7. Concatenar y minificar el CSS (quita las peticiones de `@import`). La fuente ya se aloja en `assets/fonts/`.
8. Configurar Firebase (ver `firebase/README.md`) y el servicio del formulario de cotización.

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
