# PR-1: subir el Browser SDK de XMTP y activar el historial nativo

Estado: 2 de diciembre de 2026. El código de Ledger Chat ya está preparado (`lib/sync/device-sync-service.ts`): detecta en tiempo de ejecución si el cliente tiene `sendSyncRequest`, `syncAllDeviceSyncGroups` y `processSyncArchive`, y solo los usa con `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC=1`. **PR-1 consiste en subir la dependencia y comprobar; no hay que escribir lógica de sincronización nueva.**

Bloqueo actual: hace falta una sesión con acceso a npm para regenerar `package-lock.json` (no se puede editar a mano: lleva los hashes de integridad de cada paquete).

## 1. Qué dice XMTP (fuentes en §7)

- El *history sync* es manual. Tras crear el cliente en una instalación nueva se llama a `client.sendSyncRequest()`. Otra instalación de la misma inbox, **en línea**, responde con un archivo cifrado a través del servidor de historial (`historySyncUrl`; vacío = desactivado).
- Métodos de control manual: `sendSyncArchive`, `processSyncArchive(pin?)` y `syncAllDeviceSyncGroups()`. Este último sustituye a `preferences.sync()`, que va a quedar obsoleto.
- Límite de **10 instalaciones activas por inbox** y de 256 actualizaciones de inbox. Ledger Chat ya revoca las más antiguas al llegar al límite (`revokeXMTPInstallations`, `lib/xmtp/client.ts`) y desde el 2 de diciembre lo cuenta como `installations_revoked`.
- Browser SDK 6.0.0 cambió los tipos de mensaje a enums (`GroupMessageKind`, `DeliveryStatus`). 7.0.0 es la versión listada junto a los SDK móviles que hicieron manual el history sync.

## 2. Pasos (una sola PR, sin otros cambios)

1. `npm install @xmtp/browser-sdk@<última estable ≥ 7.0.0> --save-exact`. Anotar en la PR la versión y la de `@xmtp/wasm-bindings` que arrastra.
2. Comprobar en el bundle publicado (unpkg o jsdelivr, `dist/index.js`) que existen `sendSyncRequest`, `syncAllDeviceSyncGroups`, `processSyncArchive`, `revokeInstallations` (estático), `inboxStateFromInboxIds` (estático), `Group.addMembers` y `conversations.syncAll`. Si falta alguno, **parar** y actualizar este documento.
3. `node node_modules/typescript/bin/tsc --noEmit` y arreglar solo los errores de tipos. Sitios sensibles ya localizados:
   - `deliveryStatus` se compara a la vez con números y con cadenas (`lib/xmtp/groups.ts` 448–452, `lib/xmtp/client.ts` 1792, `components/terminal/LedgerChatV2.tsx` 5317 y 5621). Con enums sigue funcionando si el enum es numérico; si es de cadenas, añadir el valor del enum a la comparación.
   - `msg.kind === 'membership_change'` sin la variante numérica en `LedgerChatV2.tsx` 5939. Añadir la comparación con el enum, como en `lib/xmtp/client.ts` 1862.
   - Importaciones de tipos desde `@xmtp/browser-sdk` en `lib/sync/runtime.ts`, `lib/sync/xmtpSyncChannel.ts`, `lib/xmtp/client.ts`, `lib/xmtp/groups.ts`, `components/chat/CreateGroupModal.tsx` y `components/terminal/LedgerChatV2.tsx`.
4. Tests: `npx vitest run test/unit/xmtp test/unit/sync test/unit/communities --reporter=dot`. Después, la suite completa en CI.
5. Desplegar **con el flag apagado**. Comprobar en `/api/status/alpha` que aparece `sdk_native` en `sync.counts` (el SDK nuevo está en uso) y que `send_failed` y `stream_failed` no suben respecto al día anterior.
6. Activar `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC=1` en Railway (variable de build: hace falta redeploy) y hacer la validación de §3.

## 3. Validación con dos dispositivos reales

1. PC con sesión abierta y chats con historial.
2. Móvil sin datos de Ledger Chat: iniciar sesión por QR **con el PC abierto**.
3. Esperado:
   - lista de chats en < 8 s (camino de siempre: `bootstrap` y `cover`);
   - mensajes anteriores a la existencia del móvil en < 2 min;
   - en `/api/status/alpha`: `history_sent` y `history_pulled` > 0.
4. Repetir con el PC **cerrado**. Esperado: la lista de chats aparece igual y el historial antiguo no. En cuanto se abre el PC, el historial llega en < 2 min, porque el PC atiende la petición al revisar sus grupos de sincronización como mucho cada 30 s y el móvil la vuelve a enviar si pasan más de 10 min sin archivo.

## 4. Criterios de aceptación

- Typecheck y Unit Tests en verde; ningún fallo nuevo en CI.
- Con el flag apagado: `send_failed`, `stream_failed` y `receive_unresolved` no aumentan en 24 h.
- Con el flag encendido: `history_failed` / `history_sent` < 5 % y `history_pulled` > 0 en la validación de §3.

## 5. Vuelta atrás

| Problema | Acción | Efecto |
|---|---|---|
| El historial nativo falla o tarda | Poner el flag a `0` y redeploy | Queda el camino de siempre; nada se pierde |
| El SDK nuevo rompe envío o recepción | Revertir la PR de PR-1 y redeploy | El SDK vuelve a 5.2.0; las bases locales de XMTP de las instalaciones creadas con el SDK nuevo pueden no abrirse con el antiguo. El cliente crea una instalación nueva, cubierta por `bootstrap` y `cover`. |

## 6. Qué no cambia

- El servidor de Ledger Chat sigue sin ver contenido ni montos: el archivo de historial va cifrado de instalación a instalación.
- El PXE de Aztec, las claves y los vínculos G7 no pasan por XMTP (`docs/architecture/MULTI_DEVICE_INTEGRATION.md` §3).

## 7. Fuentes

- XMTP, *History sync*: https://docs.xmtp.org/chat-apps/list-stream-sync/history-sync
- XMTP, *Identity* (límite de 10 instalaciones): https://docs.xmtp.org/protocol/v3/identity
- XMTP, *Manage inboxes* (256 actualizaciones): https://docs.xmtp.org/inboxes/manage-inboxes
- Notas de versión de xmtp-js (6.0.0, enums) y de libxmtp (tabla de versiones, Browser 7.0.0): https://github.com/xmtp/xmtp-js/releases, https://github.com/xmtp/libxmtp/releases
