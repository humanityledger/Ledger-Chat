# Prompt: verificación total de Ledger Chat y salida a App Store y Google Play

14 de diciembre de 2026. Escrito contra `main` en d9dff26 y contra las normas de Apple y Google consultadas ese día (enlaces al final). Las normas cambian: la sesión que use este prompt vuelve a abrir cada fuente antes de decidir nada con ella.

Este documento tiene dos partes que van juntas:

1. **Verificar Ledger Chat entero**, archivo por archivo, con evidencia, y corregir lo que falle.
2. **Prepararlo para App Store y Google Play** de forma que la revisión lo apruebe y que, una vez publicado, no haya motivos para retirarlo.

Y una regla que manda sobre las dos: **no se paga ninguna cuota de tienda hasta que la app cumpla todo lo que se puede comprobar gratis.** Está en §2.

---

## 0. Mensaje de arranque

Copia esto al empezar una sesión nueva en el repositorio:

> Lee `CLAUDE.md`, `docs/plan/PROTOCOLO_MAESTRO.md` (§5, §8, §11, §12) y `docs/plan/PROMPT_TIENDAS_Y_VERIFICACION_TOTAL.md`. Abre las fuentes de §13 y anota qué ha cambiado desde el 14-dic-2026. Después haz la fase que toque según `docs/audit/VERIFICACION_TOTAL/ESTADO.md` (si no existe, empieza por la Fase A1). Trabaja en PRs pequeños, con evidencia en cada uno. No pagues nada, no envíes nada a una tienda, no hagas transacciones en Aztec Alpha y no cambies textos legales vinculantes: todo eso lo decide el operador.

---

## 1. Lo que se puede prometer y lo que no

Nadie puede garantizar que Apple o Google nunca retiren una app: deciden ellos, sus normas cambian varias veces al año y algunas leyes (edad, cifrado, cripto) cambian por país. Lo que sí está en nuestra mano:

- **Cumplir cada norma con evidencia guardada**, para que una revisión o una reclamación se conteste en horas con pruebas.
- **No dar motivos**: nada en la app ni en la ficha que el código no haga (`CLAUDE.md` §1), nada que se pueda leer como venta de funciones con cripto, nada que prometa ganancias.
- **Mantener la cuenta y la app al día**: renovar la membresía, subir el SDK cada año, contestar a los avisos de la consola a tiempo (§10).
- **Tener un plan si llega un rechazo o una retirada** (§10.3).

El calendario de §10 sirve para no perder ningún aviso de las consolas ni ninguna fecha que, si pasa, deja la app fuera.

---

## 2. La regla del dinero

El operador paga las cuotas de su bolsillo. Cada euro cuenta, así que el orden es este:

| Paso | Coste | Cuándo |
|---|---|---|
| Seguir con la PWA en `ledgerchat.org` | 0 | Ya funciona; es la vía mientras no se cumplan las puertas |
| Construir y probar la app Android en el emulador y en un móvil propio | 0 | Fase C |
| Construir y probar la app iOS en un iPhone propio con el equipo personal gratuito de Xcode | 0, pero **hace falta un Mac** con Xcode 26 | Fase C |
| Número D-U-N-S para la S.L. | 0 (Dun & Bradstreet no cobra; desconfiar de intermediarios que cobren) | Cuando exista la S.L. |
| Cuenta de Google Play | 25 USD, una sola vez. Si la verificación de identidad falla, no se devuelve | Solo cuando pasen las puertas de §2.1 |
| Apple Developer Program | 99 USD al año (precio local en euros). Si caduca, la app deja de poder descargarse | Solo cuando pasen las puertas de §2.1 |

### 2.1 Puertas antes de pagar

No se paga ninguna cuota hasta que todo esto sea verdad, con evidencia en `docs/audit/VERIFICACION_TOTAL/`:

1. El operador ha decidido la vía de §4 (D1). Si incluye la wallet o la verificación con pasaporte, **la S.L. existe y tiene D-U-N-S**: Apple exige que una wallet cripto la publique un desarrollador inscrito como organización, y Google exige cuenta de organización para las wallets de software (§3, hallazgos 1 y 2).
2. Todas las tareas P0 de la Fase B están en `main` con su test.
3. La app nativa se ha probado gratis en dispositivo propio (Fase C) y pasa la matriz de flujos.
4. Hay un acceso para la revisión que funciona sin pasaporte (D2) y está probado.
5. Los formularios de privacidad están rellenados en borrador a partir del inventario de datos del código (B5), no de memoria.
6. Para Google con cuenta personal: hay al menos 12 personas de la beta dispuestas a quedarse 14 días seguidos en la prueba cerrada (§9.1).

