# Verificación — 100 errores nuevos (2.ª tanda), fase 1 — 18-Dic-2026

Rama `claude/tanda2-fase1`, desde main `aff1b2e`. Sin push ni PR (el operador no lo ha pedido).
Prompt: Claude Doc «PROMPT — 100 errores nuevos de chats, llamadas y private wallet (2.ª tanda)».

## Resumen

- Corregidos con test: 30 casos del prompt nuevo, más B02 y B05 del PDF anterior.
- No reproducibles, con evidencia: D22 y D23.
- Preparado sin activar: L18.
- Aplazados por decisión de producto o por dependencias: L01/T1, L19, W11, W22 y el resto de las fases 2 y 3 (lista al final).
- Sin cambios: `keys.ts`, `passkey.ts`, la derivación de cuentas, migraciones, dependencias. Ninguna transacción con valor.
- Ninguna supresión nueva: ningún `@ts-ignore`, ningún `as any` y ningún `catch {}` mudo en rutas de dinero o de llamadas.

## Casos corregidos

| Caso | Qué cambia | Test | Commit |
|---|---|---|---|
| W01 | La tarjeta de cobro muestra solo el símbolo configurado del token que paga Pay. Si la petición no es coherente, sale «Check this request» y no hay botón Pay. Antes, «12.5 USDC» podía abrir un pago de 12.5 ETH. | payments/request-coherence | 0a36b35 |
| W04 | Se rechazan importes de 2^128 o más y vigencias de más de 30 días + 1 día de margen, medidas desde la hora de red del mensaje. | payments/request-coherence | 0a36b35 |
| W14 | Los estados de la tarjeta pasan por tr() en 5 idiomas, y las fechas siguen el idioma de la app. | i18n/coverage | 0a36b35 |
| L15 | Un único lector de señales (`lib/calls/signals.ts`) para el registro de llamadas, el ring guard y el chat. Lee las formas legacy, call-id y v2. | calls/signals | 365ed0d |
| L02 | El efecto de historial lee todas las señales nuevas (ventana de 20), no solo el último mensaje. | calls/signals | 365ed0d |
| L03 | Solo cuelga una señal de fin enviada después de que empezara esta llamada (margen de 120 s), y nunca una de más de 10 min. Vale para el historial y para el stream. | calls/signals | 365ed0d |
| L14 | Una oferta nueva cierra la llamada anterior que seguía abierta. Antes quedaba «en curso» hasta 4 h. | calls/signals (falla sin el arreglo: 36/37) | 365ed0d + test en el último commit |
| L23 | executeSend rechaza una señal sin destinatario explícito. | calls/signals | 365ed0d |
| L24 | Las señales tienen su propio limitador (ofertas 20/min, reacciones 120/min). Answer, decline y hangup nunca se retienen. | calls/signals | 365ed0d |
| L25 | Las señales de llamada no entran en la cola offline. | chat/outbox-flush | 365ed0d |
| L27, B05 | La oferta se valida antes de sonar o marcar, y el PeerJS id del llamante se guarda solo cuando suena. | calls/signals | 365ed0d |
| D20 | Un mensaje sale de la cola solo después de enviarse. Si falla, se queda. Los que van a un contacto bloqueado esperan. El aviso cuenta mensajes, no señales. | chat/outbox-flush | 365ed0d, 75646c9 |
| D21 | Solo una pestaña vacía la cola (`navigator.locks`). Las entradas sin destinatario válido se descartan. | chat/outbox-flush | 365ed0d |
| L04 | El peer recuerda con qué política ICE se creó y se reconstruye cuando no hay llamada. startCall rechaza un peer creado con otra política. | calls/peer-lifecycle | 9b99dc1 |
| L05 | Cuando destruimos el peer a propósito, su evento close no programa una segunda reconstrucción. | calls/peer-lifecycle | 9b99dc1 |
| L06 | Si llega unavailable-id durante una llamada, ya no se destruye el peer. | calls/peer-lifecycle | 9b99dc1 |
| L07 | Si PeerJS no carga, se reintenta a 1 s, 5 s y 30 s. | calls/peer-lifecycle | 9b99dc1 |
| L08 | Una llamada que no arranca olvida la persona y las métricas. | calls/peer-lifecycle | 9b99dc1 |
| L09, L10 | Si al contestar no hay micrófono o cámara, la llamada termina aquí y se avisa al llamante. | calls/peer-lifecycle | 9b99dc1 |
| L34 | Se destruye el peer creado para otra cuenta. | calls/peer-lifecycle | 9b99dc1 |
| B02 | Solo una llamada a la vez. | calls/peer-lifecycle | 9b99dc1 |
| D15 | DELETE /api/chat/queue ya no lee una lista vacía como «borrar todo». Exige de 1 a 500 ids válidos o `{ all: true }`; si no, responde 400. | chat/queue-ack | ad8a961 |
| D31 | No se envían recibos de entrega ni de lectura a una solicitud retenida por el escudo G8. | chat/g8-receipts | ad8a961 |
| D32 | `muteuntil:<peer>` está en el esquema de sincronización. Antes DeviceState.set lo descartaba y un silencio temporal no terminaba nunca. | sync/sync-schema-complete (falla si una familia de claves sincronizadas no está en el esquema) | ad8a961 |
| W02 | Una transacción liquida solo la primera petición a la que se anunció. | payments/wallet-caps-and-notices | a339f13 |
| W03 | Los pagos propios (2.000) se guardan aparte de los anuncios (500). | payments/wallet-caps-and-notices | a339f13 |
| W05 | Para avisar solo cuentan los 500 recibos más recientes. Un id antiguo ya no vuelve a anunciarse en cada refresco. | payments/wallet-caps-and-notices | a339f13 |
| W06 | La base guarda tantas operaciones propias como el historial y solo ids que siguen en él. Una operación ya no se resta dos veces. | payments/wallet-caps-and-notices | a339f13 |
| W13 | El aviso de recibo muestra el importe solo si no están activos «ocultar contenido», el silencio ni una llamada. Sus textos están traducidos. | payments/wallet-caps-and-notices | a339f13 |
| W29 | Un envío que llegó a la red pero no se confirmó a tiempo sigue «enviando». Al cerrar la hoja ya no vuelve a la revisión. | payments/wallet-caps-and-notices | a339f13 |

