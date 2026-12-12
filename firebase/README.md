# Firebase: reseñas, galería, fotos del sitio y panel

Proyecto: `more-than-air-and-heating` (plan Blaze, con Storage en `us-west1`). Su configuración está en `js/config.js` → `FIREBASE_CONFIG`.

## Qué guarda

| Dónde | Qué | Quién lo ve | Quién lo cambia |
|---|---|---|---|
| Firestore `reviews` | Reseñas (`status`: `pending`, `approved`, `rejected`) | Todos las aprobadas; administradores todas | Visitantes crean pendientes; administradores cambian el estado o borran |
| Firestore `media` | Galería: fotos y videos de YouTube, con `order`, `place` (lugar) y `takenAt` (fecha AAAA-MM-DD) | Todos | Administradores |
| Firestore `site/photos` | Fotos fijas del sitio (`hero`, `services`) | Todos | Administradores |
| Firestore `admins` | Miembros del panel (un documento por UID) | El dueño (y cada miembro el suyo) | Solo el dueño |
| Storage `media/` y `site/` | Las imágenes (WebP, comprimidas en el navegador) | Todos | Administradores |
| Firestore `social` | Multimedia para Facebook: pieza (`file`), zona (`kind`: `publicacion`, `reel`, `historia`), fecha (`date`), cómo subirla (`how`), texto con etiquetas (`caption`) y si ya se subió (`done`) | Solo administradores (no sale en la página) | Administradores |
| Storage `social/` | Los archivos de Multimedia (PNG, JPG, WebP o MP4 de hasta 100 MB) | Solo administradores | Administradores |

## Multimedia para Facebook (panel → Multimedia)

Piezas listas para que el dueño las suba a Facebook, separadas por zona (publicaciones, reels, historias), con fecha, texto y etiquetas. **No salen en la página web.**

- **Agregar o actualizar piezas (diseñador):** en la carpeta de redes sociales, `node _plantillas/campana/calendario.js` genera `facebook/multimedia.json`. Luego, en el panel → Multimedia → *Agregar piezas nuevas*, elegir la carpeta `redes sociales/facebook`: sube solo lo nuevo o lo que cambió y respeta lo que ya está marcado como subido.
- **Subir a Facebook (dueño):** copia el texto y abre Meta Business Suite en el lugar de esa zona (en la computadora también descarga el archivo; en el celular abre el menú de compartir para elegir Facebook). Después se marca *Ya la subí*.
- Para que funcione hay que publicar las reglas de abajo (incluyen `social`).

## Quién es administrador

- **Dueño** y **desarrollador**: fijos en las reglas (`isOwner()`, `isDeveloper()`). Para quitarle el acceso al desarrollador se borra su función en las reglas y se vuelven a publicar.
- **Miembros**: los agrega o quita el dueño desde el panel (`admin/` → Miembros). Su permiso es el documento `admins/{uid}`.

## Publicar reglas e índice (cada vez que cambien)

Desde la consola, sin instalar nada:

1. **Firestore Database → Reglas**: borrar lo que hay, pegar `firestore.rules` → **Publicar**.
2. **Storage → Reglas**: borrar lo que hay, pegar `storage.rules` → **Publicar**. La primera vez pide permiso para que Storage lea Firestore (para saber quién es miembro): **aceptar**.
3. Índice de las reseñas (ya creado): colección `reviews`, `status` ascendente, `createdAt` descendente.

O con la CLI, desde la raíz del proyecto:

```powershell
npm install -g firebase-tools
```

```powershell
firebase login
```

```powershell
firebase use --add
```

```powershell
firebase deploy --only firestore,storage
```

## Ajustes de Authentication para el panel

1. **Configuración → Acciones del usuario → Habilitar creación (registro): activado.** Lo necesita el panel para crear la cuenta de un miembro nuevo. Una cuenta creada por alguien más no puede hacer nada: los permisos dependen de las reglas (dueño, desarrollador o `admins`).
2. **Plantillas → Restablecimiento de contraseña:**
   - Idioma de la plantilla: **Español**.
   - Lápiz → **Personalizar URL de acción** → la dirección del panel: `https://yaya2315.github.io/morethanairandheating-boceto/admin/` (al publicar: `https://mtaheat.com/admin/`). Así la contraseña nueva se crea dentro del panel. Sin este paso también funciona, con la página de Google.
3. **Configuración → Dominios autorizados**: `yaya2315.github.io` y `mtaheat.com`.

## Pendiente

- Activar App Check (reCAPTCHA) para bloquear bots en reseñas y cuentas.
- Aviso por correo cuando llega una reseña nueva (requiere Cloud Functions o un servicio externo).
