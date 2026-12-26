# Ledger Chat en Google Play

24 de diciembre de 2026. Las normas de Google se leyeron ese día (enlaces al final) y cambian: antes de cada envío se vuelven a abrir.

## 1. Qué es la app

`android/` es `ledgerchat.org` abierto a pantalla completa por el navegador del móvil. Cómo se construye, se firma y se sube está en `android/README.md`. Aquí están la ficha, los formularios y lo que la app deja fuera.

| Pieza | Dónde |
|---|---|
| La app y su firma | `android/`, `scripts/android/`, `.github/workflows/android.yml` |
| Qué deja fuera la versión 1.0 | `lib/edition/play.ts`, `lib/edition/copy.ts`, `components/edition/` |
| Ficha | `docs/play/listing/` (textos en cinco idiomas), `scripts/play/` (imágenes) |

**La versión 1.0 no lleva dinero.** Google exige cuenta de organización a quien publica una cartera de criptomonedas, y hoy la cuenta es de una persona. La app es el chat: mensajes, llamadas, comunidades y sello verificado. La cuenta, los mensajes y el dinero de cada uno siguen igual en `ledgerchat.org`. Un pago recibido se ve como un mensaje que esta versión no puede abrir. Quien borra su cuenta desde la app sí lee que antes tiene que mover su dinero.

No hay un interruptor que meta la cartera en una app ya revisada. Con una cuenta de organización se hace una versión nueva, que dice otra edición en su dirección, se cambian la ficha y la declaración financiera, y Google la revisa.

## 2. Países

`GEOBLOCK_RESTRICTED_COUNTRIES` está vacío por defecto y entonces vale `US, CU, IR, KP, SY, RU, BY`: desde esos países el chat y la entrada contestan 451. Afecta a Google Play de dos formas:

- Google revisa y prueba las apps también desde Estados Unidos. Si allí contesta 451, verá una app que no abre.
- Google lee `assetlinks.json` y la página de seguridad infantil desde sus servidores. Por eso `/.well-known/`, `/child-safety` y `/account/delete` se abren desde cualquier país (#770).

`GEOBLOCK_CHAT_ONLY_COUNTRIES=US` abre en Estados Unidos el chat sin dinero: las páginas y rutas de dinero siguen contestando 451 (`lib/security/geoPolicy.ts`, `test/unit/security/geofence-order.test.ts`). Viene vacío. Es una decisión del operador con un abogado.

## 3. Crear la app en Play Console

1. Seguir `android/README.md`: clave de subida, entorno `google-play`, flujo **Android app** y archivo firmado.
2. Crear aplicación: nombre `Ledger Chat: private messenger`, inglés (Estados Unidos), app, gratis.
3. Prueba interna: subir el archivo y añadirse uno mismo. No cuenta para los 14 días.
4. Poner la huella de Google Play en `ANDROID_APP_CERT_SHA256` y comprobar `assetlinks.json`. Sin ella sale la barra del navegador.
5. Pasar la lista de §5 en un teléfono.
6. Prueba cerrada con 12 personas o más. Los 14 días son seguidos y por persona.
7. Solicitud de producción. Pregunta tres cosas: cómo fue la prueba (si costó encontrar personas, si usaron todo, qué dijeron), para quién es la app y cuántas instalaciones se esperan el primer año, y qué se cambió por la prueba. Se contesta con hechos de `docs/audit/PRODUCCION/`. Suele tardar siete días o menos.
8. Primer lanzamiento **por países**: la publicación por porcentaje solo existe para las actualizaciones, no para la primera vez. Empezar por uno o dos países pequeños.

## 4. Formularios de la consola

Contestados con el código delante. Si el código cambia, cambian.

### Acceso a la aplicación

«Toda o parte de la funcionalidad está restringida». Usuario y contraseña: ninguno. Texto:

> No credentials are needed: anyone can create an account in the app, in about a minute.
> 1. Use a device with Chrome up to date, a Google account and a screen lock (the account is a passkey).
> 2. Open the app and tap "Create my account". A short "human presence" check appears. To skip it, tap "I review this app and have a code" and type [CODE].
> 3. Confirm with the screen lock when Android asks. If it asks a second time, confirm again. The chat opens.
> 4. To try a conversation and a call, type @[REVIEW USERNAME] in "Search or start a new chat" and write to it. It is our test account and it answers.
> 5. To see public communities, open the "Communities" tab, then "Find one".
> Verifying with ZKPassport ("Verified identity", in Settings) is optional. It needs the person's own passport and a second app. It only adds a gold tick to the name. Everything else works without it.
> This app has no payments and no wallet. The website ledgerchat.org also offers an experimental private wallet; this app does not include it or link to it.
> Report a message: press and hold it, then "Report". Report or block an account: open the contact, then "Report account" or "Block contact". Delete the account: Settings, "Profile and devices", "Delete account".
> A video of these steps: [LINK]

Los pasos 2 y 3 cambiaron el 26-12-2026: la app abre en los dos botones y la comprobación viene al tocar uno. Ese cambio ya está en la web, así que **el texto de la consola hay que cambiarlo hoy**.

Hecho al pie de la letra ese mismo día, en inglés, con un código de prueba y la pantalla de un Pixel (`scripts/ui/reviewer-steps.mjs`): de abrir la app a la cuenta creada, 3 segundos y cuatro toques, y la cuenta se borra. El paso 5 mandaba a una pestaña que no existe, «Public»; se llama «Find one». Lo que va entre comillas tiene que ser el nombre exacto: lo vigila `test/unit/edition/store-listing.test.ts`. Sin hacer: escribir a la cuenta de prueba y llamarla, que necesita la red de mensajes.

Una cuenta de demostración que no necesite llave de acceso está propuesta en [`CUENTA_DE_DEMOSTRACION.md`](../design/CUENTA_DE_DEMOSTRACION.md). La decide el operador.

Antes de enviarlo: crear la cuenta de prueba, dejarla atendida, grabar el vídeo y poner el código.

**El código.** Google prueba con teléfonos a distancia, y su retraso no pasa la comprobación de la luz: el 25-12-2026 un dispositivo de su laboratorio de pruebas (`108.177.24.191`, de la lista que publica Google) abrió la app a las 11:31 UTC, lo intentó hasta las 11:50 y no llegó a ver el chat. En Railway, servicio `humanity-ledger`:

- `HUMAN_GATE_REVIEW=2027-04-15:un-codigo-de-16-caracteres-o-mas`. El primer trozo es el último día en que vale, como mucho a 120 días. Vacía o mal escrita, no hay código y la app no lo ofrece.
- Solo cambia la comprobación de la luz. No abre ninguna cuenta: quien lo usa crea la suya con una llave de acceso. El teléfono necesita bloqueo de pantalla y una cuenta de Google.
- Cada uso queda en el registro del servidor: «somebody entered with the code of the reviewers».
- Google pide que el acceso valga **siempre**, desde cualquier país y sin caducar, y puede volver a revisar la app en cualquier momento. Así que nunca puede faltar un código que valga: se cambia primero en la consola y después en Railway, y se pone uno nuevo antes del último día del anterior.

### Anuncios, noticias, salud, gobierno

No contiene anuncios. No es una app de noticias, de salud ni de un gobierno. No usa el ID de publicidad.

### Funciones financieras

«Mi app no ofrece funciones financieras». Solo es verdad con la versión sin dinero. Una versión con la cartera la declara, y la cuenta tiene que ser de organización.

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

**Antes de enviarlo:** cuatro filas de esta tabla no son ya lo que hay que marcar. Qué marcar en cada una está en [`SEGURIDAD_DE_LOS_DATOS.md`](SEGURIDAD_DE_LOS_DATOS.md), «Qué marcar en la consola, fila a fila».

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

Comunicación. No «Finanzas». Correo `help@ledgerchat.org`, web `https://ledgerchat.org`, privacidad `https://ledgerchat.org/docs/privacy`.

### Comerciante (Unión Europea)

Google pregunta si se actúa como comerciante. Si la respuesta es sí, enseña al público nombre, dirección, teléfono y correo. Lo contesta el operador con su gestor.

## 5. Lista para el teléfono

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

## 6. Lo que no se hace

- Enviar la cartera desde una cuenta personal, o esconderla y no decirlo: a la revisión se le dice que la web la tiene y la app no.
- Un modo de revisión que se salte una comprobación del servidor.
- Rellenar un formulario de memoria.
- Comprar instalaciones, reseñas o probadores que no usan la app.
- Escribir en la ficha algo que `lib/landing/claims.ts` no permita, o que hay una auditoría.

## 7. Fechas de Google que llegan

De [los requisitos técnicos de calidad](https://support.google.com/googleplay/android-developer/answer/17492799), leídos el 26-12-2026:

| Desde | Qué pide | Cómo estamos |
|---|---|---|
| 15-2-2027 | Umbrales de memoria, y código DEX optimizado en las apps a las que toca | Sin mirar. La app casi no tiene código propio: es el navegador a pantalla completa |
| Abril de 2027 | Que al cambiar de teléfono la sesión vuelva sola, sin tocar nada. Una llave de acceso no basta, porque pide el dedo. Google señala su API Restore Credentials. A quien no lo cumpla le avisa, y puede perder visibilidad o no poder publicar | **No se cumple, y choca con lo que somos.** La página no dice nada de las apps que abren una web ni de las cifradas de extremo a extremo. Antes de decidir: preguntar a Google si nos toca. No se guarda ninguna clave en la copia de Google sin un diseño aprobado |

## 8. Cada año

- Subir `targetSdk` antes del 31 de agosto, y `compileSdk` y el plugin con él.
- Volver a hacer las imágenes si cambia el diseño: `scripts/play/icon.mjs` y `scripts/play/shots.mjs`.
- Al publicar: `APP_STORES.android` en `lib/constants/links.ts`, y poner el enlace en la portada (hoy ninguna página lo enseña).

## 9. Fuentes

Abiertas otra vez el 25-12-2026:

- Carteras y cuenta de organización: https://support.google.com/googleplay/android-developer/answer/10788890 (hasta ese día aquí se citaba otra página, que ya no nombra las carteras)
- Prueba cerrada y solicitud de producción: https://support.google.com/googleplay/android-developer/answer/14151465
- Seguridad de los datos: https://support.google.com/googleplay/android-developer/answer/10787469
- Publicación por partes: https://support.google.com/googleplay/android-developer/answer/6346149
- Acceso para quien revisa: https://support.google.com/googleplay/android-developer/answer/15748846

Vistas ese día solo en el buscador, sin cambios que afecten:

- Nivel de API: https://support.google.com/googleplay/android-developer/answer/11926878. Hoy se pide 36, el que lleva la app
- Seguridad infantil: https://support.google.com/googleplay/android-developer/answer/14747720. Obliga a las categorías social y citas, y al chat anónimo o al azar. Se cumple igual
- Contenido de la aplicación: https://support.google.com/googleplay/android-developer/answer/9859455

Sin volver a abrir: [de cuenta personal a organización](https://support.google.com/googleplay/android-developer/answer/16260648) e [imágenes](https://support.google.com/googleplay/android-developer/answer/9866151).