Si falta una sola, no se paga.

---

## 3. Lo que hoy impide publicar (verificado en el código el 14-dic-2026)

Cada fila tiene su evidencia en el repositorio. Ninguna está resuelta todavía.

| # | Hallazgo | Evidencia en el código | Norma | Qué hacer |
|---|---|---|---|---|
| 1 | **La app incluye una wallet cripto y el operador es una persona física.** | `lib/constants/legalEntity.ts`: `name: "El operador"`, `taxId: null`, `postalAddress: null`. Wallet privada en Aztec (`lib/aztec/wallet`), token de prueba y cUSDC previsto (`lib/payments/assets.ts`). | Apple 3.1.5(i): las wallets solo las ofrecen desarrolladores inscritos como organización. Google: la cuenta de organización es obligatoria para wallets de software y exchanges. | Decisión D1. Con wallet, solo como S.L. con D-U-N-S. |
| 2 | **La entrada exige verificar el pasaporte (ZKPassport).** | `PERSONHOOD_REQUIRED`; `lib/docs/pages/legal.ts` (tabla de datos: nombres, fecha de nacimiento y nacionalidad en la prueba). | Apple 5.1.1(ix): las apps que piden información sensible del usuario las debe enviar una entidad legal, no un desarrollador individual. | Lo mismo que el 1: con persona física, Apple es un riesgo alto aunque se quite la wallet. |
| 3 | **No se puede borrar la cuenta.** | «Delete all data» (`components/chat/LedgerSettingsFull.tsx`) solo borra este dispositivo. `/api/user/nuke` está retirado (`lib/security/retiredRoutes.ts`). Los términos dicen «pídenos que borremos tu cuenta». Pantalla 020 del catálogo, «Función nueva». | Apple 5.1.1(v): borrado de la cuenta dentro de la app, no solo desactivarla. Google: camino dentro de la app y enlace web, y borrar los datos asociados. | B1, P0. |
| 4 | **No hay app nativa.** | `@capacitor/core` ^7, `@capacitor/ios` y `@capacitor/android` ^7.6.9, pero `@capacitor/cli` 8.7.1 (versiones mezcladas). Sin `capacitor.config.*`, sin `ios/` ni `android/`. | Apple 4.2: la app tiene que ser más que una web reempaquetada. Una vista web que solo carga una URL remota es un motivo de rechazo frecuente para apps hechas con Capacitor. | B2, P0. Alinear versiones y aportar funciones nativas reales. |
| 5 | **El filtro de contenido no filtra contenido real.** | `lib/utils/contentFilter.ts` busca literalmente cadenas como `csam_indicator` dentro del mensaje; en la práctica solo bloquea spam repetido y listas de teléfonos. Su comentario dice «App Store compliance». | Apple 1.2: método para filtrar material ofensivo, denuncias con respuesta a tiempo, bloquear y contacto publicado. | B3, P0. Honesto con el cifrado de extremo a extremo (ver B3). |
| 6 | **No se puede denunciar una cuenta.** | Existe denunciar un mensaje (`ReportMessageSheet`, `/api/moderation/report`). Denunciar una cuenta (pantalla 195) no existe. | Apple 1.2; Google, política de contenido generado por usuarios. | B3, P0. |
| 7 | **Falta una página pública de seguridad infantil con un contacto designado.** | Los términos prohíben el contenido sexual con menores (`legal.ts` l. 136) y permiten denunciarlo de forma anónima (l. 419), pero no hay una página propia ni un punto de contacto designado. | Google, Child Safety Standards: normas publicadas que prohíban el CSAE, un punto de contacto, denuncia dentro de la app y actuación contra el CSAM. Obligatoria para apps sociales y de chat anónimo o aleatorio. | B4, P0, aunque la categoría elegida sea «Comunicación»: cuesta poco y protege. |
| 8 | **La revisión no podrá entrar.** | La entrada exige ZKPassport. La entrada con Ethereum se cierra el 31-12-2026 (`lib/access/ethereum-wallet.ts`). | Apple 2.1: cuenta de demostración, o un modo demo con aprobación previa de Apple si la ley o la seguridad impiden la cuenta. | D2 y B6, P0. Sin debilitar la verificación en el servidor. |
| 9 | **Ruta viva que cobra en ETH.** | `/api/golden-ticket/claim` no está retirada, nada del repositorio la llama, verifica un pago de 0,00111 ETH en Optimism a una tesorería y, si el RPC no contesta, deja pasar («graceMode»). Se mantuvo abierta a propósito hasta que decida el operador (D-7, `docs/audit/UNWIRED_ROUTES_2026-12-11.md`). | Apple 3.1.1: no se pueden desbloquear funciones con cripto. Además contradice la documentación («Humanity Ledger has no token»). | D3. Recomendación: retirarla antes de cualquier envío. |
| 10 | **La descripción de la app no coincide consigo misma.** | `public/manifest.json`: «Sovereign, End-to-End Encrypted Messaging & Zero-Knowledge Protocol». `app/manifest.ts`: «Enterprise Privacy Infrastructure & Decentralised Identity on the Aztec Network», categoría `finance`. | Apple 2.3: metadatos exactos. `CLAUDE.md` §1. | B7. Una sola descripción, comprobable en el código. |
| 11 | **Superficie heredada todavía viva.** | 486 rutas de API; 336 retiradas. Quedan unas 150 vivas por revisar una a una. | Apple 2.3 (funciones ocultas o no documentadas); seguridad. | Fase A2. |
| 12 | **Cifrado: hace falta declarar.** | Mensajes con XMTP (MLS) y cifrado propio de adjuntos y copias de claves. | Apple: declarar el uso de cifrado (`ITSAppUsesNonExemptEncryption`); con algoritmos estándar fuera del sistema operativo, sin documentación en App Store Connect salvo la declaración francesa si se distribuye en Francia. | D4 y B8. |
| 13 | **Edad.** | Los términos fijan 16 años (`legal.ts` l. 103). No hay comprobación de edad en la app. | Apple: cuestionario de edad nuevo; Declared Age Range API para leyes de Texas y otros estados. Google: Play Age Signals donde aplique. | D5 y B9. |

