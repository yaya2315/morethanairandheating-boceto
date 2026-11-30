# Reseñas con Firebase (etapa 3)

Proyecto: `more-than-air-and-heating` (plan Spark, gratis). Su configuración ya está en `js/config.js` → `FIREBASE_CONFIG`.

## Cómo funciona

1. Un cliente llena el formulario de reseña.
2. Se guarda en Firestore, colección `reviews`, con `status: "pending"`.
3. No aparece en el sitio hasta que un administrador la aprueba (`status: "approved"`).
4. Rechazar: `status: "rejected"` o borrar el documento.

Mientras no exista el panel propio, se modera desde Firebase Console → Firestore Database → `reviews` → abrir la reseña → cambiar `status`.

## Administradores

Las reglas (`firestore.rules`, función `isAdmin()`) dan permiso de administrador a dos usuarios de Authentication: el dueño y el desarrollador. Un administrador puede leer todas las reseñas, cambiar solo su `status` y borrarlas; nunca editar el texto. Para quitar a alguien, se borra su UID de la lista y se vuelven a publicar las reglas.

Los visitantes solo pueden crear reseñas pendientes (sin campos extra) y leer las aprobadas.

## Publicar reglas e índice (cada vez que cambien)

Desde la consola, sin instalar nada:

1. **Firestore Database → Reglas**: borrar lo que hay, pegar el contenido de `firestore.rules` → **Publicar**.
2. **Firestore Database → Índices → Compuesto → Crear índice**:
   - Colección: `reviews`
   - Campo `status`: **Ascendente**
   - Campo `createdAt`: **Descendente**
   - Alcance: **Colección** → Crear. Tarda unos minutos en quedar "Habilitado".
3. **Storage → Reglas**: borrar lo que hay, pegar el contenido de `storage.rules` → **Publicar**. La galería usa la carpeta `gallery/`: todos la ven, solo los administradores suben imágenes (hasta 10 MB) y borran. Storage está en `us-west1` y necesita el plan Blaze.

O con la CLI, desde la raíz del proyecto (publica reglas e índice de Firestore y reglas de Storage):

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

## Pendiente

- Panel propio con inicio de sesión para moderar reseñas y subir fotos a la galería.
- Activar App Check (reCAPTCHA) para bloquear bots.
- Aviso por correo cuando llega una reseña nueva (requiere plan Blaze o un servicio externo).
