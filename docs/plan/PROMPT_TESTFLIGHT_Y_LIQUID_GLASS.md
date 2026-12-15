# Prompt maestro: Ledger Chat en TestFlight, con Liquid Glass nativo y sin motivos de rechazo ni de baja

Versión 1, 15 de diciembre de 2026. Escrito sobre `main` en 5e99afd (tras el PR #548) y contra las páginas de Apple, Capacitor y GitHub consultadas ese día (§14).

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
4. PRs pequeños, cada uno con su evidencia. Sin push ni PR si Stefan no lo ha pedido en la sesión.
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
| 3.1.5(i) Wallets | Solo los desarrolladores inscritos como organización pueden ofrecer almacenamiento de moneda virtual. | Wallet privada en Aztec (`lib/aztec/wallet`), HLC de prueba, cUSDC previsto. |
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
- **La vía M** solo si Stefan la elige sabiendo que el pasaporte sigue siendo un riesgo con cuenta individual.

**Prohibido en cualquier vía:** una «edición de revisión» que esconda la wallet con un flag del servidor y la encienda después. Es exactamente lo que castiga 2.5.19.

**Internos y privacidad:** un tester interno es un usuario del equipo en App Store Connect. Dale el rol con menos acceso que permita probar y apunta quién es en ESTADO.md. Cincuenta personas de la beta como usuarios del equipo es una decisión de Stefan (T4).

---

## 3. Estado de partida (verificado en el código el 15-dic-2026)

| Área | Hoy | Dónde | Consecuencia para iOS |
|---|---|---|---|
| Proyecto nativo | No hay `ios/` ni `capacitor.config.*`. `@capacitor/core` ^7.0.0 y `@capacitor/ios` ^7.6.9, pero `@capacitor/cli` 8.7.1. | `package.json` | Alinear todo en una sola versión mayor (§5.1). |
| Salida estática | Existe `IPFS_BUILD=true` → `output: 'export'`. | `next.config.js` | Punto de partida para empaquetar la interfaz (§5.2). Hay que medir qué rompe: middleware, CSP con nonce, rutas de servidor. |
| Passkeys | La cuenta y la wallet dependen de una passkey con la extensión **PRF**, y el rpId es `ledgerchat.org` (`passkeyRpId`). La API WebAuthn se inyecta (`WebAuthnApi`). | `lib/aztec/wallet/passkey.ts`, `lib/g8/passkeyAccount.ts` | Dentro de la app el rpId debe seguir siendo `ledgerchat.org`, o la persona tendrá otra cuenta. Es la puerta P2 (§8). |
| Sesión | Cookie de sesión `httpOnly`, `SameSite=Lax`, 7 días. | `app/api/auth/*` | Si la interfaz va empaquetada (origen propio de la app), la cookie hacia `ledgerchat.org` es de otro sitio. Hay que demostrar en el dispositivo cómo viaja la sesión (§5.2). |
| Mensajes | SDK de XMTP para navegador: WASM, SQLite en OPFS, sin conexiones simultáneas. | `lib/xmtp` | Verificar en WKWebView en un iPhone real (puerta P3). |
| Verificación humana | ZKPassport (`@zkpassport/sdk` 0.22.0). La prueba la hace la app de ZKPassport. | `components/connect`, `components/beta` | 4.2.3(i) pide que la app funcione sin instalar otra. Riesgo para la revisión: la cuenta de demostración ya verificada (§7) y las notas lo explican. Nunca saltarse la verificación en el servidor. |
| Borrar la cuenta | Hecho: `DELETE /api/user/account` y `/account/delete`. | B1 del prompt de tiendas | Comprobar que funciona igual dentro de la app (5.1.1(v)). |
| Denunciar y bloquear | Denunciar un mensaje y una cuenta (195 en parte); `/child-safety`. | `ReportMessageSheet`, `app/child-safety` | 1.2: falta cerrar 195 y la cola de moderación (123). |
| Ruta que cobraba en ETH | Retirada (`/api/golden-ticket/claim`). | `lib/security/retiredRoutes.ts` | Mantenerla retirada (3.1.1). |
| Entrada con Ethereum | Hasta el 31-12-2026. | `lib/access/ethereum-wallet.ts` | La revisión no podrá entrar por ahí después: cuenta de demostración (§7). |
| Liquid glass en la web | Cinco materiales «Liquid Porcelain», capa viva con muelles, luz y gel, sin WebGL; las piezas `ld-*` ya llevan el cristal. | `app/glassmorphism.css`, `app/liquid-glass.css`, `components/ui/LiquidGlassFx.tsx` | Base del cristal del contenido (§6.3). No se tira: se afina y se alinea con el del sistema. |
| Superficies protegidas | Wallet (236–280) y ID card dorado. | `test/unit/design/protected-surfaces.test.ts` | No cambian por iOS. El cristal del sistema va alrededor, nunca dentro. |
| Operador | Persona física; `taxId` y `postalAddress` a `null`. | `lib/constants/legalEntity.ts` | Vía I (§2), DSA (§7) y datos de contacto. |

---

## 4. Decisiones de Stefan

La sesión prepara cada una con sus opciones y su coste. No elige por él. Ninguna fase que dependa de una decisión empieza sin ella por escrito, con fecha, en el chat o en `docs/audit/IOS/DECISIONES.md`.

| N.º | Decisión | Opciones | Recomendación |
|---|---|---|---|
| T1 | **Vía** (§2) | I, O, M | I ahora; O con la S.L. |
| T2 | **Identidad de la app** | Nombre en la tienda, bundle ID (p. ej. `org.ledgerchat.app`; no se puede cambiar después), SKU | Un bundle ID del dominio propio. No usar «Ledger» solo: comprobar marcas (`TRADEMARKS.md`; el proyecto no está afiliado a Ledger SAS). |
| T3 | **Dónde vive la interfaz** (§5.2) | Empaquetada en la app, o cargada desde `ledgerchat.org` | Decidir tras el pico de F1 con medidas, no antes. |
| T4 | **Quién prueba en interno** | Solo Stefan y dispositivos propios; o personas de la beta como usuarias del equipo | Empezar con Stefan y 2–3 personas de confianza. |
| T5 | **Cómo se compila** | Mac propio; Xcode Cloud (25 horas al mes incluidas, pero el flujo se configura desde Xcode en un Mac); GitHub Actions con macOS 26 o la imagen de Xcode 27 | GitHub Actions para builds repetibles, que ya es el CI del proyecto. Un Mac sigue haciendo falta para depurar en el dispositivo. |
| T6 | **El dock en la app de iPhone** | Mantener el dock web (decisión vigente: 058 bloqueada, «se queda el dock»); o en iOS, la barra de pestañas nativa de Liquid Glass | La barra nativa en iOS (§6.2), solo en la app nativa y con su captura delante. Necesita que Stefan cambie la decisión para esa plataforma. |
| T7 | **Llamadas con CallKit y China** | CallKit en todo el mundo excepto el App Store de China, o sin CallKit | CallKit fuera de China: en China se exige desactivarlo. |
| T8 | **Francia y cifrado** | Declaración francesa o excluir Francia al principio | Como en el prompt de tiendas (D4). |
| T9 | **Edad** | 16 (términos actuales) con la Declared Age Range API donde la ley lo pida, o 18 | 16, con la API donde haga falta. El texto legal solo cambia por OD-8. |
| T10 | **Categoría** | Redes sociales o Comunicación | No «Finanzas». |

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

### 5.2 Dónde vive la interfaz (decisión T3, con medidas)

| | Empaquetada (salida estática dentro de la app) | Cargada desde `ledgerchat.org` |
|---|---|---|
| 4.2 y 2.5.2 | Más segura: la app es la app, y cambiar funciones pasa por revisión. | Riesgo: «web reempaquetada», y una interfaz que cambia sin revisión choca con 2.5.2. |
| Passkeys (PRF, rpId `ledgerchat.org`) | El origen de la página no es `ledgerchat.org`: hace falta el adaptador nativo de §5.3. | WebAuthn en WKWebView funciona si el rpId es un dominio asociado (`webcredentials`). PRF dentro de WKWebView: verificar en el dispositivo. |
| Sesión (cookie `SameSite=Lax`) | Las peticiones a la API son de otro sitio: probar la cookie, o el HTTP nativo de Capacitor, o un portador de sesión equivalente sin abrir otra vía de auth (`CLAUDE.md` §3: `hl_session` es la única cookie). | Mismo sitio: funciona como en Safari. |
| Sin conexión | Abre siempre. | Depende del service worker. |
| Next.js | `output: 'export'` no admite middleware, CSP con nonce por petición ni rutas de servidor dentro de la app: medir qué pantallas lo necesitan. | Sin cambios. |

**Pico de F1:** las dos variantes, un día cada una, en un iPhone real. Se mide:
- entrar con la passkey existente y llegar a la **misma** cuenta;
- abrir un chat y enviar un mensaje;
- sesión tras matar la app;
- arranque en frío;
- memoria.

Con esos datos Stefan decide T3. Una mezcla (interfaz empaquetada que llama a la API remota con la sesión resuelta de forma nativa) es válida si pasa las mismas medidas.

### 5.3 Passkeys sin tocar `passkey.ts` (puerta P2)

- **Dominio asociado** `webcredentials:ledgerchat.org` (y `applinks:` para los enlaces), con su archivo `/.well-known/apple-app-site-association` servido desde `ledgerchat.org` (`public/.well-known/`) con el Team ID y el bundle ID. Probarlo con la herramienta de diagnóstico de Apple antes de seguir.
- **Si la interfaz va empaquetada:** un adaptador nuevo (`lib/native/webauthn-native.ts`) que implementa `WebAuthnApi` con `ASAuthorizationPlatformPublicKeyCredentialProvider` y la extensión PRF de iOS. Puede ser un plugin propio o uno mantenido y auditado. `passkey.ts` no cambia: ya recibe la API inyectada.
- **Prueba de identidad, obligatoria:**
  1. la misma passkey, creada en Safari en `ledgerchat.org`;
  2. evaluada con la misma sal en la web y en la app;
  3. tiene que dar el **mismo** resultado PRF, y por tanto la misma cuenta.

  Se guarda el hash del resultado, nunca el resultado. Si no coincide, **para todo** y avisa a Stefan: es el riesgo abierto de `PROTOCOLO_MAESTRO` §11.1.
- **Sesión y secretos nativos:** en el Llavero de iOS, según `docs/mobile/secure-storage.md`, nunca en `localStorage` de la vista web.

### 5.4 Mensajes, medios y llamadas (puerta P3)

- **XMTP en WKWebView:** WASM, OPFS con la `SyncAccessHandle`, un solo «tab». Probar historial grande, cerrar y abrir, poca memoria y la app matada a mitad de un envío. Si OPFS falla en WKWebView, no se inventa un parche: se documenta y se evalúan alternativas (SDK nativo de XMTP para iOS) como decisión de Stefan.
- **Cámara, micrófono y fotos:** permisos con su texto de por qué, traducidos a los cinco idiomas: `NSCameraUsageDescription`, `NSMicrophoneUsageDescription`, `NSPhotoLibraryAddUsageDescription`, `NSFaceIDUsageDescription` (para 214).
- **Llamadas WebRTC por relay** (`webrtc_ip_masking`), con audio en segundo plano solo si hay llamada.
- **Llamada entrante con la app cerrada:** PushKit más CallKit. Con el SDK de iOS 26, una app que recibe un push VoIP y no lo comunica a CallKit es terminada por el sistema. Por tanto:
  - el push VoIP solo se manda para una llamada real;
  - la app la comunica siempre a CallKit, y la cierra si ya no existe;
  - en el App Store de China, CallKit desactivado o la app fuera de China (T7).
- **Notificaciones de mensajes:** APNs, sin el texto del mensaje en el contenido (como el push web actual con `pushRelayText`). Pantallas 290 y 291.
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
  - **Sujeto a T6:** si Stefan mantiene el dock web también en iOS, esta sección se queda en la barra de navegación y los botones.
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
| 4.2 y 4.2.3 | Más que una web; funcionar sin instalar otra app. | §5.5. Para la verificación con ZKPassport: la cuenta de demostración ya verificada, y las notas explican por qué y que no se guarda nada del documento. | Matriz de flujos de F8. |
| 1.2 | Filtrar, denunciar con respuesta a tiempo, bloquear y contacto publicado. | Cerrar 195 y la cola de moderación (123). En lo cifrado de extremo a extremo, el filtro honesto en el dispositivo: no se dice que el servidor modera lo que no ve. | Tests de moderación y capturas. |
| 5.1.1(v) | Borrar la cuenta dentro de la app. | La ruta de B1, probada dentro de la app. | Prueba en el dispositivo. |
| 5.1.1(i) | Política de privacidad enlazada en la app y en App Store Connect. | Enlace en Ajustes y en la ficha. | Captura. |
| 5.1.1(ix) y 3.1.5(i) | Entidad legal para wallets y datos sensibles. | Vía de §2. | Decisión T1. |
| 3.1.1 y 3.2.1(vii) | Nada digital desbloqueado con cripto. Regalos entre personas sin compra integrada solo si son opcionales y el 100 % llega a quien lo recibe. | La propina (272) es opcional y no deja comisión nuestra; verificarlo en el código. Ninguna función se compra con cripto. | Lectura del código de `SendTipModal` y de las comisiones de red, con cita. |
| 5.1.2 | Nada de rastreo sin App Tracking Transparency. | No hay rastreo; no se pide ATT. | Inventario de datos (B5). |
| Privacidad | Manifiesto `PrivacyInfo.xcprivacy` con las APIs con motivo declarado; los SDK de la lista de Apple, con su manifiesto y su firma; etiquetas de privacidad de App Store Connect. | Sacado del inventario de datos del código (B5), no de memoria. | Archivo y validación al subir. |
| Cifrado | Declarar el uso de cifrado. | `ITSAppUsesNonExemptEncryption` según el cuestionario; Francia según T8. | Respuestas guardadas. |
| Edad | Cuestionario de edad nuevo. En Texas, la ley de edad de las tiendas está en vigor para cuentas nuevas desde junio de 2026; Utah y Luisiana tienen leyes propias. | Cuestionario completo; Declared Age Range API y la API de cambios significativos donde la ley lo pida (T9). | Respuestas y test. |
| DSA (UE) | Estatus de comerciante. | Con gestor. Como persona física, Apple publica en la UE la dirección, el teléfono y el correo. | Decisión con fecha. |
| China | CallKit desactivado en el App Store de China. | T7. | Disponibilidad por país en App Store Connect. |

**Lo que dispara una baja, y cómo no tocarlo:**
- ocultar funciones;
- cuentas o apps duplicadas para esquivar un rechazo;
- reseñas falsas o pagadas;
- pagar a testers por TestFlight (2.2 lo prohíbe);
- mentir en las notas.

Ninguna sesión hace nada de eso, y si alguien lo pide, se dice que no y por qué.

---

## 8. Fases con puertas

Cada fase acaba con su evidencia en `docs/audit/IOS/ESTADO.md`. Una puerta fallida para el trabajo: se escribe qué falló y no se sigue.

| Fase | Qué | Puerta para seguir |
|---|---|---|
| **F0** | Inventario: tipo de cuenta (§2), decisiones T1–T10 preparadas, `docs/audit/IOS/` creado, fuentes de §14 releídas. | T1, T2, T3 (o el pico de F1 aprobado) y T5 decididas. |
| **F1** | Proyecto nativo mínimo: Capacitor alineado, `ios/` en el repositorio, build en CI (GitHub Actions con macOS 26 / Xcode 27, o Xcode Cloud), firma con una clave de API de App Store Connect guardada en los secretos del repositorio. Pico de las dos variantes de §5.2. | **P1:** la app arranca en simulador y en un iPhone real, en los dos picos, con las medidas de §5.2. |
| **F2** | Passkeys nativas y dominios asociados (§5.3), Llavero. | **P2:** la misma passkey da el mismo PRF (hash igual) y la misma cuenta en la web y en la app. Si no, se para y se avisa. |
| **F3** | XMTP, medios, WebRTC y sesión en WKWebView (§5.4). | **P3:** matriz de mensajes pasa en un iPhone real: enviar, recibir, historial, cerrar y abrir, sin conexión, app matada a mitad. |
| **F4** | Liquid Glass (§6): capa del sistema, puente con la web y capa del contenido alineada; icono. | **P4:** capturas en claro y oscuro, con Reducir transparencia, Aumentar contraste, Reducir movimiento y texto al máximo, revisadas a mano. Instruments sin fotogramas perdidos al hacer scroll. |
| **F5** | Push de mensajes y llamadas, CallKit, enlaces universales, compartir, Face ID (214). | **P5:** notificación sin texto con la app cerrada; llamada entrante que suena con la app cerrada y siempre llega a CallKit. |
| **F6** | Cumplimiento de §7: manifiesto de privacidad, etiquetas, cifrado, edad, cuenta de demostración, notas de revisión, DSA. | **P6:** cada fila de §7 con su evidencia. |
| **F7** | TestFlight interno (§9). | **P7:** Stefan instala desde TestFlight en su iPhone y entra con su cuenta real. |
| **F8** | Matriz de flujos (`PROTOCOLO_MAESTRO` §6) en al menos dos iPhones con iOS distintos (el último y el anterior soportado). | **P8:** la matriz completa en verde, con informe en `docs/audit/VERIFICATION_<fecha>.md`. |
| **F9** | Externo o App Store. | Solo si la vía de §2 lo permite (O, o M decidida) y P1–P8 están en verde. Lo envía Stefan, no una sesión. |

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
7. **Información de prueba:** descripción de la beta, qué probar y correo para comentarios.
8. **Grupo interno** con los usuarios de T4, en el rol mínimo. Distribución automática de builds nuevos. Cada build caduca a los 90 días.
9. **Comentarios y fallos** desde la app TestFlight: se leen cada día y se pasan a issues.
10. **Fallo conocido de octubre a diciembre de 2026** en cuentas nuevas: invitaciones que no llegan y envíos a revisión externa que fallan (`BETA_CONTRACT_MISSING`, error 422). Si pasa:
    - comprobar que los acuerdos y el DSA están activos;
    - volver a invitar;
    - abrir un caso en developer.apple.com/contact (Distribution › TestFlight) con los datos.

    No crear otra cuenta ni otra app para esquivarlo.

---

## 10. Cómo convive con las olas de diseño

- **Lo nativo vive en `ios/`, `lib/native/` y el puente de §6.2.** Lo que toque archivos compartidos (`LedgerChatV2.tsx`, `lib/i18n/messages/*.json`, `EXECUTION_LEDGER.md`) sigue la regla de §8 de `PROMPT_INTEGRACION_TOTAL.md`: `git merge origin/main` antes del PR, sumando los dos lados.
- **Prioridad:** si Stefan quiere TestFlight primero, la ejecución programada de las olas se pausa durante F1–F3, que son las que más tocan el arranque y la sesión. Las olas de diseño no deben cambiar la entrada (001–023) mientras F2 esté abierta.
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
Sign-up asks for a zero-knowledge passport check through ZKPassport, so that every account
belongs to a real, unique person. Ledger Chat receives a proof, never the document or its
photo. The demo accounts are already verified, so review does not need a passport.

Features to test
Chats, voice notes, calls, communities, stories, reporting and blocking (Contact info › Report),
deleting the account (Settings › Account › Delete account), [wallet: only on the route of §2].

User-generated content
Report a message or an account, block, and published contact: [email]. Reports are answered
within [time].

Nothing for sale
The app sells nothing. [If the wallet ships: it is non-custodial, test tokens have no value,
and no feature is unlocked with cryptocurrency.]
```

Va en inglés porque la revisión es en inglés. La sesión la traduce para Stefan antes de enviarla.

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
- **Ninguna transacción** en Aztec Alpha sin la aprobación explícita de Stefan (cantidad y destino), tampoco para probar la app.
- **Secretos** (claves de API de App Store Connect, certificados, `.p8`, `.env`): solo en los secretos del CI. Nunca se leen, se imprimen ni se guardan en el repositorio.
- **Textos legales:** solo propuestas para Stefan y su abogado (OD-8).
- **Wallet e ID card protegidos:** ni el cristal del sistema ni la integración nativa cambian su aspecto.
- **Evidencia o nada:** «funciona» es un test, un comando, una captura o un hash. Si no, «no verificado».
- **Push a ramas y PR** solo si Stefan lo ha pedido en la sesión. **Nunca** enviar a revisión de Apple desde una sesión: lo hace Stefan.

---

## 13. Errores que no se repiten

- Dar por hecho que algo de la web funciona en WKWebView sin probarlo en un iPhone: passkeys con PRF, OPFS, cookies, audio.
- Cambiar el rpId o cualquier entrada de la derivación «para que funcione en la app»: crea cuentas distintas.
- Un «modo revisión» o una wallet escondida con un flag.
- Rellenar las etiquetas de privacidad o el cuestionario de edad de memoria.
- Copiar a mano el Liquid Glass del sistema en CSS, o poner cristal sobre cristal.
- Subir con secretos en el repositorio o en un log.
- Crear otra cuenta o duplicar la app tras un rechazo.
- Prometer en la ficha o en las notas algo que el código no hace (pagos en producción, auditorías, «sin servidor»).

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
