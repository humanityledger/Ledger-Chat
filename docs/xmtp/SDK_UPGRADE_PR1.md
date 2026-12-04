# PR-1 (B3): subir el Browser SDK de XMTP y activar el historial nativo

Estado: 2 de diciembre de 2026. El código de Ledger Chat ya está preparado:

- `lib/sync/device-sync-service.ts` detecta en tiempo de ejecución `sendSyncRequest`, `syncAllDeviceSyncGroups` y `processSyncArchive`, y solo los usa si el flag incluye la cuenta.
- `scripts/xmtp/check-sdk.mjs` comprueba de forma estática que el SDK instalado tiene todo lo que la app llama, que los enums conservan los números que la app compara y que `package.json` y `package-lock.json` fijan la versión exacta.
- `scripts/xmtp/pr1-upgrade.mjs <x.y.z>` hace toda la PR-1 en un paso y dice GO o NO-GO.
- `lib/xmtp/message-kind.ts` reconoce los mensajes de control con el `kind` en cadena (5.x), con el enum (≥ 6) o solo con `contentType.typeId`.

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
| Tipo de mensaje | `kind` pasa de cadena a enum | `isControlKindOrType` (`lib/xmtp/message-kind.ts`), usado por `lib/xmtp/client.ts` y `lib/xmtp/groups.ts`, acepta la cadena en cualquier grafía, `1`, `contentType.typeId` y el id de tipo en cadena; `LedgerChatV2.tsx` comprueba los mismos `typeId` |
| Estado de entrega | `deliveryStatus` pasa a enum | Se compara con número y con cadena (`lib/xmtp/groups.ts`, `lib/communities/mls.ts`, `LedgerChatV2.tsx`). `check-sdk.mjs` falla si el enum instalado no tiene `Published = 1` y `Failed = 2` |
| Historial | Pasa a ser manual | `startHistory()` / `pullHistory()`, una vez por instalación y reanudable |
| `preferences.sync()` | Obsoleto | No se usa. El servicio llama a `syncAllDeviceSyncGroups` si existe |
| Instalaciones | Límite de 10 | Revocación estática de las antiguas al crear el cliente |
| SSE (fase 3) | Ninguno: el stream de eventos no usa el SDK | — |

## 3. Pasos exactos (una sola PR, sin otros cambios)

Desde la raíz del repositorio, en una sesión con npm (PowerShell o bash), con `main` actualizado y el árbol limpio:

```bash
git checkout main && git pull
node scripts/xmtp/pr1-upgrade.mjs --list                 # últimas versiones estables; elegir la última ≥ 7.0.0
node scripts/xmtp/pr1-upgrade.mjs <x.y.z> --dry-run      # muestra los pasos sin ejecutar nada
node scripts/xmtp/pr1-upgrade.mjs <x.y.z>                # los ejecuta y para en el primer NO-GO
```

El script no hace commit, push ni borra nada. Ejecuta, en este orden, lo mismo que se haría a mano:

```bash
npm install @xmtp/browser-sdk@<x.y.z> --save-exact --legacy-peer-deps
node scripts/xmtp/check-sdk.mjs --release --out docs/evidence/simultaneity/b3-sdk.json
node node_modules/typescript/bin/tsc --noEmit
npx vitest run test/unit/xmtp test/unit/sync test/unit/events test/unit/communities test/unit/flags test/unit/closure --reporter=dot
node scripts/closure/verify-evidence.mjs --json          # K1 tiene que salir PASS (el resto sigue PENDING: es normal)
```

`check-sdk.mjs --release --out` escribe `b3-sdk.json` de forma determinista: la misma instalación da el mismo archivo, byte a byte, sin rutas, fechas ni datos de la máquina. No se edita a mano.

### Criterios de go / no-go