Arreglo extra encontrado de paso: al enviar una señal de llamada se borraba el borrador del chat. Ya no pasa (365ed0d).

## No reproducibles (D22, D23)

Toda la ruta principal del stream pasa por `streamGate` (LedgerChatV2, ~6695-6716). Allí, con `cutMs = max(clearedAtMs, deletedAt)`, se descarta cualquier mensaje anterior al vaciado o al borrado, y eso ocurre antes de la rama de segundo plano. No hay otro camino por el que esos mensajes vuelvan a aparecer. Sin una traza que lo contradiga, no se cambia código.

## Preparado (L18)

Los receptores ya leen la forma v2 (`__CALL_<TYPE>__:v2:<callId>:<createdAtMs>…`) y usan createdAtMs para la edad de la señal. El emisor sigue enviando solo la forma legacy, porque los clientes antiguos comparan decline y hangup por igualdad exacta. Activar el envío exige un despliegue coordinado, y lo decide el operador.

## Aplazados

- L01/T1: ids de peer aleatorios con huella DTLS. Cambia el protocolo de señalización entre versiones y necesita diseño y despliegue coordinado.
- L19: oráculo de preflight. Es una decisión de producto.
- W22: telemetría. Es una decisión de producto.
- W11: hash antes del envío. Necesita el SDK de Aztec.
- Fases 2 y 3 sin empezar: D01-D14, D16-D19, D24-D30, D33-D36, L11-L13, L16, L17, L20-L22, L26, L28-L33, W07-W10, W12, W15-W21, W23-W28, W30.

## Evidencia

No hay `node_modules` ni red de npm, así que no se pudo usar vitest real. Los tests se ejecutaron con un shim propio sobre Node 22 (`--experimental-transform-types`). Ese shim no puede ejecutar archivos `.tsx`, imports de `next`, `vi.resetModules` ni temporizadores falsos.

- Suite completa con el shim:
  - main: 1449 pasan, 57 fallan, 104 archivos que el shim no carga.
  - rama: 1535 pasan, 57 fallan, 104 archivos que el shim no carga.
  - Las únicas diferencias por archivo son los 8 archivos de test nuevos, todos en verde.
  - Los 57 fallos y los 104 archivos son los mismos en main.
