# Ficha 037: dispositivo nuevo en tu cuenta

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no guarda nada nuevo en el servidor y no da ningún poder nuevo (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 037
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 79, sobre `main` en 784dd78. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Los ordenadores enlazados viven en el servidor, en Redis: `lib/auth/linkedDevices.ts` (`ldev:<wallet>`, `LinkedDevice` con `id`, `label` escrito por el servidor desde el User-Agent del ordenador, `createdAt`, `lastSeenAt`, `expiresAt`). Caducan a los 7 días (`DEVICE_TTL_SEC`) y como mucho hay 5 (`MAX_DEVICES`).
- `GET /api/auth/link?devices=1` (`app/api/auth/link/route.ts`) devuelve esa lista a la sesión de la cuenta, con `primary: true` en el dispositivo que guarda la cuenta y `false` en un ordenador enlazado (que, al pedirla, mueve su `lastSeenAt`).
- `components/link/LinkedDevicesPanel.tsx` (Ajustes › Dispositivos vinculados) lee esa lista y desvincula con `POST /api/auth/link` `{ action: 'revoke', id }`, tras un `ConfirmDialog`.
- El id del ordenador lo genera el teléfono que lo enlaza (`newDeviceId` en `lib/link/channel.ts`, `lib/scan/sessionHandshake.ts`) y lo guarda en `hl.link.devices.v1` (`addPeer`); el servidor lo registra con ese mismo id (`app/api/auth/qr-hydrate/route.ts`). Así un dispositivo sabe qué ordenadores enlazó él.
- Ningún dispositivo avisa de que otro ha enlazado un ordenador: solo lo sabes si abres Dispositivos vinculados. `LinkedDeviceApprover` es otra cosa (las firmas que pide un ordenador ya enlazado).

## 2. Qué hace

- En un dispositivo que guarda la cuenta (no en un ordenador enlazado: `getSelfLink()` vacío y `primary: true`), al abrir el chat y al volver la app al frente, como mucho cada 5 minutos, se lee la misma lista que Dispositivos vinculados.
- Si hay un ordenador que este dispositivo no ha enseñado todavía, sale una hoja «Nuevo dispositivo en tu cuenta»: «Se ha vinculado un ordenador a tu cuenta. Si fuiste tú, no tienes que hacer nada.», con Dispositivo (el nombre que da el servidor, «Safari on macOS»), Cuándo (fecha y hora del enlace, en el idioma de la app) y Aprobado desde («Otro de tus dispositivos»).
- «Fui yo» lo da por visto. «Desvincular» pide la misma confirmación que Dispositivos vinculados y hace la misma llamada; si va bien, «Se cerró la sesión de …»; si no, el error y sigue en pantalla. Cerrar la hoja (fondo o Escape) la deja para la próxima vez que se abra la app.
- Casos límite:
  - **Primera vez** en este dispositivo: guarda lo que hay y no enseña nada.
  - **Enlazado desde este dispositivo** (su id está en `hl.link.devices.v1`): nunca se enseña; la pantalla de enlazar ya dijo «Ordenador vinculado».
  - **Enlazado antes de la primera vez** o **hace más de 7 días** (ya habría caducado): se guarda sin aviso.
  - **Lista corta o vacía** (Redis no responde y `listDevices` devuelve `[]`): no se olvida nada, así que cuando vuelven los ordenadores no hay avisos falsos.
  - **Varios ordenadores nuevos:** uno cada vez, el más reciente primero.
  - **Almacenamiento roto o lleno:** no se enseña nada (un aviso que no se puede dar por visto volvería en cada apertura).
  - **Sin conexión o sin sesión:** no se enseña nada; se vuelve a mirar al volver al frente.
- Estados: no hay carga visible (la hoja sale cuando llega la respuesta); el error de desvincular es el de Dispositivos vinculados.

## 3. Datos

Solo en este dispositivo: `localStorage` `hl.link.seen-devices.v1`, por dirección con sesión: los ids vistos (50 como mucho), la hora de la primera vista y la de la última (20 cuentas por navegador; se olvidan primero las menos usadas). Nada en Prisma, Redis, el canal de sincronización ni XMTP. Cada dispositivo lleva su propio registro.

## 4. API

Ninguna ruta nueva ni cambio en las que hay. Usa `GET /api/auth/link?devices=1` y `POST /api/auth/link` `{ action: 'revoke' }` tal como las usa Dispositivos vinculados (sesión `hl_session` vía `callerSession`; la lista es la de la propia cartera, sin IDOR posible). En un dispositivo que guarda la cuenta, la lectura no mueve nada en el servidor (`touchDevice` solo corre para un ordenador enlazado).

## 5. Privacidad

- Qué sale del dispositivo: una lectura de la lista de tus ordenadores enlazados al abrir y al volver al frente (como mucho cada 5 minutos), la misma que hace Dispositivos vinculados.
- Qué ve nuestro servidor: nada nuevo; ya guarda esa lista y ya recibe esa petición. La pantalla 220 no cambia.
- Qué ve XMTP y qué ve la otra persona: nada.

## 6. Ajustes

Ninguno. Es un aviso de seguridad, como el de 083.

## 7. Tests y criterio de aceptación

`test/unit/link/new-device-board-037.test.ts`:
- primera vista sin aviso; ordenador nuevo después, el más reciente primero, hasta darlo por visto;
- enlazado desde aquí, antes de la primera vista o hace más de 7 días: sin aviso;
- lista corta o vacía no olvida nada;
- solo con `primary`, dirección válida y almacenamiento legible y escribible;
- separación por cuenta, sin importar mayúsculas; topes de 50 ids y 20 cuentas;
- `parseLinkedList` acepta la respuesta real y descarta lo demás (`current`, ids o fechas malos);
- en pantalla: textos por `t()` en los cuatro idiomas, hoja `LdSheet` con piezas `ld-*`, «Desvincular» nunca principal y con `ConfirmDialog`, sin animación ni hover; la misma lectura y la misma revocación que Dispositivos vinculados; nunca en un ordenador enlazado; montado junto a `DeviceKeyApprover` y con estado de harness (`/chat?e2e=chatlist&state=new-device`).

## 8. Textos del tablero que cambian

- «Un MacBook con Safari se ha enlazado hoy a las 22:40»: el servidor solo sabe navegador y sistema («Safari on macOS», en inglés, como en Dispositivos vinculados); la frase no lleva el nombre y la hora va en su fila.
- «Aprobado desde: Este iPhone»: los que enlaza este dispositivo no se avisan, así que siempre es «Otro de tus dispositivos». El servidor no guarda cuál.
- «Desconectarlo»: la app dice «Desvincular», como en Dispositivos vinculados.
- Generador corregido: `docs/design/canvas/gen/s1.py`, tablero 37.

## 9. Riesgos y lo que no se hace

- Solo ordenadores enlazados. Un teléfono que abre la misma cuenta con su propia llave de acceso (`PhoneLinkQr`) no está en esa lista y no se avisa: haría falta un registro nuevo en el servidor (decide el operador).
- Si este dispositivo pierde su `localStorage`, la siguiente vez es una primera vista: no avisa de lo que se enlazó antes.
- El aviso llega cuando abres la app; no hay notificación push.
