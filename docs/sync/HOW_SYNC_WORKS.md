# Cómo funciona la sincronización entre dispositivos (guía para desarrolladores)

Estado: 2 de diciembre de 2026. Para qué y por qué: `docs/architecture/MULTI_DEVICE_INTEGRATION.md`. Qué falta y cómo se cierra: `docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md`.

## 1. Cuatro capas que no se mezclan

| Capa | Qué lleva | Por dónde | Código |
|---|---|---|---|
| 1. Conversaciones | Mensajes, reacciones, ediciones, borrados, recibos de leído hacia el interlocutor, escritura | XMTP (MLS), a **todas** las instalaciones de cada miembro | `lib/xmtp/*`, stream en `LedgerChatV2.tsx` |
| 2. Estado propio entre mis dispositivos | Leído (`read:`), archivado, silenciado, chats borrados, contactos, favoritos de llamadas, ajustes | Canal device-sync de XMTP (LWW), en ráfaga cada 1,5 s durante 45 s tras un cambio | `lib/sync/runtime.ts`, `lww.ts`, `syncBridge.ts` |
| 3. Avisos del servidor | "Algo cambió, vuelve a preguntar": `devkey`, `contacts`, `inbox`, `settings`, `welcome`, `devices` | SSE `/api/chat/events` (fase 3, flag) o los sondeos de siempre | `lib/events/*`, `hooks/useUserEvents.ts` |
| 4. Dinero (Aztec) | Cuenta, notas, pagos, G7, Fee Juice | PXE propio de cada dispositivo ↔ cadena. **Nunca** por las capas 1–3 | `lib/aztec/*` |

## 2. Un dispositivo nuevo, paso a paso

1. `/connect`: ZKPassport ya hecho. El dispositivo antiguo aprueba la device key; el aviso le llega por el evento `devkey`, o en ≤ 30 s por sondeo.
2. `Client.create` crea una **instalación XMTP nueva** de la misma inbox. Si la inbox está en 10/10, se revocan las más antiguas (`revokeXMTPInstallations`).
3. `useOwnDevicesCoverage` → `DeviceSyncService`:
   - `bootstrap(peers)`: una sincronización, una vez por instalación. La lista de chats sale de los contactos del servidor y cada chat se abre solo con el primer mensaje, también con el teléfono cerrado: cuando escribe la otra persona, su SDK añade antes los aparatos nuevos (lo mira como mucho cada 5 s), y cuando escribe este, XMTP une su conversación a la que ya tenían. Hasta el 25-dic-2026 abría además un DM con cada contacto: no llegó a terminar nunca y dejaba parado lo que viene después (`scripts/xmtp/new-device.mjs`).
   - `cover()`: cada 20 s mientras falte algo y cada 2 min en reposo. Añade mis otras instalaciones a cada grupo y manda una señal oculta a los DM.
   - Al arrancar, antes de abrir sus chats y una sola vez por instalación, el dispositivo nuevo llama a `POST /api/chat/devices/announce` (sin cuerpo). El servidor manda el evento `devices` a la misma cuenta y a nadie más. Si el servidor no responde, se repite en la siguiente vuelta.
   - Mientras `bootstrap` abre los chats, la lista de chats lo dice (`SyncStatusStrip`, `lib/sync/device-setup.ts`): "abriendo tus N chats", luego "tus chats ya están aquí" durante 12 s, o "algunos no se han podido abrir" (reintento cada ~1 min). Con el SDK 5.2 el texto dice que los mensajes anteriores se quedan en los otros dispositivos (R1); solo con historial nativo activo dice que llegan.
   - `startHistory()`: solo con `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC=1` y un SDK con `sendSyncRequest`. Pide el historial una vez y procesa el archivo.
   - **Relevo de historial entre los propios dispositivos** (23 dic 2026, §9): en cuanto abre su grupo de sincronización, el dispositivo pide el historial a los demás dispositivos de la persona. Funciona con el SDK 5.2, sin flag.
