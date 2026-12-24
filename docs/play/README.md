# Ledger Chat en Google Play

24 de diciembre de 2026. Las normas de Google se leyeron ese día (enlaces al final) y cambian: antes de cada envío se vuelven a abrir.

## 1. Qué es la app

`android/` es `ledgerchat.org` abierto a pantalla completa por Chrome (Trusted Web Activity). No guarda mensajes, claves ni dinero, y pide un solo permiso: notificaciones. Los pasos de Chrome que necesita el chat (passkeys, base de mensajes, cámara, llamadas) son los del navegador, así que no hay una segunda versión que mantener.

| Pieza | Dónde |
|---|---|
| Proyecto de Android | `android/` (id `org.ledgerchat.app`, que no se puede cambiar nunca; API 36; Android 10 o posterior) |
| Construirla y firmarla | `.github/workflows/android.yml`. No publica nada: deja el archivo para subirlo a mano |
| La app dice que es de la web, y la web que la app es suya | `asset_statements` en `strings.xml` y `/.well-known/assetlinks.json` (`ANDROID_APP_CERTS`) |
| Qué deja fuera | `lib/platform/play-edition.ts`, `lib/platform/play-words.ts`, `components/layout/PlayGate.tsx` |
| Ficha | `android/store/listing/` (textos), `scripts/play/` (imágenes) |

El proyecto de Android se construye por primera vez en el workflow: el 24 de diciembre solo se comprobaron el código Java contra clases de prueba, los XML y las normas de `test/unit/platform/`.

**La edición de Google Play no lleva dinero.** Google exige cuenta de organización a quien publica una cartera de criptomonedas, y hoy la cuenta es de una persona. La app es el chat: mensajes, llamadas, comunidades y sello verificado. La cuenta, los mensajes y el dinero de cada uno siguen igual en `ledgerchat.org`. Un pago recibido se ve como «Este mensaje no se muestra en la app». Quien borra su cuenta desde la app sí lee que antes tiene que mover su dinero.

Con una cuenta de organización se construye la web con `NEXT_PUBLIC_PLAY_EDITION=full`, se cambian la ficha y la declaración financiera, y la app lo enseña todo.

## 2. Países

`GEOBLOCK_RESTRICTED_COUNTRIES` está vacío por defecto y entonces vale `US, CU, IR, KP, SY, RU, BY`: desde esos países el chat y la entrada contestan 451. Afecta a Google Play de dos formas:

- Google revisa y prueba las apps también desde Estados Unidos. Si allí contesta 451, verá una app que no abre.
- Google lee `assetlinks.json` y la página de seguridad infantil desde sus servidores. Por eso `/.well-known/`, `/child-safety` y `/account/delete` se abren ya desde cualquier país.

`GEOBLOCK_CHAT_ONLY_COUNTRIES=US` abre en Estados Unidos el chat sin dinero: las páginas y rutas de dinero siguen contestando 451 (`lib/security/geoPolicy.ts`, `test/unit/security/geofence-order.test.ts`). Viene vacío. Es una decisión del operador con un abogado.

## 3. La clave de subida (una vez, en el PC del operador)

Google guarda la clave con la que se firma lo que llega a los teléfonos (Play App Signing). La nuestra solo demuestra quién sube el archivo, y si se pierde Google permite cambiarla. No se pega en un chat, en una incidencia ni en el repositorio.

```powershell
winget install EclipseAdoptium.Temurin.17.JDK
keytool -genkeypair -keystore ledgerchat-upload.keystore -storetype PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Ledger Chat"
[Convert]::ToBase64String([IO.File]::ReadAllBytes("ledgerchat-upload.keystore")) | Set-Clipboard
```

En GitHub, Settings › Secrets and variables › Actions:

- `ANDROID_UPLOAD_KEYSTORE_BASE64`: lo que ha quedado en el portapapeles.
- `ANDROID_UPLOAD_PASSWORD`: la contraseña que pidió `keytool`.

Copia del archivo y de la contraseña en dos sitios que no sean ese PC.

## 4. Construir y subir

