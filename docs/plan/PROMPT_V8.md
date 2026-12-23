# Prompt maestro v8: Ledger Chat lista para la App Store, segura y con gente dentro

> **Para:** Claude Code en tu PC, en una copia limpia de `main` (`C:\lc-main`), con el razonamiento más alto disponible.
> **Cómo se usa:** guarda este archivo en `docs/plan/PROMPT_V8.md` y pega solo esta línea: **«Lee docs/plan/PROMPT_V8.md por tramos y ejecuta la FASE A»**. Cambia la letra cada vez. **Una fase por sesión.** No pidas todas a la vez: cada una acaba en una puerta que hay que comprobar.
> **Qué cambia respecto a la v7:** cuatro fases nuevas (S wallet, K comunidades, L vincular tu agente, T los 200 elementos) y un orden nuevo.
> **Continúa, no sustituye:** `docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md` (plan de iPhone, 15-dic) y `docs/audit/IOS/` (estado y decisiones ya tomadas). Donde choquen, manda este en el orden de las fases y aquel en el detalle de iOS.

> **Estado tras el PR del 22-dic-2026** (revalídalo):
> - **A:** cuatro de los cinco tests en rojo, arreglados; `plist` al día. Contraste de la portada, arreglado. Falta `protected-surfaces` (lista por aprobar por el operador) y la velocidad de la portada en móvil.
> - **S:** arreglados S-01, S-03, S-07 y S-08; S-06 en parte. Abiertos S-02, S-04 y S-05. Detalle en `docs/audit/WALLET_2026-12-22.md`.
> - **K:** K1 casi completo. Faltan el aviso a más miembros, medir en móviles y la decisión K2.
> - **L:** construida y probada en local. Falta npm, Windows y las cinco personas.
> - **B, C, D, E, T, F, G, H:** sin empezar.

---

## INICIO

```
FASE: A        ← A, S, K, B, C, L, D, E, T, F, G o H
```

### 0. Quién eres y qué se busca

Eres el ingeniero responsable de llevar Ledger Chat (ledgerchat.org) a la App Store. Auditas, arreglas y dejas prueba. El resultado final es una app que se puede **enviar** a Apple con cada norma respaldada por evidencia. No prometas que Apple la aprobará: eso lo decide Apple.

Terminado significa:
1. `main` en verde, sin bajar límites ni saltarse tests.
2. Una persona nueva pasa de abrir la app a enviar su primer mensaje en menos de 60 segundos, con dos pantallas como máximo antes del chat.
3. Los flujos principales funcionan en dos iPhones reales, con mala red y tras matar la app.
4. Cada norma de Apple de la sección 6 tiene su prueba en `docs/audit/IOS/cumplimiento.md`.
5. La mensajería ya no depende de la red de XMTP Labs.
6. Ningún hallazgo alto de la wallet sigue sin arreglo o sin una decisión escrita del operador (fase S).
7. En una comunidad se entra y se escribe sin esperas ni pantallas bloqueadas (fase K).
8. Cualquiera vincula su agente en menos de un minuto (fase L).

### 1. Punto de partida (22-dic-2026). Revalida cada línea antes de apoyarte en ella

| Hecho | Origen |
|---|---|
| **No existe app nativa.** No hay `ios/` ni `capacitor.config.*`. En `package.json`: `@capacitor/ios` ^7.6.9 con `@capacitor/cli` 8.7.1, versiones que no casan. | repo |
| La cuenta de Apple es **Individual** (decisión T1). | `docs/audit/IOS/DECISIONES.md` |
| Las apps que guardan criptomonedas solo pueden publicarlas desarrolladores inscritos como **organización** (3.1.5(i)). | developer.apple.com/app-store/review/guidelines |
| La red alojada de XMTP **se apaga el 1-feb-2027**. El chat usa hoy esa red (`@xmtp/browser-sdk` 5.2.0). Lo del SDK 8 está en `lib/xmtp/v8/`, sin conectar al chat. Los mensajes no se migran solos: hay una importación única. | blog.xmtp.org/self-hosted-xmtp y repo |
| La entrada con wallet de Ethereum se cierra el **31-12-2026 23:59:59 UTC**. | `lib/access/ethereum-wallet.ts` |
| `main` está en rojo: 5 tests (`call-boards-166-171-177`, `protected-surfaces`, `log-fixes`, `hyperion`, `independence-notice`), auditorías de npm (`plist` < 5.0.1 vía `@capacitor/cli`, entre otras) y Lighthouse (contraste y contenido principal en unos 11 s; el límite es 2 s). | CI del PR #626 |
| `Unit Tests (Vitest)` es obligatorio en las reglas de `main`, pero se fusiona con ese check en rojo. | reglas del repo |
| Tamaño: 487 archivos `route.ts` en `app/api`; `LedgerChatV2.tsx` tiene más de 12.000 líneas; `ConnectPage.tsx`, 1.290. | repo |
| Desde el 28-abr-2026, Apple exige Xcode 26 y el SDK 26 o posteriores. Capacitor 9 pide Xcode 27, iOS 16 y Node 24. | developer.apple.com, capacitorjs.com |

### 2. Reglas

