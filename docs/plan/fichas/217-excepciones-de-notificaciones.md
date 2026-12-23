# Ficha 217: excepciones de notificaciones

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 217
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 70, sobre `main` en 9d1465a. Se revierte con una palabra del operador. Tampoco toca identidad ni moderación, ni datos de nuestro servidor: la excepción vive en el almacén del dispositivo y viaja por la sincronización entre tus dispositivos.

## 1. Hoy (comprobado con `git grep`)

- **No molestar** (`do_not_disturb`, `lib/settings/schema.ts`) apaga todos los avisos de mensajes: el aviso del sistema (`components/terminal/LedgerChatV2.tsx`, ramas del chat abierto en una pestaña oculta y de los chats en segundo plano), el aviso dentro de la app (292, `lib/activities/in-app-notice.ts`), el push a tus otros dispositivos (`pushRelayText`, `lib/privacy/defaults.ts`) y el aviso del sistema de una llamada con la pestaña oculta (`notifyIncomingCallRef`). La llamada sigue sonando dentro de la página.
- **Silenciar un chat** (`muted:<chat>` y `muteuntil:<chat>` en el almacén del dispositivo, `lib/chat/mute.ts`; lista en Ajustes › Notificaciones › Chats silenciados, 053) apaga los avisos de ese chat.
- **No existe** lo contrario: un chat que avise aunque esté puesto No molestar. Tampoco hay «horas de silencio» programadas: No molestar es un interruptor (013 sigue con `[HORA DE INICIO]` y `[HORA DE FIN]` sin dato).
- Las comunidades no se pueden silenciar ni hacer excepción (146 es función nueva).

## 2. Qué hace (tras esta ola)

- Una excepción nueva por chat, **«Siempre avisar, también con No molestar»**. Solo cambia eso: con No molestar encendido, los mensajes de ese chat avisan como si estuviera apagado.
- **El silencio gana:** un chat silenciado sigue callado aunque sea excepción; en la lista sale como silenciado, una sola vez.
- **Los avisos de mensajes apagados ganan:** con «Avisos de mensajes» apagado (`notifications_private === false`) no avisa nada.
- La llamada de ese chat, con la pestaña oculta, también saca su aviso del sistema con No molestar. Los avisos de pagos no cambian (`IncomingPaymentNotifier`, dinero: fuera).
- **Pantalla** (Ajustes › Notificaciones › Chats › Excepciones, `components/chat/settings/NotificationExceptionsSheet.tsx`): primero los chats que siempre avisan, con «Quitar»; después los silenciados, con hasta cuándo y «Activar sonido». Las acciones se ven siempre (nada solo en hover). «Añadir una excepción» abre la lista de chats que guarda este dispositivo (`chatDB.getConversations()`, sin Notas privadas ni los que ya son excepción); tocar uno lo hace excepción.
- Estados: cargando («Cargando…»), vacío («Sin excepciones»), lista; con No molestar encendido, la nota dice que ahora solo avisan las excepciones. Sin conexión funciona igual (todo es local).
- Casos límite: dirección en mayúsculas o minúsculas, la misma; un silencio caducado no se lista; un chat repetido sale una vez; sin almacén de dispositivo (sin cuenta) se escribe la clave local directamente.

## 3. Datos

- `alwaysnotify:<chat en minúsculas>` = `true` en el almacén por cuenta (`lib/sync/deviceState.ts`); quitarla escribe `null` (lápida), que gana a una excepción más antigua de otro dispositivo.
- Regla de validación nueva en `lib/sync/lww.ts` (solo `true` o `null`, chat con el mismo patrón que `muted`).
- Se escribe también en `ledger_alwaysnotify_<chat>` = `'1'`, como `ledger_muted_<chat>`, para que los lectores del chat la lean sin tocar el almacén; al importar claves antiguas se recoge.
- Ni Prisma, ni migración, ni ajustes nuevos en `schema.ts` (no es un ajuste de la app, es una marca por chat como el silencio).

## 4. API

- Ninguna ruta nueva.

## 5. Privacidad

- Sale del dispositivo: la marca, solo hacia tus otros dispositivos, por la sincronización cifrada sobre XMTP (`lib/sync/runtime.ts`). Nuestro servidor no la ve (220 no cambia). La otra persona no sabe nada.
- El push a tus dispositivos de un chat excepción con No molestar sigue las mismas reglas de siempre: sin texto salvo que hayas activado las vistas previas (`pushRelayText`).

## 6. Ajustes

- Ninguno nuevo. Usa `do_not_disturb` y `notifications_private`, que ya tienen su valor por defecto.

## 7. Tests y criterio de aceptación

- `test/unit/settings/notify-exceptions-board-217.test.ts`:
  - `quietForChat` y `messageMayAlert`: No molestar calla salvo excepción; el silencio y los avisos apagados ganan siempre.
  - `pushRelayText` con excepción: envía con No molestar, nunca con el chat silenciado ni con los avisos apagados, y sin texto si las vistas previas están apagadas.
  - `exceptionRows`: primero las excepciones, después los silenciados (siempre antes que con fin, y por fin); un chat que es las dos cosas sale como silenciado; mayúsculas, duplicados y silencios caducados.
  - `addableChats`: quita los que ya están y los repetidos, y conserva el orden.
  - `chatAlwaysNotifies`: lee `'1'`, nada más; sin almacenamiento o si lanza, `false`.
  - Sincronización: la clave `alwaysnotify:<chat>` es válida con `true` y `null` y no con otro valor; el almacén escribe y borra `ledger_alwaysnotify_<chat>`.
  - Fuente: los cuatro sitios de No molestar de `LedgerChatV2` pasan por `quietForChat(…, chatAlwaysNotifies(…))`; la pantalla tiene un `h3` de título, acciones visibles, sin `hover:` y todos sus textos por `tr()`; Ajustes abre la hoja; el harness `sheet=notify-exceptions` existe.
- Aceptación: los cuatro tests de siempre en verde y este al 100 %; las claves nuevas en es/de/ru/zh.

## 8. Textos del tablero que cambian

- «Siempre avisar, también en horas de silencio» pasa a «… también con No molestar»: no hay horas de silencio.
- «Builders Madrid · Silenciado» (una comunidad) no puede salir: las comunidades no se silencian (146).

## 9. Riesgos y lo que no se hace

- No se añade el interruptor en la ficha de cada chat: el tablero lo pone en Ajustes, y así queda.
- Los avisos de pagos no cambian.
- No se programan horas de silencio (013, falta el dato del operador).
