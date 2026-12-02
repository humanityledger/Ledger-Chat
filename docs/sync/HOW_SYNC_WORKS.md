# Cómo funciona la sincronización entre dispositivos (guía para desarrolladores)

Estado: 2 de diciembre de 2026. Para qué y por qué: `docs/architecture/MULTI_DEVICE_INTEGRATION.md`. Qué falta y cómo se cierra: `docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md`.

## 1. Cuatro capas que no se mezclan

| Capa | Qué lleva | Por dónde | Código |
|---|---|---|---|
| 1. Conversaciones | Mensajes, reacciones, ediciones, borrados, recibos de leído hacia el interlocutor, escritura | XMTP (MLS), a **todas** las instalaciones de cada miembro | `lib/xmtp/*`, stream en `LedgerChatV2.tsx` |
| 2. Estado propio entre mis dispositivos | Leído (`read:`), archivado, silenciado, chats borrados, contactos, favoritos de llamadas, ajustes | Canal device-sync de XMTP (LWW), en ráfaga cada 1,5 s durante 45 s tras un cambio | `lib/sync/runtime.ts`, `lww.ts`, `syncBridge.ts` |
| 3. Avisos del servidor | "Algo cambió, vuelve a preguntar": `devkey`, `contacts`, `inbox`, `settings`, `welcome` | SSE `/api/chat/events` (fase 3, flag) o los sondeos de siempre | `lib/events/*`, `hooks/useUserEvents.ts` |
| 4. Dinero (Aztec) | Cuenta, notas, pagos, G7, Fee Juice | PXE propio de cada dispositivo ↔ cadena. **Nunca** por las capas 1–3 | `lib/aztec/*` |

## 2. Un dispositivo nuevo, paso a paso

1. `/connect`: ZKPassport ya hecho. El dispositivo antiguo aprueba la device key; el aviso le llega por el evento `devkey`, o en ≤ 30 s por sondeo.
2. `Client.create` crea una **instalación XMTP nueva** de la misma inbox. Si la inbox está en 10/10, se revocan las más antiguas (`revokeXMTPInstallations`).
3. `useOwnDevicesCoverage` → `DeviceSyncService`:
   - `bootstrap(peers)`: un DM con cada contacto de `/api/chat/contacts`; XMTP lo une al DM existente y la lista de chats aparece.
   - `cover()`: cada 20 s mientras falte algo y cada 2 min en reposo. Añade mis otras instalaciones a cada grupo y manda una señal oculta a los DM.
   - `startHistory()`: solo con `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC=1` y un SDK con `sendSyncRequest`. Pide el historial una vez y procesa el archivo.
4. Los dispositivos antiguos abiertos descubren la instalación nueva por el canal device-sync y ejecutan `cover()` al momento (`runtime.ts`, `consumeDiscovery`).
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

1. En el móvil, `localStorage.setItem('hl.debug.sync','1')` y recargar. En la consola, buscar `[hl-sync] boot` (contactos abiertos) y `[hl-sync] full` (todo cubierto).
2. ¿El chat es un grupo? Hace falta un miembro en línea, o el PC abierto, para que `cover` añada el móvil. Abrir el PC y esperar ≤ 20 s.
3. ¿Es un DM con alguien que no está en `/api/chat/contacts`? `bootstrap` solo conoce la lista del servidor: el chat aparece cuando llega un mensaje, o con `cover` desde el PC.
4. ¿Faltan mensajes antiguos? Es el riesgo residual R1 (`SIMULTANEITY_CLOSURE_PLAN.md` §6): hace falta el SDK nuevo, el flag y otro dispositivo en línea.
5. Mirar `/api/status/alpha` → `sync.counts`: muchos `cover_missing` sin `full_*` indican que la cobertura no termina.

## 6. Tests que tocar al cambiar algo

| Cambio | Tests |
|---|---|
| Cadencias o sondeos | `test/unit/scale/polling-budget.test.ts`, `test/unit/scale/load-test-spec.test.ts` |
| Servicio o cobertura | `test/unit/sync/device-sync-service.test.ts`, `test/unit/xmtp/own-installations.test.ts`, `test/unit/sync/three-devices.test.ts` |
| Stream de eventos | `test/unit/events/event-channel.test.ts` |
| Telemetría | `device-sync-service.test.ts` (lista de códigos), `test/unit/sync/aztec-boundary.test.ts` |
| Cualquier import nuevo en sync o eventos | `aztec-boundary.test.ts` (no puede importar Aztec) |

## 7. Sonda de latencia entre dos dispositivos (B4)

`lib/sync/latency-probe.ts` funciona solo con `hl.debug.sync = 1`, y en los dos dispositivos. Manda un `__SIGNAL_PROBE__` de ida y vuelta por el grupo device-sync propio y mide el viaje completo con un solo reloj. Así no influye la diferencia de hora entre dispositivos; la latencia de un sentido es la mitad.

En la consola: `await hlSyncProbe.run(20)` y `hlSyncProbe.evidence('<par>', 'new')`. Los tiempos exactos de `boot` y `full` se guardan solo en esa pestaña (`globalThis.__hlSyncTimings`) y nunca se envían.

Protocolo completo: `docs/sync/TWO_DEVICE_VALIDATION.md`.