4. Los dispositivos antiguos abiertos ejecutan `cover()` en cuanto oyen `devices`, también en una pestaña en segundo plano, y repiten a los 4 s y a los 12 s (`BURST_MS`, por si el key package del nuevo tarda en verse). Sin SSE, lo descubren por el canal device-sync (`runtime.ts`, `consumeDiscovery`): cada ~10 s en una pestaña visible y cada 2–3 min en segundo plano.
5. La wallet abre su PXE con la misma raíz y redescubre las notas desde la cadena.

## 3. Señales ocultas

Todo contenido que empieza por `__SIGNAL_` (por ejemplo, `__SIGNAL_OWN_DEVICES__`) es de control. No se muestra, no cuenta como no leído y lo filtran el stream y `isSystemSignal`. Las comunidades tienen sus propios prefijos en `CONTROL_PREFIXES`. Un prefijo nuevo debe empezar por `__SIGNAL_` o añadirse a esas listas, con su test.

## 4. Flags

| Variable | Tipo | Por defecto | Activar cuando | Vuelta atrás |
|---|---|---|---|---|
| `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC` | build | apagado | Tras PR-1 y la validación de `docs/xmtp/SDK_UPGRADE_PR1.md` §3 | `0` y redeploy |
| `NEXT_PUBLIC_EVENTS_SSE` | build | apagado | Tras la prueba de `docs/ops/LOAD_TEST_40K.md` | `EVENTS_SSE_DISABLED=1` (inmediato) o `0` y redeploy |
| `EVENTS_SSE_DISABLED` | servidor | — | Emergencia: el stream responde 503 y todas las pestañas sondean | Quitarla |
| `MAX_EVENT_STREAMS` | servidor | 4000 | Según la memoria por stream medida | Bajar el número |

Las variables `NEXT_PUBLIC_*` se fijan al compilar: además de en Railway, tienen que estar declaradas con `ARG` en el `Dockerfile` (lo comprueba `test/unit/relay/dockerfile-args.test.ts`) y aparecer en `.env.example` (`node scripts/env-inventory.mjs`).

## 5. Diagnóstico: "en el móvil falta un chat"

1. En el móvil, `localStorage.setItem('hl.debug.sync','1')` y recargar. En la consola, buscar `[hl-sync] boot` (primera sincronización hecha) y `[hl-sync] full` (todo cubierto).
2. ¿El chat es un grupo? Hace falta un miembro en línea, o el PC abierto, para que `cover` añada el móvil. Abrir el PC y esperar ≤ 20 s.
3. ¿Es un DM con alguien que no está en `/api/chat/contacts`? La lista sale de ahí: el chat aparece cuando llega un mensaje, o con `cover` desde el PC.
4. ¿Faltan mensajes antiguos? Es el riesgo residual R1 (`SIMULTANEITY_CLOSURE_PLAN.md` §6): hace falta el SDK nuevo, el flag y otro dispositivo en línea.
5. Mirar `/api/status/alpha` → `sync.counts`: muchos `cover_missing` sin `full_*` indican que la cobertura no termina.

## 6. Unirse al canal cifrado de una comunidad (2 de diciembre de 2026)

Qué ve la persona: "Canal cifrado: aún no añadido" y, si escribe, "Esperando para enviar". En MLS solo un dispositivo que ya está en el grupo puede añadir otro (R2). El tiempo de espera es el que tarda en enterarse y actuar el primer dispositivo abierto que puede hacerlo.

| Paso | Quién | Qué pasa | Código |
|---|---|---|---|
| 1 | Dispositivo que espera | Si nunca tuvo este canal y no está en su base local, avisa **antes** de las sincronizaciones lentas (hasta 12 s); luego pasa a `waiting`. Avisa `POST /api/chat/communities/welcome-queue` como mucho cada 8 s; si el servidor no lo acepta (429, 5xx, sin red), lo repite en la siguiente comprobación | `CommunityReader.tsx` (`signalWaiting`, `hl.comm.seen.v1.*`) |
| 2 | Servidor | Guarda (comunidad, cuenta, hora) en Redis 10 min y manda `welcome` a **la propia cuenta** y a los miembros, como mucho cada 20 s por (comunidad, cuenta) | `welcome-queue/route.ts` (`EVENT_EVERY_MS`) |
| 3 | Otros dispositivos de la persona y miembros abiertos | El welcomer oye `welcome` y sincroniza **solo esa comunidad** (sin recorrer la lista): añade la cartera si falta y las instalaciones nuevas de los miembros, y manda la cápsula de historial. Un aviso que llega en mitad de una vuelta no se pierde: la vuelta se repite al terminar | `useCommunityWelcomer.ts`, `syncCommunitiesMlsMembership` (modo dirigido) |
| 4 | Dispositivo que espera | Recibe el welcome por `streamGroups` y lee el canal al momento; el sondeo (3 s el primer minuto, luego 8 s) solo es red de seguridad. Al volver la red o la pestaña, vuelve a avisar y a mirar en el acto. Lo escrito en espera sale enseguida y un aviso lo confirma | `CommunityReader.tsx` (`JOIN_POLL_*`) |