- Tests nuevos: signals 37, peer-lifecycle 13, outbox-flush 8, queue-ack 4, g8-receipts 3, sync-schema-complete 4, request-coherence 9, wallet-caps-and-notices 8.
- Tests de guarda sobre el código fuente que se adaptaron al código nuevo: call-video-and-signals, calls-ring-anywhere-and-expressions, ice-config, payment-request, call-boards-162-165-176. Este último no carga con el shim; sus regex se comprobaron con node.
- i18n: coverage 6/6 y ninguna traducción pendiente en es, ru, de ni zh. Las traducciones al ruso, alemán y chino son automáticas.
- tsc parcial (los archivos cambiados, con shims de React): ningún error que no exista ya en main.
- `check:copy` y `check:patterns` pasan.

## Pendiente de verificar en el lado del operador

- `vitest run` completo con las dependencias reales, sobre todo los archivos .tsx que el shim no carga.
- `tsc --noEmit` completo, `next build` y eslint.
- Pruebas en dispositivo: los 11 casos del prompt (llamada con cambio de política ICE a mitad, contestar sin micrófono, cola offline con dos pestañas, silencio temporal en otro dispositivo, tarjeta de cobro incoherente, envío no confirmado).

---

# Fase 2 — 18-Dic-2026

Rama `claude/tanda2-fase2`, encima de la fase 1 (`73aa139`). Todo lo de la fase 1 sigue dentro: la fase 2 solo añade commits. Sin push ni PR.

## Resumen

- 43 casos más corregidos: 23 de chats, 12 de llamadas y 8 de wallet. Con la fase 1 (30), son 73 de los 100, más B02 y B05.
- Sin cambios en `keys.ts`, `passkey.ts`, la derivación de cuentas, migraciones ni dependencias.
- Ninguna transacción con valor.
- Ninguna supresión nueva.

## Casos corregidos

Las filas marcadas «guarda de fuente» tocan componentes o rutas de Next que el shim no carga. Su test lee el código fuente; hace falta el vitest real para probar su comportamiento.

