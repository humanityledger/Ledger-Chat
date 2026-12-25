# PROMPT — 100 errores de chats duplicados, llamadas y private wallet, y su mejor solución

> Para Claude Code en la raíz del repo `humanityledger/Ledger-Chat`. Complementa `CLAUDE.md` y
> `docs/plan/PROTOCOLO_MAESTRO.md`, cuyas reglas siguen vigentes: evidencia o nada, no debilitar
> controles, no tocar `keys.ts`, `passkey.ts` ni la derivación de cuentas, ninguna transacción con
> valor sin aprobación explícita del operador (cantidad y destino).
>
> Preparado el 18-dic-2026 revisando el código de la rama `claude/dedupe-chat-list` (commit
> `6f0e76a`, sobre `main` en `aff1b2e`). Las líneas citadas son de esa rama: **localiza siempre por
> símbolo con `git grep -n` antes de editar**, porque se mueven.
>
> Origen: captura del 18-dic-2026 en ledgerchat.org (cuenta ALICIA, dispositivo recién
> configurado, «Setting up this device: opening your 18 chats»): «Ana G.» aparece seis veces,
> todas con «Outgoing video call», y varias filas «Ledger User» vacías y sin hora.

---

## 0. Misión

Que la lista de chats muestre **una fila por persona**, siempre, en cualquier dispositivo; que una
llamada **suene, conecte y se registre una sola vez y solo con quien toca**; y que la private
wallet **nunca interprete mal una cantidad, nunca salte un límite y nunca deje un pago en un estado
ambiguo**.

Tu trabajo:

1. Verificar cada uno de los 100 casos de §4 contra el código actual y clasificarlo:
   **confirmado** (test o comando que lo reproduce), **no reproducible** (con la evidencia) o
   **ya corregido** (commit).
2. Implementar las soluciones transversales de §3 primero: arreglan decenas de casos a la vez y
   evitan parches sueltos.
3. Cerrar cada caso con un test que falle antes y pase después, en el orden de §5.
4. Dejar el informe en `docs/audit/VERIFICATION_<fecha>.md` y actualizar `EXECUTION_LEDGER.md`
   una sola vez, antes del commit final.

No basta con esconder el síntoma: el duplicado, la llamada fantasma o el pago ambiguo no debe
poder producirse.

## 1. Reglas de ejecución (obligatorias)

1. **Localiza antes de leer.** `git grep -n` acotado a `-- app lib components hooks`. Nunca leas
   enteros los ficheros grandes (`LedgerChatV2.tsx` tiene ~11.700 líneas): bloques de ≤150 líneas.
2. **Un test por caso**, en `test/unit/...` con Vitest (`--reporter=dot`). Para lógica dentro de
   `LedgerChatV2.tsx`, **extrae primero la lógica a `lib/`** (función pura) y pruébala allí; los
   tests que solo buscan texto en el componente (regex sobre el fuente) se aceptan solo como
   guarda adicional, nunca como única prueba.
3. **Micro-bucle:** durante la edición, solo el spec afectado. `tsc --noEmit`, eslint y
   `next build` una vez al final de cada fase.
4. **Nada de supresiones nuevas** (`@ts-ignore`, `as any` nuevos, `catch {}` mudos en rutas de
   dinero o de llamadas).
5. **No debilites controles:** topes de la beta, `CUSDC_GATES`, exits-only, G7, G8,
   `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy`, `check:patterns`. Varios
   casos de §4 **endurecen** controles: hazlo; ninguno los relaja.
6. **Textos:** todo texto nuevo pasa por `tr()`/`t()` y tiene traducción en los 5 idiomas de
   `lib/i18n/messages/`. Tono serio y claro. Nada de importes ni nombres en notificaciones del
   sistema ni en logs del servidor.
7. **Ramas y commits:** una rama `claude/<tema>` por fase, commits pequeños por grupo de casos
   (cita los IDs: «A04, A05: …»). No hagas push ni abras PR sin que el operador lo pida.
8. **Evidencia o nada.** «Arreglado» = test en verde + hash del commit. Lo que necesite un
   dispositivo real se marca **«pendiente de prueba en dispositivo»** con los pasos exactos
   (dispositivos disponibles: iPhone 16e, Redmi Note 13 Pro 4G, Samsung Galaxy de gama baja,
   dos portátiles ASUS).

## 2. Estado de partida

- Rama local `claude/dedupe-chat-list`, commit `6f0e76a` (sin subir): añade `uniqueChats` en
  `lib/chat/chat-order.ts` y lo aplica en la mezcla de la sincronización, `persistToLocal`,
  `loadConversations` y la lista que se pinta. Cubre A01–A03. Test:
  `test/unit/chat/chat-order.test.ts` (6/6). **No probado en dispositivo.**
- En `test/unit/chat` fallan ya en `main` `peer-profiles.test.ts` (1 caso) y
  `delete-vs-block.test.ts` (no carga): no son de este trabajo, pero anótalos en el informe.
- `tsc` en Linux falla por el cliente de Prisma sin generar; los ficheros tocados no tienen
  errores. Ejecuta `npx prisma generate` antes de la comprobación final.

## 3. Soluciones transversales (hazlas primero)

**S1 — Una sola forma de actualizar la lista de chats.** Crea `lib/chat/chat-list.ts` con:
- `peerKey(x)`: dirección `0x` de 40 hex en minúsculas, o id de grupo normalizado; nada más
  entra en la lista.
- `upsertChat(list, patch, opts)`: pura. Normaliza con `peerKey`, nunca duplica (usa
  `uniqueChats`), mueve la fila **solo hacia delante en el tiempo** (`newerLastAt`), actualiza
  la vista previa solo si el mensaje es más nuevo, suma no leídos de forma **idempotente por id
  de mensaje** (guarda `unreadIds` o el último id contado) y nunca pone `lastAt = ahora` a una
  fila sin mensaje.
- Sustituye los ~20 `setConversations(prev => …)` de `LedgerChatV2.tsx` por
  `setConversations(prev => upsertChat(prev, …))`. **Sin efectos dentro del actualizador**:
  `persistToLocal`, `syncToAddressBook` y banderas como `needsSync` salen del actualizador a un
  `useEffect` sobre `conversations` o se calculan antes con `conversationsRef.current`.
- Añade a `check:patterns` una regla que falle si aparece `setConversations(prev =>` fuera de
  `upsertChat`/`removeChat`.
Cubre: A01–A03, A06, A07, A10, A11, A32, A33, A34, A35, A36.

**S2 — Una persona, una entrada, aunque haya varios DM.** Antes de procesar `dmEntries` en el
sondeo, agrúpalos por persona (`groupDmEntriesByPeer`): mensajes unidos y sin repetir por id,
última actividad = la mayor. Vistas previas, registro de llamadas, no leídos y «revivir» se
calculan sobre el grupo. Cubre A01, A05, A09 y hace fiable B15–B16.

