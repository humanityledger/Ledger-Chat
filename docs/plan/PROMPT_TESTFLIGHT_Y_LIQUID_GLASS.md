# Prompt maestro: Ledger Chat en TestFlight, con Liquid Glass nativo y sin motivos de rechazo ni de baja

Versión 1.1, 15 de diciembre de 2026 (revisada el mismo día: §15 dice qué se añadió). Escrito sobre `main` en 5e99afd (tras el PR #548) y contra las páginas de Apple, Capacitor y GitHub consultadas ese día (§14).

Las normas de Apple cambian varias veces al año: la sesión que use este prompt vuelve a abrir cada fuente de §14 antes de decidir nada con ella.

**Qué cubre:**
- Llevar Ledger Chat a una app de iPhone de verdad, construida con el SDK de iOS 26 o posterior.
- Subirla a TestFlight.
- Darle el mejor Liquid Glass posible: el del sistema en la navegación y el nuestro, afinado, en el contenido web.
- Hacerlo sin dar a Apple ningún motivo para rechazarla, retirarla o cerrar la cuenta de desarrollador.

**Relación con los otros prompts:**
- `docs/plan/PROMPT_TIENDAS_Y_VERIFICACION_TOTAL.md` (14-dic) sigue valiendo para la verificación total y para Google Play. Este prompt lo concreta para iOS ahora que la cuota de Apple está pagada.
- `docs/plan/PROMPT_INTEGRACION_TOTAL.md` (las olas de diseño) sigue en paralelo. §10 dice cómo no pisarse.

---

## 0. Mensaje de arranque (copiar y pegar)

```
Eres el ingeniero de iOS y de producto de Ledger Chat. Sigue docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md
de principio a fin antes de tocar nada.

1. Lee CLAUDE.md, docs/plan/PROTOCOLO_MAESTRO.md (§5, §8, §11, §12), este prompt entero y
   docs/audit/IOS/ESTADO.md (si no existe, la sesión empieza por la fase F0).
2. Abre las fuentes de §14 y apunta en ESTADO.md qué ha cambiado desde el 15-dic-2026.
3. Haz SOLO la fase que toque según ESTADO.md, con sus puertas (§8). Si una puerta falla, para:
   escribe qué falló y qué hace falta, y no sigas a la fase siguiente.
4. PRs pequeños, cada uno con su evidencia. Sin push ni PR si el operador no lo ha pedido en la sesión.
No pagues nada, no envíes nada a revisión de Apple, no hagas transacciones en Aztec Alpha, no
toques keys.ts, passkey.ts ni la derivación de cuentas, y no escondas ninguna función a la revisión.
```

---

## 1. Lo que se puede prometer y lo que no

Nadie puede garantizar que Apple apruebe una app o que nunca la retire: decide Apple, y sus normas y las leyes de cada país cambian. Lo que sí está en nuestra mano, y es lo que este prompt exige:

- **Ni un motivo de baja de la cuenta.** Las normas castigan con la baja del programa dos cosas:
  - funciones ocultas, dormidas o sin documentar, incluido esconderlas con ofuscación u otros métodos (norma 2.5.19);
  - marketing engañoso y conducta grave o repetida (2.3.1).

  Por eso **nunca** se apaga la wallet ni nada más con un interruptor remoto mientras dura la revisión, ni se sube un binario que haga algo distinto de lo que dicen las notas.
- **Cumplir cada norma con su evidencia guardada** (§7), para contestar a una revisión en horas y con pruebas.
- **No prometer nada que el código no haga** (`CLAUDE.md` §1), ni en la app ni en la ficha ni en las notas de revisión.
- **Ir por la vía que la cuenta permite** (§2). Esto pesa más que cualquier detalle técnico.

---

## 2. Paso cero: qué cuenta se ha pagado y qué vía abre

Lo primero de la fase F0 es mirarlo en developer.apple.com › Account › Membership details: **«Entity type»** dice *Individual* u *Organization*. `lib/constants/legalEntity.ts` dice hoy `kind: "individual"`, sin S.L.

### 2.1 Por qué importa

| Norma | Texto (resumen) | Ledger Chat hoy |
|---|---|---|
| 3.1.5(i) Wallets | Solo los desarrolladores inscritos como organización pueden ofrecer almacenamiento de moneda virtual. | Wallet privada en Aztec (`lib/aztec/wallet`), token de prueba, cUSDC previsto. |
| 5.1.1(ix) | Las apps de campos muy regulados (servicios financieros, exchanges cripto…) o que piden información sensible del usuario las envía una entidad legal, no un desarrollador individual. | La entrada exige verificar el pasaporte con ZKPassport (`PERSONHOOD_REQUIRED`). |
| 2.2 Beta | Lo que se distribuye por TestFlight debe estar pensado para publicarse y cumplir las Guidelines. | Se aplica a todo lo que pase por revisión. |

**Lo que dice App Store Connect sobre TestFlight:**
- **Pruebas internas:** son para usuarios de App Store Connect con acceso al contenido del equipo, hasta 100, y cada build dura 90 días. La página de ayuda de pruebas internas no menciona ninguna revisión de Apple.
- **Pruebas externas:** hasta 10.000 personas. El primer build que se añade a un grupo externo pasa la revisión de Apple contra las Guidelines; los siguientes pueden no necesitar una revisión completa.

### 2.2 Las vías

| Vía | Cuenta | Qué se puede hacer | Qué no |
|---|---|---|---|
| **I. Interna completa** | Individual u organización | TestFlight interno con la app entera (wallet incluida) para hasta 100 personas que sean usuarias del equipo en App Store Connect, con el rol mínimo. | Grupos externos, App Store. |
| **O. Completa** | Organización (S.L. con D-U-N-S) | Interno, externo y App Store con la app entera, si cumple §7. | — |
| **M. Edición sin wallet** | Individual | Un **binario distinto** en el que la wallet no está (no compilada, no escondida), con su ficha diciendo lo que hace. | Sigue el riesgo de 5.1.1(ix) por el pasaporte. Hay que mantener dos ediciones. |

**Recomendación (propuesta nuestra, clase d):**
- **Ahora, vía I.** Con una cuenta individual es la única forma honesta de probar la app entera en iPhones reales sin pasar por revisión.
- **Para externos y App Store, vía O.** Cuando exista la S.L., se pide a Apple pasar la membresía de individual a organización. Confirmar el trámite con Apple Developer Support; no suponerlo.
- **La vía M** solo si el operador la elige sabiendo que el pasaporte sigue siendo un riesgo con cuenta individual.

**Prohibido en cualquier vía:** una «edición de revisión» que esconda la wallet con un flag del servidor y la encienda después. Es exactamente lo que castiga 2.5.19.

**Internos y privacidad:** un tester interno es un usuario del equipo en App Store Connect. Dale el rol con menos acceso que permita probar y apunta quién es en ESTADO.md. Cincuenta personas de la beta como usuarios del equipo es una decisión del operador (T4).

---

## 3. Estado de partida (verificado en el código el 15-dic-2026)

| Área | Hoy | Dónde | Consecuencia para iOS |
|---|---|---|---|
| Proyecto nativo | No hay `ios/` ni `capacitor.config.*`. `@capacitor/core` ^7.0.0 y `@capacitor/ios` ^7.6.9, pero `@capacitor/cli` 8.7.1. | `package.json` | Alinear todo en una sola versión mayor (§5.1). |
| Salida estática | Existe `IPFS_BUILD=true` → `output: 'export'`. | `next.config.js` | Punto de partida para empaquetar la interfaz (§5.2). Hay que medir qué rompe: middleware, CSP con nonce, rutas de servidor. |
| Passkeys | La cuenta y la wallet dependen de una passkey con la extensión **PRF**, y el rpId es `ledgerchat.org` (`passkeyRpId`). La API WebAuthn se inyecta (`WebAuthnApi`). | `lib/aztec/wallet/passkey.ts`, `lib/g8/passkeyAccount.ts` | Dentro de la app el rpId debe seguir siendo `ledgerchat.org`, o la persona tendrá otra cuenta. Es la puerta P2 (§8). |
| Sesión | Cookies de sesión `httpOnly`, `SameSite=Lax`, 7 días (`maxAge: 604800`). | `app/api/auth/*` | Si la interfaz va empaquetada (origen propio de la app), la cookie hacia `ledgerchat.org` es de otro sitio. Hay que demostrar en el dispositivo cómo viaja la sesión (§5.2). |
| Mensajes | SDK de XMTP para navegador: WASM, SQLite en OPFS, sin conexiones simultáneas. | `lib/xmtp` | Verificar en WKWebView en un iPhone real (puerta P3). |
| Verificación humana | ZKPassport (`@zkpassport/sdk` 0.22.0). La prueba la hace la app de ZKPassport. | `components/connect`, `components/beta` | 4.2.3(i) pide que la app funcione sin instalar otra. Riesgo para la revisión: la cuenta de demostración ya verificada (§7) y las notas lo explican. Nunca saltarse la verificación en el servidor. |
| Borrar la cuenta | Hecho: `DELETE /api/user/account` y `/account/delete`. | B1 del prompt de tiendas | Comprobar que funciona igual dentro de la app (5.1.1(v)). |
| Denunciar y bloquear | Denunciar un mensaje y una cuenta (195 en parte); `/child-safety`. | `ReportMessageSheet`, `app/child-safety` | 1.2: falta cerrar 195 y la cola de moderación (123). |
| Ruta que cobraba en ETH | Retirada (`/api/golden-ticket/claim`). | `lib/security/retiredRoutes.ts` | Mantenerla retirada (3.1.1). |
| Entrada con Ethereum | Hasta el 31-12-2026. | `lib/access/ethereum-wallet.ts` | La revisión no podrá entrar por ahí después: cuenta de demostración (§7). |
| Liquid glass en la web | Cinco materiales «Liquid Porcelain», capa viva con muelles, luz y gel, sin WebGL; las piezas `ld-*` ya llevan el cristal. | `app/glassmorphism.css`, `app/liquid-glass.css`, `components/ui/LiquidGlassFx.tsx` | Base del cristal del contenido (§6.3). No se tira: se afina y se alinea con el del sistema. |
| Superficies protegidas | Wallet (236–280) y ID card dorado. | `test/unit/design/protected-surfaces.test.ts` | No cambian por iOS. El cristal del sistema va alrededor, nunca dentro. |
| Operador | Persona física; `taxId` y `postalAddress` a `null`. | `lib/constants/legalEntity.ts` | Vía I (§2), DSA (§7) y datos de contacto. |
| Aislamiento entre orígenes | El middleware pone `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp`. | `middleware.ts` | Con la interfaz empaquetada no hay middleware: sin esas cabeceras no hay `SharedArrayBuffer`, y la criptografía de Aztec (bb.js) puede ir en un solo hilo o fallar. Medirlo (P3). |
| Service worker | `public/sw.js`: push web (VAPID), caché sin conexión y aviso de versión nueva (287). | `public/sw.js`, `app/api/push/send` | En WKWebView no hay service worker salvo con App-Bound Domains: el push pasa a APNs (§5.4), la caché y el aviso de versión se resuelven de otra forma dentro de la app. Verificar en el dispositivo. |
| Push en el servidor | Solo push web: `PushSubscription` en Prisma, claves VAPID. | `prisma/schema.prisma`, `app/api/push/send/route.ts` | APNs necesita su propio envío y sus tokens de dispositivo, con su sitio en el inventario de datos y en el borrado de la cuenta (§5.4). |
| Vuelta desde ZKPassport | La verificación ya guarda una vuelta (`returnDeepLink`, `/connect?verify=1&zkresume=1`). | `components/connect/PersonhoodVerify.tsx` | En la app, la vuelta tiene que abrir la app (enlace universal) y no Safari. Probarlo en F2. |
| Licencias | Entre las dependencias de producción hay GPL-3.0 (`snarkjs` y su familia: `ffjavascript`, `wasmcurves`…), AGPL-3.0 (`ua-parser-js`, que trae `@rainbow-me/rainbowkit`; `pm2`, solo servidor) y LGPL (`rpc-websockets` vía `@solana/web3.js`). | `package-lock.json` | Las condiciones del App Store chocan con la GPL según la FSF y varios titulares de derechos. Antes de subir: saber qué termina dentro del paquete de la app y quitarlo, sustituirlo o pedir permiso. Decisión con abogado (§7). |
| Versión | `package.json` dice `1.0.0`. | `package.json` | La app necesita su versión (`CFBundleShortVersionString`) y un número de build que siempre sube. No inventar «1.0.0» si no lo es. |
| Soporte | No hay página de soporte propia (sí `/privacy`, `/terms`, `/legal`, `/child-safety`, `/account/delete`). | `app/` | App Store Connect pide una URL de soporte con forma de contacto (§7). |

---

## 4. Decisiones del operador

La sesión prepara cada una con sus opciones y su coste. No elige por él. Ninguna fase que dependa de una decisión empieza sin ella por escrito, con fecha, en el chat o en `docs/audit/IOS/DECISIONES.md`.

| N.º | Decisión | Opciones | Recomendación |
|---|---|---|---|
| T1 | **Vía** (§2) | I, O, M | I ahora; O con la S.L. |
| T2 | **Identidad de la app** | Nombre en la tienda, bundle ID (p. ej. `org.ledgerchat.app`; no se puede cambiar después), SKU | Un bundle ID del dominio propio. No usar «Ledger» solo: comprobar marcas (`TRADEMARKS.md`; el proyecto no está afiliado a Ledger SAS). |
| T3 | **Dónde vive la interfaz** (§5.2) | Empaquetada en la app, o cargada desde `ledgerchat.org` | Decidir tras el pico de F1 con medidas, no antes. |
| T4 | **Quién prueba en interno** | Solo el operador y dispositivos propios; o personas de la beta como usuarias del equipo | Empezar con el operador y 2–3 personas de confianza. |
| T5 | **Cómo se compila** | Mac propio; Xcode Cloud (25 horas al mes incluidas, pero el flujo se configura desde Xcode en un Mac); GitHub Actions con macOS 26 o la imagen de Xcode 27 | GitHub Actions para builds repetibles, que ya es el CI del proyecto. Un Mac sigue haciendo falta para depurar en el dispositivo. |
| T6 | **El dock en la app de iPhone** | Mantener el dock web (decisión vigente: 058 bloqueada, «se queda el dock»); o en iOS, la barra de pestañas nativa de Liquid Glass | La barra nativa en iOS (§6.2), solo en la app nativa y con su captura delante. Necesita que el operador cambie la decisión para esa plataforma. |
| T7 | **Llamadas con CallKit y China** | CallKit en todo el mundo excepto el App Store de China, o sin CallKit | CallKit fuera de China: en China se exige desactivarlo. |
| T8 | **Francia y cifrado** | Declaración francesa o excluir Francia al principio | Como en el prompt de tiendas (D4). |
| T9 | **Edad** | 16 (términos actuales) con la Declared Age Range API donde la ley lo pida, o 18 | 16, con la API donde haga falta. El texto legal solo cambia por OD-8. |
| T10 | **Categoría** | Redes sociales o Comunicación | No «Finanzas». |
| T11 | **Dispositivos** | Solo iPhone, o también iPad; y si la app aparece en Macs con Apple silicon y en Vision Pro | Solo iPhone al principio, con Mac y Vision Pro desactivados en App Store Connect: si se ofrece en iPad, la revisión la prueba en iPad y hacen falta sus capturas. |
| T12 | **iOS mínimo** | iOS 16 (mínimo de Capacitor 9) o iOS 18 | iOS 18 si la passkey con PRF nativa es la vía (la API de PRF nativa existe desde iOS 18). Medir cuántas personas de la beta quedarían fuera. |
| T13 | **Contacto público** | Correo, URL de soporte y teléfono que se publican en la ficha y en la app | Una página `/support` con el correo de `legalEntity.ts`. El teléfono solo si el DSA lo exige. |

---

## 5. La app nativa

### 5.1 Base

- **Capacitor:** la última versión estable, con todos los paquetes `@capacitor/*` en la misma versión. Comprobar en npm qué es «latest» el día que se haga.
  - **Capacitor 9:** pide Xcode 27, iOS 16 como mínimo y Node 24. Arranca con una `App` de SwiftUI y compila Capacitor desde `node_modules` con Swift Package Manager.
  - **Si 9 no es estable todavía:** 8.5 o posterior, que ya adopta el ciclo de vida UIScene que exige Xcode 27.
- **Xcode y SDK:** desde el 28-abr-2026, App Store Connect solo acepta builds hechas con Xcode 26 o posterior y el SDK de iOS 26. Si GitHub Actions ofrece Xcode 27 estable, se usa ese.
- **Swift Package Manager**, no CocoaPods.
- **Plugins:** solo los que se usan. Cada uno con su `PrivacyInfo.xcprivacy` si usa APIs con motivo declarado.
- **`npx cap sync ios`** en CI; el proyecto `ios/` entra en el repositorio. Los secretos nunca.
- **No poner `UIDesignRequiresCompatibility`.** Liquid Glass es el objetivo, y compilando con el SDK de iOS 27 esa clave deja de respetarse.
- **Origen de la app fijo desde el primer build.** El esquema y el nombre de host con los que Capacitor sirve la interfaz (`server.iosScheme`, `server.hostname`) definen el origen, y con él dónde viven IndexedDB, OPFS (la base de XMTP) y las claves locales. Si cambian entre dos builds, la persona pierde todo lo local. Se fijan en F1 y un test de CI falla si cambian.
- **Versión:** `CFBundleShortVersionString` real y número de build que siempre sube (por ejemplo, el número de ejecución del CI). Lo que cambia en cada build va en «Qué probar» de TestFlight, sacado del `CHANGELOG`.
- **Idiomas:** la app declara los cinco (es, en, ru, de, zh) y los textos de permisos van traducidos (`InfoPlist.strings`).

### 5.2 Dónde vive la interfaz (decisión T3, con medidas)

| | Empaquetada (salida estática dentro de la app) | Cargada desde `ledgerchat.org` |
|---|---|---|
| 4.2 y 2.5.2 | Más segura: la app es la app, y cambiar funciones pasa por revisión. | Riesgo: «web reempaquetada», y una interfaz que cambia sin revisión choca con 2.5.2. |
| Passkeys (PRF, rpId `ledgerchat.org`) | El origen de la página no es `ledgerchat.org`: hace falta el adaptador nativo de §5.3. | WebAuthn en WKWebView funciona si el rpId es un dominio asociado (`webcredentials`). PRF dentro de WKWebView: verificar en el dispositivo. |
| Sesión (cookie `SameSite=Lax`) | Las peticiones a la API son de otro sitio: probar la cookie, o el HTTP nativo de Capacitor, o un portador de sesión equivalente sin abrir otra vía de auth (`CLAUDE.md` §3: `hl_session` es la única cookie). | Mismo sitio: funciona como en Safari. |
| Sin conexión | Abre siempre. | Depende del service worker. |
| Next.js | `output: 'export'` no admite middleware, CSP con nonce por petición ni rutas de servidor dentro de la app: medir qué pantallas lo necesitan. La CSP pasa a una etiqueta `meta`, con `'wasm-unsafe-eval'`. | Sin cambios. |
| `SharedArrayBuffer` (COOP/COEP) | Sin middleware no hay cabeceras: comprobar si Capacitor permite servirlas o medir la criptografía de Aztec en un solo hilo. | Las pone el middleware, como hoy. |
| Service worker | No hay. | No hay en WKWebView salvo con App-Bound Domains (verificar). |
| Datos locales | Ligados al origen fijo de la app (§5.1). | Ligados a `ledgerchat.org` dentro de la app; no se comparten con Safari. |

**Pico de F1:** las dos variantes, un día cada una, en un iPhone real. Se mide:
- entrar con la passkey existente y llegar a la **misma** cuenta;
- abrir un chat y enviar un mensaje;
- sesión tras matar la app;
- arranque en frío;
- memoria, y una prueba de Aztec (crear la cuenta o una prueba de pago en modo lectura) sin que el sistema mate la vista web.

Con esos datos el operador decide T3. Una mezcla (interfaz empaquetada que llama a la API remota con la sesión resuelta de forma nativa) es válida si pasa las mismas medidas.

### 5.3 Passkeys sin tocar `passkey.ts` (puerta P2)

- **Dominio asociado** `webcredentials:ledgerchat.org` (y `applinks:` para los enlaces), con su archivo `/.well-known/apple-app-site-association` servido desde `ledgerchat.org` (`public/.well-known/`) con el Team ID y el bundle ID.
  - Se sirve como JSON, sin extensión, sin redirecciones y por HTTPS. El middleware no lo toca (ni la CSP ni las redirecciones de idioma o de sesión): un test lo comprueba.
  - Apple lo lee a través de su CDN, que tarda en refrescarse. Para probar antes, el modo desarrollador de dominios asociados (`?mode=developer` y el ajuste de desarrollador del iPhone), nunca en el build de TestFlight.
  - `www.ledgerchat.org` también, si alguna passkey o enlace se creó ahí.
- **Si la interfaz va empaquetada:** un adaptador nuevo (`lib/native/webauthn-native.ts`) que implementa `WebAuthnApi` con `ASAuthorizationPlatformPublicKeyCredentialProvider` y la extensión PRF de iOS. Puede ser un plugin propio o uno mantenido y auditado. `passkey.ts` no cambia: ya recibe la API inyectada.
- **Prueba de identidad, obligatoria:**
  1. la misma passkey, creada en Safari en `ledgerchat.org`;
  2. evaluada con la misma sal en la web y en la app;
  3. con la verificación de usuario (Face ID o código) exigida igual en las dos: la extensión PRF usa semillas distintas según haya habido verificación o no;
  4. tiene que dar el **mismo** resultado PRF, y por tanto la misma cuenta.

  La API nativa de PRF existe desde iOS 18 (T12). Se prueba también con una passkey sincronizada desde otro dispositivo por iCloud.

  Se guarda el hash del resultado, nunca el resultado. Si no coincide, **para todo** y avisa al operador: es el riesgo abierto de `PROTOCOLO_MAESTRO` §11.1.
- **Sesión y secretos nativos:** en el Llavero de iOS, según `docs/mobile/secure-storage.md`, nunca en `localStorage` de la vista web.

### 5.4 Mensajes, medios y llamadas (puerta P3)

- **XMTP en WKWebView:** WASM, OPFS con la `SyncAccessHandle`, un solo «tab». Probar historial grande, cerrar y abrir, poca memoria y la app matada a mitad de un envío. Si OPFS falla en WKWebView, no se inventa un parche: se documenta y se evalúan alternativas (SDK nativo de XMTP para iOS) como decisión del operador.
- **La app es un dispositivo nuevo.** No hereda nada de la PWA de Safari: entra por «Añadir este dispositivo» o con la passkey, y crea otra instalación de XMTP. XMTP admite 10 instalaciones por persona (`lib/xmtp/client.ts` ya trata «10/10 installations»): la pantalla lo explica antes de revocar ninguna, como hoy.
- **La vista web puede morir.** iOS mata el proceso de la vista web si usa demasiada memoria (pruebas de Aztec, historiales grandes). La app nativa lo detecta (`webViewWebContentProcessDidTerminate`), recarga sin perder la sesión y no repite ningún envío ni ninguna transacción a medias.
- **Vuelta desde ZKPassport:** el `returnDeepLink` abre la app por enlace universal y retoma la verificación. Probado con la app de ZKPassport instalada y sin ella.
- **Enlaces externos** en el navegador del sistema o en `SFSafariViewController`. La vista web de la app solo navega por los dominios propios (2.5.6).
- **Cámara, micrófono y fotos:** permisos con su texto de por qué, traducidos a los cinco idiomas: `NSCameraUsageDescription`, `NSMicrophoneUsageDescription`, `NSPhotoLibraryAddUsageDescription`, `NSFaceIDUsageDescription` (para 214).
- **Llamadas WebRTC por relay** (`webrtc_ip_masking`), con audio en segundo plano solo si hay llamada.
- **Llamada entrante con la app cerrada:** PushKit más CallKit. Con el SDK de iOS 26, una app que recibe un push VoIP y no lo comunica a CallKit es terminada por el sistema. Por tanto:
  - el push VoIP solo se manda para una llamada real;
  - la app la comunica siempre a CallKit, y la cierra si ya no existe;
  - en el App Store de China, CallKit desactivado o la app fuera de China (T7).
- **Notificaciones de mensajes:** APNs, sin el texto del mensaje en el contenido (como el push web actual con `pushRelayText`). Pantallas 290 y 291.
- **APNs en el servidor:**
  - envío con la clave de APNs (`.p8`) desde los secretos del servidor;
  - una ruta para registrar el token del dispositivo, con `requireWallet`, `getClientIP` y límite de frecuencia;
  - un modelo en Prisma para los tokens, que entra en el inventario de datos (B5) y en el plan de borrado de la cuenta (`lib/account/deletion.ts`): `test/unit/account/account-deletion.test.ts` falla si una tabla con cuenta no está en el plan;
  - los tokens que APNs da por inválidos se borran.
- **Modos en segundo plano:** solo los que se usan de verdad (2.5.4).

### 5.5 Funciones nativas que justifican la app (4.2), sin adornos

- Passkeys nativas y Face ID para el bloqueo (214), sobre el PIN que ya existe.
- Push nativo de mensajes y llamadas (290, 291) y CallKit.
- Enlaces universales (`/connect#link=…`, invitaciones, perfiles `/u`).
- Compartir hacia Ledger Chat desde otras apps (extensión), igual que el share target de la PWA.
- Liquid Glass del sistema en la navegación (§6), Dynamic Type y hápticos.
- Uso sin conexión con el historial local.

---

## 6. Liquid Glass: el mejor posible, y honesto

### 6.1 Principios de Apple que mandan

De «Adopting Liquid Glass» (§14):
- Liquid Glass es una capa funcional para controles y navegación, por encima del contenido. Los componentes estándar (barras, hojas, popovers, controles) lo adoptan solos.
- Quitar los fondos propios de barras de navegación, barras de pestañas y barras de herramientas, para que el sistema decida su aspecto.
- Usarlo con moderación en controles propios, solo en los más importantes, y nunca cristal sobre cristal.
- Agrupar los efectos propios en un `GlassEffectContainer`.
- Probar con Reducir transparencia, Aumentar contraste, Reducir movimiento y la preferencia de aspecto de Liquid Glass de la persona.
- Icono por capas con Icon Composer, en sus variantes clara, oscura, transparente y tintada.

### 6.2 La capa del sistema (nativa)

- **Barra de pestañas** con `UITabBarController` (o `TabView` en SwiftUI). Se encoge al hacer scroll (`tabBarMinimizeBehavior = .onScrollDown`) y la búsqueda es una pestaña con su rol (`UISearchTab`).
  - **Pestañas:** las del dock actual, en el mismo orden.
  - **Sujeto a T6:** si el operador mantiene el dock web también en iOS, esta sección se queda en la barra de navegación y los botones.
- **Barra de navegación** con `UINavigationBar` y el efecto de borde de scroll del sistema. Para barras propias: `UIScrollEdgeElementContainerInteraction`.
- **Botones del sistema:** `UIButton.Configuration.glass()` / `.prominentGlass()`, o en SwiftUI `.buttonStyle(.glass)` / `.glassProminent`. Nada de cristales pintados a mano en lo nativo.
- **Hojas nativas** solo donde aporten (compartir, selector de fotos, permisos). Las hojas de la app siguen en la web con nuestro cristal (§6.3).
- **Formas concéntricas** con el dispositivo (`UICornerConfiguration` o `ConcentricRectangle`).
- **Cómo:** con un plugin de navegación nativa mantenido o con nuestro propio contenedor nativo. Hay plugins que ya ponen `UITabBarController` y `UINavigationBar` con el Liquid Glass del sistema sobre una sola WKWebView, como `@capgo/capacitor-native-navigation`. Antes de adoptar uno, comprobar:
  - licencia, mantenimiento y versión de Capacitor compatible;
  - su `PrivacyInfo.xcprivacy`;
  - que no envía datos a terceros;
  - que el código cabe en una revisión.

  Si no pasa, se escribe el contenedor nativo en Swift dentro de `ios/`.
- **El puente con la web:** la web deja de pintar su dock y su cabecera cuando la app nativa los pinta, y recibe las alturas por variables CSS. Nada se dibuja dos veces.

### 6.3 La capa del contenido (web, nuestro cristal)

- **Se parte de lo que hay:** `app/glassmorphism.css` (cinco materiales), `app/liquid-glass.css` (muelles, gel, luz) y `LiquidGlassFx.tsx`. Las piezas `ld-*` ya llevan el cristal.
- **Coherencia con el sistema:**
  - mismos radios concéntricos;
  - la misma lógica de capas: el cristal es para controles y barras flotantes, y el contenido (burbujas, tarjetas de lectura) va sólido y legible;
  - nada de cristal sobre cristal.
- **Accesibilidad unida a la del sistema:**
  - `prefers-reduced-transparency` → materiales opacos;
  - `prefers-contrast: more` → bordes y texto más fuertes;
  - `prefers-reduced-motion` → sin muelles;
  - Dynamic Type → el ajuste de tamaño de texto (`text_size`) sigue al sistema dentro de la app.

  El contraste se comprueba con `test/unit/chat/glassmorphism-contrast.test.ts` en los dos modos.
- **Hápticos** en el gel del pulsado y en los interruptores, con el plugin de hápticos y solo si el sistema los tiene activos.
- **Rendimiento a 120 Hz:**
  - lo que se mueve es transform u opacidad;
  - ningún `backdrop-filter` en lo que hace scroll;
  - una sola escucha global (ya es así).

  Medido con Instruments en un iPhone real: sin fotogramas perdidos al hacer scroll en una lista de 500 chats.
- **Lo que no se hace:**
  - imitar con CSS la refracción del sistema;
  - WebGL por control;
  - poner cristal en la wallet o el ID card (protegidos).

### 6.4 Icono, arranque y capturas

- **Icono por capas en Icon Composer**, con las variantes clara, oscura, transparente y tintada. Diseño propio: nada que recuerde a otra marca, tampoco a Ledger SAS.
- **Pantalla de arranque** del color del lienzo y sin animación propia.
- **Capturas** de la app real en un iPhone con iOS 26 o posterior, en los cinco idiomas cuando haya ficha. Nunca de los tableros del lienzo.

---

## 7. Que no la rechacen ni la retiren: norma por norma

Cada fila acaba con su evidencia en `docs/audit/IOS/cumplimiento.md`, con el comando, la captura o el enlace.

| Norma | Qué exige | Qué hacemos | Evidencia |
|---|---|---|---|
| 2.5.19 | Nada oculto, dormido o sin documentar. | Cada función del binario aparece en las notas de revisión. Nada se enciende después por el servidor salvo contenido. | Lista de funciones del binario contra las notas, revisada en el PR. |
| 2.3.1 | Notas de revisión concretas; nada engañoso. | Notas con la plantilla de §11; la ficha, generada desde `README.md` y `deployments/aztec-mainnet.json`. | Test que compara la descripción con esas fuentes. |
| 2.5.2 | No descargar código que cambie funciones. | Interfaz empaquetada o, si es remota, sin funciones nuevas fuera de revisión (T3). | Decisión T3 con sus medidas. |
| 2.1 | Cuenta de demostración que funcione, con el servidor encendido. | Una cuenta de demostración ya verificada por el operador (con una prueba real suya o un pasaporte de prueba de ZKPassport, si existe; verificar) y otra de reserva. Nunca un interruptor que salte `PERSONHOOD_REQUIRED`. Si la ley o la seguridad lo impiden, modo demo solo con aprobación previa de Apple. | Prueba en un iPhone limpio, entrando con la cuenta de demostración. |
| 4.2 y 4.2.3 | Más que una web; funcionar sin instalar otra app. | §5.5. Para la verificación con ZKPassport: la cuenta de demostración ya verificada, y las notas explican por qué y qué datos de la prueba se usan (§11). | Matriz de flujos de F8. |
| 1.2 | Filtrar, denunciar con respuesta a tiempo, bloquear y contacto publicado. | Cerrar 195 y la cola de moderación (123). En lo cifrado de extremo a extremo, el filtro honesto en el dispositivo: no se dice que el servidor modera lo que no ve. | Tests de moderación y capturas. |
| 5.1.1(v) | Borrar la cuenta dentro de la app. | La ruta de B1, probada dentro de la app. | Prueba en el dispositivo. |
| 5.1.1(i) | Política de privacidad enlazada en la app y en App Store Connect. | Enlace en Ajustes y en la ficha. | Captura. |
| 5.1.1(ix) y 3.1.5(i) | Entidad legal para wallets y datos sensibles. | Vía de §2. | Decisión T1. |
| 3.1.5(iii) | Las transmisiones de cripto solo donde la app tiene las licencias y permisos que haga falta. | Antes de la vía O, el abogado dice si los pagos privados entre personas (no custodiales) necesitan licencia en cada país (en la UE, MiCA), y la disponibilidad por país en App Store Connect sigue esa respuesta. | Dictamen con fecha. |
| 3.1.5(v) | Nada de dar moneda por hacer tareas (descargar, invitar, publicar). | Comprobar que los tokens de prueba de la beta (276) no se dan por invitar ni por ninguna tarea, y que la ruta antigua de «airdrop» de alta sigue retirada (`/api/auth/complete-signup` en `retiredRoutes.ts`). | Lectura del código con cita y test de rutas retiradas. |
| 4.8 | Si hay un login social de terceros, ofrecer también uno equivalente con privacidad. | No hay login social (passkey, ZKPassport y, hasta el 31-12-2026, wallet de Ethereum). Comprobarlo y dejarlo escrito en las notas si hace falta. | Inventario de formas de entrar. |
| Licencias (acuerdo del programa, 3.3.22 FOSS) | Cumplir las licencias de todo lo que va dentro. | Lista de lo que termina en el paquete de la app y su licencia. Nada GPL o AGPL dentro sin dictamen del abogado; sustituir o quitar (por ejemplo, RainbowKit cuando se cierre la entrada con Ethereum). Página de licencias (224) generada desde esa lista. | Informe de licencias del paquete, con el comando. |
| Soporte y contacto | URL de soporte en App Store Connect; contacto publicado (también 1.2). | `/support` según T13, enlazada en la app y en la ficha. | Captura y URL que carga. |
| 3.1.1 y 3.2.1(vii) | Nada digital desbloqueado con cripto. Regalos entre personas sin compra integrada solo si son opcionales y el 100 % llega a quien lo recibe. | La propina (272) es opcional y no deja comisión nuestra; verificarlo en el código. Ninguna función se compra con cripto. | Lectura del código de `SendTipModal` y de las comisiones de red, con cita. |
| 5.1.2 | Nada de rastreo sin App Tracking Transparency. | No hay rastreo; no se pide ATT. | Inventario de datos (B5). |
| Privacidad | Manifiesto `PrivacyInfo.xcprivacy` con las APIs con motivo declarado; los SDK de la lista de Apple, con su manifiesto y su firma; etiquetas de privacidad de App Store Connect. | Sacado del inventario de datos del código (B5), no de memoria. | Archivo y validación al subir. |
| Cifrado | Declarar el uso de cifrado. | `ITSAppUsesNonExemptEncryption` según el cuestionario; Francia según T8. | Respuestas guardadas. |
| Edad | Cuestionario de edad nuevo. En Texas, la ley de edad de las tiendas está en vigor para cuentas nuevas desde junio de 2026; Utah y Luisiana tienen leyes propias. | Cuestionario completo; Declared Age Range API y la API de cambios significativos donde la ley lo pida (T9). | Respuestas y test. |
| DSA (UE) | Declarar si se es comerciante. | Con gestor. Si se declara comerciante como persona física, Apple publica en la UE la dirección, el teléfono y el correo. | Decisión con fecha. |
| China | CallKit desactivado en el App Store de China. | T7. | Disponibilidad por país en App Store Connect. |

**Lo que dispara una baja, y cómo no tocarlo:**
- ocultar funciones;
- cuentas o apps duplicadas para esquivar un rechazo;
- reseñas falsas o pagadas;
- pagar a testers por TestFlight (2.2 lo prohíbe);
- mentir en las notas;
- una cuenta de Apple comprometida que sube algo que no es nuestro.

Ninguna sesión hace nada de eso, y si alguien lo pide, se dice que no y por qué.

**La cuenta de Apple, protegida:**
- verificación en dos pasos en la cuenta del titular, que solo usa el operador;
- a cada persona del equipo, el rol con menos acceso que le sirva;
- la clave de API de App Store Connect solo para subir builds, en los secretos del CI, y se revoca si se filtra o si cambia quién tiene acceso;
- cuando Apple publica un acuerdo nuevo del programa, el titular lo acepta pronto: hasta entonces no se pueden subir builds;
- renovación automática de la membresía activada (si caduca, la app deja de poder descargarse).

---

## 8. Fases con puertas

Cada fase acaba con su evidencia en `docs/audit/IOS/ESTADO.md`. Una puerta fallida para el trabajo: se escribe qué falló y no se sigue.

| Fase | Qué | Puerta para seguir |
|---|---|---|
| **F0** | Inventario: tipo de cuenta (§2), decisiones T1–T13 preparadas, `docs/audit/IOS/` creado, fuentes de §14 releídas. | T1, T2, T5, T11 y T12 decididas; T3 se decide con el pico de F1. |
| **F1** | Proyecto nativo mínimo: Capacitor alineado, `ios/` en el repositorio, build en CI (GitHub Actions con macOS 26 / Xcode 27, o Xcode Cloud), firma con una clave de API de App Store Connect guardada en los secretos del repositorio. Origen de la app fijado con su test (§5.1). Pico de las dos variantes de §5.2. Informe de licencias de lo que va en el paquete. | **P1:** la app arranca en simulador y en un iPhone real, en los dos picos, con las medidas de §5.2; el informe de licencias no tiene nada GPL o AGPL sin decisión. |
| **F2** | Passkeys nativas y dominios asociados (§5.3), Llavero. | **P2:** la misma passkey da el mismo PRF (hash igual) y la misma cuenta en la web y en la app. Si no, se para y se avisa. |
| **F3** | XMTP, medios, WebRTC, sesión y criptografía de Aztec en WKWebView (§5.4). | **P3:** matriz de mensajes pasa en un iPhone real: enviar, recibir, historial, cerrar y abrir, sin conexión, app matada a mitad, vista web matada por memoria y recuperada; una prueba de Aztec termina en la app. |
| **F4** | Liquid Glass (§6): capa del sistema, puente con la web y capa del contenido alineada; icono. | **P4:** capturas en claro y oscuro, con Reducir transparencia, Aumentar contraste, Reducir movimiento y texto al máximo, revisadas a mano. Instruments sin fotogramas perdidos al hacer scroll. |
| **F5** | Push de mensajes y llamadas (con su parte en el servidor y en el borrado de la cuenta), CallKit, enlaces universales, compartir, Face ID (214). | **P5:** notificación sin texto con la app cerrada; llamada entrante que suena con la app cerrada y siempre llega a CallKit; borrar la cuenta borra sus tokens. |
| **F6** | Cumplimiento de §7: manifiesto de privacidad, etiquetas, cifrado, edad, cuenta de demostración, notas de revisión, licencias, soporte, DSA, seguridad de la cuenta de Apple. | **P6:** cada fila de §7 con su evidencia. |
| **F7** | TestFlight interno (§9). | **P7:** El operador instala desde TestFlight en su iPhone y entra con su cuenta real. |
| **F8** | Matriz de flujos (`PROTOCOLO_MAESTRO` §6) en al menos dos iPhones con iOS distintos (el último y el anterior soportado). | **P8:** la matriz completa en verde, con informe en `docs/audit/VERIFICATION_<fecha>.md`. |
| **F9** | Externo o App Store: ficha en los cinco idiomas, capturas reales en los tamaños que pida App Store Connect, descripción comprobada contra el código. | Solo si la vía de §2 lo permite (O, o M decidida) y P1–P8 están en verde. Lo envía el operador, no una sesión. |

---

## 9. TestFlight, paso a paso

1. **App Store Connect › Business:**
   - el acuerdo de apps gratuitas activo;
   - el estatus de DSA según la decisión;
   - impuestos y banco solo si alguna vez hay cobros (hoy no).
2. **Certificates, Identifiers & Profiles:**
   - el App ID con el bundle ID de T2;
   - capacidades: Associated Domains, Push Notifications y, si F5 lo necesita, Background Modes (VoIP, audio).
3. **App Store Connect › Apps › Nueva app**, con nombre, idioma principal, bundle ID y SKU (T2).
4. **Clave de API de App Store Connect** (rol mínimo para subir builds), guardada en los secretos de GitHub o de Xcode Cloud. Nunca en el repositorio, en el chat ni en un log.
5. **Build en CI:**
   - número de build que siempre sube;
   - subir con `xcodebuild -exportArchive` y `destination` = `upload` en el `ExportOptions.plist`, o con Transporter. Comprobar el método vigente en la documentación de Apple.
   - Si se sube como «TestFlight Internal Only», ese build no podrá ir nunca a externos ni a la tienda: elegir «TestFlight and App Store» si se quiere reutilizar.
6. **Cumplimiento de exportación** del build, contestado según §7.
7. **Información de prueba:** descripción de la beta, qué probar y correo para comentarios. Para grupos externos, además: URL de la política de privacidad, contacto para la revisión, datos para entrar (la cuenta de demostración de §7) y notas de revisión (§11).
8. **Grupo interno** con los usuarios de T4, en el rol mínimo. Distribución automática de builds nuevos. Cada build caduca a los 90 días.
9. **Comentarios, capturas y fallos** desde la app TestFlight, y los informes de fallos de App Store Connect: se leen cada día y se pasan a issues. Sin SDK de analítica ni de fallos de terceros (hoy no hay ninguno en `package.json`): si alguna vez se añade, cambia el manifiesto de privacidad y las etiquetas en el mismo PR.
10. **Fallo conocido de octubre a diciembre de 2026** en cuentas nuevas: invitaciones que no llegan y envíos a revisión externa que fallan (`BETA_CONTRACT_MISSING`, error 422). Si pasa:
    - comprobar que los acuerdos y el DSA están activos;
    - volver a invitar;
    - abrir un caso en developer.apple.com/contact (Distribution › TestFlight) con los datos.

    No crear otra cuenta ni otra app para esquivarlo.

---

## 10. Cómo convive con las olas de diseño

- **Lo nativo vive en `ios/`, `lib/native/` y el puente de §6.2.** Lo que toque archivos compartidos (`LedgerChatV2.tsx`, `lib/i18n/messages/*.json`, `EXECUTION_LEDGER.md`) sigue la regla de §8 de `PROMPT_INTEGRACION_TOTAL.md`: `git merge origin/main` antes del PR, sumando los dos lados.
- **Prioridad:** si el operador quiere TestFlight primero, la ejecución programada de las olas se pausa durante F1–F3, que son las que más tocan el arranque y la sesión. Las olas de diseño no deben cambiar la entrada (001–023) mientras F2 esté abierta.
- **Lo que la app añade al catálogo** (barra de pestañas nativa, notificación del sistema, CallKit) se anota en `docs/design/INTEGRATION_MAP.md` con su pantalla, o como «solo iOS».

---

## 11. Plantilla de notas para la revisión de Apple

Se rellena con datos reales; lo que esté entre corchetes y no se sepa, se pregunta.

```
What Ledger Chat is
Ledger Chat is an end-to-end encrypted messenger (XMTP, MLS) for verified people. Accounts are
protected by a passkey. [One sentence on payments, only what is live on the date: see
deployments/aztec-mainnet.json.]

How to sign in for review
Demo account: [username]. Steps that work on a clean device: [exact steps; if a demo mode is
needed, the reference of Apple's prior approval]. Backup account: [...].

Why people are verified
Sign-up asks for a passport check through the ZKPassport app, so that every account belongs to a
real, unique person. Ledger Chat receives a zero-knowledge proof, never an image of the document.
[What the proof discloses and how long it is kept, copied from the data table of the Privacy
Policy (lib/docs/pages/legal.ts): today, given names, surname, date of birth and nationality,
processed in server memory.] The demo accounts are already verified, so review does not need a
passport or the ZKPassport app.

Features to test
Chats, voice notes, calls, communities, stories, reporting and blocking ([exact path in the app]),
deleting the account ([exact path in the app]), [wallet: only on the route of §2].

User-generated content
Report a message or an account, block, and published contact: [email]. Reports are answered
within [time].

Nothing for sale
The app sells nothing. [If the wallet ships: it is non-custodial, test tokens have no value,
and no feature is unlocked with cryptocurrency.]
```

Va en inglés porque la revisión es en inglés. La sesión la traduce para el operador antes de enviarla.

---

## 12. Reglas que no se rompen

Todas las de `CLAUDE.md` y `PROTOCOLO_MAESTRO`, y además:

- **Nada oculto a la revisión. Nada que se encienda después por el servidor salvo contenido** (2.5.19).
- **No tocar** `lib/aztec/wallet/keys.ts`, `passkey.ts` ni la derivación de cuentas. Lo nativo se conecta por `WebAuthnApi`.
- **No debilitar controles:**
  - topes de la beta y `CUSDC_GATES`;
  - exits-only y G7;
  - `ETHEREUM_ACCESS_UNTIL`;
  - ZKPassport en el servidor;
  - `check:copy` y `check:patterns`.

  Ninguna «facilidad para la revisión» se salta ninguno.
- **Ninguna transacción** en Aztec Alpha sin la aprobación explícita del operador (cantidad y destino), tampoco para probar la app.
- **Secretos** (claves de API de App Store Connect, certificados, `.p8`, `.env`): solo en los secretos del CI. Nunca se leen, se imprimen ni se guardan en el repositorio.
- **Textos legales:** solo propuestas para el operador y su abogado (OD-8).
- **Wallet e ID card protegidos:** ni el cristal del sistema ni la integración nativa cambian su aspecto.
- **Evidencia o nada:** «funciona» es un test, un comando, una captura o un hash. Si no, «no verificado».
- **Push a ramas y PR** solo si el operador lo ha pedido en la sesión. **Nunca** enviar a revisión de Apple desde una sesión: lo hace el operador.

---

## 13. Errores que no se repiten

- Dar por hecho que algo de la web funciona en WKWebView sin probarlo en un iPhone: passkeys con PRF, OPFS, cookies, audio.
- Cambiar el rpId o cualquier entrada de la derivación «para que funcione en la app»: crea cuentas distintas.
- Un «modo revisión» o una wallet escondida con un flag.
- Rellenar las etiquetas de privacidad o el cuestionario de edad de memoria.
- Copiar a mano el Liquid Glass del sistema en CSS, o poner cristal sobre cristal.
- Subir con secretos en el repositorio o en un log.
- Crear otra cuenta o duplicar la app tras un rechazo.
- Prometer en la ficha o en las notas algo que el código no hace (pagos en producción, auditorías, «sin servidor», «no recibimos ningún dato del pasaporte»).
- Cambiar el esquema o el host de la app entre builds: se pierden los datos locales de todos.
- Comparar el PRF de la web y de la app con la verificación de usuario distinta en cada lado.
- Añadir una tabla con datos de una cuenta (tokens de APNs) sin meterla en el plan de borrado y en el inventario.
- Meter en la app código GPL o AGPL sin mirarlo.

---

## 14. Fuentes consultadas el 15-dic-2026

Volver a abrirlas antes de cada fase: cambian.

**Apple**
- App Review Guidelines (1.2, 2.1, 2.2, 2.3.1, 2.5.2, 2.5.4, 2.5.6, 2.5.19, 3.1.1, 3.1.5, 3.2.1(vii), 4.2, 4.2.3, 4.8, 5.1.1, 5.1.2): https://developer.apple.com/app-store/review/guidelines/
- SDK mínimo (Xcode 26 y SDK de iOS 26 desde el 28-abr-2026): https://developer.apple.com/news/upcoming-requirements/?id=04282026a
- Adopting Liquid Glass: https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- TestFlight, pruebas internas: https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers
- TestFlight, visión general y revisión de externos: https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview
- TestFlight, externos: https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers
- Fallo de TestFlight en cuentas nuevas (oct–dic 2026): https://developer.apple.com/forums/thread/857429
- Passkeys y dominios asociados (también en WKWebView): https://developer.apple.com/documentation/authenticationservices/supporting-passkeys
- PRF nativo (desde iOS 18): https://developer.apple.com/documentation/authenticationservices/asauthorizationpublickeycredentialprfassertioninput-swift.struct
- PRF y verificación de usuario (semillas distintas): https://developer.apple.com/forums/thread/764730
- GPL y el App Store (riesgo conocido; decide el abogado): https://developer.apple.com/forums/thread/722101
- Manifiestos de privacidad y SDK de terceros: https://developer.apple.com/documentation/bundleresources/privacy-manifest-files y https://developer.apple.com/support/third-party-SDK-requirements
- Texas y la Declared Age Range API: https://developer.apple.com/news/?id=sg176nne
- `UIDesignRequiresCompatibility` y el SDK de iOS 27: https://developer.apple.com/forums/thread/832710
- CallKit y PushKit con el SDK de iOS 26: https://developer.apple.com/forums/tags/pushkit
- CallKit en China: https://developer.apple.com/forums/thread/103083
- Xcode Cloud, horas incluidas: https://developer.apple.com/xcode-cloud/get-started/
- Las del prompt de tiendas (§13), para borrar cuentas, DSA, cifrado y renovación.

**Capacitor y CI**
- iOS con Capacitor: https://capacitorjs.com/docs/ios
- Pasar a Capacitor 9: https://capacitorjs.com/docs/updating/9-0
- Capacitor 8.5 y UIScene: https://capacitorjs.com/docs/updating/8-5
- Navegación nativa con Liquid Glass para Capacitor (evaluar antes de adoptar): https://capgo.app/docs/plugins/native-navigation/
- Imagen de Xcode 27 en GitHub Actions: https://github.blog/changelog/2026-10-16-xcode-27-runner-image-generally-available/
- macOS 26 en GitHub Actions: https://github.blog/changelog/2026-02-26-macos-26-is-now-generally-available-for-github-hosted-runners/
- SDK de XMTP para navegador (OPFS): https://www.npmjs.com/package/@xmtp/browser-sdk

---

## 15. Revisión del 15-dic-2026 (versión 1.1)

Se volvió a leer el prompt contra el código y las fuentes. Se añadió lo que faltaba:

- **§3:**
  - las cabeceras COOP/COEP del middleware;
  - el service worker;
  - el push solo web;
  - la vuelta desde ZKPassport;
  - las licencias GPL, AGPL y LGPL de las dependencias;
  - la versión y la página de soporte.
- **§4:** T11 (dispositivos), T12 (iOS mínimo) y T13 (contacto público).
- **§5:**
  - el origen fijo de la app;
  - la versión y los idiomas;
  - la CSP sin middleware;
  - la app como dispositivo nuevo de XMTP;
  - la vista web que iOS puede matar;
  - los enlaces externos;
  - el envío de APNs desde el servidor, con su sitio en el borrado de la cuenta;
  - los detalles del archivo de dominios asociados;
  - la verificación de usuario igual en la prueba de PRF, y el PRF nativo desde iOS 18.
- **§7:**
  - 3.1.5(iii) y (v), 4.8, licencias y soporte;
  - la seguridad de la cuenta de Apple.
- **§8 y §9:**
  - puertas ampliadas;
  - la información que pide TestFlight para externos.
- **§11:** las notas ya no dicen que no recibimos nada del pasaporte. La prueba revela nombre, fecha de nacimiento y nacionalidad, como dice la política de privacidad.
- **§13 y §14:** errores y fuentes nuevas.
