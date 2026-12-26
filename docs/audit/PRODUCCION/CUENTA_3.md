# Cuenta 3 · camino a producción

Que cada persona, en cada teléfono, pueda usarla.

Último commit de `main` revisado: `a7b8088` · 26 de diciembre de 2026.
Revisión interna. No sustituye a una auditoría externa.

## Por dónde voy

| Tarea | Estado | Evidencia | Siguiente paso exacto |
|---|---|---|---|
| A0 · El 1 de enero | Hecho en navegador, cinco situaciones | `docs/audit/VERIFICATION_2026-12-25_UNO_DE_ENERO.md`, #834 | El 1 de enero: pasar la hoja y cerrar P13 |
| A0 · Textos con la fecha | Hecho | `test/unit/access/after-the-date-chat-open.dom.test.ts` | |
| Bloque A · Abrir la app, medido | **Meta cumplida en el laboratorio.** Con 300 kbps: botones a los 4 s (meta: 5), y del toque al chat dibujado, 48 s (meta: 60; eran 69) | `scripts/ui/opening.mjs`: app, servidor y llave de verdad, en tres condiciones | Un teléfono real, y un presupuesto por página en la CI |
| Bloque A · La comprobación humana saturada | Hecho en navegador, cinco idiomas a 320 px | #858 ya estaba; `test/unit/connect/crowd.dom.test.ts` | Tras publicar, mirar en Railway que tras un `http_status=429` de `/api/g8/humangate/*` llega un 200 |
| Bloque A · Un solo `main` | Hecho, pendiente de fusionar | `scripts/ui/landmarks.mjs`: 22 páginas en dos tamaños, 44 de 44, con axe (WCAG 2.2 AA) | Repetirlo con la sesión abierta: comunidades, soporte y cartera |
| Bloque A · La lista en gris al volver | Hecho, pendiente de fusionar. Antes, página en blanco y luego el logotipo; ahora el servidor manda la lista en bloques quietos, sin nada de la persona | `scripts/ui/opening.mjs`, lo primero que se ve al volver: de 3,6 a 0,8 s con el procesador seis veces más lento, de 1,3 a 0,6 s con 300 kbps | Lo de dentro del chat, con la cuenta 1 |
| A1 · Seguridad de los datos | Tabla hecha. Cinco filas no coinciden | `docs/play/SEGURIDAD_DE_LOS_DATOS.md` | Cambiar las filas en la consola (el operador) y quitar la IP (cuenta 2) |
| A1 · Enlaces de Google | 5 abiertos hoy, 3 vistos en el buscador, 2 sin abrir | `docs/play/README.md` §9 | Los dos que faltan |
| A1 · Palabras de dinero en la app | 91 pantallas en cinco idiomas: solo en Términos y Privacidad, en dos avisos contra fraudes y en el nombre de un emoji | Guion en el laboratorio | Repetir tras cada cambio de texto; faltan avisos y vistas previas de enlaces |
| A1 · Servidores a los que habla | Medido al abrir nueve pantallas | `docs/play/SEGURIDAD_DE_LOS_DATOS.md` | Medir también al llamar, buscar un GIF y ver un mapa |
| A1 · Borrar la cuenta | Hecho con una cuenta sencilla | Ídem | Una verificada y una dueña de comunidad |
| A1 · Pasos de la ficha, como quien revisa | Hechos al pie de la letra en inglés con un código de prueba: entrar, borrar la cuenta y encontrar bloquear, verificarse y eliminar. Uno mandaba a una pestaña que no existe | `scripts/ui/reviewer-steps.mjs`, `test/unit/edition/store-listing.test.ts` | Escribir y llamar a la cuenta de prueba: falta la red de mensajes |
| A2 · Los primeros cinco minutos | 8 de 14 situaciones | Abajo | Situaciones 11 y 12 en el laboratorio |
| A3 · Pantallas | Anchos 320 y 360 en la app, 360 en la web, ocho anchos en las páginas públicas. Letra al 130, 150 y 200 % y teléfono girado: 21 pantallas, 50 fallos antes, 0 ahora | `scripts/ui/text-fits.mjs`, #837; `scripts/ui/large-text.mjs`, #851 | Teclado abierto, y la letra grande en un teléfono real |
| A4 · Accesibilidad | 14 pantallas con axe (WCAG 2.2 AA): cuatro fallos antes de #851, ninguno después | Abajo, C3-014 | Teclado solo y lector de pantalla |
| A5, A6, A9 | Sin empezar | | |
| A7 · Peso y velocidad | Entrada medida | C3-012 | Memoria y chat largo |
| A8 · Idiomas | Lista, avisos y ayuda corregidos. Emojis y errores del servidor corregidos | #838, #841, #851, #852 | Que las lea una persona nativa |
| K1 · Los mismos números en todas partes | Hecho | `test/vectors/commitments.json`: el circuito, el contrato, el servidor y el navegador dan lo mismo; `scripts/security/commitment-vectors.ts --check` falla si uno cambia | |
| K2 · Cada compromiso, para un solo uso | Hecho. Dos contratos compartían un separador (C3-034) | `test/unit/security/domain-separation.test.ts`, `docs/security/DOMAINS.md` | |
| K4 · Lo que queda al cerrar sesión | Hecho en Chrome con una cuenta de verdad: de lo que nombra la cuenta no queda nada, salvo lo que se guarda a propósito | `scripts/ui/after-sign-out.mjs` | Repetirlo con la red de mensajes delante |
| K5 · Lo que se promete | Dos frases corregidas en cinco idiomas | `test/unit/security/claims-in-every-language.test.ts` | |
| Bloque G · Propiedades y mutantes | Regalos: 5 propiedades, 1.000.000 de llamadas, 16 de 16 mutantes. Circuito: 71 comprobaciones, cada una con su prueba negativa, 25 de 25 mutantes | `test/foundry/GiftsInvariants.t.sol`, `circuits/g8_admission/src/test.nr` | Los contratos de Aztec: el depósito en garantía y los pagos por tiempo |
| Bloque G · El portal | Cuatro propiedades, ahora sí las cuatro: la de «una pausa no atrapa dinero» no la miraba nadie en la prueba larga, que daba por buena una retirada negada. 1.000.000 de llamadas por propiedad, sin fallos; 8 de 8 mutantes (antes, 0 de 8 en esa prueba). Para cualquier estado del portal, demostrado con Halmos en local y por sorteo en la CI | `test/foundry/PortalInvariants.t.sol`, `test/foundry/halmos/PortalHalmos.t.sol` | |
| Bloque G · Importes (§8.3) | Los siete casos, uno a uno, en una sola lectura para los cuatro formularios que firman con una wallet de Ethereum; la billetera privada ya la tenía | `test/unit/payments/typed-amount.test.ts` | Destinatario, recepción y pendientes, uno a uno |
| Bloque G · BN254 | Escrito, por flujo y con fuentes hasta el 22-12-2026 | `docs/security/BN254_POR_FLUJO.md` | Las decisiones del operador, abajo |
| A12 · Hoja del operador | Diez minutos y doce pasos; el resto, para otro día | `docs/play/HOJA_PARA_EL_TELEFONO.md` | Que la pase el operador |
| A13 · Puertas | Primera versión | `PUERTAS.md` | Al día con los tres cuadernos |