Lo que ve la persona sale de `lib/communities/join-status.ts`, solo con hechos de este dispositivo:

| Estado | Cuándo | Qué dice |
|---|---|---|
| `offline` | Sin red | Que entra al volver la conexión; sus posts esperan aquí |
| `starting` | XMTP aún no ha arrancado | Que tarda unos segundos |
| `asking` | Aviso en camino | Que se pide a sus otros dispositivos y a los miembros |
| `retrying` | El servidor no aceptó el aviso | El motivo (demasiadas peticiones, error, no es miembro) y que se repite |
| `waiting` | Aviso aceptado, < 45 s | Que suele tardar segundos si otro dispositivo suyo o un miembro está abierto |
| `blocked` | ≥ 45 s | R2: solo un dispositivo que ya está en el canal puede añadir este; qué hacer; que no hace falta nada más aquí |

Cada post en espera dice lo mismo que la tarjeta ("esperando conexión", "esperando a que uno de tus dispositivos o un miembro abra Ledger Chat"…) y pide no cerrar la pestaña: los posts en espera viven solo en esa pestaña.

Tiempos esperados según el código (no son mediciones; las mediciones salen de `join_*`):

| Situación | Antes | Ahora |
|---|---|---|
| Otro dispositivo propio abierto, SSE activo | Hasta 5 min (la cuenta que esperaba no recibía su propio `welcome`) | Unos segundos: evento + una sincronización + el commit. En un dispositivo nuevo, el aviso sale hasta 12 s antes (antes de las sincronizaciones lentas) |
| Otro miembro abierto, SSE activo | Segundos, después de sincronizar todas sus comunidades | Segundos: solo la comunidad que espera |
| Sin SSE (`NEXT_PUBLIC_EVENTS_SSE` apagado) | ≤ 20 s hasta el primer sondeo del welcomer | Igual: ≤ 20 s y, una vez que sabe que alguien espera, cada 4 s |
| Nadie que pueda añadirlo está abierto (R2) | Espera sin explicación | Igual de bloqueado, pero a los 45 s la pantalla dice qué hacer: abrir Ledger Chat en otro dispositivo propio o pedírselo a un miembro. A los 2 min se cuenta `join_stuck` |

Telemetría: `join_<tramo>` (desde el primer "aún no añadido" hasta poder leer y escribir), `join_stuck` (2 min), `join_ask_failed` (el servidor no aceptó el aviso), `devices_announced` y `devices_heard` (comparar: pocos `heard` por cada `announced` = los otros dispositivos rara vez están abiertos), en `/api/status/alpha` → `sync.communityJoin` y `sync.counts`. Ningún id, dirección ni contenido.

Límites que quedan: R2 (nadie que pueda añadirlo abierto) y que los posts escritos en espera viven solo en la pestaña (se avisa antes de cerrarla). Un "listo" de un dispositivo borra la entrada de la cola de la cuenta entera: otro dispositivo de la misma persona que siga esperando vuelve a avisar en ≤ 8 s.

Diagnóstico de "se queda en aún no añadido":
1. ¿Hay algún dispositivo propio o de un miembro con Ledger Chat abierto? Si no, es R2: no hay nada que hacer desde este dispositivo.
2. Con `hl.debug.sync = 1` en el otro dispositivo: después del `welcome` debe verse la sincronización de la comunidad; si no llega, mirar `events_fallback` (SSE caído: el welcomer vuelve a sondear cada 20 s).
3. "Comprobar acceso ahora" fuerza el aviso, un `syncAll` y la lectura del canal.

