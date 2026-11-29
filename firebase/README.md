# Reseñas con Firebase (etapa 3)

## Cómo funciona

1. Un cliente llena el formulario de reseña.
2. Se guarda en Firestore, colección `reviews`, con `status: "pending"`.
3. No aparece en el sitio hasta que alguien la aprueba.
4. Para aprobar: Firebase Console → Firestore Database → `reviews` → abrir la reseña → cambiar `status` a `approved`.
5. Para rechazar: borrar el documento desde la consola.

Las reglas (`firestore.rules`) impiden que alguien desde el sitio apruebe, edite o borre reseñas, o que agregue campos extra.

## Configuración (una sola vez)

1. Crear un proyecto en https://console.firebase.google.com (plan gratuito Spark).
2. Crear la base Firestore (modo producción, región `us-west` o la más cercana).
3. Agregar una app web y copiar el objeto de configuración en `js/config.js` → `FIREBASE_CONFIG`.
4. Instalar la CLI y publicar reglas e índice desde la raíz del proyecto:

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
firebase deploy --only firestore
```

5. Opcional y recomendado: activar App Check (reCAPTCHA) para bloquear bots.

## Pendiente para una versión posterior

- Panel de moderación propio con inicio de sesión (para no entrar a la consola).
- Aviso por correo cuando llega una reseña nueva (requiere plan Blaze o un servicio externo).