| Paso | GO | NO-GO (no se fusiona) |
|---|---|---|
| Instalación | `npm install` sale con 0 | Conflicto de dependencias: probar la versión anterior de la misma serie |
| Control del SDK | `GO: the SDK passes the PR-1 gate` | Cualquier línea `NO-GO:`: falta una función que la app usa, un enum cambió de número (`DeliveryStatus.Published = 1`, `Failed = 2`, `GroupMessageKind.MembershipChange = 1`), falta el historial nativo, versión < 7.0.0, o `package.json` y `package-lock.json` no fijan exactamente la versión instalada |
| Tipos | `tsc --noEmit` sale con 0 | Errores de tipos: se arreglan en esta misma PR solo si son de llamadas al SDK; si no, NO-GO |
| Tests | Vitest sin fallos | Cualquier fallo |
| Verificador | `K1 PASS` | `K1 FAIL` con el motivo |
| Fase 0 en producción (24 h, flag sin valor) | `sdk_native` > 0; `send_failed`, `stream_failed` y `receive_unresolved` sin subir | Cualquiera de esos contadores sube: vuelta atrás (§6, fila 2) |

Un aviso `warning: found in JS but not declared in .d.ts` no bloquea, pero se revisa antes de fusionar.

Con GO, el script imprime los comandos de git. En la descripción de la PR se pega la salida del paso 2, que ya incluye:

- la versión elegida y la de `@xmtp/wasm-bindings`;
- los valores reales de los enums.

### Tests de regresión obligatorios

| Test | Qué protege |
|---|---|
| `test/unit/xmtp/*` | Cliente, DM, grupos, revocación, cobertura propia, reconocimiento de mensajes de control (`message-kind.test.ts`) |
| `test/unit/sync/*` | Canal device-sync, servicio, tres dispositivos, frontera con Aztec |
| `test/unit/events/*` | Stream de eventos (no depende del SDK, pero comparte la pantalla del chat) |
| `test/unit/communities/*` | Cola de bienvenida y acceso garantizado |
| `test/unit/flags/*` | Rollout por porcentaje (FNV-1a) |
| `test/unit/closure/*` | El verificador acepta el `b3-sdk.json` nuevo |
| `test/unit/xmtp/check-sdk.test.ts`, `pr1-upgrade.test.ts` | El propio control y el script de un solo paso |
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

| Problema | Acción exacta | Efecto |
|---|---|---|
| NO-GO en local, antes de la PR | `git checkout -- package.json package-lock.json`, borrar `docs/evidence/simultaneity/b3-sdk.json` y `npm ci --legacy-peer-deps` (el script imprime estos comandos) | Nada sale del equipo: un NO-GO local no es evidencia |
| El historial nativo falla o tarda (fases 1–3) | `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC` sin valor (o `0`) y redeploy | Queda el camino de siempre (`bootstrap` y `cover`); nada se pierde |
| El SDK nuevo rompe el envío o la recepción | `git revert <merge de PR-1>`, PR de revert y redeploy | El SDK vuelve a 5.2.0. Las bases locales creadas por el SDK nuevo pueden no abrirse con el antiguo; en ese caso el cliente crea una instalación nueva, que cubren `bootstrap` y `cover` |

Tras un revert, `b3-sdk.json` se mueve a `docs/evidence/simultaneity/superseded/` en el mismo PR: K1 vuelve a PENDING.

## 7. Qué no cambia

- El servidor de Ledger Chat sigue sin ver contenido ni montos.
- El PXE de Aztec, las claves y los vínculos G7 no pasan por XMTP (`test/unit/sync/aztec-boundary.test.ts`).

## 8. Fuentes

- XMTP, *History sync*: https://docs.xmtp.org/chat-apps/list-stream-sync/history-sync
- XMTP, *Identity* (límite de 10 instalaciones): https://docs.xmtp.org/protocol/v3/identity
- XMTP, *Manage inboxes* (256 actualizaciones): https://docs.xmtp.org/inboxes/manage-inboxes
- Notas de versión de xmtp-js (6.0.0, enums) y libxmtp (tabla de versiones, Browser 7.0.0): https://github.com/xmtp/xmtp-js/releases, https://github.com/xmtp/libxmtp/releases