**S3 — Una sola unidad de tiempo.** El campo `sentAtNs` de los mensajes guarda hoy milisegundos
en casi todo el código y nanosegundos en la cola del servidor. Normaliza en la frontera con
`toMs()` y renombra a `sentAtMs` (o documenta que es ms y corrige la cola). Añade un test que
ordene mensajes de XMTP y de la cola juntos. Cubre A12.

**S4 — La cola del servidor, un solo lector.** Un módulo `lib/chat/offline-queue.ts` que: lee,
guarda en IndexedDB, **y solo entonces** confirma (DELETE) los ids guardados; ids estables
(el del servidor; si falta, un hash de remitente+contenido+fecha, nunca `Math.random`). Los dos
lectores actuales de `LedgerChatV2.tsx` pasan a usarlo. Cubre A13–A15.

**S5 — Una sesión de llamada con identidad.** Hoy las señales (`__CALL_OFFER__`, `__CALL_ANSWER__`,
`__CALL_DECLINE__`, `__CALL_HANGUP__`) y las conexiones PeerJS no llevan id de llamada, y el
estado vive en una docena de refs. Crea `lib/calls/session.ts`:
- `CallSession { callId, peer, remotePeerId, direction, kind, machine }`, con `callId` = id del
  mensaje de oferta (o uno aleatorio que viaja en la oferta y en los metadatos de PeerJS).
- Nuevo formato de señales con `callId` al final (`__CALL_HANGUP__:<callId>`), aceptando el
  antiguo durante la transición.
- Toda señal o conexión entrante se compara con la sesión: otro `callId` u otra persona =
  «ocupado» (se registra como llamada perdida y se avisa con `__CALL_BUSY__:<callId>`), nunca
  modifica la sesión.
- Los cambios de estado pasan por `step()` de `lib/calls/machine.ts`; una transición no
  permitida **no se aplica** (hoy solo avisa en desarrollo).
- Después de cada `await` en `startCall`/`answerCall`, comprueba que la sesión sigue siendo la
  misma (`session.callId === myCallId`) y que el estado es el esperado; si no, libera los
  medios y sal.
Cubre: B02–B12, B15–B19, B34, B35.

**S6 — Registro de llamadas por llamada, no por dispositivo.** La clave de un `CallRecord` es el
`callId`. Cada dispositivo escribe su versión; al sincronizar se mezclan por `callId` con un orden
de estados (`answered` > `declined` > `missed`) y la duración mayor. Cubre B09, B13, B14, B27.

**S7 — Un candado para todo lo que mueve valor.** `withValueLock(kind, fn)` en `client.ts`,
usado por `run`, `runPortal`, los acuerdos (`agreementContext`) y Oxide (`exclusive`). Dentro:
entrada de actividad creada al empezar, cerrada siempre (`settled`/`failed`/`pending` con
mensaje) en un `try/finally`, `createdAt` inmutable y `updatedAt` aparte. Cubre C04–C06, C09–C11.

**S8 — Un solo campo de cantidad.** Un sanitizador común (`lib/aztec/wallet/amount-input.ts`)
para todos los formularios (wallet, pagos en chat, solicitudes, acuerdos, Oxide, ajustes de
límites): acepta dígitos y un punto; una coma o un segundo separador se **rechazan con un
mensaje**, nunca se reinterpretan; más decimales de los que tiene el token se rechazan, nunca se
recortan en silencio. Cubre C01, C02, C27.

**S9 — Lecturas de saldo de una en una.** `refresh()` con `singleFlight`, por token tolerante a
fallos (un token que falla se marca «no disponible», los demás se actualizan), y el sondeo de 30 s
solo con la pestaña visible. Cubre C13–C16, C28.

## 4. Catálogo de los 100 errores

Formato: **ID · prioridad · confianza — título**. Prioridad: **P0** (pierde dinero, privacidad o
datos, o rompe llamadas), **P1** (fallo visible frecuente), **P2** (menor o de rendimiento).
Confianza: **Confirmado** (leído en el código) o **Probable** (verificar con un test antes de
tocar).

### A. Lista de chats, duplicados y sincronización (36)

**A01 · P0 · Confirmado (corregido en `6f0e76a`) — Una fila por cada DM duplicado.**
Dónde: `LedgerChatV2.tsx` ~5666-5700 (`toRevive`). El sondeo crea una entrada por grupo DM de XMTP
(`listDms({ includeDuplicateDms: true })`) y la mezcla solo comprobaba la lista previa, no las
entradas añadidas en la misma pasada. Con 6 DM con el operador salían 6 filas. Hecho: `uniqueChats`.
Pendiente: prueba en dispositivo.

**A02 · P1 · Confirmado (corregido) — La lista guardada con duplicados se recargaba tal cual.**
`loadConversations` (~4846). Hecho: `uniqueChats` al leer y al guardar.

**A03 · P1 · Confirmado (corregido) — La lista se pintaba sin deduplicar y con claves React
repetidas** (`key={conv.peerAddress}`, ~9069). Hecho: `uniqueChats(conversations)` al pintar.

**A04 · P0 · Confirmado — CAUSA RAÍZ: cada dispositivo nuevo crea un DM nuevo con cada contacto.**
Dónde: `lib/xmtp/own-installations.ts:214-246` (`bootstrapNewDevice`). Busca el DM con
`getDmByInboxId` **antes** de sincronizar (la base local de una instalación nueva está vacía), no
lo encuentra y llama a `newDm` con cada contacto; el `syncAll` llega después (línea ~241). Cada
dispositivo o navegador nuevo añade un DM duplicado por persona: de ahí los 6 «Ana G.».
Solución: `syncAll([0,1])` (con timeout) antes del bucle; buscar con
`listDms({ includeDuplicateDms: true })` filtrando por `peerInboxId`; crear solo si la
sincronización terminó bien y no hay ninguno; si la sincronización falla, no crear (reintentar en
la siguiente pasada). Test: cliente falso cuya `getDmByInboxId` devuelve null hasta `syncAll`:
`newDm` no debe llamarse.

**A05 · P1 · Probable — El aviso interno de la instalación nueva aparece como chat nuevo en los
otros.** `bootstrapNewDevice` envía `OWN_DEVICE_SIGNAL` a cada DM recién creado; en los
dispositivos del contacto, un DM sin texto entra por la rama «Brand new XMTP DM with no text
messages» (~5613-5622) como fila « New message received». Solución: un DM cuyo único contenido
son señales del sistema no crea fila; con S2 se une al DM existente.

