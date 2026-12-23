# Verificación — 100 errores de chats, llamadas y private wallet (18-dic-2026)

Rama `claude/dedupe-chat-list` sobre `main` `aff1b2e`. Catálogo y soluciones:
`docs/plan/PROMPT_100_ERRORES_2026-12-18.md`. **Nada de esto está probado en un dispositivo
todavía**: todo lo que sigue es evidencia de código y de tests unitarios.

## Resumen

| | Casos |
|---|---|
| Corregidos con test (3 de ellos de otra forma que la del prompt: A16, C08 y B34/B35 por tiempo) | 85 |
| Corregidos en parte (se explica qué falta) | 5 |
| Revisados: no eran un error o se mantiene a propósito | 4 |
| Sin hacer | 6 |

Commits: `6f0e76a` (A01–A03), `8c5c418` (A04–A07), `b62b3bf` (C01–C29), `bbec44d` (B01–B35),
`e1dd4db` (A08–A36 y traducciones), y el commit de este informe.

## Evidencia

- Tests nuevos: `test/unit/xmtp/own-installations.test.ts` (2 casos nuevos),
  `test/unit/aztec/wallet-fixes-2026-12-18.test.ts`, `test/unit/calls/call-fixes-2026-12-18.test.ts`,
  `test/unit/chat/chat-list-fixes-2026-12-18.test.ts`, más `chat-order.test.ts`.
- `vitest run test/unit`: 4.531 en verde. Fallan 6 ficheros que **ya fallan igual en `main`**
  (comprobado en un worktree de `aff1b2e`): `chat/peer-profiles`, `chat/delete-vs-block`,
  `g8/g8-server`, `moderation/moderation-and-support`, `personhood/multi-document`,
  `design/protected-surfaces`.
- `design/protected-surfaces`: en `main` ya difieren `ZkWalletPanel.tsx`, `walletLogic.ts` y falta
  `useOxideActivity.ts`. Estas correcciones cambian además la **lógica** (no el diseño ni las
  animaciones) de `WalletActivity.tsx`, `WalletSheets.tsx`, `OxideDeposit.tsx` y `OxideExit.tsx`.
  No he vuelto a grabar la referencia: **necesita el visto bueno del operador**
  (`node scripts/design/protected-surfaces.mjs --write`).
- `tsc --noEmit`: mismo número de errores que `main` (todos del cliente de Prisma sin generar; uno
  nuevo de la misma clase en `app/api/chat/contacts/route.ts`, por la llamada `updateMany`).
- `check:patterns` y `check:copy`: en verde. `check:chrome`: 2 avisos en fixtures e2e que no son de
  este trabajo.
- Traducciones es/de/ru/zh para cada texto nuevo (`test/unit/i18n` en verde).

## Estado por caso

### A. Lista de chats (36)

| Caso | Estado |
|---|---|
| A01–A07, A09–A15, A17–A23, A26–A30, A33–A36 | Corregido con test |
| A16 | Corregido de otra forma: los chats sin mensajes en este dispositivo siguen en la lista (en un dispositivo nuevo son casi todos) y dicen «Aún no hay mensajes en este dispositivo» en vez de quedar vacíos |
| A08 | En parte: la etiqueta ya no se traduce. Que la app suba cada contacto a la libreta del servidor sigue igual: **decisión de producto para el operador** |
| A24 | Sin hacer (chat abierto en pestaña oculta cuenta como leído) |
| A25 | Sin hacer (filtro Pagos por último mensaje) |
| A31 | Sin hacer (ticks solo en chats cargados) |
| A32 | Revisado: los efectos dentro de los actualizadores son idempotentes (escritura que sobrescribe, POST deduplicado); sin cambio |

### B. Llamadas (35)

| Caso | Estado |
|---|---|
| B01–B13, B15, B17, B19, B21, B23, B24, B27, B28, B30, B32–B35 | Corregido con test |
| B14 | En parte: Llamadas muestra una fila por llamada (se unen registros de varios dispositivos); cada dispositivo sigue guardando el suyo hasta tener `callId` (S5) |
| B18 | En parte: la llamada recibida estando ocupado queda como perdida con aviso; el que llama no recibe «ocupado» (cambio de protocolo) |
| B20 | En parte: el tono pide `resume()`; si el navegador no deja sonar sin un toque, avisa la notificación del sistema (B21) y la vibración |
| B31 | En parte: avisa si se pierde el micrófono o la cámara; no lo recupera solo |
| B34, B35 | Corregidos por tiempo (señal anterior al inicio de la llamada, con tolerancia de reloj de 5 s en el mismo reloj y 120 s entre dispositivos). El `callId` en las señales (S5) sigue pendiente |
| B22 | Revisado: ya estaba resuelto (las credenciales TURN se renuevan con `refreshIce`) |
| B26 | Revisado: se mantiene a propósito (pocos servidores ICE = conexión más rápida; el comentario del código lo decide así) |
| B16, B25, B29 | Sin hacer: necesitan cambio de protocolo o de arquitectura (`callId`; id de PeerJS por instalación; señal de fallo propia) |

### C. Private wallet (29)

| Caso | Estado |
|---|---|
| C01–C07, C09–C24, C26–C29 | Corregido con test |
| C08 | Corregido de otra forma: la invitación se sigue publicando antes de financiar (así el otro tiene el secreto antes de que se bloquee dinero); si la financiación falla, el chat lo dice |
| C25 | Revisado: el importe que se paga de una factura va redondeado a 2 decimales (`lib/zk/zkInvoice.ts:116`); sin cambio |

## Pendiente de prueba en dispositivo

Las 10 pruebas de §6 del prompt, en este orden: dispositivo nuevo (Redmi) y tres dispositivos
nuevos seguidos (A04); llamada cruzada A→B con C llamando (B05); colgar durante permisos (B03);
llamada con la pestaña en segundo plano en iPhone y Android (B20, B21); cerrar la pestaña en la
llamada (B30); pegar «1,000.50» en Enviar (C01); solo recibir con unshield, acuerdo y Oxide (C03,
C07, C29); retiro del portal con red lenta (C05); doble toque en Confirmar (C17).

Los chats ya duplicados en el servidor de XMTP no desaparecen: la lista los une (una fila por
persona) y desde ahora no se crean más.
