# Arquitectura integrada: multidispositivo, evolución del protocolo y escala a 200.000 personas

Estado: 2 de diciembre de 2026. Responde a los tres prompts del 2 de diciembre (investigación multidispositivo MLS/XMTP, evolución del protocolo alineada con Aztec, arquitectura de integración). Las afirmaciones sobre el código remiten a archivos de este repositorio; las afirmaciones sobre XMTP y Aztec remiten a §10.

> **Actualización, 2 de diciembre de 2026 (noche).** Los objetivos de latencia se endurecen a los del plan de cierre (`docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md` §4): todos los chats en un dispositivo nuevo en **p95 < 8 s**, y mensajes entre dispositivos en p50 < 2 s y p95 < 3 s. La telemetría tiene un tramo nuevo de 8 s.
>
> Estado de las fases:
> - **0:** hecha (#369, #371).
> - **1:** código listo (#372); falta subir el SDK (`docs/xmtp/SDK_UPGRADE_PR1.md`).
> - **3:** implementada detrás de `NEXT_PUBLIC_EVENTS_SSE` (#373); rollout por porcentaje y cierre B3–B8 en `SIMULTANEITY_CLOSURE_PLAN.md`.
> - **4:** especificación ejecutable (`docs/ops/LOAD_TEST_40K.md`).
>
> Guía para desarrolladores: `docs/sync/HOW_SYNC_WORKS.md`.

Código que acompaña este documento:

- `lib/sync/device-sync-service.ts`: el `DeviceSyncService`.
- `lib/sync/telemetry-codes.ts`: los códigos de telemetría anónima.
- `app/api/chat/sync-report/route.ts`: la ruta de informes.
- PR "scale: cut per-tab polling": el presupuesto de peticiones (`docs/SCALABILITY_PLAN.md` §6).

## 1. Hechos de partida (verificados)

| Hecho | Fuente |
|---|---|
| La app usa `@xmtp/browser-sdk` 5.2.0. Tiene `Group.addMembers`, `conversations.syncAll` e `inboxState`. No tiene `sendSyncRequest`. Un DM solo añade una instalación nueva antes de un envío. | `package.json`; comprobado en el bundle el 1 dic (resumen de la sesión). |
| Hoy la sincronización entre dispositivos es: (1) bootstrap, en el que un dispositivo nuevo abre un DM con cada contacto del servidor y XMTP lo une al DM existente; (2) cobertura, que añade cada instalación propia a cada grupo y envía una señal oculta a los DM. | `lib/xmtp/own-installations.ts`, `hooks/useOwnDevicesCoverage.ts` |
| Los mensajes anteriores a la existencia de un dispositivo no llegan a ese dispositivo. MLS no da claves de épocas pasadas a una instalación nueva. Es la función de *history sync*. | Documentación de XMTP sobre cursores e history sync (§10) |
| En los SDK actuales de XMTP, el *history sync* es **manual**. Se llama a `client.sendSyncRequest()` tras crear el cliente en una instalación nueva, y hace falta otra instalación de la misma inbox **en línea** para que responda con un archivo cifrado. Hay `sendSyncArchive`, `processSyncArchive(pin?)` y `syncAllDeviceSyncGroups()`. El servidor de historial se cambia con `historySyncUrl`. La tabla de versiones de libxmtp lista Browser SDK 7.0.0 (marzo de 2026) junto a los SDK móviles que hicieron este cambio. | §10 [1] [2] [3] |
| Aztec: Tierra (Alpha V6) está en mainnet desde el 3 de noviembre de 2026. La app fija `@aztec-labs/accounts` 6.0.0. | §10 [4]; `package.json` |
| Cada dispositivo tiene su propio PXE (almacén OPFS cifrado con una clave derivada de la raíz de la cuenta). La misma raíz, venga de la firma de la wallet o de la passkey, da siempre la misma cuenta Aztec. | `docs/ACCOUNT_MODEL.md` §1–2 |

Consecuencia: el plan de PR-1 llamaba "SDK 8" al salto de SDK. Lo que importa es la primera versión del Browser SDK con `sendSyncRequest` y archivos. PR-1 debe fijar la última versión publicada en el momento de actualizar y comprobar estos métodos en su bundle, como se hizo con la 5.2. El `DeviceSyncService` ya detecta la función en tiempo de ejecución (`typeof client.sendSyncRequest === 'function'`) en lugar de suponerla.

## 2. Prompt 1: opciones multidispositivo

| Opción | Qué hace | Chats nuevos en un dispositivo nuevo | Mensajes antiguos | Coste y riesgo | Decisión |
|---|---|---|---|---|---|
| **A. Bootstrap y cobertura MLS** (hoy) | DM con cada contacto y `addMembers` de las instalaciones propias. | Segundos (se mide con `full_*`). | No | Ya en producción; carga baja. | **Mantener** |
| **B. History sync nativo de XMTP** | `sendSyncRequest()`; otro dispositivo propio responde con un archivo cifrado vía servidor de historial. | Igual que A. | **Sí**, si otro dispositivo está en línea. | Salto de SDK (cambios incompatibles en tipos de mensajes desde la 6.0). El archivo pasa cifrado por el servidor de historial, que puede ser propio. | **Adoptar en PR-1**, detrás de `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC` |
| **C. Copia de seguridad cifrada propia** | El navegador exporta el historial cifrado con una clave de la cuenta y el servidor de Ledger Chat lo guarda. | Igual que A. | Sí, sin otro dispositivo en línea. | Guardamos texto cifrado de chats: nueva superficie legal (OD-8) y de seguridad; duplica B. | **No ahora**. Se reconsidera si B falla por falta de dispositivos en línea. |
| **D. Relevo P2P entre dispositivos propios (WebRTC)** | Los dispositivos se pasan el historial directamente. | Igual que A. | Sí, si ambos están en línea. | Reimplementa lo que hace B, con NAT y TURN de por medio. | **Rechazar** |

Presupuesto de latencia, medido con la telemetría de este PR (§6, fase 0):

| Medida | Código | Objetivo p95 |
|---|---|---|
| Un dispositivo nuevo abrió DM con todos sus contactos | `boot_*` | < 8 s (antes < 30 s) |
| Un dispositivo nuevo está en todas las conversaciones | `full_*` | < 8 s (antes < 30 s; los grupos necesitan un miembro en línea) |
| Un mensaje enviado en el PC aparece en el móvil abierto | (stream; sin código nuevo) | p50 < 2 s, p95 < 3 s |
| Historial antiguo (opción B) | `history_*` | Solo se cuenta envío o fallo; la duración depende del otro dispositivo |

## 3. Prompt 3: modelo unificado de cuenta y dispositivo

```
Persona ──(ZKPassport, una vez)──▶ Human ID ──▶ Cuenta (dirección de wallet o cuenta passkey G8)
                                                   │
                         ┌─────────────────────────┼─────────────────────────┐
                    Dispositivo 1             Dispositivo 2             Dispositivo n
                    hl_session                hl_session                …
                    device key (G8)           device key (G8)
                    instalación XMTP          instalación XMTP
                    PXE local (OPFS)          PXE local (OPFS)
```

| Estado por dispositivo | Se crea | Se sincroniza entre dispositivos | Se revoca |
|---|---|---|---|
| Sesión `hl_session` | Inicio de sesión (wallet o passkey) | No. Una por dispositivo. | Cerrar sesión; caduca. |
| Device key G8 | Aprobación desde un dispositivo existente (`DeviceKeyApprover`, QR o invitación) | El registro cifrado está en `DeviceKeyRecord`; el servidor no puede abrirlo. | Borrar el registro. |
| Instalación XMTP | `Client.create` en el dispositivo | Conversaciones: bootstrap y cobertura (A); historial: B | Revocación de instalaciones del SDK (comprobar su firma en PR-1 antes de usarla). |
| PXE de Aztec | Primera apertura de la wallet en el dispositivo | **No se copia.** Cada PXE deriva las mismas claves y redescubre las notas desde la cadena. | Borrar el almacén local. |
| Ajustes | `lib/settings/schema.ts` | Canal device-sync de XMTP más la copia del servidor (`/api/chat/settings`) | — |
| Vínculos G7 con contactos | Prueba firmada por cuenta | La prueba está ligada a la cuenta (sal pública), no al dispositivo, y se vuelve a verificar en cada pago. Un dispositivo nuevo no necesita un vínculo nuevo. | — |

Regla de alineación con Aztec: **nada del PXE ni de las claves Aztec viaja por XMTP ni por el servidor.** XMTP sincroniza conversaciones; Aztec sincroniza saldos desde la cadena. Lo único que comparten es la raíz de la cuenta, y nunca sale del dispositivo (`docs/ACCOUNT_MODEL.md` §1).

### 3.1 Interfaz `DeviceSyncService` (en el código)

```ts
interface DeviceSyncService {
  capabilities(): { coverage: boolean; bootstrap: boolean; nativeHistorySync: boolean };
  bootstrap(peers: readonly string[]): Promise<number>;   // DM con cada contacto del servidor
  cover(): Promise<CoverResult>;                           // todas mis instalaciones en todas las conversaciones
  requestHistory(): Promise<'sent' | 'unsupported' | 'disabled' | 'failed'>; // history sync nativo (B)
}
```

`useOwnDevicesCoverage` ya pasa por el servicio. Cuando PR-1 suba el SDK, `requestHistory()` se llama una vez tras el primer `bootstrap` en un dispositivo nuevo, si el flag está activo. Ninguna otra parte del chat cambia.

### 3.2 Flujos de extremo a extremo

1. **Móvil nuevo por QR.** /connect → ZKPassport ya hecho → el PC aprueba la device key → el móvil crea su instalación XMTP → `bootstrap` (lista de chats en segundos) → anuncio `devices` a la misma cuenta (2 dic. 2026) → `cover` al momento desde cualquier dispositivo propio abierto, también en segundo plano → (B) `requestHistory` → la wallet abre su PXE y redescubre las notas.
2. **Mensaje en el PC, visible en el móvil.** Envío MLS a todas las instalaciones del grupo. El móvil abierto lo recibe por stream; el cerrado, en el siguiente `syncAll`.
3. **Pago en el móvil, visible en el PC.** La transacción Aztec sale del PXE del móvil. El PC ve el cambio de saldo al sincronizar su PXE, y el mensaje de pago del chat le llega por XMTP como cualquier otro.
4. **Comunidad.** Un miembro nuevo entra por la cola de bienvenida (Redis). Sus otros dispositivos entran por `cover` (`addMembers`). Desde el 2 dic. 2026 el aviso `welcome` llega también a los dispositivos de la propia persona, y quien lo oye sincroniza solo esa comunidad. Detalle y tiempos: `docs/sync/HOW_SYNC_WORKS.md` §6.

## 4. Prompt 2: evolución del protocolo alineada con Aztec

| Brecha | Hoy | Siguiente paso | Fase |
|---|---|---|---|
| Historial antiguo en un dispositivo nuevo | No llega | History sync nativo (B) | 1 |
| Medir la sincronización | Sin datos | Telemetría anónima por tramos | 0 (hecho) |
| Carga de sondeos por pestaña | ≈ 0,49 pet./s | ≈ 0,18 pet./s | 0 (hecho) |
| Servidor de historial y nodos XMTP de terceros | XMTP Labs | Servidor de historial y backend XMTP propios (`docs/xmtp/SELF_HOSTED_MIGRATION.md`) | 2 |
| Sondeos restantes (avisos, contactos, presencia) | Temporizadores | Un canal de eventos por pestaña (SSE) | 3 |
| Re-sincronización del PXE en un dispositivo nuevo | Desde la cadena | Ninguno: es el diseño de Aztec. Solo se mide el tiempo hasta el primer saldo. | — |

## 5. Escala a 200.000 personas

200.000 personas registradas no son 200.000 pestañas abiertas a la vez. Con una concurrencia del 10–20 %, son 20.000–40.000 pestañas.

| Escenario | Pestañas abiertas | Antes (0,49 pet./s) | Después de la fase 0 (0,18 pet./s) |
|---|---|---|---|
| Uso normal | 20.000 | ≈ 9.800 pet./s | ≈ 3.600 pet./s |
| Pico | 40.000 | ≈ 19.600 pet./s | ≈ 7.200 pet./s |
| Todas a la vez | 200.000 | ≈ 98.000 pet./s | ≈ 36.000 pet./s |

Los mensajes, los pagos y las llamadas no pasan por estos temporizadores. En el peor caso, la fase 3 sustituye los sondeos restantes por un canal de eventos. La capa de datos (réplica de lectura `DATABASE_READ_URL`, PgBouncer, Redis) está descrita en `docs/SCALABILITY_PLAN.md` y `docs/JANUARY_SCALE_READINESS.md`.

## 6. Fases (una por PR, cada una con criterio de aceptación y vuelta atrás)

| Fase | Qué | Hecho cuando | Vuelta atrás |
|---|---|---|---|
| **0. Medir y aligerar** | Presupuesto de sondeos; `DeviceSyncService`; telemetría `sync` | `/api/status/alpha` muestra `sync.newDeviceFull.p50/p95`; test del presupuesto en verde | Revertir el PR; sin migraciones |
| **1. SDK con history sync** | PR-1: subir el Browser SDK; `requestHistory` tras `bootstrap`; flag apagado por defecto | Dos dispositivos reales: el nuevo muestra mensajes anteriores a su creación; `history_sent` > 0 y `history_failed` < 5 % | Apagar `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC`; si hace falta, revertir el SDK |
| **2. Historial y backend propios** | `historySyncUrl` propio; backend XMTP propio (M-fases) | El archivo de historial no pasa por terceros | `historySyncUrl` por defecto |
| **3. Canal de eventos** | SSE por pestaña para avisos, solicitudes y dispositivos | Sondeos < 0,05 pet./s por pestaña | Los temporizadores siguen en el código como respaldo |
| **4. 200k** | Réplicas, Redis dedicado, pruebas de carga | Prueba de carga a 40.000 pestañas sin errores 5xx | Escalar hacia abajo |

## 7. Conflictos y decisiones

- **Historial en el servidor (C) frente a privacidad.** Se decide B: el archivo va cifrado de dispositivo a dispositivo y el servidor de historial puede ser nuestro sin poder leerlo.
- **Presencia más lenta.** La ventana de "en línea" pasa a 60 s. Ocultar o cerrar la pestaña sigue avisando al instante, así que "en línea" no se queda colgado.
- **Telemetría frente a privacidad.** Solo códigos de una lista cerrada, por tramos, como máximo uno de cada tipo cada 10 minutos por pestaña, sin identificadores. Contadores por hora con TTL de 48 h.
- **"SDK 8".** El número no importa. Importan los métodos comprobados en el bundle de la versión elegida.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| El history sync necesita otro dispositivo en línea | `bootstrap` y `cover` siguen dando todos los chats; solo falta el historial antiguo hasta que otro dispositivo se abra. |
| Cambios incompatibles del SDK | PR-1 aislado y detrás de un flag; tests de los tipos de mensaje |
| Límite de instalaciones por inbox de XMTP | Revocar instalaciones viejas desde "Dispositivos" (PR-1, tras comprobar la API) |
| La telemetría se usa para rastrear | Lista cerrada de códigos, sin cuerpo libre, un límite por cuenta y minuto |
| La carga sigue alta con todas las pestañas abiertas | Fase 3 |

## 9. Comprobación manual (cuando haya dos dispositivos reales)

1. Abrir sesión en un móvil nuevo por QR: la lista de chats aparece en menos de 30 s y `/api/status/alpha` cuenta un `full_*`.
2. Enviar un mensaje desde el PC con el móvil abierto: aparece en menos de 2 s.
3. En la pestaña de red de una pestaña visible, a los 5 minutos: `device-key/pending` cada 30 s y `settings` como mucho cada 30 s.

## 10. Fuentes

1. XMTP, *History sync*: https://docs.xmtp.org/chat-apps/list-stream-sync/history-sync, y https://docs.xmtp.org/inboxes/history-sync
2. XMTP, *Sync conversations and messages*: https://docs.xmtp.org/chat-apps/list-stream-sync/sync-and-syncall
3. Notas de versión de XMTP (React Native 5.7.0 e iOS 4.10.0: history sync manual, `processSyncArchive`, `syncAllDeviceSyncGroups`; la tabla lista Browser 7.0.0): https://github.com/xmtp/xmtp-react-native/releases y https://github.com/xmtp/libxmtp/releases
4. The Block, "Ethereum Layer 2 Aztec gets Tierra V6 upgrade" (3 nov 2026): https://theblock.co/news/defi/2026-11-03-ethereum-l2-aztec-tierra-v6-upgrade-private-apps-432399