**A06 · P1 · Confirmado — Las filas vacías saltan arriba con la hora de ahora.** ~5616-5621:
`lastMessage: ' New message received'`, `lastAt: new Date()`. Cada sondeo o dispositivo nuevo sube
chats sin mensajes por encima de conversaciones reales. Solución: sin `lastAt` (van al final, como
los contactos del servidor) y sin texto inventado.

**A07 · P2 · Confirmado — Una petición al servidor por cada DM duplicado.** ~5695:
`toRevive.forEach(r => syncToAddressBook(r.peerAddress))` recorre también los duplicados, en cada
sondeo. Solución: `uniqueChats(toRevive)` y solo personas nuevas en la libreta.

**A08 · P1 · Confirmado — `syncToAddressBook` manda cada contacto de chat a la libreta del
servidor con un texto traducido como dato.** ~5257-5270: POST a `/api/wallet/address-book` con
`label: tr("LedgerChat")` y nombre `Chat: 0x12…abcd`. El servidor aprende el grafo de contactos
por una segunda vía y el valor guardado cambia con el idioma. Solución: quitarlo (la lista de
contactos ya va por `/api/chat/contacts`) o, si hace falta, etiqueta fija no traducida y solo con
acción explícita del usuario. Revisa `lib/privacy/server-sees.ts` para que lo declare.

**A09 · P0 · Confirmado — Las señales de una llamada repartidas entre DM duplicados dan un
registro falso.** `latestCall(entry.messages …)` (~5589) se calcula por grupo DM. Si la oferta
quedó en un DM y el `HANGUP` en otro, la llamada sale «sonando» o «perdida» aunque se contestó.
Solución: S2 (agrupar por persona antes de derivar). Test con dos entradas del mismo contacto.

**A10 · P1 · Confirmado — Direcciones sin normalizar entran en la lista.** Inserciones con la
dirección tal cual llega: `peer` de `/api/chat/contacts` (~4885), `peerNowAtStart` (~6149),
`currentActivePeer` (~7118), `activePeer` (~7750), `peer` (~7933), `_peerAddr` (~8206),
`msgConvPeer` (~5348, ~7211). Solución: S1 (`peerKey`).

**A11 · P1 · Confirmado — Un mensaje antiguo que llega tarde baja la fila y cambia la vista
previa.** ~6540, ~7114, ~7202: `lastAt: new Date(sentAtNs)` y `lastMessage` sin comparar con lo
que ya hay (`newerLastAt` existe pero no se usa ahí). Solución: S1.

**A12 · P1 · Confirmado — Mensajes de la cola del servidor con la hora en nanosegundos.**
`loadConversations` guarda `sentAtNs: ts * 1_000_000` (~4926); el resto usa milisegundos (~5577,
~7462). Al ordenar por `a.sentAtNs - b.sentAtNs` esos mensajes quedan siempre al final del hilo.
Solución: S3.

**A13 · P1 · Confirmado — La cola leída en `loadConversations` nunca se confirma.** ~4891-4949: lee
`/api/chat/queue`, guarda y no hace DELETE; la ruta dice que el cliente debe confirmar
(`app/api/chat/queue/route.ts:19`). Cada carga reprocesa los mismos mensajes y puede revivir chats
borrados. Solución: S4.

**A14 · P1 · Confirmado — Ids aleatorios para mensajes de la cola.** ~4922 (`offline-${Date.now()}-${Math.random()}`)
y ~7458 (`queue-…`). Si el servidor no da id, cada lectura guarda una copia nueva: mensajes
repetidos. Solución: S4 (id estable).

**A15 · P1 · Confirmado — La segunda lectura de la cola confirma antes de guardar.** ~7471-7480:
DELETE de los ids antes de que el mensaje esté en IndexedDB. Si la pestaña se cierra entre medias,
el mensaje se pierde. Solución: S4.

**A16 · P1 · Confirmado — Contactos sin mensajes aparecen como chats.** ~4878-4886: cada contacto
del servidor sin conversación local entra como fila con `lastMessage: ''`: son las filas «Ledger
User» vacías al final de la captura. Solución: mostrarlos solo en Contactos/búsqueda, o en la
lista con «Sin mensajes en este dispositivo» y nunca contados como chat.

**A17 · P1 · Confirmado — Abrir un chat sustituye el nombre y la foto que el usuario puso al
contacto.** ~955-975: si no hay nombre de perfil en caché, se descarga el perfil y se llama a
`saveLocalContact` con ese nombre (y `avatar: ''` si no hay); `saveLocalContact`
(`lib/wallet/localAddressBook.ts:28-45`) **sobrescribe** el contacto existente y lo sincroniza a
los demás dispositivos. Pasa en cada dispositivo nuevo. Solución: el perfil solo rellena si el
contacto no existe o no tiene nombre propio; separar `name` (del usuario) de `profileName`.

**A18 · P1 · Confirmado — «Ledger User» se guarda como nombre de contacto.** Mismo sitio (~965):
el nombre por defecto `chatName: 'Ledger User'` se acepta como nombre real. Muchos contactos
quedan con el mismo nombre y no se distinguen. `lib/communities/member-names.ts` ya lo descarta
(`cleanName`). Solución: reutilizar `cleanName` aquí y en `LedgerChatUserSearch.tsx:115,147`; sin
nombre, dirección corta.

**A19 · P1 · Confirmado — Las filas nunca muestran la hora.** ~9134:
`formatRowTime((conv as any).lastMessageTime)`, pero `ConversationMeta` (~221-226) solo tiene
`lastAt`. Se ve en la captura. Solución: `formatRowTime(conv.lastAt)` y quitar el `as any`.

**A20 · P2 · Confirmado — Nombres resueltos leyendo y parseando localStorage por fila y por
render.** ~9062 `resolveContactName` → `getLocalContacts` (`JSON.parse` completo) en cada fila.
Con cientos de chats y renders frecuentes, coste O(filas × contactos). Solución: un `Map` en memoria
que se invalida con el evento `ledger_contacts_updated`.

**A21 · P1 · Confirmado — La notificación del sistema muestra la dirección, no el nombre.** ~7170:
`messageNotification(..., shortAddr(msgConvPeer), ...)`, mientras la isla usa
`resolveContactName`. Solución: mismo resolvedor de nombre (verificado > contacto > dirección
corta), respetando la opción de ocultar contenido.

**A22 · P1 · Confirmado — Notificaciones repetidas con dos pestañas abiertas.** ~7171:
`new Notification(...)` sin `tag` y sin coordinación entre pestañas (el `BroadcastChannel` solo se
usa para llamadas). Cada pestaña avisa del mismo mensaje. Solución: `tag: 'msg:'+peer` y
`renotify: false`; solo la pestaña visible o la elegida por un candado (`navigator.locks`) avisa.

