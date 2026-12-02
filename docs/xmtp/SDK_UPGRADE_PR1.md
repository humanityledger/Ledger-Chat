# PR-1 (B3): subir el Browser SDK de XMTP y activar el historial nativo

Estado: 2 de diciembre de 2026. El código de Ledger Chat ya está preparado:

- `lib/sync/device-sync-service.ts` detecta en tiempo de ejecución `sendSyncRequest`, `syncAllDeviceSyncGroups` y `processSyncArchive`, y solo los usa si el flag incluye la cuenta.
- `scripts/xmtp/check-sdk.mjs` comprueba de forma estática que el SDK instalado tiene todo lo que la app llama.

**PR-1 consiste en subir la dependencia, pasar el control y desplegar por fases. No hay que escribir lógica de sincronización nueva.**

Bloqueo: hace falta una sesión con acceso a npm para regenerar `package-lock.json`. No se puede editar a mano porque lleva los hashes de integridad.

## 1. Qué dice XMTP (fuentes en §8)

- El *history sync* es manual. Tras crear el cliente en una instalación nueva se llama a `client.sendSyncRequest()`. Otra instalación de la misma inbox, **en línea**, responde con un archivo cifrado a través del servidor de historial (`historySyncUrl`).
- Para el control manual existen `sendSyncArchive`, `processSyncArchive(pin?)` y `syncAllDeviceSyncGroups()`. Este último sustituye a `preferences.sync()`.
- Hay un límite de **10 instalaciones activas por inbox** y de 256 actualizaciones de inbox. Ledger Chat ya revoca las más antiguas (`revokeXMTPInstallations`) y lo cuenta como `installations_revoked`.
- Browser SDK 6.0.0 pasó los tipos de mensaje a enums (`GroupMessageKind`, `DeliveryStatus`). En la tabla de versiones, 7.0.0 aparece junto a los SDK móviles que hicieron manual el history sync.

## 2. Cambios incompatibles relevantes y cómo ya los cubre el código

| Área | Riesgo con el SDK nuevo | Cobertura |
|---|---|---|
| Tipo de mensaje | `kind` pasa de cadena a enum | Las comparaciones aceptan cadena, `1` y el `contentType.typeId` (`lib/xmtp/client.ts`, `lib/xmtp/groups.ts` y, desde B3, `LedgerChatV2.tsx`) |
| Estado de entrega | `deliveryStatus` pasa a enum | Se compara con número y con cadena (`lib/xmtp/groups.ts`, `lib/xmtp/client.ts`, `LedgerChatV2.tsx`). `check-sdk.mjs` imprime los valores reales del enum para confirmarlo |
| Historial | Pasa a ser manual | `startHistory()` / `pullHistory()`, una vez por instalación y reanudable |
| `preferences.sync()` | Obsoleto | No se usa. El servicio llama a `syncAllDeviceSyncGroups` si existe |
| Instalaciones | Límite de 10 | Revocación estática de las antiguas al crear el cliente |
| SSE (fase 3) | Ninguno: el stream de eventos no usa el SDK | — |

## 3. Pasos exactos (una sola PR, sin otros cambios)

```bash
git checkout -b claude/pr1-xmtp-sdk main
npm view @xmtp/browser-sdk versions --json | tail -5     # elegir la última estable ≥ 7.0.0
npm install @xmtp/browser-sdk@<x.y.z> --save-exact
node scripts/xmtp/check-sdk.mjs --require-native         # debe salir 0
node scripts/xmtp/check-sdk.mjs --json > docs/evidence/simultaneity/b3-sdk.json
node node_modules/typescript/bin/tsc --noEmit             # arreglar solo los errores de tipos
npx vitest run test/unit/xmtp test/unit/sync test/unit/events test/unit/communities test/unit/flags --reporter=dot
git add package.json package-lock.json docs/evidence/simultaneity/b3-sdk.json && git commit
```

En la descripción de la PR, anotar:

- la versión elegida;
- la de `@xmtp/wasm-bindings` que arrastra (`npm ls @xmtp/wasm-bindings`);
- los valores de los enums que imprime `check-sdk.mjs`.

Si `check-sdk.mjs` sale con 1, **no se fusiona**: falta una función que la app usa.

### Tests de regresión obligatorios

| Test | Qué protege |
|---|---|
| `test/unit/xmtp/*` | Cliente, DM, grupos, revocación, cobertura propia |
| `test/unit/sync/*` | Canal device-sync, servicio, tres dispositivos, frontera con Aztec |
| `test/unit/events/*` | Stream de eventos (no depende del SDK, pero comparte la pantalla del chat) |
| `test/unit/communities/*` | Cola de bienvenida y acceso garantizado |
| `test/unit/xmtp/check-sdk.test.ts` | El propio control |
| Suite completa en CI | Sin fallos nuevos respecto a `main` |

## 4. Despliegue por fases (flag con porcentaje)

`NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC` acepta tres tipos de valor (`lib/flags/rollout.ts`):

- `1`: todos;
- `N%`: un N % estable de las inboxes, con todos los dispositivos de una persona juntos;
- cualquier otro valor: nadie.

Es una variable de build, así que cada cambio necesita redeploy.

| Fase | Valor | Duración mínima | Para avanzar |
|---|---|---|---|
| 0 | sin valor | 24 h tras el despliegue del SDK | `sdk_native` > 0; `send_failed`, `stream_failed` y `receive_unresolved` sin subir |
| 1 | `5%` | 24 h | `history_failed` / `history_sent` < 5 %; ningún informe de chats perdidos |
| 2 | `25%` | 48 h | Lo mismo, y `full_lt2s + full_lt8s` ≥ 95 % de `full_*` |
| 3 | `1` | — | Validación B4 (`docs/sync/TWO_DEVICE_VALIDATION.md`) en verde |

## 5. Validación con dos dispositivos

Se hace con el protocolo de B4 (`docs/sync/TWO_DEVICE_VALIDATION.md`), pasos V7 y V8. En resumen:

- **Móvil nuevo con el PC abierto:** chats en < 8 s e historial antiguo en < 2 min.
- **Con el PC cerrado:** los chats aparecen y el historial antiguo no. Al abrir el PC, el historial llega en < 2 min.

## 6. Vuelta atrás (ensayarla en staging antes de la fase 1)

| Problema | Acción | Efecto |
|---|---|---|
| El historial nativo falla o tarda | Flag sin valor o `0`, y redeploy | Queda el camino de siempre (`bootstrap` y `cover`); nada se pierde |
| El SDK nuevo rompe el envío o la recepción | Revertir la PR de PR-1 y redeploy | El SDK vuelve a 5.2.0. Las bases locales creadas por el SDK nuevo pueden no abrirse con el antiguo; en ese caso el cliente crea una instalación nueva, que cubren `bootstrap` y `cover` |

## 7. Qué no cambia

- El servidor de Ledger Chat sigue sin ver contenido ni montos.
- El PXE de Aztec, las claves y los vínculos G7 no pasan por XMTP (`test/unit/sync/aztec-boundary.test.ts`).

## 8. Fuentes

- XMTP, *History sync*: https://docs.xmtp.org/chat-apps/list-stream-sync/history-sync
- XMTP, *Identity* (límite de 10 instalaciones): https://docs.xmtp.org/protocol/v3/identity
- XMTP, *Manage inboxes* (256 actualizaciones): https://docs.xmtp.org/inboxes/manage-inboxes
- Notas de versión de xmtp-js (6.0.0, enums) y libxmtp (tabla de versiones, Browser 7.0.0): https://github.com/xmtp/xmtp-js/releases, https://github.com/xmtp/libxmtp/releases