## 7. Tests que tocar al cambiar algo

| Cambio | Tests |
|---|---|
| Cadencias o sondeos | `test/unit/scale/polling-budget.test.ts`, `test/unit/scale/load-test-spec.test.ts` |
| Servicio o cobertura | `test/unit/sync/device-sync-service.test.ts`, `test/unit/xmtp/own-installations.test.ts`, `test/unit/sync/three-devices.test.ts` |
| Stream de eventos | `test/unit/events/event-channel.test.ts` |
| Telemetría | `device-sync-service.test.ts` (lista de códigos), `test/unit/sync/aztec-boundary.test.ts` |
| Unirse a un canal de comunidad, `devices`, `welcome` a la propia cuenta | `test/unit/sync/community-join-latency.test.ts`, `test/unit/communities/access-guaranteed.test.ts` |
| Estados de la interfaz (tarjeta de acceso, posts en espera, franja de la lista de chats) | `test/unit/sync/launch-sync-ui.test.ts` |
| Cualquier import nuevo en sync o eventos | `aztec-boundary.test.ts` (no puede importar Aztec) |
| Relevo de historial entre dispositivos (§9) | `test/unit/sync/history-relay.test.ts` |

## 8. Sonda de latencia entre dos dispositivos (B4)

`lib/sync/latency-probe.ts` funciona solo con `hl.debug.sync = 1`, y en los dos dispositivos. Manda un `__SIGNAL_PROBE__` de ida y vuelta por el grupo device-sync propio y mide el viaje completo con un solo reloj. Así no influye la diferencia de hora entre dispositivos; la latencia de un sentido es la mitad.

En la consola: `await hlSyncProbe.run(20)` y `hlSyncProbe.evidence('<par>', 'new')`. Los tiempos exactos de `boot` y `full` se guardan solo en esa pestaña (`globalThis.__hlSyncTimings`) y nunca se envían.

Protocolo completo: `docs/sync/TWO_DEVICE_VALIDATION.md`.

## 9. Relevo de historial entre los propios dispositivos (23 de diciembre de 2026)

**Problema** (el operador, 23 dic): el móvil mostraba un mensaje y el ordenador toda la conversación. Los chats son grupos MLS con secreto hacia delante por época: un dispositivo añadido a una conversación después de un mensaje no tiene las claves de esa época y no puede descifrarlo. El `cover()` lo añade para lo que venga después, no para lo anterior. El historial nativo de XMTP lo resuelve, pero el SDK 5.2 no lo tiene (§4 y `docs/xmtp/SDK_UPGRADE_PR1.md`).

**Solución**: el mismo modelo que WhatsApp y que el historial nativo de XMTP. El dispositivo que tiene los mensajes se los manda al que no los tiene, cifrados de extremo a extremo, por el grupo de sincronización propio `hl.device-sync.v1` (MLS, solo la inbox de la persona). Sin criptografía nueva, sin endpoint nuevo: el servidor solo transporta texto cifrado MLS.

| Pieza | Archivo |
|---|---|
| Protocolo, límites y comprobaciones (puro) | `lib/sync/history-relay.ts` |
| Pedir, responder y recibir en un dispositivo | `lib/sync/history-relay-runtime.ts` |
| Enlace con la sincronización de dispositivos | `lib/sync/runtime.ts` (`historyRelayDeps`, `processIncoming`) |
| Guardar sin pisar lo propio | `ChatDatabase.saveMessagesIfAbsent` (`lib/chat/indexeddb.ts`) |
| Mostrar al momento y avisar una vez | `components/terminal/LedgerChatV2.tsx` (`HISTORY_RELAYED_EVENT`) |

**Cómo funciona**