**A23 · P1 · Probable — Los «leído» entre dispositivos usan el reloj de cada aparato.**
`setSynced(… read:${p}: Date.now())` (~2199, ~2724, ~2735) se compara con la hora del mensaje
puesta por el reloj del remitente (~7187). Con relojes desfasados, mensajes quedan no leídos para
siempre o se marcan leídos sin verlos. Solución: guardar como marca de leído el id y la hora del
último mensaje visto, no `Date.now()`.

**A24 · P2 · Probable — Un chat abierto en una pestaña oculta cuenta como leído.** El cálculo de no
leídos solo mira `activePeerRef` (~7187-7189, ~5605), no `document.visibilityState`. Solución:
contar como leído solo con la pestaña visible y el foco en el hilo.

**A25 · P2 · Confirmado — El filtro «Payments» depende solo del último mensaje.** ~9032-9036:
`isPaymentChat` mira `lastMessage`; el chat sale del filtro en cuanto llega un texto. Solución:
marcar el chat como «con pagos» al ver cualquier mensaje de pago (bandera persistida por chat).

**A26 · P2 · Confirmado — Vistas previas cortadas de forma distinta y rompiendo emojis.** 30
caracteres en la cola (~4913) y 80 en el resto; `.slice()` corta pares sustitutos UTF-16 (emoji
partido). Solución: un `previewOf(text)` común con `Intl.Segmenter` o `Array.from`.

**A27 · P2 · Confirmado — `/api/chat/contacts` no quita duplicados.**
`app/api/chat/contacts/route.ts` ~41: pasa a minúsculas pero no deduplica; filas antiguas con otra
capitalización salen dos veces. Solución: `Array.from(new Set(...))`.

**A28 · P2 · Confirmado — El orden de contactos del servidor no se actualiza.** POST con
`createMany({ skipDuplicates: true })` (~91) no toca `updatedAt` de los existentes; el GET ordena
por `updatedAt` y corta en 500: contactos activos antiguos pueden quedar fuera del arranque de un
dispositivo nuevo. Solución: `updatedAt` al ver actividad (upsert en lote) o sin límite para el
arranque.

**A29 · P1 · Confirmado — `loadConversations` usa un `effectiveAddress` viejo.** ~4843-4968:
`useCallback(..., [address])` usa `effectiveAddress` dentro (borrados y vaciados). Si cambia sin
cambiar `address`, se aplica el de antes y vuelven chats borrados. Solución: dependencias completas
o leer de un ref.

**A30 · P2 · Confirmado — `loadConversations` traga cualquier error.** ~4967: `catch (e) {}`. Una
lista vacía por un JSON dañado no deja rastro. Solución: `diag('chat_list_load_failed', …)` y
recuperar desde IndexedDB.

**A31 · P2 · Confirmado — Los ticks de la fila solo salen en chats cargados.** ~9110-9116: se busca
el último mensaje propio en `messages` (solo los hilos cargados). Solución: guardar el estado del
último mensaje propio en la fila al enviarlo.

**A32 · P1 · Confirmado — Efectos dentro de actualizadores de estado.** `persistToLocal(...)` se
llama dentro de `setConversations(prev => …)` (~5692, ~6538, ~7120, ~7940, ~8208 y otros). React
puede ejecutar un actualizador dos veces (StrictMode) o más tarde: escrituras y POST repetidos.
Solución: S1 (persistir en un efecto sobre `conversations`).

**A33 · P1 · Confirmado — Banderas escritas dentro del actualizador y leídas justo después.**
`let needsSync = false; setConversations(prev => { …needsSync = true… }); if (needsSync) …` en
~7185/7218 y ~7935/7944. Con el batching de React 18 el actualizador puede no haberse ejecutado
aún: la sincronización del chat nuevo no se lanza. Solución: decidir con `conversationsRef.current`
antes de actualizar.

**A34 · P2 · Confirmado — Los contadores usan la lista sin deduplicar.** `unreadChats=` (~8950) y
el contador de archivados (~1153) cuentan `conversations` en bruto: con duplicados, «Unread 6» para
una persona. Solución: S1 (el estado ya no tiene duplicados) y contar sobre `uniqueChats`.

**A35 · P1 · Confirmado — Se mutan objetos que ya están en el estado de React.**
`loadConversations` pinta `quick` y después modifica `existing.lastMessage`/`existing.lastAt` en
los mismos objetos (~4915-4917). React puede no volver a pintar y la vista queda incoherente.
Solución: copiar (`{ ...existing, … }`) o usar `upsertChat`.

**A36 · P1 · Confirmado — `persistToLocal` aplica vaciados y borrados solo de `address`.**
~5233: `clearedAtMs(c.peerAddress, [address])`, mientras el resto usa
`[effectiveAddress, address]`. Lo borrado o vaciado con la cuenta efectiva vuelve desde la lista
guardada al recargar. Solución: los mismos propietarios en todas partes (una constante
`chatOwners`).

### B. Llamadas (35)

**B01 · P0 · Confirmado — Se espera a la red antes de pedir micrófono y cámara.** `startCall`
(~3843-3855) hace `await callPreflight(targetPeer)` (hasta 1,5 s, `lib/chat/blockActions.ts:92`)
antes de `getUserMedia`, contra su propio comentario (~3838-3842). En iOS/WebViews la activación
por el gesto puede caducar: `NotAllowedError` y la llamada no sale. Solución: pedir los medios
primero (en el gesto) y comprobar el bloqueo en paralelo; si está bloqueado, liberar las pistas.

**B02 · P1 · Confirmado — Se puede empezar una llamada sin estar libre.** `startCall` no comprueba
`callStateRef.current === 'idle'`: un doble toque lanza dos ofertas y dos `peer.call`; una llamada
entrante que suena durante el `await` queda pisada por `setCallState('calling')`. Solución: S5
(guardar al entrar y otra vez después de cada `await`).

**B03 · P0 · Confirmado — Contestar una llamada que ya terminó.** `answerCall` (~3985-4073):
comprueba `ringing` al entrar, pero tras `await getUserMedia` no vuelve a mirar. Si el que llama
colgó mientras se pedían permisos, se pone en `connecting`, se enciende la cámara y se envía
`__CALL_ANSWER__` a una llamada muerta hasta el temporizador de 30 s. Solución: S5.

**B04 · P0 · Confirmado — Un segundo marcado mientras suena sustituye al primero.** Manejador
PeerJS (~3160-3165): en `ringing`, cualquier conexión entrante se guarda en
`pendingConnectionRef` sin comprobar de quién es. Al contestar se conecta con el segundo, mientras
la pantalla muestra al primero. Solución: en `ringing`, aceptar solo de `fromCalledPeer(...,
remotePeerId de la sesión)`; el resto, cerrar y registrar como perdida.

