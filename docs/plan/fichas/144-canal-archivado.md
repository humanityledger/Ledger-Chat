# Ficha 144: canal archivado

```
Estado: Propuesta
Pantallas: 144
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 77 (23-dic-2026), ola 60 del plan («Comunidades I»). **Necesita decisión** del operador (§9): archivar quita a todos los miembros la posibilidad de escribir en un canal, una acción de la administración sobre otras personas, y en las comunidades cifradas solo la puede hacer cumplir la app de cada miembro. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` adc5e0f)

- `CommunityChannel` (`prisma/schema.prisma`) tiene `name`, `description`, `isPaid`, `price`, `currency`, `position`, `createdAt` y `xmtpGroupId`. **No hay estado de archivado.**
- Lo único que se le puede hacer a un canal es cambiarlo (`UPDATE_CHANNEL`) o borrarlo (`DELETE_CHANNEL`), en `PATCH /api/chat/communities` (`app/api/chat/communities/route.ts`), solo el dueño y los admins (`manageChannels` en `lib/communities/roles.ts`). El canal principal no se borra («It carries the community's posts», `MAIN_CHANNEL`). Borrar un canal cifrado quita la fila del servidor; el grupo de XMTP sigue en los dispositivos, pero la app deja de enseñarlo.
- Quién puede escribir lo decide `checkPost` (`lib/communities/settings.ts`) con los permisos de la comunidad (`sendMessages` y los demás). En las comunidades **abiertas** (`openPosts`) las publicaciones pasan por nuestro servidor y él aplica la misma regla (`mayWriteOpen` en `lib/communities/open.ts`, desde `app/api/chat/communities/[id]/posts/route.ts`). En las **cifradas** solo la aplica la app de cada miembro: el servidor no ve las publicaciones y XMTP no tiene un permiso de «enviar mensajes» (ver la ficha 109). Gestionar ya lo dice: `ENFORCEMENT_NOTE_MLS` («A modified app could ignore them. Removing a member always works»).
- Las comunidades antiguas (anteriores al 24-11-2026) ya son de solo lectura enteras (`legacyPostsClosed`, `lib/communities/legacy.ts`), con su aviso: es lo más parecido que existe, a nivel de comunidad.
- Los canales se ven como pestañas en `CommunityReader` (`components/communities/CommunityReader.tsx`); el lector de escritorio con lista de canales es 125 (pendiente).

## 2. Qué haría

- **Gestionar › Canales**, en cada canal que no sea el principal: «Archivar el canal», con `ConfirmDialog` («Nadie podrá escribir en #<nombre>. Lo publicado se queda y se puede leer. Puedes desarchivarlo cuando quieras.»). En un canal archivado: «Desarchivar».
- **Dentro de un canal archivado** (el tablero): bajo la cabecera, el estado «Canal archivado» con icono y palabra; las publicaciones se leen como siempre; en lugar del cuadro de escribir, una nota `ld-note`: «La administración archivó este canal el <fecha>. Se puede leer, pero no escribir.» Sin reacciones ni votos nuevos (decisión 2).
- **En la lista de canales:** los archivados al final, con «Archivado» en palabra (no en color).
- Estados: archivar sin conexión (botón desactivado), error («No se archivó. El canal sigue abierto.»), comunidad congelada o retirada (bloqueado, como el resto de Gestionar), comunidad antigua (sin la opción: ya es de solo lectura), texto largo en alemán, 200 % y escritorio.

## 3. Datos

Migración aditiva de Prisma: `CommunityChannel.archivedAt DateTime?`, nulo por defecto (ningún canal existente cambia). Desarchivar lo vuelve a nulo. No se guarda quién archivó (el tablero dice «La administración»).

## 4. API

- `UPDATE_CHANNEL` acepta `archived: boolean` (o dos acciones nuevas `ARCHIVE_CHANNEL` y `UNARCHIVE_CHANNEL`) en `PATCH /api/chat/communities`, con `requireWallet(req)` como el resto de la ruta, más `checkRateLimit` con `getClientIP(req)`.
- Comprobaciones: el que llama es dueño o admin de **esa** comunidad (IDOR: el canal se busca con `{ id: channelId, communityId }`, como ya hace `UPDATE_CHANNEL`); `refuseIfCommunityLocked`; el canal no es el principal (mismo criterio que `DELETE_CHANNEL`).
- Idempotencia: archivar uno archivado no cambia `archivedAt`.
- En las comunidades abiertas, `mayWriteOpen` rechaza publicar en un canal archivado (403), porque allí el servidor sí puede; las reacciones y los votos siguen la decisión 2.
- `GET /api/chat/communities/[id]` devuelve `archivedAt` en cada canal.

## 5. Privacidad

Sale del dispositivo solo la orden de archivar; nuestro servidor guarda la fecha, un metadato del canal como su nombre o su orden, que ya ve. No ve publicaciones nuevas. La pantalla 220 no cambia. En las comunidades cifradas, la nota de Gestionar dice lo que dice hoy `ENFORCEMENT_NOTE_MLS`: lo aplica la app de cada miembro.

## 6. Ajustes

Ninguno: el archivado es del canal.

## 7. Tests y criterio de aceptación

- Lógica pura: `checkPost` con un canal archivado devuelve `ok: false` con el motivo «This channel is archived. You can read it, but not write.» para todos los papeles (o solo para miembros, según la decisión 2); orden de la lista con los archivados al final.
- Ruta: un moderador, un miembro o alguien de otra comunidad reciben 403; el canal principal, 400; un canal de otra comunidad, 404; congelada, el error de `refuseIfCommunityLocked`; repetir no cambia la fecha; en una comunidad abierta, publicar en un canal archivado da 403 desde el servidor.
- Pantalla: textos con `t()`, `ConfirmDialog` presente, estado con icono y palabra, sin acciones solo en hover.
- Harness `/chat?e2e=communities&view=archived` y captura.
- Aceptación en Alpha con dos cuentas propias: A (admin) archiva #pruebas; B no ve el cuadro de escribir ahí y sí lo ve en #general; A desarchiva y B vuelve a escribir.

## 8. Textos del tablero que cambian

- «Ofertas 2025», «Pablo» y su publicación son ejemplos.
- «La administración archivó este canal el 1 dic» se queda, con la fecha de `archivedAt`.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** ¿se ofrece archivar sabiendo que, en las comunidades cifradas (no en las abiertas), una app modificada podría seguir publicando (lo mismo que hoy con «Members can write posts»)? Si sí, ¿la app de los demás enseña esas publicaciones o las esconde? Recomendación nuestra: enseñarlas, como hoy con los demás permisos, para que esconder no sea una moderación nueva.
- **Decisión 2 (el operador):** ¿la administración puede seguir escribiendo en un canal archivado, y los miembros reaccionar y votar? Recomendación nuestra: nadie escribe ni reacciona; para escribir, se desarchiva.
- Riesgo: un miembro con una app antigua (sin esta función) seguiría viendo el cuadro de escribir hasta actualizar; sus publicaciones llegarían al canal archivado. Se dice en el PR de código y en la nota de Gestionar.
- No se hace: archivar el canal principal, archivar de forma automática por inactividad, quitar a los miembros del grupo de XMTP, ni archivar comunidades enteras (eso es la congelación del operador, `moderationStatus`).