1. Al abrir su grupo de sincronización, un dispositivo que aún no tiene su historial manda `__HL_DEVHIST_REQ__::` (una vez por instalación; otra vez a los 10 min sin respuesta completa; 5 veces como máximo).
2. Otro dispositivo abierto de la persona **pregunta antes**: «¿Enviar tu historial de chats a tu otro dispositivo?» (Enviar / No enviar). Cerrar la pregunta o dejarla 10 minutos sin respuesta es un no, y antes de un sí no se lee nada (auditoría del 23 dic: un dispositivo añadido a la cuenta por error o con engaño no debe llevarse el historial en silencio; Signal y WhatsApp también preguntan en el dispositivo antiguo). Cada instalación recibe el historial una sola vez. Con un sí, responde tras una espera aleatoria de 0,4 a 2,4 s, si no ha visto ya a otro responder: sus mensajes guardados en `__HL_DEVHIST_CAP__::`, en trozos de ≤ 100 KiB (el canal admite 128 KiB). Como máximo 500 por chat, 5 000 en total y 64 trozos. Responde a cada petición una sola vez, aunque recargue, y a 3 como máximo cada 10 min. También responde a una petición que encuentre más tarde en el grupo, de hasta un día.
3. El dispositivo que pidió guarda cada mensaje que no tenía (`relayed: true`), nunca reemplaza uno que descifró él mismo y **solo acepta mensajes anteriores al primero que descifró él mismo en esa conversación**: lo posterior lo puede leer por sí mismo, así que una copia ahí solo podría ser una falsificación de un dispositivo comprometido (`ChatDatabase.earliestNativeAt`). Si no puede comprobarlo, no aplica nada. Con todos los trozos recibidos, la instalación queda servida (`hl.devhist.v1.<instalación>`). El chat abierto lo muestra al momento y aparece un aviso: «N mensajes anteriores han llegado desde tu otro dispositivo».

**El sí, al vincular un ordenador (24 de diciembre de 2026)**: la pantalla que aprueba el ordenador lleva a la vista «Enviar también mis mensajes anteriores» (encendido; se puede apagar antes de aprobar). La respuesta se guarda en ese móvil para la instalación exacta que la persona ha firmado, esa cuenta y un día (`lib/sync/history-consent.ts`), y el relevo no vuelve a preguntar. Cualquier otro dispositivo sigue preguntando, ahora en una hoja por encima de todo (`components/link/HistoryRequestSheet.tsx`), no en un aviso que se cerraba solo. Además: una petición no cuenta como respondida hasta que la persona contesta; un dispositivo que se rindió tras 5 intentos vuelve a pedir pasadas 24 h; y un mensaje del grupo de sincronización que llega antes de que este dispositivo conozca ese grupo ya no se da por visto (se perdía para siempre).

**Qué nunca viaja**: mensajes temporales (`burnAtNs`), señales de control (`__READ__…`, registros de llamadas), copias temporales (`optimistic-…`), lo que la persona vació, borró u ocultó en ese dispositivo, ni chats de otra cuenta guardados en el mismo navegador (solo los que la cuenta lista en ese dispositivo o donde escribió). Cada campo se comprueba, lo desconocido se descarta y una cápsula con un solo registro mal formado se descarta entera.

**Límites conocidos**

- Hace falta que el dispositivo que tiene los mensajes se abra alguna vez mientras la petición sigue viva (un día). Con los dos cerrados no hay nada que mandar, igual que con el historial nativo.
- Solo viaja lo que el dispositivo que responde guarda en su caché local (`HumanityLedgerChatDB`). Lo que nunca descifró ninguno de los dos no se puede recuperar.
- Las instalaciones antiguas de la propia inbox que siguen en el grupo también lo reciben, como reciben todos los mensajes nuevos. Para eso está revocar dispositivos (`revokeXMTPInstallations`).
- Con el SDK 8 y el historial nativo activado, este relevo sigue siendo inofensivo: los mensajes repetidos se descartan por id.

**Telemetría**: `devhist_requested`, `devhist_answered`, `devhist_restored`, `devhist_complete` (`lib/sync/telemetry-codes.ts`), sin nada personal.

## 10. Una ventana, una base de mensajes (24 de diciembre de 2026)

El motor de XMTP guarda los mensajes en ficheros privados del navegador que solo una ventana puede abrir. Si no puede abrirlos, **no da error**: sigue con una base vacía en memoria y se registra como un dispositivo nuevo. Con Ledger Chat abierto en una ventana, abrir otra (o recargar antes de que la anterior soltara los ficheros) hacía que el ordenador volviera a pedir permiso al móvil, que todos los chats salieran vacíos y que se gastara uno de los diez dispositivos de la cuenta.