## Hallazgos

| Id | Gravedad | Qué ve la persona | Estado | Propuesta | Test |
|---|---|---|---|---|---|
| C3-001 | Alto | Desde el 1 de enero, a quien chatea sin documento se le tapa el chat con un aviso que no se puede cerrar al abrir la private wallet o elegir cUSDC | Arreglado, en `main` | #834 | `test/unit/access/after-the-date-chat-open.dom.test.ts` |
| C3-002 | Alto | A quien entra con wallet de Ethereum se le dice que ha perdido el chat | Arreglado, en `main` | #834 | El mismo |
| C3-003 | Alto | La hoja del 1 de enero daba respuestas falsas para copiar. La primera corrección (#834) traía tres consejos malos; los encontró la revisión aparte | Arreglado, en `main` | #843 | `test/unit/ops/manuals-are-true.test.ts` mira enlaces y nombres, no lo que dice |
| C3-004 | Medio | Un guion de mantenimiento quitaba el nombre a todas las cuentas sin documento | Arreglado, en `main` | #834 | El mismo de C3-001 |
| C3-005 | Alto | La ayuda pide la app ZKPassport y un pasaporte para crear la cuenta. No hace falta desde el 18-12 | Arreglado, en `main` | #841 | `test/unit/i18n/docs-chat-first.test.ts` |
| C3-006 | Alto | Se guardaba la IP con la cuenta en cada cambio de ajustes, sin fecha de borrado, y la política no lo dice | Arreglado por la cuenta 2, en `main` | `eb34e541` | |
| C3-040 | Medio | En privado | Abierto, zona ajena | Cuentas 1 y 2 | |
| C3-041 | Bajo | En la app de Android, la pantalla que abre el chat pide mirar la barra de direcciones, y ahí no hay | Abierto, zona ajena | Cuenta 1 | |
| C3-007 | Alto | Al abrir el chat, el teléfono habla con un servicio público ajeno si no está puesto el nuestro | Abierto. Falta saber qué hay en Railway | Operador y cuenta 2 | |
| C3-008 | Alto | El formulario dice que no se usa la ubicación; el país sale de la IP | Abierto: es una fila del formulario | Operador | |
| C3-036 | Alto | La documentación decía en cinco idiomas que la copia de los mensajes en el navegador iba cifrada con una clave propia. No va cifrada | Corregido y fusionado | #883 | `test/unit/security/local-copy-claims.test.ts` |
| C3-009 | Medio | El formulario dice efímero de algo que se conserva (las huellas) | Abierto: es una fila del formulario | Operador | |
| C3-037 | Medio | Al cerrar sesión, otra pestaña seguía con los chats y la billetera abiertos. En Firefox anterior al 126 quedaban seis almacenes, entre ellos la tarjeta de identidad y las notas | Arreglado y fusionado | #891 | `test/unit/connect/device-databases.dom.test.ts`, `signed-out-elsewhere.dom.test.ts` |
| C3-010 | Medio | El contador de visitas por zona horaria no está en la política ni en el inventario | Abierto | Abogado | |
| C3-011 | Alto | Con 300 kbps, 55 segundos mirando un círculo sin una palabra | Arreglado, en `main`: 4,4 s | #840 | `test/unit/connect/first-minutes.dom.test.ts` |
| C3-012 | Medio | Entrar descarga más de lo que hace falta. La pieza mayor era la ventana de las wallets (393 KB), y la segunda, `ethers` (209 KB), que solo usa quien guarda aquí una clave antigua. Las bajaba todo el mundo, también quien entra con llave | Las dos, solo para quien las pide: en `main` (#884). La entrada baja de 1,94 a 1,13 MB, y con 300 kbps del toque al chat dibujado pasan 48 s, y no 69. Y abrir la entrada ya no avisa a Reown | #884 | `test/unit/privacy/chat-outside-servers.dom.test.ts` |

| C3-035 | Alto | Con 300 kbps, los botones de entrar se veían a los 3,6 s y no respondían hasta pasados otros 32: veinte toques seguidos sin ninguna señal. A quien ya tenía cuenta se le ofrecía primero crear otra | Arreglado y fusionado | #882 | `test/unit/connect/first-press.dom.test.ts` |
| C3-044 | Medio | Nada: es de las pruebas. Halmos preguntaba a yices, que contesta «imposible» a preguntas que tienen respuesta, y una propiedad falsa del portal salía por buena | Arreglado, pendiente de fusionar: pregunta a z3. Las siete pruebas que había, repetidas, se cumplen | Rama `claude/c3-la-pausa-no-atrapa` | `test/unit/security/solver.test.ts`, `halmos.toml` |
| C3-042 | Medio | En tres formularios de Ethereum (enviar, propina y añadir AZTEC), «1.000» o «1,000» se leía como uno: quien quería mandar mil mandaba uno. Y con más decimales de los del token se firmaba un número redondeado, distinto del de la pantalla | Arreglado, pendiente de fusionar. Ahora no se adivina: se dice cómo escribirlo | Rama `claude/c3-importes` | `test/unit/payments/typed-amount.test.ts` |
| C3-043 | Bajo | En la billetera privada, por qué no vale un importe o una dirección sale en inglés en los cinco idiomas | Abierto: es una superficie protegida (`components/zk/wallet/WalletUI.tsx:657`) | Operador: si dice que sí, son dos líneas | |
| C3-046 | **Bloqueante** | Con un corte de red de dos segundos, en cualquier pantalla y también en el chat, la app desconectaba la wallet y mandaba a la portada, que sin red no carga: la persona acababa en la página de error del navegador y, al volver la red, no regresaba. Desde junio | Arreglado, pendiente de fusionar: nadie sale de donde está, y una línea lo dice | Rama `claude/c3-sin-red` | `test/unit/system/offline.dom.test.ts` |
| C3-013 | Medio | Si no se crea la llave, un mensaje que desaparece y nada sobre qué falta | Arreglado, en `main` | #840 | El mismo de C3-011 |
| C3-031 | Alto | Con mucha gente entrando a la vez, la comprobación decía «revisa tu conexión» y se paraba. A quien revisa para Google le decía que su código no valía | Arreglado, en `main` | #867 | `test/unit/connect/crowd.dom.test.ts` |
| C3-032 | Medio | «Saltar al contenido principal» no llevaba a ningún sitio en todas las páginas menos dos, y 25 páginas tenían una región principal dentro de otra | Arreglado y fusionado | Rama `claude/c3-un-solo-principal` | `test/unit/ui/one-main.dom.test.ts` |
| C3-014 | Bajo | En cuatro cabeceras, lo que se ve y lo que oye un lector de pantalla no coinciden: quien usa la voz no puede pulsar por el nombre que lee | Arreglado, en `main` | #851 | `test/unit/chat/names-heard.test.ts` |
| C3-015 | Alto | La portada en ruso sale cortada en un móvil de 360 px, y el título de la política de privacidad en ruso y alemán | Arreglado, en `main` | #837 | `scripts/ui/text-fits.mjs`, `test/unit/design/long-words.test.ts` |
| C3-016 | Medio | «Voice message» y «Photo» en inglés en la lista de chats, los avisos y las respuestas; el estado del mensaje, en inglés para un lector de pantalla | Arreglado, en `main` | #838 | `test/unit/i18n/preview-words.dom.test.ts` |
| C3-017 | Medio | Si la red de mensajes no contesta, la pantalla enseña un código interno (`/xmtp.identity.api.v1…`) | Abierto | Cuenta 1 | |
| C3-018 | Bajo | `/play` está solo en inglés | Abierto | | |
| C3-019 | Bajo | Al terminar de borrar la cuenta, la página no lleva a ningún sitio | Arreglado, en `main` | #852 | `test/unit/i18n/server-words.dom.test.ts` |
| C3-020 | Alto | Quien abre `/wallet` sin sesión y entra con llave de acceso solo ve wallets de Ethereum. Con otra wallet abre otra cuenta, vacía | Arreglado, en `main` | #843 | `test/unit/access/after-the-date-chat-open.dom.test.ts` |
| C3-033 | Alto | En privado | Arreglado y fusionado | #875 | `test/unit/connect/wallet-cookie.test.ts` |
| C3-021 | Medio | Ajustes, invitaciones y seis textos de `/docs` dicen que todas las cuentas están verificadas | Arreglado, en `main` | #843 | `test/unit/i18n/docs-chat-first.test.ts` |
| C3-022 | Medio | La pantalla que abre el chat dice «Verified with ZKPassport» a cualquier cuenta con llave, y cuatro pantallas de vincular aparatos también | Abierto, zona ajena | Cuenta 1 | |
| C3-034 | Bajo | Nada: dos contratos sin publicar usaban el mismo número para separar dos compromisos distintos | Arreglado y fusionado. No hay nada desplegado que cambie | #878 | `test/unit/security/domain-separation.test.ts` |
| C3-023 | Medio | Los emojis solo se encuentran en inglés: «corazón» da cero. Su nombre, para un lector de pantalla, también | Arreglado, en `main` | #851 | `test/unit/chat/names-heard.test.ts` |
| C3-024 | Alto | Con la letra del sistema al 130 %, no se lee con quién hablas: la cabecera del chat pone «A…» | Arreglado, en `main` | #851 | `scripts/ui/large-text.mjs` |
| C3-025 | Medio | Con la letra grande, un mensaje con una cita se sale de la pantalla; al 200 %, medio «Rechazar» y medio «Responder» quedan fuera | Arreglado, en `main` | #851 | El mismo |
| C3-026 | Medio | Con el teléfono girado, el teclado del PIN no tiene 7, 8, 9 ni 0, y la foto de quien llama cuelga fuera de su marco | Arreglado, en `main` | #851 | El mismo |
| C3-027 | Medio | Al entrar, al unirse a una comunidad y al responder a una solicitud se lee la frase inglesa del servidor («Internal server error») | Arreglado, en `main`, menos tres sitios de la cuenta 1 | #852 | `test/unit/i18n/server-words.dom.test.ts` |
| C3-028 | Bajo | Al 200 %, la tarjeta de identidad verificada pone el nombre a una letra por línea | Abierto: es una superficie protegida, lo decide el operador | | |
| C3-029 | Bajo | Cinco nombres del panel de emojis («Skin tone», «Category navigation»…) en inglés, solo para un lector de pantalla | Abierto: la biblioteca no deja cambiarlos | | |
| C3-030 | Bloqueante | En privado | Arreglado, en `main`. Zona de las cuentas 1 y 2: entró por la excepción de lo bloqueante | #866 | `test/unit/link/known-asks.test.ts`, `test/unit/link/approver-asks.dom.test.ts` |

## Matrices

### Los primeros cinco minutos (A2)

| # | Situación | Estado |
|---|---|---|
| 1 | Android reciente, todo en orden | Laboratorio: 6,3 s de abrir a estar en el chat, con 2 pulsaciones. Teléfono real: sin verificar |
| 2 | Sin bloqueo de pantalla | Se explica al fallar (#840). Antes de fallar, no: el navegador no siempre lo dice |
| 3 | Sin cuenta de Google o gestor de contraseñas | La misma explicación. Sin verificar en un teléfono |
| 4 | Chrome viejo u otro navegador | Sin verificar |
| 5 | Chrome desactivado, o Huawei sin Google | Sin verificar |
| 6 | Hora del teléfono mal | Ok con llave de acceso: 3 minutos, 2 horas, 1 día y 3 años de error, y se entra (#821). Enviar mensajes así: sin verificar |
| 7 | 300 kbps con 800 ms | Primeras palabras a los 4,4 s (#840). Hasta el chat, 130 s: falla la meta (C3-012) |
| 8 | Sin red al abrir, primera y segunda vez | Primera: la pantalla del navegador, no hay otra. Segunda: abría y a los tres segundos salía a esa misma pantalla (C3-046). Con el arreglo se queda en la página guardada y lo dice. Leer los chats guardados sin red: sin verificar aquí, falta la red de mensajes |
| 9 | Cancela la huella y la vuelve a pedir | Ok: entra, con una sola llave |
| 10 | No sigue la luz | La otra forma está debajo del tablero. Sin probar con personas |
| 11 | Ya tenía cuenta en la web | Sin verificar |
| 12 | Cambia de teléfono | Con el viejo: 25 de 25 (`device-keys.mjs`). Sin él: no hay recuperación, y la ayuda lo dice |
| 13 | Tarda 20 minutos y vuelve | Ok: al pulsar pide otra vez la luz, lo dice (en su idioma con #852), y con un toque entra. Una sola llave. Probado con 3 horas |
| 14 | 4 GB y procesador lento | Procesador ×6 y 1,6 Mbps: 31 s hasta el chat. Memoria: sin verificar |

### Accesibilidad (A4), con axe, en español, a 390 px

Antes de #851. Sin fallos: entrar, la luz, llamada entrante, llamando, en llamada, soporte, borrar cuenta, comunidad, seguridad infantil, aparatos. Con uno cada una (C3-014): lista de chats, conversación, ajustes, grupo. Con #851, ninguna. Axe no encuentra todo: teclado y lector de pantalla, sin verificar.

## Puertas mías

| Puerta | Estado | Prueba |
|---|---|---|
| P9 ● Recorrido en Android real | Sin verificar | `docs/play/HOJA_PARA_EL_TELEFONO.md` |
| P10 ● Los formularios dicen lo mismo que el código | **Rojo**: cinco filas | `docs/play/SEGURIDAD_DE_LOS_DATOS.md` |
| P11 Cinco idiomas | Amarillo: 0 textos fuera de la pantalla en las páginas públicas; los errores del servidor corregidos, menos tres sitios; sin leer por personas nativas | #837, #838, #841, #852 |
| P12 Accesibilidad | Amarillo: axe pasa en las 14 pantallas (#851). Teclado y lector de pantalla, sin verificar | Arriba |
| P13 ● El 1 de enero ha pasado y siguen dentro | Ensayado; falta que pase | `docs/audit/VERIFICATION_2026-12-25_UNO_DE_ENERO.md` |

## Pido a la cuenta 1

- C3-022, cinco textos que son falsos para quien no se ha verificado: `components/terminal/PadlockLoader.tsx:282` («Verified with ZKPassport»; propongo «Opens with your passkey»), `components/link/LinkedDevicesPanel.tsx:148`, `LinkComputerScanner.tsx:251`, `PhoneLinkQr.tsx:124` y `PhoneLinkScreen.tsx:34` (basta quitar «verified with ZKPassport»).
- C3-017: que la pantalla «We could not open your channel» no enseñe el error interno. Está en `components/terminal/`.
- C3-041: `components/terminal/PadlockLoader.tsx:361`, «Check that the address bar reads ledgerchat.org». En la app de Android no hay barra: que no salga cuando `openedByApp`.
- C3-040, en privado: el detalle lo da el operador.
- C3-027, tres sitios que enseñan la frase del servidor tal cual: `LedgerChatV2.tsx:781` y `:2698`, y `components/communities/MemberSheet.tsx:92`. Con #852, basta `serverWords(d?.error, t('…'), t)`.
- C3-030 toca `components/link/LinkedDeviceApprover.tsx` y añade `lib/link/known-asks.ts`. El teléfono contesta solo a las tres peticiones que conoce, palabra por palabra. **Antes de pasar a SDK 8**, si cambia el texto que se firma, ese archivo tiene que aprender el nuevo; si no, no se podrá vincular ningún ordenador.
- La pantalla del cambio de red que me pedís: la hago en cuanto estén el texto y los datos de M7.
- C3-036, el aviso de «Sign out?» en `components/chat/LedgerSettingsFull.tsx`: dice «Your chats stay in your encrypted inbox», y en este aparato la copia no va cifrada. Propongo: «Your messages stay in this browser, not encrypted, so that they are here when you come back. On a computer you share, clear this site's data.» Y una propuesta: una casilla «Quitar también mis mensajes de este aparato». Hoy no hay forma de hacerlo desde la app, ni con «Eliminar todos los datos».
- En «We could not open your channel» no se puede cerrar sesión: solo reintentar. Quien está en una red que bloquea XMTP se queda dentro.
- El esqueleto de dentro del chat: `components/layout/ChatOpening.tsx` (`<ChatOpening />`) es la lista en gris que ya manda el servidor. Entre ella y la lista de verdad sale todavía el panel de `PadlockLoader` (`LedgerChatV2.tsx:9917`). A quien ya abrió el chat en este aparato, y mientras no haya que firmar nada, propongo enseñarle `<ChatOpening />` ahí también, y enseguida lo guardado en el teléfono.

## Pido a la cuenta 2

- `lib/security/signInLimit.ts:46`: en `/api/g8/humangate/verify`, si se rechaza por la dirección, la marca de esa comprobación (`c`, una por minuto) ya está puesta. Al repetir la misma respuesta pasado el `Retry-After`, choca con su propia marca y espera 60 s más. Que la marca se quite, o no se ponga, cuando el rechazo es por la dirección. Prueba que debe pasar: con la dirección llena, un 429 con `Retry-After: 1`, y la misma respuesta un segundo después de vaciarse contesta 200. Hoy la página lo esquiva pidiendo una comprobación nueva, y la persona tiene que seguir la luz otra vez.
- `middleware.ts:458`: la política de seguridad deja cargar guiones de `https://js.stripe.com`, y ninguna página los usa (Stripe solo está en el servidor). Quitarlo. Prueba que debe pasar: `script-src` no nombra ningún otro servidor.
- `system_handshake` y `wallet-auth` (`app/api/siwe/verify/route.ts:293` y `:294`): quitarlas. Llevan la dirección y las leen los guiones.
- C3-007: nuestro servidor de señal para las llamadas, y `NEXT_PUBLIC_PEERJS_HOST` puesto.
- C3-040, en privado: el detalle lo da el operador.
- Añadir `scripts/ui/text-fits.mjs` y, con #851, `scripts/ui/large-text.mjs` al flujo de capturas.
- `.github/workflows/security-review.yml`, trabajo «halmos»: un paso antes, `test "$(z3 test/foundry/halmos/solver-check.smt2)" = sat`. Si un día se cambia de solucionador, avisa.
- `lib/g8/hash.ts` (la entrada con prueba, apagada): `sanctionRoot` deja fuera sin decirlo el país número 17, `merkleRoot` toma el puesto 2^32 por el 0, y `leafHash` acepta números que el circuito rechaza. Que falle con un error. `lib/aztec/credential-tree.ts` ya lo hace, y los límites están en `test/unit/security/commitment-vectors.test.ts`.

## Pido al operador

- `NEXT_PUBLIC_PEERJS_HOST` no está puesta en Railway (lo vio la cuenta 2). Mientras siga así, el formulario de Google tiene que decir que se comparte un identificador.
- Los modelos y versiones de los aparatos con los que ya ha probado, y desde qué día están apuntadas las 12 personas.
- Cambiar en la consola cuatro filas de «Seguridad de los datos» y el texto para quien revisa. Qué se marca en cada una: `docs/play/SEGURIDAD_DE_LOS_DATOS.md`; el texto, en `docs/play/README.md` §4.
- La cuenta de demostración: `docs/design/CUENTA_DE_DEMOSTRACION.md`, tres preguntas al final.
- Desde abril de 2027 Google pide que la sesión vuelva sola al cambiar de teléfono, y nuestra llave no lo cumple. Preguntar a Google si toca a una app como la nuestra.
- Si su segunda cuenta del piloto de Oxide no está verificada, desde el 1 de enero deja de ver ese dinero (0,2 DAI) hasta que se verifique: la ruta que lo decide pide el documento.
- Pasar la hoja del teléfono.
- C3-028: decidir si la tarjeta de identidad se adapta a la letra al 200 %. Es una superficie protegida y no la he tocado.
- C3-043: permiso para que la billetera privada diga en el idioma de la persona por qué no vale un importe. El dibujo no cambia.
- BN254 (`docs/security/BN254_POR_FLUJO.md`), tres decisiones: que la beta no se alargue solo con BN254; preguntar a human.tech qué curva usan sus firmas y cuándo cambia; y ensayar `AZTEC_VALUE_MODE=exits-only` antes de necesitarlo.
- C3-037, lo que falta: hay otras maneras de acabar la sesión además del botón. Cuáles y qué les falta, en privado. Los arreglos de mi zona van en otro PR.

## Revisión aparte de lo mío

El 25-12-2026, sobre #834, #838 y #841, con el encargo de refutar. Cayeron la hoja del 1 de enero (cuatro puntos), el camino a `/wallet` con llave y nueve textos: #843. No cayeron: que el chat, los ajustes y `/wallet` siguen abiertos, que ninguna regla del servidor se relajó, y que las traducciones no cambian lo que se guarda, se envía o se copia.

## La mezcla del 25 de diciembre

Entre las 18:20 y las 18:30 UTC entraron once propuestas de las tres cuentas. `d29c542`, compilado y abierto en el laboratorio con el reloj en el 1 de enero: 7.457 pruebas pasan (no cargan los 6 archivos que aquí nunca cargan), se entra con llave, con wallet y desde la edición de Android, volver tarde pide otra vez la luz y deja una sola llave, 168 pantallas con letra grande sin nada fuera de alcance, y `/wallet` se abre con llave en la misma cuenta. La versión publicada no la he abierto.

Lección apuntada: no encadenar propuestas. #836 iba encima de #834 y se fusionó en su rama, no en `main`; hubo que repetirla en #841.

## El laboratorio entero, en la máquina de la sesión

Desde el 26-12 cabe. Lo que faltaba era el motor de Prisma, que no se puede descargar aquí:

- **Pruebas:** `touch /tmp/engine.so.node && PRISMA_QUERY_ENGINE_LIBRARY=/tmp/engine.so.node PRISMA_SCHEMA_ENGINE_BINARY=/tmp/engine.so.node npx prisma generate`. Con eso cargan los archivos que nunca cargaban, y pasan.
- **La app con base de datos:** en una copia aparte, `engineType = "client"` en `prisma/schema.prisma` y `adapter: new PrismaPg(…)` en `lib/prisma.ts`. Nunca se sube. Las tablas salen de aplicar cada `migration.sql` con `psql`, dos veces las que fallan.
- **Compilar:** hacen falta 12 GB de intercambio (`fallocate`, `mkswap`, `swapon`). Tarda unos cinco minutos.

## Intentado y no cae

- Que abrir una página avise a Coinbase o a WalletConnect: sus bibliotecas lo intentan, y nuestra política de seguridad lo corta. Con ella apagada, salen (26-12).
- Vincular tres ordenadores y un teléfono con el arreglo C3-030 puesto: 25 de 25, con la app, el servidor y las llaves de verdad (26-12).
- Vincular teléfonos y ordenadores cruzando la medianoche del 31 de diciembre: 25 de 25.
- Salir y volver a entrar el 1 de enero con llave y con wallet: la misma cuenta.
- Borrar una cuenta y buscar su dirección en todas las tablas: no queda.
- Cancelar la llave, repetir, y contar llaves: una.
- Buscar palabras de dinero en la edición de Android: ninguna fuera de los textos legales, de dos avisos contra fraudes y del nombre de un emoji.