---

## 4. Decisiones del operador

Antes de escribir código de tiendas, el operador decide esto. La sesión prepara cada decisión con sus opciones y su coste; no elige por él.

| N.º | Decisión | Opciones | Recomendación |
|---|---|---|---|
| D1 | **Vía de salida** | (a) Esperar a la S.L. y publicar la app completa en las dos tiendas. (b) Publicar ahora, como persona física, una edición solo de mensajería sin wallet. (c) Seguir solo con la PWA hasta que exista la S.L. | **(c) ahora y (a) cuando exista la S.L.**, preparando gratis todo lo demás mientras tanto. (b) no evita el hallazgo 2 en Apple, y en Google obliga a mantener dos ediciones. |
| D2 | **Acceso para la revisión** | (a) Una cuenta de demostración ya verificada por el operador, con datos ficticios en lo que se muestra. (b) Un modo demo con aprobación previa de Apple. | (a), si se puede hacer sin abrir una puerta trasera: la cuenta la crea el operador con una prueba real suya o un pasaporte de prueba de ZKPassport, si existe (verificar). Nunca un interruptor que salte `PERSONHOOD_REQUIRED` en el servidor. |
| D3 | **`/api/golden-ticket/claim`** (D-7) | Retirar o justificar. | Retirar: una línea en `retiredRoutes.ts` y actualizar los dos tests que la mantienen abierta. |
| D4 | **Francia** | Distribuir con la declaración francesa de cifrado, o excluir Francia al principio. | Decidir con el calendario: la declaración añade un trámite, no un coste. |
| D5 | **Edad mínima y cómo se comprueba** | 16 años (términos actuales) con la señal de edad de la tienda, o 18. | Mantener 16 y usar las APIs de las tiendas donde la ley lo pida. El texto legal cambia solo por OD-8. |
| D6 | **Moderación** | Quién responde las denuncias, en qué plazo y con qué herramienta. | Plazo publicado y cola de moderación en el servidor (B3). |
| D7 | **Estatus de comerciante (DSA)** | Con gestor o abogado. | Como persona física, Apple muestra en la UE la dirección, el teléfono y el correo. Otra razón para publicar como S.L. |
| D8 | **Mac** | Propio, prestado o en la nube. | Sin Mac no hay build de iOS. Decidirlo antes de la Fase C. |
| D9 | **Categoría de tienda** | Comunicación, Redes sociales, Productividad. | No «Finanzas»: atrae las normas financieras sin ser el núcleo de la app. |