Ahora, antes de arrancar el motor (`lib/xmtp/db-lock.ts`):

1. La ventana avisa a las demás (`watchTabLease`), que se apartan. Antes avisaba después de arrancar.
2. Toma un cerrojo del navegador (Web Locks), que se suelta solo al cerrarse la ventana.
3. Comprueba desde un worker (`db-probe.worker.ts`) que los ficheros se pueden abrir: una versión antigua o una página que aún se está cerrando los retiene sin conocer el cerrojo.
4. Si en 20 s no están libres, lo dice (`XmtpDbBusyError`), no registra nada y vuelve a intentarlo sola.

Prueba con el motor real: `scripts/xmtp/two-windows.mjs`. En el registro del servidor: `db_busy` (otra ventana la tenía) y `db_in_memory` (el navegador no deja guardar ficheros).

## 11. La app se cierra mientras escribe (25 de diciembre de 2026)

Un móvil cierra las apps cuando quiere, también a mitad de guardar un mensaje. SQLite está preparado: antes de cambiar una página copia la anterior en un segundo fichero (`…db3-journal`) y, al abrir otra vez, deshace lo que quedó a medias. En el navegador no lo hacía: la capa que le da los ficheros (`sahpool.rs`: `sqlite-wasm-rs` 0.4.7 en el SDK 5.2.0, `sqlite-wasm-vfs` 0.2.0 en el 8.0.0; corregido en la 0.3.1) responde siempre que otro está escribiendo, y SQLite entonces no toca ese segundo fichero. El motor leía la base a medio cambiar. Casi siempre decía `database disk image is malformed` y no la abría más en ese dispositivo, con **los mensajes todavía ahí**. Alguna vez la abría, y lo siguiente que escribía borraba para siempre las páginas anteriores.

Con el motor real, un navegador real y cortes al azar mientras se escribe sin parar (`scripts/xmtp/cut-writes.mjs`):

| | Cortes | Con la escritura a medias | No volvieron a abrir |
|---|---:|---:|---:|
| Chromium, el motor solo | 40 | 18 | **18** |
| Chromium, con la reparación | 40 | 24 | **0** |
| El motor de Safari (WebKit 26, en un Mac), el motor solo | 10 | 5 | **2** |
| El motor de Safari, con la reparación | 10 | 3 | **0** |

Escribir sin parar hace el corte mucho más probable que en un uso normal; cuántas veces le ha pasado a alguien no se sabe.

Ahora el mismo worker que comprueba que los ficheros están libres (`db-probe.worker.ts`), con todos abiertos y antes de que arranque el motor, deshace lo que quedó a medias (`lib/xmtp/db-rollback.ts`) igual que lo haría SQLite: devuelve las páginas anteriores, espera a que lleguen al disco y solo entonces retira el segundo fichero. Si se corta también ahí, la vez siguiente empieza de nuevo con el mismo resultado. **Si no puede terminar** (el dispositivo no tiene espacio, por ejemplo), el motor no arranca: la app lo dice y lo vuelve a intentar sola, porque arrancar entonces perdería lo que falta por devolver. Lo que no reconoce no lo toca. `test/unit/xmtp/db-rollback.test.ts` compara el resultado con el de SQLite, byte a byte, y `scripts/xmtp/rollback-browser.mjs` lo hace en Chromium y en el motor de Safari (`.github/workflows/message-db.yml`).

- Quien no podía abrir sus chats por esto, y no reinició el dispositivo, los recupera al abrir la versión nueva: el segundo fichero sigue donde estaba. No sirve para una base que el motor llegó a abrir a medias.
- Queda escrito en el registro del dispositivo (`db_cut_change`: `undone`, `unused`, `left` o `failed`), en `/chat?debug=delivery`. Si no se pudo terminar, el servidor recibe `db_busy` con `XMTP_DB_UNFINISHED`.
- Lo revisó una segunda lectura que intentó tumbarlo (25-dic): 1.100 bases cortadas en SQLite nativo y 600 cortes dobles, sin diferencias en lo que el motor puede dejar. Encontró que el motor arrancaba aunque la reparación fallara, y se corrigió.
- El conversor del historial a la red propia (SDK 8) también rechaza una base con ese segundo fichero, así que esta reparación tiene que ir antes.