1. Actions › Android app › Run workflow, desde `main`, con la versión (`1.0`). Descargar `google-play` y sacar el `.aab`.
2. Play Console › Crear aplicación: nombre `Ledger Chat: private messenger`, inglés (Estados Unidos), app, gratis.
3. Prueba interna: subir el `.aab` y añadirse uno mismo. Sirve para lo siguiente, no cuenta para los 14 días.
4. Play Console › Integridad de la app › Firma de aplicaciones: copiar el **SHA-256 del certificado de la clave de firma de la app** y el del **certificado de la clave de subida**. En Railway, `ANDROID_APP_CERTS=<primero>,<segundo>` y volver a desplegar.
5. Abrir `https://ledgerchat.org/.well-known/assetlinks.json`: tiene que salir `org.ledgerchat.app` con las dos huellas. Sin esto Chrome enseña su barra de direcciones encima de la app.
6. Pasar la lista de §6 en un teléfono.
7. Prueba cerrada con 12 personas o más. Los 14 días son seguidos y por persona.

## 5. Formularios de la consola

Contestados con el código delante. Si el código cambia, cambian.

### Acceso a la aplicación

«Toda o parte de la funcionalidad está restringida». Usuario y contraseña: ninguno. Texto:

> No credentials are needed: anyone can create an account in the app, in about a minute.
> 1. Use a device with Chrome up to date, a Google account and a screen lock (the account is a passkey).
> 2. Open the app. A short "human presence" check appears first; "Accessible check without moving" is an alternative.
> 3. Tap "Create my account" and confirm with the screen lock when Android asks. If it asks a second time, confirm again. The chat opens.
> 4. To try a conversation and a call, search for the username @[REVIEW USERNAME] and write to it. It is our test account and it answers.
> 5. To see communities, open the Communities tab, then Public.
> Verifying with ZKPassport (Settings, Verified identity) is optional. It needs the person's own passport and a second app. It only adds a gold tick to the name. Everything else works without it.
> This app has no payments and no wallet. The website ledgerchat.org also offers an experimental private wallet; this app does not include it or link to it.
> Report a message: press and hold it, Report. Report or block an account: open the contact. Delete the account: Settings, Profile and devices, Delete account.
> A video of these steps: [LINK]

Antes de enviarlo: crear la cuenta de prueba, dejarla atendida y grabar el vídeo.

### Anuncios, noticias, salud, gobierno

No contiene anuncios. No es una app de noticias, de salud ni de un gobierno. No usa el ID de publicidad.

### Funciones financieras

«Mi app no ofrece funciones financieras». Solo es verdad con la edición de Google Play. Con `NEXT_PUBLIC_PLAY_EDITION=full` hay que declarar la cartera sin custodia, y la cuenta tiene que ser de organización.

### Público objetivo

Solo 18 años o más. Los términos dicen 16. Con 18 se evitan las obligaciones de las apps que llegan a menores mientras no haya quien las lleve; se puede bajar después.

### Clasificación de contenido

Categoría: redes sociales o comunicación. Las personas se comunican entre ellas: sí. Contenido creado por usuarios: sí, con denuncia, bloqueo y moderación. Comparten su ubicación: sí, si quieren, con quien hablan. Compras digitales: no. Violencia, sexo, drogas, apuestas: no.

### Normas de seguridad infantil

- Página: `https://ledgerchat.org/child-safety`
- Denuncia dentro de la app: sí
- Cumple las leyes de seguridad infantil: sí, si el operador las sigue de verdad (avisar a la autoridad que corresponda)
- Persona de contacto: nombre y correo de quien vaya a contestar

### Borrar la cuenta

`https://ledgerchat.org/account/delete`. Se crean cuentas dentro de la app: sí, con otro método (passkey).

### Seguridad de los datos

Cifrado en tránsito: sí. Se puede pedir el borrado: sí. Se comparte con terceros: no (los proveedores que trabajan para nosotros no cuentan). Lo que va cifrado de extremo a extremo no se declara.