| Caso | Qué cambia | Test | Commit |
|---|---|---|---|
| D09 | Un corte de borrado nunca sube por una fila con hora más de 5 min en el futuro. markCleared, markDeleted y clearCutoff lo recortan (T5, `clampFutureMs`). | sync/future-times-and-snapshot | 27c9d38 |
| D10 | Un `cleared:`, `deleted:`, `read:` o `notes_clear` sincronizado se recorta a ahora + 5 min al llegar. Solo cambia el valor, no la hora LWW. | sync/future-times-and-snapshot | 27c9d38 |
| D11 | Un mensaje rescatado se guarda con cada propietario y se lee de todos. | sync/future-times-and-snapshot | 27c9d38 |
| D12, D13 | El snapshot envía primero bloqueos, candados, silencios, archivados, fijados y cortes. applyOps usa un Set. | sync/future-times-and-snapshot | 27c9d38 |
| D14, D33 | Los ids que salen de la lista de 2.000 se guardan como huella de 64 bits, hasta 20.000. Una lista solo se vuelve a parsear si cambió su texto. | sync/future-times-and-snapshot | 27c9d38 |
| D01 | El arranque recorre todos los contactos, 200 por pasada con cursor, y marca «done» solo al final. | xmtp/own-installations-paging | cbb85c5 |
| D02 | La cobertura recorre todas las conversaciones, 400 por pasada. DONE solo tras una vuelta completa limpia. | xmtp/own-installations-paging | cbb85c5 |
| D03 | La petición de historial se marca solo después de enviarse. Hasta 3 intentos: a los 30 s, 60 s y 120 s. | xmtp/own-installations-paging | cbb85c5 |
| D28 | Como máximo 2 señales ocultas por chat (antes 8). | xmtp/own-installations-paging | cbb85c5 |
| D06 | Una burbuja «No enviado» nunca se empareja con el eco de un reenvío. | chat/send-order-and-scheduled | 52a765a |
| D07 | Si el reloj local se desvía más de 1 min, el mensaje confirmado toma la hora de red. Por debajo de 1 min se mantiene la hora local. | chat/send-order-and-scheduled | 52a765a |
| D08 | El lote de historial se ordena una sola vez. | chat/send-order-and-scheduled | 52a765a |
| D17 | Un programado lo envía el dispositivo que lo creó; otro dispositivo solo si pasan 10 min. Una sola pestaña a la vez, y se relee la lista antes de cada envío. | chat/send-order-and-scheduled (lógica; las pestañas con guarda de fuente) | 52a765a |
| D18 | Un programado a un contacto bloqueado espera, y se avisa una vez. | guarda de fuente | 52a765a |
| D34 | Un mensaje propio enviado desde otro dispositivo se guarda como `sent`, no como `delivered`. | guarda de fuente | 52a765a |
| D24, D25 | `saveConversation` fusiona en vez de sustituir: nunca retrocede lastAt y guarda una fila por dirección en minúsculas. Lee y borra todas las grafías. | chat/conversation-upsert (IndexedDB simulada) | 366c834 |
| D05 | El aviso de «no entregados» pasa por t(), en 5 idiomas. | chat/receipts-and-server-queues | 363b443 |
| D29 | Los acuses de lectura y entrega esperan a que se publique la cola, en vez de perderse. | chat/receipts-and-server-queues | 363b443 |
| D16 | La cola offline excluye a los bloqueados en la propia consulta, antes del tope de 200. | guarda de fuente | 363b443 |
| D35 | El respaldo de mensajes directos devuelve los 100 más recientes de la ventana. | guarda de fuente | 363b443 |
| L11 | Las llamadas que terminan por fallo de red quedan en el historial. | guarda de fuente | b33b9e0 |
| L12 | Colgar en «Conectando» cuenta como contestada, no como perdida (`lib/calls/finish.ts`). | calls/call-finish-and-history | b33b9e0 |
| L16 | Guardar una llamada nunca lanza, así que la llamada termina aunque el almacenamiento esté lleno. | calls/call-finish-and-history | b33b9e0 |
| L17 | El historial de llamadas se valida al leerlo. | calls/call-finish-and-history | b33b9e0 |
| L26 | Borrar el historial deja lápida en todos los `callrec:` del estado sincronizado. | calls/call-finish-and-history | b33b9e0 |
| L30 | La duración se mide con un reloj monótono. | calls/call-finish-and-history | b33b9e0 |
| L33 | La dirección del registro se guarda en minúsculas. | calls/call-finish-and-history | b33b9e0 |
| L13 | La calidad se calcula con la pérdida entre lecturas y el RTT del par seleccionado. | calls/ice-quality-camera | a5147e8 |
| L20 | `/api/calls/ice` anuncia el tiempo real que les queda a las credenciales. | calls/ice-quality-camera | a5147e8 |
| L21 | Usuario coturn por cuenta, con etiqueta HMAC y nunca la dirección. | calls/ice-quality-camera | a5147e8 |
| L28 | La ruta ICE exige sesión por sí misma (`requireWallet`). | guarda de fuente | a5147e8 |
| L31 | Con «cámara apagada» no se abre la cámara al empezar. | calls/ice-quality-camera | a5147e8 |
| W08 | Los movimientos reconstruidos conservan la hora en que este dispositivo los vio por primera vez. | payments/wallet-fase2 | c924303 |
| W09 | Como máximo 3 remitentes por contacto y 200 en total se registran en el PXE. | payments/wallet-fase2 | c924303 |
| W17 | Un recibo minado solo cuenta como liquidado si dice que tuvo éxito; si no se sabe, sigue esperando con aviso. | payments/wallet-fase2 | c924303 |
| W18 | La actividad guardada se valida al leerla. | payments/wallet-fase2 | c924303 |
| W24 | Un pago desde el chat enviado pero sin confirmar se anuncia como pendiente con su hash, y la solicitud deja de ser pagable. | payments/wallet-fase2 (error y hash; el modal con guarda de fuente) | c924303 |
| W25 | El chat solo paga la dirección cuya huella se confirmó; si cambió, no se envía nada. | payments/wallet-fase2 | c924303 |
| W21 | Antes de enviar se lee el Fee Juice si la lectura tiene más de 10 s. Nunca se decide con 0 por falta de dato. | guarda de fuente | 922936e |
| W30 | Si la cantidad no es válida, no se muestra el QR de cobro y se explica por qué. El token queda fijado. | guarda de fuente | 922936e |

