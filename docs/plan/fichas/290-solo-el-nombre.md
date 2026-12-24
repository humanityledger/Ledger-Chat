# Ficha 290: «Solo el nombre» en los avisos (y la llamada entrante, 291)

```
Estado: Aprobada por delegación del operador (16-12-2026), en su forma más estrecha: no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no guarda nada nuevo en el servidor, no manda nada nuevo por nuestro servidor ni por el servicio de push y no da ningún poder sobre otros (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 290 (y las reglas de 291)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 84, sobre `main` en c1acf8b. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Ajustes › Notificaciones › «Qué enseña el aviso» (`components/chat/LedgerSettingsFull.tsx`, diseño 208) tiene dos opciones sobre `hide_notification_content` (por defecto `true`): «El texto del mensaje» y «Solo «Nuevo mensaje»».
- `lib/privacy/defaults.ts`: `messageNotification` da `Ledger Chat` / «Nuevo mensaje» con el texto oculto y `Ledger Chat: <nombre>` / el texto si se ve. `pushRelayText` decide qué viaja por `/api/push/send`: nada con No molestar, chat silenciado o avisos apagados; el texto solo si se ve.
- Los avisos de mensaje que dibuja el propio dispositivo (`LedgerChatV2`): el del chat que no está abierto usa `messageNotification` con el nombre de `getDisplayName`; el del chat abierto con la pestaña oculta llama a `notificationEngine.notifyLocal` con la dirección corta y, con el texto oculto, con «New Message» / «New secure message.» en inglés (`lib/wallet/NotificationEngine.ts`).
- El push que sale por nuestro servidor (`app/api/push/send/route.ts`) no lleva nunca el remitente; sin texto, el servidor pone «You have a new message» en inglés, y el service worker (`public/sw.js`) lo enseña tal cual aunque ya guarda sus propias palabras traducidas (`hideContent`, V12).
- Llamada entrante con la pestaña oculta (`notifyIncomingCallRef` en `LedgerChatV2`): `new Notification('Llamada de voz entrante', { body: <nombre> o 'Ledger Chat' })`, sin botones. El nombre se oculta con `hide_notification_content`.
- No existe la opción «Solo el nombre» que dibujan los tableros 208 (`batch2.py`) y 290.

## 2. Qué hace

- Tercera opción en «Qué enseña el aviso»: «Solo el nombre» (quién escribió, no qué). Las tres:
  - «El texto del mensaje»: como hoy.
  - «Solo el nombre»: título = el nombre del contacto tal como lo ves en la app; cuerpo = «Te ha escrito».
  - «Solo «Nuevo mensaje»»: como hoy (la opción por defecto).
- El nombre lo pone el dispositivo que recibe el mensaje. El push por nuestro servidor sigue sin remitente y sin texto con «Solo el nombre»: ese aviso dice «Nuevo mensaje» en el idioma de la persona.
- El aviso del chat abierto con la pestaña oculta sigue las mismas tres opciones (hoy usaba la dirección corta y palabras en inglés).
- 291, llamada entrante con la pestaña oculta, con las mismas reglas: con el texto o «Solo el nombre», título = el nombre y cuerpo «Llamada de voz · Ledger Chat» (o «Videollamada · Ledger Chat»); con «Solo «Nuevo mensaje»», «Llamada de voz entrante» / «Ledger Chat», sin nombre. Lleva el botón «Rechazar», que rechaza la llamada igual que el botón de la pantalla (o la llamada en espera, 175). Tocar el aviso trae Ledger Chat delante, con la llamada sonando.
- Casos límite: contacto sin nombre → la dirección corta, como en toda la app; sin service worker o sin botones en el navegador (Safari) → el aviso de antes, sin botón; la llamada deja de sonar (respondida, colgada, perdida) → el aviso se cierra, también si se cerró antes de llegar a mostrarse; «Rechazar» cuando la llamada ya no suena o es de otra persona → no hace nada.

## 3. Datos

- Ajuste nuevo `notification_show_sender` (booleano, por defecto `false`), sincronizado como el resto de `lib/settings/schema.ts`. Solo cuenta con el texto oculto.
- Nada en Prisma, ni en el servidor, ni en XMTP.

## 4. API

- Ninguna ruta nueva. `/api/push/send` no cambia de entrada; sin texto manda `hideContent: true` en lugar de la frase en inglés, para que el service worker escriba sus propias palabras traducidas («Fixed on the way»).

## 5. Privacidad

- Sale del dispositivo: nada nuevo. El nombre lo escribe en el aviso el propio dispositivo; lo ve el sistema operativo (centro de notificaciones y pantalla de bloqueo), como ya lo veía con «El texto del mensaje».
- Nuestro servidor y el servicio de push: lo mismo que hoy, ni nombre ni texto con «Solo el nombre». La pantalla 220 no cambia.
- La otra persona: nada.

## 6. Ajustes

- `notification_show_sender: false` en `DEFAULT_PXE_SETTINGS`, con su entrada en `lib/settings/effects.ts` (`lib/privacy/defaults.ts`).

## 7. Tests y criterio de aceptación

- `test/unit/settings/alert-name-boards-290-291.test.ts`: las tres opciones dan los títulos y cuerpos de arriba; sin ajustes, lo privado; `pushRelayText` no lleva nombre ni texto con «Solo el nombre»; el aviso de llamada en los tres modos y sin nombre; qué llamada rechaza «Rechazar» (la que suena, la que espera, ninguna); el aviso se cierra aunque se cierre antes de mostrarse; el service worker solo reenvía «Rechazar» y no abre ventanas nuevas para una llamada; la ruta de push sin texto manda `hideContent`.
- Criterio: con «Solo el nombre», un mensaje con la pestaña oculta da un aviso «<nombre> · Te ha escrito» y la petición a `/api/push/send` no lleva cuerpo; una llamada da «<nombre> · Llamada de voz · Ledger Chat» con «Rechazar», y rechazar desde el aviso deja la llamada como rechazada en el historial.

## 8. Textos del tablero que cambian

- 290: «Sara Ruiz · Te ha escrito» y la nota se quedan.
- 291: «Aceptar» desde el aviso no se hace: responder necesita un toque dentro de la app (el micrófono y la cámara se piden con ese toque; `answerCall`, arreglo de Android). Tocar el aviso abre la llamada. El aviso lleva el icono de la app, no las iniciales del contacto, y «Llamada de voz», no «Llamada de audio» (la palabra de la app).

## 9. Riesgos y lo que no se hace

- Con varias pestañas de Ledger Chat, tocar el aviso trae delante la que el navegador usó por última vez.
- No se toca `lib/wallet/NotificationEngine.ts` (carpeta de la wallet): el aviso del chat abierto le pasa el título y el cuerpo ya decididos.
- No se añade el nombre al push que pasa por nuestro servidor: eso sí sería un dato nuevo para el servidor y el servicio de push, y necesitaría la decisión del operador.