**B05 · P0 · Confirmado — Una oferta de otra persona redirige la llamada en curso (privacidad).**
`ringForOffer` (~5298-5302) escribe `remotePeerIdRef.current = callerPeerId` **antes** de las
comprobaciones. Si estás llamando a B y C te llama, `remotePeerIdRef` pasa a ser C; cuando llega
el marcado de C, la rama `calling` (~3209-3219) lo acepta como «de la persona a la que llamas» y le
contesta con tu micrófono y cámara. Con la llamada activa, el canal de datos de C puede colgar la
tuya (~3075 usa `remotePeerIdRef`). Solución: no tocar la sesión desde una oferta que no es de la
sesión (S5); test con dos ofertas.

**B06 · P1 · Confirmado — «Activa» antes de que haya ruta de red.** Rama `calling` (~3214-3219):
al contestar el marcado del otro se pone `setCallState('active')` directamente; `goLiveWhenConnected`
sale al ver `active` y el fallo de ICE solo se trata en `connecting`. Resultado: reloj corriendo
sobre silencio y sin aviso si nunca conecta. Solución: pasar por `connecting` y
`goLiveWhenConnectedRef.current(connection)` como en el resto.

**B07 · P1 · Confirmado — Llamada fantasma si se pierde la conexión al empezar.** `startCall`
envía `__CALL_OFFER__` (~3913) y, si `peerInstanceRef` ya no sirve (~3916-3920), termina con
`performEndCall` sin enviar `__CALL_HANGUP__`: al otro le suena hasta 45 s. Solución: enviar
`HANGUP` (con `callId`) en todo final del que llama antes de contestar.

**B08 · P1 · Confirmado — La respuesta anuncia un id PeerJS distinto del registrado.**
`answerCall` envía `__CALL_ANSWER__:${derivePeerId(address)}` (~4072-4073), sin el sufijo `-rN`
que sí usa la oferta (`myPeerIdRef`, ~3911-3913). Tras una reconexión de PeerJS, el marcado de
vuelta va a un id que ya no existe. Solución: `myPeerIdRef.current || derivePeerId(address)`.

**B09 · P1 · Confirmado — Las llamadas que suenan por PeerJS antes que por XMTP no se registran al
perderse.** Temporizador de ~3198-3204: solo `announceMissedCall`; el de la ruta XMTP (~5363-5373)
sí llama a `saveCallRecord`. Solución: un único `onRingTimeout(session)` que registre siempre.

**B10 · P1 · Confirmado — Tiempos de llamada incoherentes.** Timbre por PeerJS 45 s (~3204), timbre
por oferta tardía hasta `RING_MS` 35 s (`lib/calls/pending-offer.ts:25`), espera del que llama 45 s
(~3958), validez de la oferta 45 s (`OFFER_FRESH_MS`), espera tras contestar 30 s (~4089-4094; el
comentario dice 20 s), y un único `callTimeoutRef` compartido que se sobrescribe (~4089) sin
limpiar el anterior. Solución: constantes en `lib/calls/timing.ts` con un temporizador por fase de
la sesión.

**B11 · P1 · Confirmado — La máquina de estados no se aplica.** `setCallState` (~1541-1546)
avisa en desarrollo y aplica igualmente cualquier salto. Una señal tardía puede revivir una llamada
terminada. Solución: S5 (`step()` obligatorio; prohibido `_setCallState` fuera de la sesión).

**B12 · P1 · Confirmado — A la máquina le faltan transiciones reales.**
`lib/calls/machine.ts:58-60`: `calling` no acepta `remote-hangup` ni `missed` (el otro cuelga o
contesta en otro dispositivo antes de responder), `connecting` no acepta `declined`. Hoy se
saltan con avisos; al aplicar B11 se quedarían colgadas. Solución: añadirlas con test.

**B13 · P2 · Confirmado — Sincronizar recorta el historial de llamadas.** Local guarda 1.000
(`lib/wallet/callHistory.ts:55`); la sincronización entre dispositivos escribe 100
(`lib/sync/deviceState.ts:367`). Tras una sincronización se pierden las 900 más antiguas. Solución:
el mismo límite en los dos sitios (constante compartida).

**B14 · P1 · Confirmado — La misma llamada sale varias veces en Llamadas.** Cada dispositivo crea
su registro con un UUID nuevo (`callHistory.ts:47`); la anti-duplicación (5 s, misma dirección y
estado) ignora el tipo y no ve los registros de otros dispositivos. Solución: S6.

**B15 · P2 · Confirmado — Cancelar antes de que contesten se registra como «sin respuesta».**
`lib/chat/callLog.ts:111-118`: `HANGUP` sin respuesta → `missed` («Video call, no answer») aunque
colgaras a los 2 s. Solución: estado `cancelled` cuando el `HANGUP` es del que llama y antes de
`RING_TIMEOUT_MS`, con su texto en `CALL_ENTRY_LABELS` y traducciones.

**B16 · P2 · Probable — Un rechazo desde otro dispositivo gana aunque se contestara en otro.**
`callLog.ts:104-108`: el primer `DECLINE` cierra la llamada como rechazada; un `ANSWER` posterior de
otro dispositivo se ignora. Solución: con `callId` (S5), «contestada» gana a «rechazada» dentro
del mismo intento.

**B17 · P2 · Confirmado — Escuchas de ICE que nunca se quitan.** `goLiveWhenConnected`
(~3537-3550) solo las quita en el éxito; en fallo o al colgar se quedan en el `RTCPeerConnection`.
Solución: `AbortController` por sesión y `{ signal }` en cada `addEventListener`.

**B18 · P1 · Confirmado — Llamarte cuando estás en otra llamada no deja rastro.** ~3220-3223: la
conexión se cierra sin avisar al que llama ni registrar nada aquí. Solución: `__CALL_BUSY__` al que
llama («Está en otra llamada») y registro «perdida» en el que recibe, con aviso discreto.

**B19 · P1 · Confirmado — Suena sin saber quién llama.** ~3166-3193: sin `metadata.from` válido
suena igual (`hinted = null`), y el aviso de perdida se pide con `null`. Solución: esperar hasta
~2 s a la oferta firmada de XMTP; sin ella, no sonar (o «Llamada de un número desconocido»
solo si los ajustes lo permiten).

**B20 · P0 · Probable — El tono de llamada puede no sonar en el móvil.** `startRingtone` (~2930):
crea un `AudioContext` fuera de un gesto y no llama a `resume()`; en iOS/Android queda `suspended`
y suena en silencio. Solución: `ctx.resume()`, y si sigue suspendido, notificación del sistema y
vibración (B21). Probar en el iPhone 16e y el Redmi con la app en segundo plano.

**B21 · P0 · Confirmado — No hay notificación del sistema para una llamada entrante.** Solo hay
`new Notification` para mensajes (~7171), y excluye el contenido que empieza por `__` (~7165),
que incluye `__CALL_OFFER__`. Con la pestaña en segundo plano no te enteras. Solución: notificación
«Llamada de {nombre}» con `requireInteraction` y acciones contestar/rechazar donde se pueda;
respeta No molestar y silenciados.