## Tests existentes adaptados

- optimistic-send: ahora usa horas realistas para D07.
- chat-motion: sigue el nombre `placeInto`.
- call-boards-164-180: sigue a L31.
- rate-limit-scale: añade un mock de `requireWallet` para L28.
- receive-activity-and-scan y payment-message: siguen a W09.

## Siguen pendientes

- L01/T1, L19, W11 y W22: necesitan una decisión o una dependencia (ver fase 1).
- L18: preparado, sin activar.
- D04, D19, D26, D27, D30, D36, L22, L29, L32, W07, W10, W12, W15, W16, W19, W20, W23, W26, W27 y W28: no se han empezado. Varios necesitan diseño: cifrado por cuenta (T9), relay sin aviso (T1), un borrador de pago inmutable completo (T7) y migraciones con tu aprobación (D27).

## Evidencia

El shim ahora carga también los módulos JSON, así que se ejecutan más archivos que en el informe de la fase 1. Por eso se repitieron las tres líneas base con el mismo shim:

| Código | Pasan | Fallan | No cargan |
|---|---|---|---|
| main | 1660 | 58 | 84 |
| fase 1 | 1746 | 58 | 84 |
| fase 2 | 1818 | 58 | 84 |

- Los 58 fallos son los mismos en los tres.
- Entre la fase 1 y la fase 2, los únicos archivos que cambian son los 8 de test nuevos, todos en verde.
- Ningún test que pasaba ha dejado de pasar.
- Otros resultados:
  - i18n coverage 6/6, sin traducciones pendientes.
  - check:copy y check:patterns pasan.
  - tsc parcial sobre los 32 archivos cambiados: los errores nuevos solo vienen del entorno, porque aquí no están `@types/node` ni los tipos de Next (`node:crypto`, y el `walletAddress` que no se estrecha porque `NextResponse` es `any`; el mismo caso ya existía en la ruta de la cola en main).
- Pendiente de verificar en tu entorno: vitest real (sobre todo los archivos que el shim no carga y las guardas de fuente), `tsc --noEmit`, `next build`, eslint y pruebas en dispositivo.

---

# Rebase sobre main c63b320 — 18-Dic-2026

Main había incorporado los arreglos del primer prompt (A, B, C) después de `aff1b2e`. Las dos fases se han rebasado encima de `c63b320`, y los solapamientos se resolvieron así:

- **B23 (main) y L04 (esta rama).** Las dos reconstruían PeerJS al cambiar «Ocultar mi IP». Queda L04, que además impide empezar una llamada con un peer creado con otra política. Sin esto, PeerJS se reconstruía dos veces.
- **B34 (main) y L03 (esta rama).** Una sola regla para decidir si una señal es de la llamada actual: `signalBelongsToCall` de main, que tiene en cuenta la diferencia de reloj, tanto en el stream como en el historial. Se retira `callSessionAtRef`. El lector único de señales (L15) se mantiene.
- **B05 (main) y L27 (esta rama).** La oferta se valida antes de sonar (L27) y el id de PeerJS se asigna como lo hace main.
- **Combinados con los cambios de main:**
  - `lib/wallet/callHistory.ts`: se conservan B13 (`MAX_CALL_RECORDS`) y B14 (`collapseCallRecords`), y se añaden L16, L17, L26 y L33.
  - `own-installations`: primero sincroniza y busca DMs conocidos (A04, main), después pagina con cursor (D01).
  - `WalletSheets`: usa `cleanAmount` de main junto con W30.
- Los diccionarios de i18n se fusionaron: se conservan los textos de main y se añaden las claves nuevas.
- Para que tres tests de main (`call-fixes-2026-12-18`, `ice-config`, `call-boards-162-165-176`) sigan el código fusionado se ajustaron sus guardas de fuente. No se quitó ninguna aserción sin poner otra equivalente.

Evidencia con el mismo shim:

| Código | Pasan | Fallan | No cargan |
|---|---|---|---|
| main c63b320 | 1714 | 58 | 84 |
| esta rama | 1872 | 58 | 84 |

- Los 58 fallos son los mismos en los dos.
- Las únicas diferencias por archivo son los 16 archivos de test nuevos, todos en verde.
- check:copy, check:patterns e i18n coverage pasan.