---

## 5. Reglas de trabajo

Todas las de `CLAUDE.md` y `PROTOCOLO_MAESTRO`, y además:

- **Evidencia o nada.** «Verificado» = test, comando, captura o hash guardado. Si no, «no verificado».
- **No tocar** `lib/aztec/wallet/keys.ts`, `passkey.ts` ni la derivación de cuentas. La wallet y el ID card dorado son superficies protegidas (`test/unit/design/protected-surfaces.test.ts`).
- **No debilitar controles:** topes de la beta, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy`, `check:patterns`. Ninguna «facilidad para la revisión» puede saltarse uno.
- **Ninguna transacción** en Aztec Alpha sin aprobación explícita del operador (cantidad y destino).
- **Textos legales:** solo propuestas (diff) para el operador y su abogado (OD-8).
- **Antes de llamar a algo «función nueva»**, sigue el dato desde la red hasta la pantalla. La pantalla 092 se dio por función nueva y era una ventana sobre un historial que ya se cargaba entero.
- **Nada en una ficha de tienda que el código no haga.** `"audit": null` mientras no haya informe firmado.

---

## 6. Fase A: verificación total, archivo por archivo

«Todas las líneas» se cumple así: cada archivo del repositorio entra en un registro de cobertura y no se da por verificado hasta que tiene evidencia. Nada se lee entero si pasa de 250 líneas (`CLAUDE.md` §2): se localiza con `git grep -n` y se lee por tramos de 150 como máximo.

### A1. Inventario (una vez)

Crear `docs/audit/VERIFICACION_TOTAL/cobertura.csv` con una fila por archivo de `git ls-files`: ruta, tipo, área, líneas, estado (`pendiente`, `verificado`, `hallazgo`, `retirado`, `generado`, `de terceros`) y evidencia.

Tamaño el 14-dic-2026: 4.461 archivos versionados. Código de la app: `app` 552 archivos (unas 71.600 líneas), `components` 368 (98.700), `lib` 652 (98.600), `hooks` 12. Además `contracts` 37, `circuits` 3, `prisma` 52, `scripts` 167, `test` 551 y `public` 1.304 (casi todo imágenes y animaciones).

Los archivos generados (artefactos de Aztec, `.dc.html` del lienzo, diccionarios) se verifican por su generador o su pin, no línea a línea. Los de terceros (`vendor`), por su versión y su licencia.

`docs/audit/VERIFICACION_TOTAL/ESTADO.md` lleva el avance: archivos por estado y área, y qué fase toca.

### A2. Pasadas automáticas (en Windows, donde están `node_modules`)

Guardar solo las últimas 25 líneas o los fallos (`CLAUDE.md` §2).

| Pasada | Comando |
|---|---|
| Tipos | `npx tsc --noEmit` |
| Lint | `npm run lint` |
| Build | `npm run build` |
| Tests | `npx vitest run --reporter=dot` y `npm run test:coverage` (anotar la cobertura por carpeta) |
| Contratos | `npm run test:contracts` y los TXE de Aztec |
| Rutas | `npm run check:routes` (inventario de rutas) |
| Textos y patrones | `npm run check:copy`, `npm run check:patterns` |
| Dependencias | `npm audit` (CI bloquea cualquier vulnerabilidad), versiones duplicadas o desalineadas (Capacitor) |
| Código muerto | `npx knip` o equivalente, solo como lista para revisar: nada se borra sin comprobarlo a mano |
| Secretos | búsqueda de claves y tokens en el historial con una herramienta de secretos, sin imprimir ninguno |
| Accesibilidad y rendimiento | Lighthouse (`lighthouserc.json`, `lighthouserc.mobile.json`) y capturas (`scripts/ui/screenshots.mjs`) |

### A3. Revisión por áreas, de más a menos riesgo

Una área por PR. Para cada archivo, la lista de su tipo:

**Ruta de API** (`app/api/**/route.ts`, unas 150 vivas):
- ¿Está viva a propósito? Si nada la llama y no es webhook ni cron, proponer retirarla (`retiredRoutes.ts`, con test). Las de D-7 las decide el operador.
- Identidad solo con `requireWallet(req)` y la IP solo con `getClientIP(req)` (`CLAUDE.md` §3). Nada de `x-forwarded-for` ni cabeceras de wallet.
- Límite de frecuencia, validación de la entrada, errores sin datos internos, sin datos personales en los logs.
- ¿Mueve dinero, cobra o promete algo? Hallazgo para §3.

**Pantalla o componente:**
- Cada texto pasa por `t()` o `tr()` y está en es, ru, de y zh, como frase entera (sin palabras inglesas dentro de una traducción).
- Norma de diseño (`docs/design/NORMA.md`): sin puntos de estado, sin animaciones en bucle, contraste 4,5:1, objetivos táctiles de 44 px.
- Nada afirma lo que el código no hace.
- Funciona sin conexión o lo dice.

**Biblioteca (`lib`):** entradas validadas, errores manejados, sin claves ni secretos en memoria más tiempo del necesario. Las piezas criptográficas, solo lectura y con test.

**Base de datos (`prisma`):** cada campo personal aparece en el inventario de datos (B5) y en la tabla de la política de privacidad, con su plazo de conservación y su borrado (B1).

**Contratos y circuitos:** sus tests pasan; `"audit": null` mientras no haya informe firmado.

**Orden de las áreas:**
1. Sesión, identidad y seguridad (`lib/security`, `lib/session.ts`, `middleware.ts`).
2. Cuenta y datos personales: todo lo que B1 tendrá que borrar.
3. Mensajería (XMTP), adjuntos, llamadas.
4. Moderación y contenido de usuarios: denuncias, bloqueos, comunidades, historias.
5. Verificación de persona (ZKPassport, G8).
6. Wallet y pagos, en lectura salvo hallazgos.
7. Ajustes y privacidad.
8. Textos legales y documentación pública (`lib/docs`), contrastados con el código.
9. Interfaz, traducciones, accesibilidad.
10. PWA, service worker y notificaciones.

### A4. Hallazgos

Cada hallazgo va a `docs/audit/VERIFICACION_TOTAL/hallazgos.md` con: archivo y línea, qué falla, evidencia, gravedad (bloquea tienda / seguridad / bug / estilo) y el PR que lo corrige. Un hallazgo de seguridad sigue `SECURITY.md`.

---

## 7. Fase B: lo que hay que integrar para las tiendas

### P0: sin esto no se envía

**B1. Borrar la cuenta (pantalla 020).**
- **Hoy:** solo se borra el dispositivo; la ruta antigua está retirada.
- **Hacer:** una ruta nueva (`DELETE /api/user/account`) con `requireWallet`, `getClientIP`, límite de frecuencia y una confirmación reciente con la passkey. Borra lo que la tabla de privacidad dice que guardamos: perfil, contactos y solicitudes, hash del PIN, copias cifradas de la clave de cuenta, mensajes de respaldo, historias, suscripciones push, sesiones. Guarda solo lo que la ley obliga, con su plazo, y lo dice. Las huellas HMAC que impiden una segunda cuenta con el mismo documento: decisión legal del operador (OD-8), porque borrarlas cambia una protección.
- **Lo que no se puede borrar, se explica antes de confirmar:** mensajes ya entregados en los dispositivos de otras personas, el historial de la red XMTP y lo que esté en la cadena de Aztec.
- **Una página web** (`/account/delete`) para pedir el borrado sin la app, como pide Google, con la misma ruta detrás.
- **Pantalla:** la de 020 del lienzo, en Ajustes › Cuenta, con un paso de confirmación claro.
- **Tests:** cada tabla queda vacía para esa cuenta; otra cuenta no puede borrar la tuya; repetir la petición no falla; la página web no filtra si una cuenta existe.

**B2. App nativa con Capacitor que sea más que una web.**
- Alinear `@capacitor/core`, `ios`, `android` y `cli` en la misma versión mayor. Crear `capacitor.config.ts`, `ios/` y `android/`.
- **Decidir con evidencia** si la interfaz va empaquetada dentro de la app o se carga desde el servidor. Las rutas de API siguen en el servidor en los dos casos. Una vista que solo carga una URL remota es el rechazo más probable por la 4.2.
- **Funciones nativas que aportan valor de verdad** (no adornos para la revisión):
  - notificaciones push nativas (APNs y FCM) para mensajes y llamadas (291);
  - passkeys con dominios asociados en iOS (`apple-app-site-association`) y Digital Asset Links en Android (`assetlinks.json`), comprobando que no cambia la derivación de cuentas;
  - bloqueo con Face ID o huella (214), sobre el PIN que ya existe;
  - compartir desde otras apps hacia Ledger Chat, igual que el share target de la PWA;
  - cámara para los códigos QR, y uso sin conexión con el historial local.
- **Verificar en dispositivo, no suponer:** que el SDK de XMTP para navegador (WASM y su base local) funciona dentro de WKWebView y de la WebView de Android; que las passkeys funcionan dentro de la vista web; que las llamadas WebRTC piden los permisos bien.
- iOS con el SDK de iOS 26 (Xcode 26). Android con `targetSdkVersion` 36.
- Solo los permisos que se usan, cada uno con su texto de por qué (`NSCameraUsageDescription`, `NSMicrophoneUsageDescription`, `NSFaceIDUsageDescription`…), traducido.

**B3. Moderación del contenido de usuarios.**
- **Denunciar una cuenta (195)**, una comunidad y una publicación, además del mensaje que ya existe. Solo se envían los mensajes que la persona elige, con su permiso.
- **Bloquear** desde el chat, el perfil y la denuncia, con efecto en el servidor donde haya contenido del servidor.
- **Filtro honesto:**
  - En los mensajes cifrados de extremo a extremo el servidor no ve el contenido, y no se afirma lo contrario. Allí el filtro es en el dispositivo (ocultar con aviso, como el Escudo antiestafas), más la denuncia con pruebas que la persona aporta.
  - En lo que sí guarda el servidor (historias, comunidades públicas, nombres y fotos de perfil), moderación en el servidor antes o después de publicar.
  - `contentFilter.ts` se reescribe o se renombra para que su comentario diga lo que hace.
- **Cola de moderación** con plazos de respuesta (D6), y el aviso a la persona afectada con sus motivos, como ya prometen los términos (`legal.ts` l. 425).
- **Contacto visible** dentro de la app y en la ficha (`humanityledger@icloud.com` hoy; cambiará con la S.L.).

**B4. Seguridad infantil.**
- Página pública `/child-safety` que prohíba de forma explícita el abuso y la explotación sexual infantil, nombre a Ledger Chat y diga cómo denunciar.
- Punto de contacto designado para Google y para las autoridades.
- Denuncia dentro de la app con esa categoría, y un procedimiento escrito de qué se hace al saber de un caso. El abogado del operador decide el aviso a las autoridades según la ley aplicable; el texto pasa por OD-8.

**B5. Inventario de datos y formularios de privacidad.**
- `docs/audit/VERIFICACION_TOTAL/datos.md`, sacado del código y no de la política:
  - qué datos se recogen, dónde se guardan, para qué, cuánto tiempo, si se comparten y con quién (Cloudflare, el servicio de push, ZKPassport, XMTP);
  - si están ligados a la identidad y si se usan para rastrear.
- Con ese inventario: las etiquetas de privacidad de App Store, la sección de seguridad de los datos de Google Play y el manifiesto `PrivacyInfo.xcprivacy` (APIs con motivo declarado, también las de los plugins).
- Un test de CI que falle si aparece un campo personal nuevo en `prisma/schema.prisma` sin entrada en el inventario.
- La política de privacidad, enlazada dentro de la app y en las fichas; si hay que cambiarla, propuesta OD-8.

**B6. Acceso para la revisión (D2).**
- Cuenta de demostración que entra sin pasaporte del revisor y enseña todo: chats con una segunda cuenta de demo, comunidades, historias, llamadas, ajustes, denunciar, bloquear y borrar la cuenta.
- **Wallet:** con token de prueba, sin valor, y sin ninguna transacción hecha por la sesión de Claude.
- El borrado de la cuenta de demo no debe dejar la revisión sin cuenta: una segunda cuenta de reserva, y notas de revisión que lo expliquen.

**B7. Metadatos coherentes.**
- Una sola descripción corta y larga, en los cinco idiomas, comprobable en el código, en `app/manifest.ts`, `public/manifest.json` y las fichas. Categoría según D9.
- Sin «auditado», sin rendimientos, sin «gana», sin promesas de privacidad que el código no cumple (las historias no van cifradas de extremo a extremo).
- Capturas de la app real (`scripts/ui/screenshots.mjs`), no de los diseños.

### P1: antes del envío, aunque no bloquee el build

- **B8. Cifrado:** `ITSAppUsesNonExemptEncryption` con el valor que dé el cuestionario de App Store Connect, más la declaración francesa si D4 incluye Francia. En Google, las declaraciones de la consola.
- **B9. Edad:** cuestionario de edad de Apple, incluidas las preguntas de funciones sociales; Declared Age Range API y Play Age Signals donde la ley lo pida (Texas y los estados que la sigan). Sin pedir la fecha de nacimiento si la señal de la tienda basta.
- **B10. Declaraciones de Google:** funciones financieras (wallet de software; marcar «no custodia» solo si es verdad y con su lista de seguridad), público objetivo y contenido, clasificación IARC, seguridad infantil.
- **B11. DSA:** estatus de comerciante según D7, con la dirección de la S.L.
- **B12. Retirar lo que no se usa** de la superficie de A3, con su test, para que no haya funciones ocultas.

### P2: después de la primera aprobación

- Fichas traducidas a los cinco idiomas, vídeo de vista previa, widgets.
- Las pantallas que falten de `PROMPT_INTEGRACION_TOTAL.md`.

---

## 8. Fase C: probar gratis antes de pagar

- **Android:** Android Studio, emulador con Android 16 y un móvil real. APK de depuración instalada a mano.
- **iOS:** Xcode 26 con el equipo personal gratuito, en el iPhone del operador. Los perfiles gratuitos duran poco y no permiten distribuir: sirven para probar.
- **Matriz de flujos** (`PROTOCOLO_MAESTRO` §6), en los dos sistemas:
  - registro, entrar, recuperar la cuenta;
  - chat de texto, adjunto, nota de voz, llamada;
  - comunidad, historia;
  - denunciar, bloquear, borrar la cuenta;
  - sin conexión y vuelta, notificación con la app cerrada;
  - passkey, bloqueo biométrico;
  - wallet en lectura.
- **Casos límite:** permisos denegados, cambio de red, app matada a mitad de envío, poca memoria, modo oscuro y texto grande del sistema.
- Informe en `docs/audit/VERIFICATION_<fecha>.md` con capturas y la versión de cada dispositivo.

---

## 9. Fase D: envío (solo cuando el operador pague, tras §2.1)

### 9.1 Google Play

- Cuenta de organización para la S.L. (D-U-N-S), o personal si D1 = (b).
- Con cuenta personal nueva: prueba cerrada con al menos 12 personas durante 14 días seguidos antes de pedir producción. La beta de 50 sirve; hay que pedirles que no se salgan.
- Registrar la app en la consola para la verificación de desarrolladores de Android.
- Formularios: seguridad de los datos, borrado de cuenta (enlace de B1), funciones financieras, seguridad infantil, público objetivo, clasificación.

### 9.2 App Store

- Inscripción como organización (S.L. con D-U-N-S).
- TestFlight con la beta antes de la revisión.
- **Notas para la revisión:**
  - qué es Ledger Chat, en tres frases;
  - la cuenta de demostración y su reserva;
  - cómo probar denunciar, bloquear y borrar;
  - por qué se verifica a las personas y qué se guarda (nada del documento);
  - que la wallet no custodia fondos y que el token de prueba no tiene valor;
  - que no se vende nada dentro de la app.
- DSA, cifrado, edad y etiquetas de privacidad completos antes de enviar.

### 9.3 Si llega un rechazo

- Leer la norma citada.
- Corregir con un PR y su test.
- Contestar en el centro de resoluciones con la evidencia, una sola vez y sin discutir.
- Si el rechazo es por interpretación, pedir una llamada con App Review.
- Anotarlo en `docs/audit/VERIFICACION_TOTAL/tiendas.md` para no repetirlo.

---

## 10. Fase E: que no la retiren después

### 10.1 Calendario fijo

| Cuándo | Qué |
|---|---|
| Cada mes | Leer los cambios de normas de Apple y Google (§13) y la bandeja de las dos consolas; anotar en `tiendas.md` si nos afecta |
| Cada año, antes de caducar | Renovar Apple Developer Program (renovación automática activada). Si caduca, la app deja de poder descargarse |
| Cada año, en primavera | Subir a la versión de Xcode y SDK que Apple exija ese año |
| Cada año, antes del 31 de agosto | Subir `targetSdkVersion` al nivel que Google exija ese año |
| Con cada cambio de datos | Actualizar el inventario (B5), las etiquetas de App Store y la sección de datos de Google en el mismo PR |
| Siempre | Mantener vivas las URLs de privacidad, borrado de cuenta y seguridad infantil (Google exige que carguen sin error), y la cuenta de demostración |

### 10.2 Lo que dispara retiradas, y cómo evitarlo

- **Denuncias de usuarios sin respuesta:** cola de moderación con plazo y registro.
- **Ficha que promete algo que la app no hace:** test que compare la descripción con `README.md` y `deployments/aztec-mainnet.json`.
- **Un cambio de la wallet** que la convierta en custodia, o que active cUSDC: antes de fusionarlo, revisar de nuevo las normas cripto de las dos tiendas. Los gates de `CUSDC_GATES` siguen mandando.
- **Funciones nuevas que cobren** algo digital: Apple 3.1.1, solo con compra dentro de la app. Hoy la app no vende nada (aparte de la ruta heredada de D3); si eso cambia, decisión del operador antes del código.
- **Datos personales nuevos sin declarar:** el test de B5.

### 10.3 Si la retiran

- No subir otra app igual con otra cuenta: empeora el caso.
- Leer el aviso entero y corregir con evidencia.
- Apelar por el canal oficial de cada tienda dentro de su plazo.
- Mientras tanto, la PWA sigue funcionando para quien ya la usa.

---

## 11. Definición de hecho

Una tarea de este prompt está hecha cuando:

1. El código está en un PR pequeño, con test que falla antes y pasa después.
2. `tsc`, lint, build y la Vitest completa pasan en CI.
3. Hay captura en móvil (y escritorio si aplica) en los cinco idiomas cuando cambia una pantalla.
4. El registro de cobertura y `ESTADO.md` están actualizados.
5. Las afirmaciones del PR se clasifican: (a) en producción, (b) anunciada, (c) no verificada, (d) propuesta nuestra.
6. `EXECUTION_LEDGER.md` tiene su entrada.
7. Nada de §5 se ha tocado sin permiso.

## 12. Errores que no se repiten

- Pagar una cuota antes de las puertas de §2.1.
- Enviar la app con la wallet como persona física.
- Un «modo revisión» que se salte la verificación en el servidor.
- Decir que se filtra o se modera el contenido cifrado de extremo a extremo.
- Copiar textos legales nuevos sin OD-8.
- Dar por «función nueva» algo que ya existe a medias (092), o por hecho algo sin captura.
- Rellenar los formularios de privacidad de memoria.

---

## 13. Fuentes consultadas el 14-dic-2026

Volver a abrirlas antes de cada fase: cambian.

**Apple**
- App Review Guidelines (1.2, 2.1, 2.3, 3.1.1, 3.1.5, 4.2, 5.1.1): https://developer.apple.com/app-store/review/guidelines/
- Borrado de cuenta dentro de la app: https://developer.apple.com/support/offering-account-deletion-in-your-app/
- Cuota y exención (solo organizaciones sin ánimo de lucro, educativas o gubernamentales): https://developer.apple.com/support/fee-waiver y https://developer.apple.com/help/account/membership/program-enrollment/
- Renovación y qué pasa si caduca: https://developer.apple.com/support/renewal
- SDK mínimo (Xcode 26 desde el 28-abr-2026): https://developer.apple.com/news/upcoming-requirements/?id=04282026a
- DSA, estatus de comerciante: https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-eu-digital-services-act-compliance-information
- Cifrado y exportación: https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/
- Edad (Texas y Declared Age Range API): https://developer.apple.com/news/?id=2ezb6jhj y https://developer.apple.com/news/?id=8jzbigf4

**Google**
- Cuentas que deben ser de organización (incluye wallets de software cripto): https://support.google.com/googleplay/android-developer/answer/10788890
- Cuota de 25 USD y verificación: https://support.google.com/googleplay/android-developer/answer/6112435
- Prueba cerrada de 12 personas y 14 días: https://support.google.com/googleplay/android-developer/answer/14151465
- Nivel de API objetivo: https://support.google.com/googleplay/android-developer/answer/11926878
- Borrado de cuenta: https://support.google.com/googleplay/android-developer/answer/13327111
- Seguridad infantil: https://support.google.com/googleplay/android-developer/answer/14747720
- Exchanges y wallets de software, requisitos por país: https://support.google.com/googleplay/android-developer/answer/16329703
- Verificación de desarrolladores de Android: https://support.google.com/android-developer-console/answer/16561738
- Cambios de julio de 2026 (chat anónimo, verificación): https://support.google.com/googleplay/android-developer/answer/17134731