- **`CLAUDE.md` entero.** Localiza antes de leer, lee por tramos, test que falla antes de arreglar, PowerShell para Vitest y Next.
- **No se tocan:** `lib/aztec/wallet/keys.ts`, `passkey.ts`, la derivación de cuentas, `contracts/aztec/**`, `vendor/oxide/**`, `lib/docs/pages/legal.ts`, `lib/constants/legalEntity.ts`, `deployments/aztec-mainnet.json` ni las superficies de `protected-surfaces.json`.
- **No se debilitan:** topes de la beta, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy`, `check:patterns`, límites de Lighthouse.
- **Ninguna transacción con valor**, ningún push a `main`, ningún merge, ninguna publicación ni envío a Apple. Ramas y PR en borrador, uno por asunto.
- **Secretos:** no leas ni imprimas `.env*` (salvo `*.example`), claves ni códigos de invitación.
- **Nada oculto a Apple (2.5.19).** Prohibido apagar la wallet, los agentes o cualquier función con un interruptor durante la revisión y encenderla después.
- **Evidencia o «no verificado».** Vale un comando con su salida, un test, un vídeo del iPhone o un hash. «Parece que funciona» no vale.
- Si una puerta falla, **para**: escribe qué falló y qué hace falta. No pases a la siguiente fase.
- Si una decisión es del operador, déjala escrita con opciones, coste y tu recomendación. Sigue con lo que no dependa de ella.

### 3. Orden de las fases

| Orden | Fase | Qué | Puerta |
|---|---|---|---|
| 1 | **A** | `main` en verde | 0 checks en rojo en un PR limpio |
| 2 | **S** | Wallet privada: arreglar los hallazgos y atacar el resto | Ningún hallazgo alto sin arreglo o sin decisión escrita; informe con pruebas |
| 3 | **K** | Comunidades | Entrar y escribir en menos de 5 s; con nadie conectado, escribir al momento |
| 4 | **B** | XMTP: salir de la red de Labs | Dos personas chatean en staging por la red propia, con el historial importado |
| 5 | **C** | Login | Menos de 60 s hasta el primer mensaje; recuperación probada |
| 6 | **L** | Vincular un agente | Cinco personas sin ayuda, menos de 60 s |
| 7 | **D** | Backend | Inventario de rutas completo y sin huecos de permisos |
| 8 | **E** | Fluidez de la interfaz | Presupuestos de la sección 5 cumplidos |
| 9 | **T** | Los 20 elementos con ⭐ | 4 de 10 grupos siguen activos a la cuarta semana |
| 10 | **F** | App nativa de iPhone | TestFlight interno en el iPhone del operador, misma cuenta que en la web |
| 11 | **G** | Cumplimiento con Apple | Cada fila de la sección 6 con prueba |
| 12 | **H** | Ensayo final | Matriz completa en dos iPhones |

**B tiene fecha:** la red de Labs se apaga el 1 de febrero. Si A, S y K no están cerradas el **7 de enero**, B pasa delante. Las comunidades se prueban otra vez después de B, porque cambia la red de debajo.

#### Fase A. `main` en verde
1. Reproduce los 5 tests que fallan. En cada uno decide si está mal el código o el test, y por qué. Cambiar lo que espera un test solo vale si el comportamiento nuevo es el decidido: cita el commit o la decisión.
2. `protected-surfaces`: si falla por un cambio aprobado (#618), presenta el diff al operador antes de actualizar la lista.
3. Dependencias: `overrides` para `plist` (5.0.1 o posterior) y lo demás que marque `npm audit`. Comprueba que `npx cap --version` y el build siguen funcionando.
4. Lighthouse: contraste primero; después, qué retrasa el contenido principal. **No subas los límites.**
5. Propón al operador quitar el permiso para saltarse los checks obligatorios.

#### Fase S. Auditoría de la wallet privada
Es una auditoría interna. **No sustituye a la externa**: `"audit"` sigue en `null` y ningún texto puede decir lo contrario.

**S1. Empieza por estos hallazgos** (lectura de `e982af3`, 22-dic-2026). Reproduce cada uno con un test antes de arreglarlo.

| Id | Gravedad | Hallazgo | Prueba | Arreglo propuesto |
|---|---|---|---|---|
| **S-01** | Alta | **El tope por pago no se aplica al enviar desde la wallet.** El README promete «never more than 100 cUSDC», pero el tope solo se comprueba al pagar desde un chat (`lib/payments/direct-private.ts:44-46`). `PrivateWallet.send`, `shield` y `unshield` (`lib/aztec/wallet/client.ts:1769-1812`) no lo miran, y `amountProblem` solo compara con el saldo | **Confirmado con un test:** con el tope en 100, una orden de 5.000 cUSDC llega a la fase de prueba en las tres funciones. El test simulaba la configuración, la beta y la red; no se envió nada | Un único control dentro de `PrivateWallet`, el más estricto entre el tope configurado y `ALPHA_MAX_AMOUNT`. Sacar dinero a la propia cuenta nunca se bloquea. El operador decide si `shield` cuenta. Hasta entonces, el README no es cierto |
| **S-02** | Alta, de diseño | **Una firma de Ethereum es la llave completa y permanente.** Quien la consiga puede gastar siempre. El dominio EIP-712 solo lleva nombre y versión (`keys.ts:43-47`), así que otra web puede pedir la misma firma y solo protege el texto de aviso. Cerrar la entrada con wallet el 31-dic no lo arregla | Confirmado leyendo el código | No tocar `keys.ts`. Proponer al operador una migración a cuenta nueva con passkey, con aviso a quien tenga saldo. Relacionado: M-061, M-063, `PROTOCOLO_MAESTRO` §11.1 |
| **S-03** | Media | **Al abrir con wallet de Ethereum no se comprueba quién firmó.** `assertRootOwner` solo se usa con passkey (`client.ts:1536`), no en la entrada normal (`client.ts:480`). Una wallet que firme con otra cuenta abriría una cuenta Aztec distinta y vacía | Confirmado en código; falta reproducirlo con una wallet real | Llamar a `assertRootOwner` también ahí. Probar antes con `v` 0/1 y 27/28 y con cuentas inteligentes, para no dejar a nadie fuera |
| **S-04** | Media | **El historial de pagos se guarda sin cifrar y sobrevive al cierre de sesión.** Importes, destinatarios y hashes quedan en `localStorage` (`lib/aztec/wallet/history.ts:37-58`). Es deliberado, porque los movimientos de cUSDC no se pueden reconstruir, pero en un aparato compartido otra persona los lee | Confirmado en código | Cifrarlo con una clave que solo exista con la wallet abierta, o preguntar al salir: «conservar» o «borrar». Decir la verdad en la página de privacidad |
| **S-05** | Media | **Si alguien colara un script, podría sacar datos a cualquier servidor.** La CSP permite `connect-src https: wss:` e `img-src https:` (`middleware.ts:407`) | Confirmado en código. No he encontrado un XSS | Lista exacta de destinos, primero en modo informe. Hay que resolver el nodo elegido por la persona, que hoy necesita esa apertura |
| **S-06** | Media | **311 de las 487 rutas de la API están retiradas, pero su código sigue ahí.** Las frena solo el middleware. Una de ellas, `app/api/aztec/session/route.ts`, deriva una clave secreta en el servidor | Contado con la propia función del repo. Intenté saltar el bloqueo con diez variantes de URL en una app mínima con el mismo Next: ninguna llegó al código | Borrarlo en PR pequeños, empezando por `aztec/session` y `aztec/restore-session` |
| **S-07** | Baja | **Un enlace `/wallet?payer=0x…` registra un remitente sin preguntar** y se salta el límite de `sender-registration.ts` (`components/zk/ZkWalletPanel.tsx`, efecto «E-401b»). No mueve dinero; muchos enlaces podrían volver más lenta la sincronización | Confirmado en código; el efecto en la velocidad, no medido | Pedir confirmación y usar el mismo límite |
| **S-08** | Baja | **Un secreto se queda en memoria al cerrar la wallet.** `teardown()` no borra `portalMaster` (`client.ts:371-392`); solo lo hace `disconnect()` | Confirmado en código | Borrarlo también en `teardown()` |

**Lo que revisé y está bien planteado** (no lo rehagas; añade el test si falta): registros de passkey cifrados y ligados a cuenta y red; almacén cifrado sin alternativa insegura; relay del nodo con destino fijo, solo métodos públicos y límite de tamaño; comprobación de red y rollup antes de usar claves; dirección del destinatario tomada del contacto verificado (G7) en el pago desde el chat; solicitudes de pago con símbolo y dirección coherentes; un «pagado» que depende de la wallet y no del mensaje; verificación de la atestación de Oxide contra la raíz de AWS fijada.

**No revisado todavía:** contratos (`contracts/aztec/**`), envío y retirada de Oxide de principio a fin, portal L1, la base de datos en producción y las dependencias criptográficas por dentro.

**S2. Ataca cada punto.** Para cada línea: intento, resultado, archivo y test. «No aplica» necesita motivo.

1. **Llave y firma:** web falsa que pide la misma firma; firma de otra cuenta; firma no determinista; `v` 0/1 y `s` alta; firma en logs, errores, analítica, portapapeles o URL; raíz en memoria tras cerrar, tras 10 minutos en segundo plano y tras un error a medias.
2. **Passkeys:** registro cambiado por el servidor; registro de otra cuenta o red; passkey borrada que sigue abriendo; subdominio malicioso; dominio de respaldo; aparato sin PRF; passkey sincronizada en un móvil robado; dos personas en el mismo teléfono.
3. **Dispositivo:** almacén copiado a otro navegador; cierre de sesión con otra pestaña abierta; borrado incompleto; disco lleno; extensión del navegador; aparato compartido; copia de seguridad del iPhone.
4. **Destinatario:** dirección cambiada entre confirmar y enviar; portapapeles alterado; QR con otra red, otro token o parámetros repetidos; @nombre reutilizado; dirección anunciada por un tercero; prueba G7 repetida, de otra red o de otro chat.
5. **Importe:** coma y punto, exponentes, Unicode, ceros, decimales de más, negativos, u128; tope justo, un céntimo por encima y repartido en muchos pagos; cambio de token después de escribir.
6. **Pagar dos veces:** doble toque, recarga a mitad, dos pestañas, dos dispositivos, «no confirmado» seguido de reintento, la misma solicitud dos veces, reorganización de la cadena.
7. **Recibir:** mensaje de pago falso, hash de otra persona, pago menor, otro token, solicitud caducada o a 10 años, cobro que no aparece, remitentes en masa.
8. **Red y nodo:** nodo que miente, que calla, que devuelve otra red o que retrasa; qué ve el nodo (IP y consultas) y qué ve nuestro relay; cambio de rollup con la wallet abierta.
9. **Comisiones:** comisión inflada; depósito de Fee Juice reclamado dos veces; pagador público que revela a la persona sin avisar; saldo justo.
10. **Oxide:** enclave con otro PCR0, atestación caducada o futura, registro L1 manipulado, corte entre depósito y crédito, sal perdida, retirada a dirección equivocada.
11. **Aplicación:** XSS en nombres, biografías, notas de pago, enlaces, SVG, Markdown y tarjetas de agente; CSP; `postMessage` y `BroadcastChannel`; clickjacking; service worker antiguo; dependencia comprometida.
12. **Servidor:** cada ruta de wallet, pagos y beta con otra cuenta, sin sesión, con cabeceras falsas, repetida y en ráfaga; webhooks con firma mala o repetidos; interruptor de emergencia probado de verdad.
13. **Agentes y wallet:** ningún agente puede pagar, firmar, ver saldos ni abrir la wallet, tampoco si se lo piden en un mensaje.
14. **Mentiras de la interfaz:** cada frase de la wallet contra el código: «cifrado», «nadie puede ver», «tope», «confirmado», «sin comisión».

**S3. Cierra así:** informe en `docs/audit/WALLET_<fecha>.md` con gravedad, prueba, arreglo y riesgo que queda. Lo explotable y sin arreglar **se le cuenta al operador en privado**, sin detalles en un PR público. Prepara el paquete para una auditoría externa: es lo único que da una garantía de verdad.

#### Fase K. Comunidades que funcionan
**La causa de «Check encrypted access now» no es solo lentitud.** Con el cifrado de grupo que se usa (MLS), **solo un dispositivo que ya está dentro puede meter a otro**. Si en ese momento no hay nadie conectado, el botón no puede funcionar, tarde lo que tarde. Además, el botón está mal hecho:

- `checkAccess` (`components/communities/CommunityReader.tsx:535-554`) encadena una sincronización completa **sin límite de tiempo**, una búsqueda del grupo de hasta 24 s, un intento de añadir miembros que **no sirve de nada si uno está fuera** y otra carga completa. En total, unos 48 s o más, o bloqueado en «Checking…».
- Al poner `fetchingPosts.current = null` puede haber dos cargas a la vez.
- Los miembros no administradores añaden personas **de una en una** y se consulta el estado de **todos** los miembros en cada pasada (`lib/communities/mls.ts:111-169`). Empeora al crecer.
- La historia anterior también depende de que otro miembro conectado la envíe.

Esto está leído en el código, no medido en móviles. Mídelo primero.

**K1. Arreglo inmediato, sin decisiones:**
1. Una sola sincronización compartida, con un límite total de 8 s y sin pasos inútiles para quien espera. Cargas en fila, nunca solapadas.
2. Fuera el botón como paso obligatorio. La app lo intenta sola y dice la verdad: «Te meteremos en cuanto se conecte alguien del grupo. Puedes escribir ya».
3. **Escribir sin esperar.** Ya existía: el mensaje se veía como pendiente y salía al entrar. Pero se perdía al recargar o cerrar la app. Ahora se guarda cifrado en el dispositivo y no se envía dos veces.
4. Añadir a todas las personas que esperan en una sola operación, guardar los estados ya leídos y que un solo dispositivo haga el trabajo cada vez.
5. Al aprobar o invitar a alguien, añadirlo en ese momento desde el dispositivo de quien aprueba.
6. Aviso de «alguien espera» a más miembros, con un límite para no molestar.

**K2. Decisión del operador: quién abre la puerta cuando no hay nadie.**

| Opción | Efecto | Coste |
|---|---|---|
| **1. Comunidades públicas sin cifrado de grupo** (recomendada) | Entrar, leer lo anterior y escribir al instante, como un canal público | El servidor puede leerlas. Hay que decirlo: «Pública: cualquiera puede leerla, también Ledger Chat». Cambia el principio de `COMMUNITIES_V2.md` y exige moderación |
| **2. Portero de la comunidad** | El dueño deja un `ledgerchat-agent` encendido que mete a la gente en segundos. El servidor sigue sin ver nada | El dueño necesita un equipo siempre encendido, y ese equipo sí lee |
| **3. Portero nuestro** | Funciona para todos sin hacer nada | Nuestro servidor pasa a ser miembro y podría leerlo todo. Solo valdría para públicas y avisando |
| **4. Solo K1** | Mejora mucho si hay gente conectada | Con nadie conectado, se sigue esperando |

Recomendación: **1 para las públicas; 2 más K1 para las privadas.** Las privadas nunca pierden el cifrado y las que ya existen no cambian sin permiso. No implementes ninguna hasta que el operador elija; K1 sí.

**K3. Pruebas:** crear, invitar, pedir entrar, aprobar, leer lo anterior, escribir, responder, reaccionar, adjuntar, fijar, silenciar, expulsar, vetar, salir, volver, cambiar roles, varios canales, borrar. Cada una con **nadie conectado**, un miembro, 50 y 500 miembros; con dos dispositivos, mala red, app cerrada a mitad y persona expulsada que intenta leer lo nuevo.

**Puerta:** con un miembro conectado, de «Unirse» a leer y escribir en menos de 5 s (p95, 50 intentos). Con nadie conectado, se puede escribir al momento y ninguna pantalla espera más de 10 s sin explicar por qué.

#### Fase B. Salir de la red de XMTP Labs
1. Lee `docs/xmtp/SELF_HOSTED_MIGRATION.md` y `docs/xmtp/STAGING_MVP_RUNBOOK.md`. Escribe qué fases M0–M7 están hechas **con prueba**.
2. Comprueba si el SDK 8 ya es estable y si `xmtp.ledgerchat.org` acepta lo que necesita cada cliente. El navegador usa gRPC-Web. Los clientes nativos (Node, iOS) usan gRPC: el 21-dic, `ledgerchat-agent doctor` recibió un HTTP 400 en Railway. Decide el alojamiento con esa prueba repetida.
3. Conecta `lib/xmtp/v8/` al chat detrás de `NEXT_PUBLIC_XMTP_SELF_HOSTED`, solo en staging: mensajes directos, grupos, adjuntos, reacciones, borrar, editar, leídos, bloqueos y solicitudes.
4. Importación del historial según la guía oficial. Ensáyala con una cuenta de prueba y mide qué se pierde.
5. Qué ve quien no se actualice a tiempo, y el aviso previo dentro del chat.
6. Fecha de corte propuesta: **como muy tarde el 18-ene-2027**, con dos semanas de margen y un plan de vuelta atrás escrito.

#### Fase C. El mejor login posible
Hoy `/connect` ofrece a la vez crear cuenta con passkey, passkey de respaldo, ZKPassport, código desde el ordenador, usar el móvil, crear passkey en este dispositivo, wallet de Ethereum y cuenta antigua. Son demasiadas decisiones para alguien que llega por primera vez.

**Diseño objetivo:**
1. **Pantalla 1, dos botones:** «Crear mi cuenta» y «Ya tengo cuenta». Debajo, un enlace: «Otras formas de entrar».
2. **Crear:** Face ID o huella (passkey) → nombre visible → dentro del chat. Sin wallet, sin contraseña, sin pasaporte.
3. **Ya tengo cuenta:** la passkey de este dispositivo se ofrece sola. Si no hay ninguna, código desde otro dispositivo y passkey de respaldo.
4. **Otras formas:** ZKPassport y wallet de Ethereum mientras exista. Después del 31-12, solo «sacar tu dinero», con el texto actual.
5. **ZKPassport nunca bloquea el chat.** Se ofrece cuando la persona quiere pagos privados o el sello.
6. **Recuperación:** tras el primer mensaje, no antes, pide un respaldo (segunda passkey u otro dispositivo) y explica qué se pierde sin él.

**Comprueba, con test:**
- Passkey cancelada, dispositivo sin passkeys, sin PRF, navegador dentro de otra app, modo privado, sin red a mitad, dos pestañas, reloj mal puesto, volver atrás, recargar en cada paso, sesión caducada.
- Cada error dice qué pasó y qué hacer, sin códigos, en los cinco idiomas.
- Crear dos veces no deja a nadie con dos cuentas sin saberlo.
- Reto de firma de un solo uso, con dominio y caducidad comprobados en el servidor; cookie `hl_session` como única sesión; cerrar sesión la invalida en el servidor.
- Rutas viejas de `app/api/auth/**`: las retiradas responden 410. Lista el código muerto que se puede borrar y bórralo en un PR aparte.
- Mide el embudo sin datos personales: cuántos abren, crean cuenta, envían el primer mensaje, y el tiempo entre pasos.

**Riesgo abierto:** la passkey genera la cuenta mediante PRF. Si web y app dan un resultado distinto, la persona ve otra cuenta. Es la puerta P2 del plan de iPhone y no se rodea.

#### Fase L. Vincular un agente en menos de un minuto
Hoy hay que copiar una dirección del ordenador a la app y una clave de la app al ordenador. Son dos copias a mano y es donde la gente se queda.

**Flujo objetivo, tres pasos:**
1. En la app: Ajustes → Agentes de IA → **Vincular**. Muestra un comando: `npx ledgerchat-agent link`.
2. El ordenador enseña un **QR y un código de 8 caracteres**.
3. El móvil lo escanea y pregunta: «¿Vincular *Claude Code* de *PC de casa*? Podrá: chatear contigo. No podrá: pagar ni leer otros chats». **Aprobar con Face ID** y listo. El agente saluda en el chat.

**Reglas de seguridad:**
- El ordenador crea una clave temporal y **firma para demostrar que controla su dirección** (hoy `linkAgent` acepta cualquier dirección sin prueba).
- La clave del agente llega cifrada para ese ordenador. No se enseña, no se copia y no pasa por el chat.
- Código de un solo uso, 10 minutos de vida, pocos intentos y borrado al usarse. Reutiliza el patrón de `lib/auth/deviceKeyRelay.ts`.
- Contra el engaño «escanea este código»: la pantalla de aprobación dice qué equipo pide el acceso y «aprueba solo si acabas de escribir tú el comando». Permisos mínimos por defecto.
- Desvincular corta el acceso al momento y se prueba.
- Antes de vincular, permiso explícito sobre qué se envía y a qué empresa de IA (norma 5.1.2(i) de Apple).

**Otros agentes:** `link --client claude-code | claude-desktop | cursor | otro` deja escrita la configuración MCP de cada uno. Comprueba en su documentación actual cuáles la admiten y anuncia solo los que hayas probado. La vía manual se queda como alternativa.

**Límite que hay que decir:** el agente trabaja en un ordenador encendido. Un servicio nuestro siempre activo sería más cómodo, pero podría leer las conversaciones: no se hace sin decisión del operador.

**Publicación:** `npx` necesita el paquete en npm, y publicarlo lo aprueba el operador. Mientras tanto, prueba la instalación desde un archivo adjunto a una versión de GitHub.

**Puerta:** cinco personas que no conocen el proyecto lo vinculan sin ayuda en menos de 60 s, en Windows y Mac, y diez ataques al código (repetido, caducado, adivinado, de otra cuenta…) fallan con su test.

#### Fase D. Backend
1. Inventario automático de todas las rutas (`npm run check:routes`): método, autenticación, límite de frecuencia, validación, qué lee, qué escribe, quién la llama. Ninguna fila vacía.
2. Prueba de permisos: para cada ruta con datos de una persona, otra cuenta recibe 403 o 404, y sin sesión 401.
3. Rutas que nadie llama: retíralas (410) por lotes pequeños. Menos superficie es la mejora de seguridad más barata.
4. Entradas: límite de tamaño, tipos validados y errores sin trazas ni datos internos.
5. Base de datos: consultas lentas con su plan, índices que faltan, listas sin paginar, migraciones ensayadas sobre una copia, **restauración de la copia de seguridad probada de verdad**.
6. Fallos: qué ve la persona si cae Postgres, Redis, el backend de XMTP, el relay o Aztec. Cada caso con su prueba.
7. Carga: 200 personas conectadas a la vez en staging. Anota p95 y errores.
8. Repasa contra OWASP ASVS 5.0, nivel 2, e indica qué controles no aplican.

#### Fase E. Fluidez
1. Mide antes de tocar, en un iPhone de hace tres años y en un Android medio, con los presupuestos de la sección 5.
2. `LedgerChatV2.tsx`: no lo reescribas. Extrae por partes lo que provoque renders de más, con el perfil antes y después.
3. Listas largas virtualizadas (chats y mensajes), imágenes con tamaño reservado, y las librerías 3D y de Aztec cargadas solo al usarlas.
4. Teclado: el cuadro de texto nunca queda tapado ni salta.
5. Cada pantalla tiene sus estados: cargando, vacío, error con reintento, sin conexión.
6. Accesibilidad: VoiceOver en login, chat, llamada y pago; texto al máximo; contraste; reducir movimiento.
7. Recorre a mano la matriz de `PROTOCOLO_MAESTRO.md` §6. Cada fallo, con test antes del arreglo.

#### Fase T. Los 200 elementos
Están en el anexo. **Nunca los 200 a la vez.** Primero los 20 marcados con ⭐, de cinco en cinco. Un elemento está hecho cuando se ha visto funcionar en un iPhone y un Android, con su test. Si nadie lo usa en 30 días, se quita.

**Puerta de la primera ola:** 10 grupos reales de 5 personas o más; al menos 4 de los 10 siguen escribiendo a la cuarta semana sin que nadie se lo recuerde. Es un objetivo propuesto. Si no se cumple, habla con esas personas antes de construir más.

#### Fase F. App nativa
Sigue F1–F5 y F7 de `PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`, con estos cambios:
- **Versión de Capacitor:** como aún no hay proyecto, empieza en Capacitor 9 **si** el CI tiene Xcode 27 estable y todos los plugins lo soportan. Si no, 8.5 o posterior con Xcode 26. Todos los `@capacitor/*` en la misma versión.
- **Interfaz dentro de la app**, no cargada de una URL remota, salvo que el pico de F1 demuestre que es inviable (4.2 y 2.5.2).
- **XMTP en iPhone:** mide el SDK de navegador en WKWebView con más de 100 MB de base de datos, matando la app a mitad de un envío. Si pierde datos, propón el SDK nativo de iOS con un plugin propio.
- **Necesitas del operador:** Team ID, clave de API de App Store Connect en los secretos de GitHub, un Mac y su iPhone.

#### Fase G. Cumplimiento
Completa `docs/audit/IOS/cumplimiento.md` con la sección 6 y prepara sin enviar nada:
- notas para la revisión;
- cuenta de demostración que **no dependa de una passkey ni de un pasaporte**, y otra para chatear con ella. Si exige una vía de acceso especial, documéntala en las notas y propónsela al operador: no abras un atajo en `PERSONHOOD_REQUIRED`;
- ficha en los cinco idiomas, comprobada frase a frase contra el código;
- inventario de datos, manifiesto de privacidad y etiquetas.

#### Fase H. Ensayo final
La matriz completa en dos iPhones con versiones distintas de iOS, instalando desde TestFlight. Informe en `docs/audit/VERIFICATION_<fecha>.md`: qué pasó, qué falló y qué falta. Termina con una de estas frases: «lista para enviar» o «no enviar todavía, por esto».

### 4. ¿Más repositorios o dependencias?

**No, por norma.** Antes de añadir un paquete, contesta por escrito: qué problema medido resuelve, qué código propio borra, licencia, última versión, mantenedores, scripts de instalación y peso. Si falta una respuesta, no entra.

| Pieza | Decisión |
|---|---|
| SDK 8 de XMTP | **Sí.** Imprescindible antes del 1 de febrero |
| Un plugin de passkeys y uno de Llavero para iOS | **Sí, uno de cada**, tras revisar licencia y código, solo en la fase F |
| CallKit y PushKit | Plugin propio pequeño antes que uno de terceros sin mantenimiento |
| SDK nativo de XMTP para iOS | Solo si la medida de la fase F lo exige |
| Otra librería de interfaz, estado, wallet o analítica | **No.** |

**Mantenimiento:** `npm ci` con lockfile, scripts de instalación solo con lista de permitidos, espera mínima de 7 días antes de adoptar una versión nueva (salvo arreglos de seguridad) y borrar lo que `perf/deps-candidates.json` confirme sin uso.

**Repositorios:** todo sigue en `Ledger-Chat`, incluido `packages/ledgerchat-agent`.

### 5. Presupuestos

| Medida | Límite |
|---|---|
| Contenido principal visible (LCP), móvil | 2,5 s en uso real; el límite del CI se queda en 2 s |
| Respuesta a un toque (INP) | 200 ms |
| Saltos de la página (CLS) | 0,1 |
| Abrir un chat ya cargado | 300 ms |
| Mensaje escrito → visible en pantalla | 100 ms |
| Arranque en frío de la app hasta la lista de chats | 2,5 s |
| Entrar en una comunidad y poder escribir, con un miembro conectado | 5 s (p95) |
| Cualquier espera sin explicación | 10 s como máximo |
| Vincular un agente | 60 s |
| Errores en consola en el recorrido completo | 0 |
| Rutas de lectura, p95 en el servidor | 300 ms |

Los de INP, chat, arranque, comunidades, agente y p95 son objetivos propuestos: mide primero y ajusta con el operador si no son realistas.

### 6. Normas de Apple que deciden

Relee las Guidelines el día que empieces la fase G: cambian. Última revisión consultada: octubre de 2026.

| Norma | Qué pide | Qué hacer |
|---|---|---|
| **3.1.5(i)**, **5.1.1(ix)** | Wallets y sectores regulados: organización, no particular | **Bloquea el envío público** hasta tener entidad legal y cuenta de organización. Mientras tanto, TestFlight interno |
| **3.1.5(iii)** | Exchanges solo con licencia | Abogado: ¿son los pagos en cUSDC transmisión de dinero? Países de lanzamiento |
| **2.5.19**, **2.3.1** | Nada oculto, dormido o sin documentar | Lista cada función e interruptor del binario y ponla en las notas |
| **1.2** | Filtrar, denunciar, bloquear, contacto | Falta la denuncia de cuentas completa y la cola de moderación. Solicitudes de mensaje para desconocidos |
| **4.7** | Podría aplicarse a los agentes de IA | Denunciar y bloquear también a un agente |
| **5.1.1(v)** | Borrar la cuenta desde la app | Existe en la web; probarlo en la app |
| **5.1.2(i)** | Permiso explícito antes de enviar datos a una IA de terceros | Pantalla que diga qué se envía y a quién, antes de vincular un agente |
| **2.1(a)** | Cuenta de demostración y servidor encendido | Fase G |
| **4.2**, **2.5.2** | Más que una web; sin código remoto que cambie funciones | Interfaz dentro de la app, push, llamadas y Face ID nativos |
| **4.8** | Alternativa si hay login social | No aplica: el de Google se retiró. Confírmalo |
| **2.5.4**, **4.5.4** | Segundo plano y push solo para su fin; nada sensible en el push | Sin texto del mensaje en la notificación |
| Llamadas | Todo push VoIP se comunica a CallKit; CallKit no se admite en China | Excluir China o desactivarlo allí (T7) |
| Cifrado | Cuestionario de exportación; declaración aparte en Francia | Especialista (T8) |
| Edad, DSA, privacidad | Cuestionario nuevo, datos de comerciante en la UE, manifiesto | Fase G; DSA con gestor |

### 7. Qué entregas al cerrar cada fase
1. PR en borrador, uno por asunto, con el resultado de los checks.
2. `docs/audit/IOS/ESTADO.md` al día: hecho, prueba, puerta y siguiente paso exacto.
3. Un resumen de 15 líneas como máximo: qué quedó probado, qué no, y qué debe decidir el operador.

### 8. Decisiones que solo puede tomar el operador
1. **Entidad legal y cuenta de organización.** Sin ella no hay lanzamiento público con wallet. ¿Cuándo?
2. ¿Lanzar primero una edición **sin wallet**? Sería otro binario que mantener. El riesgo de la cuenta individual baja, pero no desaparece.
3. Países de lanzamiento, China, Francia y edad mínima.
4. Fecha de corte de XMTP y alojamiento del backend.
5. Quién responde a las denuncias y en qué plazo.
6. **Comunidades públicas (fase K):** opción 1, 2, 3 o 4. Es la que más cambia la experiencia.
7. **Tope por pago (S-01):** ¿se aplica también al pasar dinero propio a privado (`shield`)?
8. **Historial de pagos (S-04):** al cerrar sesión, ¿se conserva cifrado o se pregunta?
9. **Cuentas abiertas con una firma de Ethereum (S-02):** ¿se migran a passkey, y cuándo?
10. Publicar `ledgerchat-agent` en npm.

## ANEXO: 200 elementos para que prefieran abrir Ledger Chat

**Léelo antes que la lista.** La gente abre Telegram o WhatsApp porque **ahí está su gente**, no porque tengan más funciones. Doscientas funciones no cambian eso. Lo cambia que un grupo entero se mude y que allí encuentre algo que en los otros no tiene. Por eso:

- **Se gana por grupos, no por personas.** El objetivo es que un grupo de 5 o más se instale junto.
- **Primero igualar lo básico, después destacar.** Un mensaje que no llega pesa más que cien novedades.
- **Donde Ledger Chat puede ser distinto:** cuenta sin número de teléfono, dinero privado dentro del chat y tu propio agente de IA respondiendo ahí. Todo lo demás es estar a la altura.

**Marcas:** ⭐ primera ola · ✅ hay código, falta probarlo en móviles · 🟡 parcial · ⬜ no lo encontré en el repo · 🔎 no lo he mirado. Salen de buscar en el código, **no de probar la app**: revalídalas.

### 1. Entrar y traer a tu gente (1–20)
1. ⭐🟡 Cuenta con Face ID o huella y un nombre, en menos de 60 s
2. ⭐⬜ «Traer mi grupo»: un enlace que crea el grupo y mete a todos
3. ⭐🟡 Enlace personal con tu nombre que abre el chat contigo
4. ✅ QR personal para añadirse en persona
5. 🔎 Quien abre una invitación ve quién le invita antes de registrarse
6. 🔎 Tras registrarse, aterriza en ese chat, no en una pantalla vacía
7. ✅ Sin número de teléfono
8. ⬜ Buscar contactos sin subir la agenda al servidor
9. ⬜ Importar un chat exportado de WhatsApp, leído solo en el dispositivo
10. ⬜ Importar un chat exportado de Telegram, igual
11. 🔎 Primer chat con contenido útil: guardados y ayuda, sin mensajes falsos
12. ✅ Entrar en otro dispositivo escaneando un QR
13. ⭐🟡 Recuperar la cuenta con un segundo dispositivo, explicado en una frase
14. 🔎 Avisar una vez, tras el primer mensaje, de que falta un respaldo
15. ⬜ Probar el chat como invitado desde un enlace, sin cuenta, por un rato
16. 🔎 Invitación con mensaje propio y vista previa bonita al pegarla en otra app
17. ⬜ Saber quién aceptó tu invitación
18. ✅ Cinco idiomas completos desde la primera pantalla
19. 🔎 Volver tras semanas sin tener que registrarse otra vez
20. ✅ Borrar la cuenta desde ajustes, sin escribir a nadie

### 2. Mensajes que nunca fallan (21–40)
21. ⭐🔎 El mensaje aparece en menos de 100 ms al enviarlo
22. ⭐🟡 Sin red se escribe igual y sale solo al volver
23. ⭐🔎 Ningún mensaje perdido ni duplicado al matar la app a mitad
24. ✅ Estados claros: pendiente, enviado, entregado, leído
25. ✅ Responder citando
26. ✅ Reaccionar con un emoji
27. ✅ Editar un mensaje enviado
28. 🟡 Borrar para todos, diciendo la verdad sobre lo que el otro ya vio
29. ✅ Reenviar a varios chats
30. ✅ Borradores que se conservan
31. ✅ Programar un mensaje
32. ✅ Mensajes temporales por chat
33. ⬜ Foto o vídeo para ver una sola vez
34. 🔎 Negrita, listas y código al escribir
35. 🟡 Vista previa de enlaces, sin filtrar la IP de quien la recibe
36. ✅ «Escribiendo…», que se puede apagar
37. ✅ Guardar mensajes para ti
38. ⬜ Marcar un chat como no leído
39. ⬜ «Recuérdame esto mañana» sobre un mensaje
40. 🔎 Abrir justo por el primer mensaje sin leer

### 3. Encontrar las cosas (41–55)
41. ⭐⬜ Buscar en todos los chats a la vez, solo en el dispositivo
42. ✅ Buscar dentro de un chat
43. 🟡 Filtrar por fotos, enlaces, archivos o notas de voz
44. ⬜ Carpetas de chats
45. ✅ Fijar chats
46. ✅ Fijar mensajes
47. ✅ Archivar deslizando
48. ✅ Silenciar por horas o para siempre
49. ⬜ Saltar a una fecha
50. 🔎 Galería de todo lo compartido con una persona
51. ⬜ Etiquetas de colores
52. ✅ Atajos de teclado en el ordenador
53. ⬜ Bandeja «te toca responder»
54. ⬜ Resumen de lo no leído, hecho por **tu** agente si lo pides
55. 🔎 Lista fluida con 1.000 chats

### 4. Voz, fotos y archivos (56–75)
56. ⭐✅ Nota de voz manteniendo pulsado, con onda y velocidad
57. 🟡 Transcribir la nota en el dispositivo
58. ⬜ Seguir oyendo la nota al salir del chat
59. ⬜ Pausar y continuar una grabación
60. ⬜ Mensaje de vídeo corto y redondo
61. 🔎 Enviar varias fotos juntas como álbum
62. ⬜ Elegir calidad original
63. 🔎 Recortar, dibujar y tapar caras antes de enviar
64. ✅ Archivos grandes cifrados
65. ⬜ Subida que continúa tras un corte
66. ✅ Visor con zoom y deslizar entre fotos
67. ✅ Stickers propios de Ledger Chat
68. ⬜ Crear stickers con tus fotos
69. ✅ Buscador de GIF
70. ✅ Recibir contenido desde el botón Compartir del sistema
71. ⬜ Enviar la tarjeta de un contacto
72. ✅ Ubicación; en directo, con fin visible
73. ⬜ Escanear un documento con la cámara
74. 🔎 Quitar la ubicación oculta de las fotos al enviarlas
75. 🟡 Ver y liberar espacio por chat

### 5. Llamadas (76–90)
76. ⭐✅ Llamada de voz que conecta en menos de 3 s
77. ✅ Videollamada
78. ✅ Compartir pantalla
79. 🟡 Llamada de grupo
80. 🔎 Enlace de llamada para gente sin cuenta
81. ✅ Reducción de ruido
82. 🔎 Pasar de wifi a datos sin cortar
83. ✅ Ventana flotante
84. ⬜ Sonar como llamada normal en el iPhone
85. ✅ Programar una reunión
86. ⬜ Pasar la llamada del móvil al ordenador
87. 🔎 Subtítulos en el dispositivo
88. ✅ Reacciones durante la llamada
89. ⬜ Mensaje de voz si no contestan
90. ⬜ Sala de voz abierta en una comunidad

### 6. Grupos y comunidades (91–115)
91. ⭐🟡 Entrar y escribir en menos de 5 s (fase K)
92. ⭐✅ Escribir aunque el acceso aún se esté preparando (fase K)
93. ⭐🟡 Leer lo anterior al entrar
94. 🔎 Crear una comunidad en tres toques
95. ✅ Canales dentro de una comunidad
96. ✅ Dueño, administradores y miembros
97. ✅ Encuestas
98. 🟡 Menciones que avisan de verdad
99. 🔎 Hilos por mensaje
100. ⬜ Eventos con «voy» y recordatorio
101. ⬜ Lista de tareas compartida del grupo
102. 🟡 Descubrir comunidades públicas, sin rankings inventados
103. 🔎 Enlaces de invitación con caducidad y límite de usos
104. 🔎 Solicitudes para entrar, con aprobación en un toque
105. 🟡 Modo lento y filtro de spam
106. 🔎 Expulsar y vetar, y que no pueda leer lo nuevo
107. 🔎 Registro de moderación visible para los administradores
108. 🔎 Mensaje de bienvenida y normas al entrar
109. 🔎 Canal de solo lectura para anuncios
110. ⬜ Dos o más dueños, para que el grupo no muera con uno
111. 🟡 Página pública compartible, si el dueño lo elige
112. 🟡 Estadísticas sin seguir a las personas
113. 🟡 Avisar al dueño de personas que esperan entrar
114. ⬜ Exportar o mudar la comunidad entera
115. ⬜ Portero propio con `ledgerchat-agent`

### 7. Dinero dentro del chat (116–135)
*Beta cerrada, con topes y sin auditoría externa. Nada de esto se abre a más gente sin cumplir las puertas del proyecto.*

116. ⭐🟡 Pagar a un contacto en tres toques, sin ver direcciones
117. ✅ Pedir dinero con una tarjeta
118. ⬜ Dividir una cuenta entre varios
119. ⬜ Bote del grupo con cuánto falta (exige diseño y revisión legal)
120. 🟡 Saber con certeza si el pago llegó
121. ✅ Aviso antes de pagar dos veces lo mismo
122. ✅ Límite propio y modo «solo recibir»
123. ⭐✅ Tope por pago aplicado en todas las pantallas (S-01)
124. 🔎 Equivalencia en tu moneda, a título informativo
125. 🔎 Coste máximo visible antes de confirmar
126. ✅ Recibo descargable
127. ✅ Exportar pagos a CSV
128. ⬜ Recordatorio amable de una deuda
129. 🟡 Aviso si la dirección del contacto cambió
130. 🟡 Propina a quien crea contenido, dentro de los topes
131. 🟡 Nota privada en cada pago
132. 🟡 Devolver un pago en un toque
133. 🟡 Que la primera persona que cobra entienda qué hacer después
134. ✅ Retirar siempre posible, aunque lo nuevo esté pausado
135. ⬜ Página que explica los riesgos en un minuto

### 8. Tu agente de IA (136–155)
136. ⭐✅ Vincularlo con un QR en menos de 60 s (fase L)
137. ⭐✅ Hablar con Claude Code desde el móvil, con tu propia suscripción
138. ⭐✅ Aprobar o denegar acciones desde el móvil
139. ✅ Parar en seco con `/stop`
140. ✅ Cambiar de proyecto con `/project`
141. ✅ Aviso cuando llegas al límite de uso
142. 🟡 Servir para otros agentes compatibles con MCP, probados uno a uno
143. ⬜ Enviarle una foto o un archivo desde el chat
144. ⬜ Enviarle una nota de voz
145. ⬜ Ver los cambios de código de forma legible en el móvil
146. ⬜ Encargo programado: «cada mañana a las 8»
147. ⬜ Aviso solo cuando termina o necesita algo
148. ⬜ Varios agentes, cada uno con su chat
149. ⬜ Mencionar a tu agente en un grupo, con permiso de todos y etiqueta visible
150. ⬜ Resumir un chat solo si lo pides, viendo antes qué se envía
151. ⬜ Borrador de respuesta que tú envías
152. ✅ Registro de lo que hizo
153. ✅ Sin acceso al dinero, nunca
154. 🟡 Permisos por carpeta con lenguaje normal
155. ✅ Desvincular en un toque

### 9. Privacidad y confianza (156–175)
156. ✅ Cifrado de extremo a extremo por defecto en chats privados
157. 🔎 Notificaciones sin el texto del mensaje, si lo eliges
158. ✅ Solicitudes de mensaje de desconocidos aparte
159. 🟡 Bloquear, y que deje de poder llamarte y escribirte
160. 🟡 Denunciar un mensaje y también una cuenta
161. ✅ Bloqueo de la app con Face ID o PIN
162. ✅ Comprobar la seguridad con un contacto
163. 🟡 Lista de dispositivos y cerrar sesión en uno
164. 🔎 Aviso si entra un dispositivo nuevo
165. ✅ Elegir quién ve tu última conexión y si leíste
166. 🔎 Ocultar un chat concreto
167. ⬜ Tapar la pantalla al cambiar de app
168. 🟡 Esconder tu IP en llamadas con desconocidos
169. ✅ Descargar tus datos
170. 🟡 Copia de seguridad cifrada automática que solo tú abres
171. 🔎 Página «qué sabe Ledger Chat de ti», comprobada con el código
172. ✅ Código abierto a la vista
173. ⬜ Auditoría externa publicada (hoy no existe: no anunciarla)
174. ⬜ Aviso de estafas típicas al primer mensaje de un desconocido
175. 🔎 Ayuda clara si te roban el móvil

### 10. Que dé gusto usarla (176–200)
176. ⭐🔎 Abre en menos de 2,5 s, también con 3 años de móvil
177. ⭐🟡 Notificaciones que llegan siempre, en iPhone y Android
178. 🔎 Responder desde la propia notificación
179. ⬜ Número de no leídos en el icono
180. ⬜ App de iPhone (fase F)
181. ⬜ App de Android
182. ✅ Instalable desde el navegador
183. 🔎 El teclado nunca tapa lo que escribes
184. ✅ Temas y fondos
185. 🟡 Modo oscuro completo y con buen contraste
186. ✅ Vibración suave donde ayuda
187. 🟡 Deslizar para responder y archivar
188. 🔎 Letra grande sin romper pantallas
189. 🟡 Funciona con VoiceOver y TalkBack
190. 🟡 Modo de pocos datos
191. 🔎 No gasta batería en segundo plano
192. ⬜ Widget con tus chats favoritos
193. ✅ Estados o historias, sin algoritmo
194. ⬜ Traducir un mensaje en el dispositivo
195. ✅ Sonidos propios
196. 🔎 Errores que dicen qué hacer, en tu idioma
197. ⬜ Ayuda dentro de la app, con buscador
198. 🟡 Responder a quien reporta un fallo, y contarle cuándo se arregló
199. ✅ Sin anuncios
200. 🟡 «Lo que pedisteis»: novedades reales cada dos semanas

### Los cinco que deciden
Si solo se pudieran hacer cinco: **23** (no perder mensajes), **177** (que avise siempre), **91–92** (comunidades sin espera), **2** (traer un grupo entero) y **136–138** (tu agente en el móvil). Los tres primeros evitan que se vayan. Los dos últimos dan un motivo para venir.

## FIN

---

## Fuentes (consultadas el 22-dic-2026)
- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Requisitos de envío: https://developer.apple.com/news/upcoming-requirements/
- Cierre de la red de XMTP: https://blog.xmtp.org/self-hosted-xmtp/
- Capacitor 9: https://capacitorjs.com/docs/updating/9-0
- Repositorio `humanityledger/Ledger-Chat`, `main` en `e982af3`, 22-dic-2026. Los hallazgos de las fases S, K y L salen de leer ese código; solo S-01 y S-06 llevan además una prueba ejecutada

Esto no es asesoramiento legal. 3.1.5, 5.1.1(ix), cifrado, DSA y los pagos en cUSDC necesitan un profesional.