**B22 · P1 · Confirmado — Las credenciales TURN caducan en pestañas largas.** Se piden una vez al
iniciar PeerJS (~2999-3001); el servidor las da para 6 h (`app/api/calls/ice/route.ts:20`). Una
pestaña abierta más tiempo no conecta entre NAT estrictos. Solución: renovarlas antes de cada
llamada (`peer.options.config.iceServers` o `setConfiguration`) si quedan < 30 min.

**B23 · P0 · Confirmado — «Ocultar mi IP en llamadas» puede no aplicarse.** `iceTransportPolicy`
se lee de `ledgerSettings` al crear PeerJS (~3020) y el efecto solo depende de
`[address, peerInitKey]` (~3301): si los ajustes llegan después o se cambian, se sigue con
`'all'` y la IP sale. Solución: recrear PeerJS (subir `peerInitKey`) cuando cambie el ajuste y no
iniciar llamadas hasta tener ajustes cargados.

**B24 · P1 · Confirmado — Con «solo relay» y sin TURN propio, ninguna llamada conecta y nadie lo
dice.** ~3020 con `ice.own === false` (~3001 solo escribe en consola). Solución: aviso en Ajustes
y en el intento de llamada («Para ocultar tu IP hace falta un relay; ahora no hay»).

**B25 · P1 · Confirmado — El id PeerJS es el mismo en todos tus dispositivos.**
`derivePeerId(address)` (~3010-3016): solo un dispositivo registra el id base; los demás caen a
`-rN` tras un error y el que llama marca siempre el base. Una llamada por PeerJS llega solo a uno
de tus dispositivos. Solución: id por instalación (`derivePeerId(address, installationId)`) y la
oferta de XMTP lleva el id; el que llama marca el que anuncia cada dispositivo, o todos.

**B26 · P2 · Confirmado — Solo se usa un servidor TURN por tipo.** `lib/calls/ice.ts:69`
(`if (cur && cur.rank <= rank) continue`) se queda con uno por tipo: si el proveedor da dos
regiones, no hay alternativa. Solución: hasta dos por tipo, de hosts distintos.

**B27 · P2 · Confirmado — La pestaña Llamadas marca como perdidas las que rechazaste.** ~9178:
`missed: status === 'missed' || status === 'declined' || (duración 0 && entrante)`. Solución:
mostrar «Rechazada» aparte; perdida solo si nadie contestó.

**B28 · P2 · Confirmado — Comparación de dirección sensible a mayúsculas al llamar.** ~3861 y
~4129: `activePeer !== targetPeerOverride`. Solución: `peerKey` (S1).

**B29 · P2 · Confirmado — Un fallo de permisos se anuncia como rechazo.** `answerCall` catch
(~4102) envía `__CALL_DECLINE__`: el que llama ve «rechazada» aunque intentaste contestar.
Solución: `__CALL_FAILED__:<callId>` con un texto propio («No pudo contestar: sin micrófono»).

**B30 · P1 · Confirmado — Cerrar la pestaña durante una llamada no cuelga.** No hay `pagehide`
para llamadas en `LedgerChatV2.tsx` (sí para la wallet, `client.ts:307`). El otro espera hasta
que ICE se cae y la reconexión agota su plazo. Solución: en `pagehide`, `sendDirectHangup` y
`navigator.sendBeacon` a un endpoint de colgado, o mensaje XMTP con `keepalive`.

**B31 · P1 · Confirmado — Si se pierde tu micrófono o cámara, la llamada sigue muda.** Solo se
escucha `ended` en pistas remotas y de pantalla (~3117, ~3598, ~4667), no en las locales (otra app
coge el micrófono, se desconectan los auriculares, iOS interrumpe). Solución: escuchar `ended` en
las pistas locales, reintentar `getUserMedia` y avisar («Tu micrófono se desconectó»).

**B32 · P2 · Confirmado — La pantalla se apaga en una videollamada.** No se pide `wakeLock` para
llamadas (solo el probador lo usa, `lib/aztec/prover/ephemeral-prover.ts:33`). Solución:
`navigator.wakeLock.request('screen')` en videollamadas activas, liberado al colgar.

**B33 · P2 · Confirmado — «Ringing» antes de saber si suena.** ~3940: `toast.success(tr("Ringing"))`
nada más marcar, aunque el otro esté desconectado. Solución: «Llamando…» hasta que el otro confirme
que suena (señal `__CALL_RINGING__:<callId>`), y entonces «Sonando».

**B34 · P0 · Confirmado — Un colgado viejo corta la llamada nueva.** ~6906-6914: un
`HANGUP`/`DECLINE` de la misma persona con hasta **10 minutos** de antigüedad termina la llamada
actual (`age < 10 * 60_000`, ~6911). Un colgado de la llamada anterior que llega tarde (reconexión,
sondeo) corta la siguiente. Solución: S5 (`callId`).

**B35 · P1 · Confirmado — Una respuesta o rechazo viejo para el timbre de una llamada nueva.**
`lib/calls/ring-guard.ts:38-44` (`stopsRingHere`): acepta señales de hasta 60 s de la misma persona.
Si te vuelve a llamar enseguida, la respuesta de la anterior silencia la nueva. Solución: S5.

### C. Private wallet (29)

**C01 · P0 · Confirmado — «1,000.50» se convierte en 1.0005.** `cleanAmount`
(`components/zk/wallet/walletLogic.ts:17-23`) cambia comas por puntos y borra los puntos siguientes;
lo usan el campo de cantidad de la wallet (`WalletUI.tsx:644`) y `ZkWalletPanel.tsx:703`. Pegar
una cantidad con separador de miles envía mil veces menos sin avisar, contra la regla IR-03 de
`parseUnits`. Solución: S8 (rechazar, no reinterpretar). Test: «1,000.50», «1.000,50», «1,5».

**C02 · P1 · Confirmado — Decimales de más se recortan en silencio.** Mismo `cleanAmount`:
`.slice(0, decimals)`. Pegar «0.1234567» en un token de 6 decimales deja «0.123456». Solución: S8.

**C03 · P0 · Confirmado — Pagar con «unshield» a otra dirección salta tus límites.** `unshield`
(`lib/aztec/wallet/client.ts:1685-1692`) trata el destino ajeno como pago (aplica
`assertNewValueAllowed` y beta) pero no `personalLimitProblem` (solo recepción, tope por pago),
que `send` sí aplica (~1701). Solución: aplicar `personalLimitProblem` cuando el destino no es tu
propia dirección. Test.

