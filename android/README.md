# Ledger Chat para Android

La app abre `https://ledgerchat.org` a pantalla completa con el motor del navegador del móvil (Trusted Web Activity). Así las passkeys y la base de datos cifrada funcionan igual que en Chrome, y quien ya tiene cuenta la encuentra al abrir la app.

**No edites `app/` ni los archivos de Gradle a mano.** Cambia `twa-manifest.json` y genera el proyecto otra vez:

```bash
npm install --no-save --ignore-scripts --legacy-peer-deps @bubblewrap/core@1.28.1
node scripts/android/generate.mjs
npx vitest run test/unit/android
```

## Qué versión es

La **1.0** no lleva wallet ni pagos: abre la web con `source=twa` y `lib/edition/play.ts` cierra esas pantallas. `LaunchUrls.java` pone siempre esa marca, así que un enlace no puede pedir otra edición. La wallet solo puede entrar con una versión nueva, declarada a Google y revisada.

La **1.0.1** (código 2) abre sin la imagen del logotipo: el color de la página y, en cuanto pinta, la entrada. La imagen de apertura que escribe el generador es un píxel transparente. No se quita del manifiesto: sin ella se vería la pantalla del móvil mientras arranca el navegador.

## Antes de subirla a Google Play (el operador)

1. Crea la clave de subida en tu ordenador. Te pedirá una contraseña: no la escribas en un chat ni en el repositorio, y guarda dos copias cifradas del archivo.

   ```bash
   keytool -genkeypair -v -keystore upload.keystore -alias upload -keyalg RSA -keysize 4096 -validity 10000
   ```

2. En GitHub, crea el entorno `google-play` con tu aprobación obligatoria y añade tres secretos: `ANDROID_UPLOAD_KEYSTORE_B64` (el archivo en base64), `ANDROID_UPLOAD_STORE_PASSWORD` y `ANDROID_UPLOAD_KEY_PASSWORD`.
3. Lanza el flujo **Android app** desde `main` y descarga `ledger-chat-google-play`.
4. Súbelo a la prueba interna de Play Console con la firma de apps de Google Play activada.
5. Copia la huella SHA-256 de Play Console › Integridad de la app y ponla en Railway, en `ANDROID_APP_CERT_SHA256`. Sin ella la app se abre con la barra del navegador.
6. Comprueba `https://ledgerchat.org/.well-known/assetlinks.json` y abre la app en el móvil.

Cada versión nueva sube `appVersionCode` de uno en uno. Un número usado no se repite.