| Tipo de dato | ¿Se recoge? | Obligatorio | Para qué | De dónde sale |
|---|---|---|---|---|
| Nombre | Sí | No | Funciones, cuenta | Nombre visible; nombre verificado |
| ID de usuario | Sí | Sí | Funciones, cuenta, seguridad | Dirección de la cuenta, nombre de usuario |
| Otros datos personales | Sí, efímero | No | Cuenta, prevención del fraude | Fecha de nacimiento y nacionalidad, solo en memoria mientras se comprueba ZKPassport |
| Correo, teléfono, dirección, raza, política, religión | No | | | |
| Datos financieros | No | | | Edición de Google Play |
| Contactos | Sí | Sí | Funciones | Quién es contacto de quién dentro de Ledger Chat. La agenda del teléfono no se lee |
| Otros mensajes en la app | Sí | No | Funciones, seguridad | Comunidades públicas, soporte y mensajes por el camino de reserva, que el chat marca |
| Fotos y vídeos | Sí | No | Funciones | Foto de perfil, historias, comunidades públicas |
| Grabaciones de voz | Sí | No | Funciones | Notas de voz en comunidades públicas |
| Archivos | Sí | No | Funciones | Adjuntos en comunidades públicas |
| Otro contenido del usuario | Sí | No | Funciones | Biografía, encuestas, nombres de comunidades |
| Interacciones con la app | Sí | Sí | Funciones | En línea o no, ajustes |
| Búsquedas en la app | Sí, efímero | No | Funciones | Búsqueda de GIF |
| Registros de fallos | Sí | Sí | Funciones, análisis de fallos | `app/api/chat/delivery-report` |
| Diagnóstico | Sí | Sí | Análisis de fallos | `delivery-report`, `sync-report` |
| ID del dispositivo u otros | Sí | No | Funciones | Suscripción a notificaciones, dispositivos enlazados |
| Ubicación, calendario, SMS, historial web, apps instaladas, salud | No | | | La ubicación que alguien comparte va en un mensaje cifrado |

### Categoría y contacto

Comunicación. No «Finanzas». Correo `humanityledger@icloud.com`, web `https://ledgerchat.org`, privacidad `https://ledgerchat.org/docs/privacy`.

### Comerciante (Unión Europea)

Google pregunta si se actúa como comerciante. Si la respuesta es sí, enseña al público nombre, dirección, teléfono y correo. Lo contesta el operador con su gestor.

## 6. Lista para el teléfono

Nada de esto se ha probado en un teléfono todavía.

- [ ] Se abre sin barra de direcciones
- [ ] Crear una cuenta con la huella; cerrar y volver a entrar
- [ ] Entrar con una cuenta que ya existía en la web
- [ ] Mensaje, foto, nota de voz y archivo, en los dos sentidos
- [ ] Llamada de voz y de vídeo; micrófono y cámara piden permiso una vez
- [ ] Aviso de mensaje y de llamada con la app cerrada; al tocarlo abre ese chat, sin nada de dinero
- [ ] Compartir un texto desde otra app
- [ ] Un enlace `ledgerchat.org/join/…` abre la app
- [ ] Recorrer Ajustes entero: ninguna palabra de dinero
- [ ] En Chrome, en el mismo teléfono, la cartera de siempre sigue ahí
- [ ] Sin conexión; con letra grande; en una tableta
- [ ] Borrar la cuenta desde la app

## 7. Lo que no se hace

- Enviar la cartera desde una cuenta personal, o esconderla y no decirlo: a la revisión se le dice que la web la tiene y la app no.
- Un modo de revisión que se salte una comprobación del servidor.
- Rellenar un formulario de memoria.
- Comprar instalaciones, reseñas o probadores que no usan la app.
- Escribir en la ficha algo que `lib/landing/claims.ts` no permita, o que hay una auditoría.

## 8. Cada año

- Subir `targetSdk` antes del 31 de agosto, y `compileSdk` y el plugin con él.
- Volver a hacer las imágenes si cambia el diseño: `scripts/play/icons.mjs` y `scripts/play/shots.mjs`.
- Al publicar: `APP_STORES.android` en `lib/constants/links.ts`, y poner el enlace en la portada (hoy ninguna página lo enseña).

## 9. Fuentes

- Cuenta de organización y carteras: https://support.google.com/googleplay/android-developer/answer/13634885
- Prueba cerrada: https://support.google.com/googleplay/android-developer/answer/14151465
- De cuenta personal a organización: https://support.google.com/googleplay/android-developer/answer/16260648
- Nivel de API: https://support.google.com/googleplay/android-developer/answer/11926878
- Imágenes: https://support.google.com/googleplay/android-developer/answer/9866151
- Seguridad infantil: https://support.google.com/googleplay/android-developer/answer/14747720
- Contenido de la aplicación: https://support.google.com/googleplay/android-developer/answer/9859455