**C04 · P0 · Confirmado — Las operaciones del portal no usan el candado de transacciones.**
`runPortal` (~1309-1337) no toma `tokenTxInFlight`: un reclamo o retiro del portal en paralelo con
un envío elige el mismo reclamo de Fee Juice y uno falla tras probar (el caso 4.19). Solución: S7.

**C05 · P0 · Confirmado — Un retiro del portal puede perder su hash.** `runPortal` no crea entrada
de actividad y, si `waitForTx` (600 s, ~1328) agota el tiempo, el error sale sin `txHash`. Para el
paso 2 en Ethereum hace falta ese hash: el usuario quema el saldo privado y no puede reclamar.
Solución: S7 (entrada `pending` con `txHash` en cuanto se envía; tiempo agotado = «puede que aún
entre», con el hash visible y un botón para seguir).

**C06 · P1 · Confirmado — Los acuerdos (depósito en garantía, streams) van por fuera.**
`openChatAgreement` y las acciones (`lib/aztec/chat-agreements.ts:152-200, 335`) usan
`agreementContext()` sin candado y sin entrada de actividad: no aparecen en la actividad y pueden
chocar con un envío. Solución: S7.

**C07 · P0 · Confirmado — Los acuerdos se saltan tus límites y la puerta de la beta de cUSDC.**
`openChatAgreement` (~152-160) llama a `assertNewValueAllowed` y a `assertClosedAlphaAllows`, pero
no a `personalLimitProblem` ni a `assertCusdcBetaAllows(token)`. Con «solo recibir» activo se
puede financiar un acuerdo. Solución: las mismas comprobaciones que `send`, antes de desplegar
nada.

**C08 · P1 · Confirmado — La invitación se publica antes de financiar.** `beforeFund` (~189-195)
publica la invitación en el chat y después financia. Si la financiación falla, el otro ve una
invitación a un acuerdo sin fondos. Solución: financiar primero y publicar después; o publicar
como «pendiente» y actualizar a «financiado» con el hash.

**C09 · P1 · Confirmado — Reclamar o cancelar un acuerdo no distingue «tiempo agotado» de
«falló».** ~335: `call.send({ …, wait: { timeout: 600 } })` sin tratar el tiempo agotado. Invita a
repetir. Solución: el mismo tratamiento que `sendAndWait` (`UNCONFIRMED_MESSAGE`, estado
`pending`).

**C10 · P1 · Confirmado — Entradas que se quedan en «Proving» si falla un paso previo.**
`runLocked` (~1864-1930) crea la entrada `proving` y luego ejecuta `build(contract)` (~1893)
fuera de un `try` que la cierre (el resto de pasos sí la cierran); si `build` lanza (p. ej. un
dialecto de token inesperado), la entrada sigue «probando» hasta el barrido de 15 min.
Solución: S7 (`try/finally` desde que se crea la entrada).

**C11 · P1 · Confirmado — La fecha de cada movimiento cambia al actualizarse.** Cada
`upsertActivity` pasa `createdAt: Date.now()` (~2000, ~2003-2010, ~2017, ~2021, y en `runLocked`) y la mezcla
(`history.ts:88-95`) la sobrescribe. El movimiento muestra la hora de liquidación, cambia de día y
el plazo `DROP_GRACE_MS` de `reconcilePending` (~1602) se cuenta desde la última actualización.
Solución: `createdAt` inmutable, `updatedAt` aparte.

**C12 · P1 · Confirmado — Movimientos repetidos al mezclar eventos.** `mergeActivity`
(`lib/aztec/wallet/history.ts:98-115`) deduplica eventos contra lo local, pero no entre sí: dos
eventos con el mismo `txHash:kind` (rangos de bloques solapados) dan dos filas y claves React
repetidas. Solución: añadir cada evento a `byTx` al insertarlo. Test.

**C13 · P1 · Confirmado — Si falla un token, no se actualiza ningún saldo.** `refresh()`
(~1540-1552): las lecturas van seguidas con `await`; un `simulate` que falla corta la función y
todos los saldos quedan viejos. Solución: S9 (por token, con `Promise.allSettled`).

**C14 · P1 · Probable — Lecturas de saldo solapadas.** `refresh()` no es de un solo vuelo; la
llaman el sondeo de 30 s, el botón Sync y el final de cada transacción. Una lectura vieja puede
pisar una nueva, y `recordNoteReceipts` puede contar dos veces la misma subida («Recibido
(detectado)» repetido). Solución: S9. Test con dos `refresh()` simultáneos.

**C15 · P2 · Confirmado — El sondeo de 30 s sigue con la pestaña oculta y se solapa.**
`ZkWalletPanel.tsx:209-214`: `setInterval` sin comprobar visibilidad ni si la lectura anterior
terminó (en el navegador puede tardar más de 30 s). Solución: S9 (`setTimeout` encadenado tras
cada lectura, solo con la pestaña visible).

**C16 · P2 · Confirmado — «Synced at» antes de sincronizar.** `ZkWalletPanel.tsx:207`:
`setSyncedAt(Date.now())` al abrir, antes de leer nada. Solución: ponerlo solo tras una lectura
correcta.

**C17 · P1 · Confirmado — Enviar dos veces seguidas pisa el estado del primer envío.**
`WalletSheets.tsx:164-167` (`submit` del envío) y ~515-517 (`run` de shield/unshield) no comprueban
`busy` ni usan `singleFlight` (el pago desde el chat sí, `ZkMoneyModal.tsx:211`). El segundo toque
falla con «Another private transaction…» y ese error sustituye el progreso del primero, que sigue y
se liquida: el usuario cree que falló. Solución: `singleFlight` y `if (busy) return`.

**C18 · P2 · Confirmado — Cantidades muy pequeñas se muestran como «0».** `formatUnits`
(`lib/aztec/wallet/amounts.ts:28-36`) recorta a 6 decimales sin redondear ni avisar. Un saldo de
0,0000004 ETH dice «0». Solución: «< 0.000001» cuando hay saldo por debajo de lo que se muestra.

**C19 · P2 · Confirmado — Fechas y horas en el idioma del navegador, no en el de la app.**
`dayLabel` (`walletLogic.ts:74-84`) y la hora de `WalletActivity.tsx:159` usan
`toLocale…(undefined|[])`. Solución: pasar el idioma activo de la app.

**C20 · P2 · Confirmado — Movimientos de tokens que ya no están con 18 decimales por defecto.**
`activityAmount` (`walletLogic.ts:118`): `t?.decimals ?? 18`. Un movimiento de un token retirado (el
El token de prueba ya no existe) muestra una cantidad falsa si no tenía 18 decimales. Solución: guardar `symbol` y
`decimals` en cada entrada al crearla y usarlos.

