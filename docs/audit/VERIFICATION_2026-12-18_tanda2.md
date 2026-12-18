# Verificación — 100 errores nuevos (2.ª tanda), fase 1 — 18-Dic-2026

Rama `claude/tanda2-fase1`, desde main `aff1b2e`. Sin push ni PR (Stefan no lo ha pedido).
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

Los receptores ya leen la forma v2 (`__CALL_<TYPE>__:v2:<callId>:<createdAtMs>…`) y usan createdAtMs para la edad de la señal. El emisor sigue enviando solo la forma legacy, porque los clientes antiguos comparan decline y hangup por igualdad exacta. Activar el envío exige un despliegue coordinado, y lo decide Stefan.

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

## Pendiente de verificar en el lado de Stefan

- `vitest run` completo con las dependencias reales, sobre todo los archivos .tsx que el shim no carga.
- `tsc --noEmit` completo, `next build` y eslint.
- Pruebas en dispositivo: los 11 casos del prompt (llamada con cambio de política ICE a mitad, contestar sin micrófono, cola offline con dos pestañas, silencio temporal en otro dispositivo, tarjeta de cobro incoherente, envío no confirmado).
