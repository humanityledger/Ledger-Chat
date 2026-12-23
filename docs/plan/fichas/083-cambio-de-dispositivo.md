# Ficha 083: el contacto cambió de dispositivo

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 083
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 60, sobre `main` en 9d2ea8a. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- El número de seguridad existe: `lib/chat/safety-glyphs.ts` (`canonicalSafetyText`, `safetyDigits`) es un resumen SHA-256 de los dos buzones de XMTP y de todas sus instalaciones (dispositivos). Cambia en cuanto cualquiera de los dos añade o quita un dispositivo.
- Lo enseña `components/chat/EncryptionInfoSheet.tsx` («Verificar el cifrado»), que lee los dispositivos con `inboxDevicesFor` (`client.findInboxIdByIdentifier` y `client.preferences.inboxStateFromInboxIds([...], true)`).
- `lib/chat/verified-contacts.ts` guarda en el navegador el número que verificaste y, si cambia, la hoja dice «El número de seguridad ha cambiado». Solo lo ves si abres la hoja y solo para contactos que verificaste.
- En el chat no hay ningún aviso cuando el otro cambia de dispositivo. La lista de mensajes es `components/chat/VirtualizedMessageList.tsx`, alimentada desde `LedgerChatV2` (`filteredMsgs`), que ya mezcla elementos que no son mensajes de XMTP (los programados, `status: 'scheduled'`).

## 2. Qué hace

- Al abrir un chat privado (no un grupo ni tus notas), la app lee una vez los dispositivos del **otro** buzón con la misma consulta que el número de seguridad y los compara con los que vio la última vez en este dispositivo.
- Si son distintos, guarda el cambio con la hora en que lo notó y el chat muestra, en ese punto de la conversación, una línea: «Sara ha añadido un dispositivo» (o «ha quitado», «ha añadido 2 dispositivos», «ha cambiado de dispositivos» si hay altas y bajas) y «Vuestros números de seguridad han cambiado. Si es importante, comparadlos otra vez.», con el botón «Comparar números», que abre la hoja de «Verificar el cifrado».
- Casos límite:
  - **Primera vez** que este dispositivo ve el chat: guarda los dispositivos y no muestra nada (no hay con qué comparar).
  - **Tus dispositivos** no cuentan: solo se compara el buzón de la otra persona, así que añadir tu portátil no genera ninguna línea (el número de seguridad sí cambia, y la hoja lo sigue diciendo).
  - **No se pueden leer** (sin conexión, la otra persona aún no tiene buzón, error del SDK): no se guarda nada y no se muestra nada; una lectura fallida nunca cuenta como «ha quitado todos sus dispositivos».
  - **Otro buzón** detrás de la misma dirección: todos los dispositivos cuentan como nuevos («ha cambiado de dispositivos»).
  - **Chat vaciado:** las líneas anteriores al vaciado no se muestran.
  - Se guardan los 5 cambios más recientes por chat y 500 chats por navegador (se olvidan primero los que hace más tiempo que no se abren).
- Estados: no hay carga visible (la línea aparece cuando llega la lectura, como un mensaje nuevo); sin conexión no aparece; no hay estado de error que enseñar.

## 3. Datos

Solo en este dispositivo: `localStorage` `hl.chat.peer-devices.v1`, por dirección con sesión y por contacto: el buzón, los ids de instalación vistos, la hora de la última vista y los cambios (`at`, `added`, `removed`). Nada en Prisma, en el canal de sincronización ni en XMTP. Cada dispositivo tuyo lleva su propio registro.

## 4. API

Ninguna ruta nueva. La lectura va del navegador a la red de XMTP con el cliente que ya tiene la sesión (`readPeerDevices` en `lib/chat/device-change.ts`). IDOR: no aplica; la información de instalaciones de un buzón es la que XMTP sirve a cualquier cliente para poder cifrarle mensajes.

## 5. Privacidad

- Qué sale del dispositivo: una consulta a XMTP por el estado del buzón de la otra persona al abrir el chat, la misma que ya hace «Verificar el cifrado».
- Qué ve nuestro servidor: nada nuevo (la consulta no pasa por él). La pantalla 220 no cambia.
- Qué ve XMTP: que tu cliente pidió el estado de ese buzón, como al cifrarle un mensaje.
- Qué ve la otra persona: nada; no se le envía ningún aviso.

## 6. Ajustes

Ninguno nuevo. Es un aviso de seguridad, como el de «El número de seguridad ha cambiado».

## 7. Tests y criterio de aceptación

`test/unit/chat/device-change-board-083.test.ts`:
- primera vista sin aviso; mismos dispositivos en otro orden o mayúsculas sin aviso;
- alta, baja y cambio del otro, con sus cuentas; otro buzón en la misma dirección;
- tus dispositivos no son una entrada: el número de seguridad cambia, el registro no;
- lectura vacía o fallida: no se guarda nada y nunca cuenta como baja;
- separación por dirección con sesión y por chat; tope de 5 cambios y de 500 chats; almacenamiento roto;
- la línea entra en la conversación en su momento, antes de los programados, y no se muestra si es anterior al vaciado; el elemento no tiene remitente ni es tuyo;
- `readPeerDevices` hace la misma consulta que el número de seguridad (dirección en minúsculas, `refresh` a `true`) y devuelve `null` sin lanzar;
- en pantalla: textos por `t()` en los cuatro idiomas, piezas `ld-*`, sin animación ni hover, cableado en `LedgerChatV2` y estado del harness.

Aceptación: en `/chat?e2e=conversation&state=devices` la conversación muestra la línea de 083 entre dos mensajes, con «Comparar números», sin red.

## 8. Textos del tablero que cambian

- El tablero no dice cuántos dispositivos; la app dice «un dispositivo» o el número.
- «Me he comprado un portátil nuevo» es un mensaje de ejemplo del tablero, no algo que haga la app.

## 9. Riesgos y lo que no se hace

- Lo nota al abrir el chat, no en el momento exacto del cambio: la línea lleva la hora en que este dispositivo lo vio. Un aviso en segundo plano necesitaría consultar los buzones de todos los contactos sin abrirlos; no se hace.
- No sabe qué dispositivo es («portátil», «iPhone»): XMTP no da nombres de dispositivo de los demás.
- No bloquea el chat ni exige comparar: un dispositivo nuevo suele ser un teléfono nuevo. Para eso está la verificación (`verified-contacts.ts`).
- No se sincroniza entre tus dispositivos: cada uno compara con lo que vio.