**C21 · P0 · Confirmado — Una solicitud de pago con un token no disponible paga en otro token.**
`applyRequest` (`WalletSheets.tsx:143-151`): si el token de la solicitud no está en la lista (cUSDC
oculto para quien no está en la beta, o desconocido), deja el token elegido y rellena la cantidad.
Pagas «12.5» de lo que tuvieras seleccionado. `decodePaymentRequest` (`client.ts:248-252`) también
descarta en silencio un token desconocido. Solución: si la solicitud trae un token que no puedes
usar, no rellenar y decir «Esta solicitud es en cUSDC y no lo tienes disponible».

**C22 · P2 · Confirmado — Pegar una solicitud de otra red mete el texto entero en «Para».**
`decodePaymentRequest` devuelve `null` si la red no coincide y `paste()` (~159) hace
`setTo(text)`. Solución: mensaje explícito («Esta solicitud es de la red de pruebas»).

**C23 · P2 · Confirmado — La comprobación de «es tu propia dirección» depende de un método
opcional.** `send` (~1704): `if (target.equals?.(this.me))`. Si `equals` no existe, no se comprueba.
Solución: comparar las cadenas normalizadas además de `equals`.

**C24 · P1 · Probable — El recibo del pago en el chat puede perderse.** `onSuccess` del
`ZkMoneyModal` (`LedgerChatV2.tsx:11449`) llama a `executeSend(paymentPayload)` sin `await` ni
tratamiento de error. Si el envío por XMTP falla, el pago está hecho pero el chat no lo dice (y con
cUSDC el receptor no ve quién pagó). Verifica si `executeSend` reintenta por su cuenta; si no:
reintento y aviso «Pago enviado; el aviso al chat no salió. Reintentar».

**C25 · P2 · Confirmado — Facturas con números de coma flotante.** `ZkInvoiceModal.tsx:446`
(`parseFloat`) y `toFixed(2)` en ~280-281 y ~469. Solución: unidades enteras con `parseUnits` y
`formatUnits`.

**C26 · P2 · Confirmado — El saldo de Fee Juice se muestra con 18 decimales crudos.**
`ZkBridgePortal.tsx:261`: `formatUnits(fj.balance, 18)` de viem sin redondear. Solución:
`fmtAztec` (ya existe en `client.ts`).

**C27 · P2 · Confirmado — Cada formulario limpia la cantidad a su manera.** `ZkMoneyModal.tsx:311`,
`PaymentRequestComposer.tsx:114` y `AgreementComposer.tsx:286` cambian solo la primera coma;
`WalletSheets.tsx:437` todas; `cleanAmount` reinterpreta. Mensajes distintos para lo mismo.
Solución: S8.

**C28 · P2 · Confirmado — Un token que no carga desaparece del saldo sin aviso.** `refresh()`
(~1542): `if (!c) continue`. La fila del token se va en lugar de decir «no disponible ahora».
Solución: S9 (fila con estado «no disponible», nunca «0»).

**C29 · P1 · Probable — Los límites por pago de Oxide buscan por símbolo y se guardan por clave.**
`limitProblem: (symbol, …) => personalLimitProblem({ key: symbol, … })` (`client.ts:2090`), y los
límites se guardan por `TokenKey` (`USDC`, `DAI`, `ETH`, `CUSDC`; `PaymentsSettingsSheet.tsx:39`).
Un activo cuyo símbolo no coincide con la clave (p. ej. `cUSDC` frente a `CUSDC`) no tiene tope.
Solución: buscar por la clave del token configurado que corresponde al activo. Test.

## 5. Orden de trabajo

**Fase 1 — P0 que tocan dinero, privacidad o la causa raíz** (una rama cada bloque):
1. A04 (+A05, A06) — arranque de dispositivo nuevo sin crear DM duplicados.
2. B05, B04, B03, B34 — S5 mínima: `callId` en señales y metadatos, comprobación tras cada `await`.
3. C01, C02 (S8), C03, C07, C21 — cantidades y límites.
4. C04, C05 (S7) — candado y hash de los retiros del portal.
5. B23, B21, B20, B01 — privacidad de IP, notificación y tono de llamada, permisos.
6. A09 (S2), A12–A15 (S3, S4).

**Fase 2 — P1:** S1 completa (A07, A10, A11, A16–A19, A21–A23, A29, A32, A33, A35, A36), resto de
S5/S6 (B02, B06–B12, B14, B18, B19, B22, B24, B25, B30, B31, B35), S7/S9 (C06, C08–C14, C17, C24,
C29).

**Fase 3 — P2:** el resto, agrupado por fichero.

Al terminar cada fase: `tsc --noEmit`, eslint, `next build`, tests completos de `test/unit/chat`,
`test/unit/calls`, `test/unit/aztec`; informe parcial en `docs/audit/VERIFICATION_<fecha>.md`.

## 6. Pruebas en dispositivo (marca cada una con fecha, dispositivo y resultado)

1. **Dispositivo nuevo:** borrar datos del sitio en el Redmi, entrar con una cuenta con ≥10 chats.
   Esperado: una fila por persona, con hora; en el otro dispositivo del contacto no aparece ningún
   chat nuevo ni sube ninguno.
2. **Tres dispositivos nuevos seguidos** (Samsung, ASUS, iPhone): `listDms({ includeDuplicateDms: true })`
   no crece con cada uno (contarlo con un `diag`).
3. **Llamada cruzada:** A llama a B; C llama a A mientras suena. A no se conecta con C; C recibe
   «ocupado»; A tiene una perdida de C.
4. **Colgar durante permisos:** B pulsa contestar y A cuelga antes de que B acepte permisos. B no
   enciende la cámara ni envía respuesta.
5. **Llamada con la pestaña en segundo plano** en iPhone y Android: suena y aparece la
   notificación.
6. **Cerrar la pestaña en mitad de la llamada:** el otro ve «llamada terminada» en < 5 s.
7. **Pegar «1,000.50» en Enviar:** se rechaza con mensaje; nada se envía.
8. **Solo recibir activado:** Enviar, unshield a otra dirección, acuerdo y Oxide se rechazan
   antes de probar nada.
9. **Retiro del portal con la red lenta:** el hash queda en la actividad y se puede seguir.
10. **Dos toques rápidos en Confirmar:** un solo envío y el progreso no se sustituye por un error.

## 7. Definición de terminado

- Los 100 casos clasificados en el informe con evidencia (test, comando o captura y hash).
- Ningún `setConversations(prev =>` fuera de `upsertChat`/`removeChat`; ninguna señal de llamada
  sin `callId` emitida por el código nuevo; ningún movimiento de valor fuera de `withValueLock`.
- Textos nuevos traducidos en los 5 idiomas; `check:copy` y `check:patterns` en verde.
- `EXECUTION_LEDGER.md` actualizado una vez; ramas listas para revisar, sin push hasta que el operador
  lo pida.
