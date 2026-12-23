# Ficha 142: invitaciones a comunidades recibidas

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no guarda nada nuevo en el servidor, no da ningún poder sobre otras personas y no necesita una cifra del operador (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 142
Clase PROTOCOLO: (d) propuesta nuestra, aceptada por delegación
```

Escrita en la ola 81 (23-dic-2026), ola 61 del plan («Comunidades II»), sobre `main` fb0e677. De las dos formas posibles (un modelo nuevo de invitaciones en el servidor o una lista hecha en el dispositivo con lo que ya te llega) se toma la más estrecha: **la lista se hace en el dispositivo con los enlaces de invitación que te mandan en tus chats**. El operador la revierte o la amplía con una palabra.

## 1. Hoy (comprobado con `git grep` en `main` fb0e677)

- Una comunidad se invita con un enlace: `communityInviteUrl(joinCode)` (`lib/ui/format.ts`) da `<origen>/join/<código>`. Lo copian el dueño y los admins desde el menú de la comunidad («Copy invite link», `components/chat/LedgerCommunitiesTab.tsx`) o desde Gestionar, y lo mandan por donde quieran, casi siempre por un chat.
- **No hay invitaciones nominales:** ni modelo en Prisma (`Community`, `CommunityMember`, `CommunityPermission`; las listas de espera de `lib/communities/join-requests.ts` son peticiones para entrar, no invitaciones), ni ruta que diga «X te invita». El servidor no sabe a quién se manda un enlace.
- `/join/<código>` (`app/join/[code]/page.tsx`, diseños 126 y 133) enseña la comunidad, sus miembros y si es privada, y «Abrir en Ledger Chat» lleva a `/chat?join=<código>`, que entra (`LedgerChatV2`, `?join=`). La página no registra visitas (`lib/communities/analytics.ts` solo cuenta altas por mes).
- «Unirse con una invitación» (`LedgerCommunitiesTab`) acepta el enlace o el código pegado.
- Los mensajes de todos los chats abiertos en esta sesión están en el estado `messages` de `LedgerChatV2` (`conversationId` `dm-<dirección>`, `senderAddress`), como ya usa el recordatorio de llamadas programadas (`rememberMeeting`, `lib/chat/meeting.ts`).

## 2. Qué hace

- **Recoger:** cuando llega o se carga un mensaje de otra persona en un chat privado con un enlace `https://<nuestro dominio>/join/<código>`, el código se apunta en este dispositivo con quién lo mandó. Nuestro dominio es `ledgerchat.org`, `www.ledgerchat.org`, el de `NEXT_PUBLIC_APP_URL` y el de la página abierta (para pruebas). Los enlaces a otros sitios, los tuyos, los de grupos y comunidades, y los mensajes especiales (`__…`) no cuentan.
- **Comunidades › Tus comunidades:** si hay alguna invitación pendiente, una fila «Invitaciones · N» encima de la lista (también cuando aún no estás en ninguna).
- **Hoja «Invitaciones»** (el tablero): sección «A comunidades»; una fila por invitación con la foto y el nombre de quien la mandó (la marca dorada si está verificada, como en todas partes), y debajo «Te invita · código <código>»; a la derecha «Ver», que abre `/join/<código>` (la página de la invitación de 126), y «Quitar de la lista». Debajo, la nota del tablero ajustada a lo que pasa: «Esta lista sale de los enlaces que te mandaron en tus chats y se queda en este dispositivo. Ver abre la página de la invitación en nuestro servidor; la comunidad no sabe nada hasta que entras.»
- **Se va de la lista:** al quitarla (no vuelve aunque el enlace se cargue otra vez), al entrar con ese código (`?join=` y «Unirse con una invitación») y cuando una de tus comunidades tiene ese código (los admins lo ven).
- Estados: sin invitaciones, la fila no sale; si se quitan todas con la hoja abierta, «No hay invitaciones»; almacenamiento roto o bloqueado, lista vacía sin error; texto largo en alemán, 200 % y escritorio (la hoja de `ld-sheet`).

## 3. Datos

Solo en el dispositivo: `localStorage` `hl.communities.received-invites.v1:<tu dirección>` con `{ invites: [{ code, from, at }], dismissed: [código] }`, como mucho 50 invitaciones y 100 códigos quitados; lo más nuevo primero. No se sincroniza entre dispositivos (cada uno la hace con los chats que carga) y no hay migración.

## 4. API

Ninguna ruta nueva ni cambiada. «Ver» abre la página que ya existe; entrar sigue siendo `POST /api/chat/communities/join`.

## 5. Privacidad

- Nada sale del dispositivo al recoger ni al abrir la hoja.
- «Ver» pide `/join/<código>` a nuestro servidor, como abrir el enlace desde el chat. La comunidad (sus miembros y administradores) no sabe nada hasta que entras. El servidor no aprende quién te invitó.
- XMTP y la otra persona no ven nada nuevo. La pantalla 220 no cambia.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/communities/received-invites.ts`): códigos de enlaces de nuestro dominio con y sin `www`, en mayúsculas, sin repetir; otros dominios, `/join` sin código, códigos inválidos y texto suelto no cuentan; solo mensajes de la otra persona en `dm-…`; los mensajes especiales se saltan; mezclar no duplica y se queda con el aviso más reciente; un código quitado no vuelve; tope de 50 y de 100; almacenamiento roto da lista vacía; las comunidades en las que ya estás no salen.
- Pantalla: textos con `t()`, `LdSheet`, «Ver» y «Quitar de la lista» sin hover, sin colores sueltos, nota presente.
- Harness `/chat?e2e=communities&view=invites` y captura.
- Aceptación en Alpha con dos cuentas propias: A manda a B el enlace de una comunidad; B ve «Invitaciones · 1», abre «Ver», entra, y la invitación desaparece.

## 8. Textos del tablero que cambian

- «Lectores de Vallecas · 86 miembros» y la marca de la comunidad: el enlace solo lleva el código. Leer el nombre y los miembros sería preguntar a nuestro servidor antes de que la persona elija; se ven al tocar «Ver».
- «sin verificar»: se enseña la marca dorada cuando la hay, como en el resto de la app, sin palabra para el caso contrario.
- «Te invita Clara Fuentes» pasa a «Clara Fuentes» con «Te invita · código …» debajo: en alemán y ruso, el verbo detrás del nombre se cortaba.
- «Hasta que entres, nadie de la comunidad sabe que has visto la invitación» se queda, con la parte del servidor dicha.

## 9. Riesgos y lo que no se hace

- Solo recoge lo que este dispositivo carga: un enlace en un chat que nunca se abre ni se sincroniza aquí no aparece.
- Un enlace caducado o revocado sigue en la lista hasta que se quita; «Ver» lleva a la página de 133, que lo dice.
- No se hace: invitaciones nominales en el servidor, avisos de invitación, invitaciones dentro de grupos o comunidades, ni leer el nombre de la comunidad antes de tocar «Ver».
