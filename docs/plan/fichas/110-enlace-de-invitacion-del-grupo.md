# Ficha 110: enlace de invitación del grupo

```
Estado: Propuesta
Pantallas: 110 (va con 108, 109 y 114)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 74 (23-dic-2026), ola 59 del plan («Grupos»). **Necesita decisión** del operador (§9): es la primera vez que nuestro servidor sabría que existe un grupo de chat y quién pide entrar en él, y el enlace mete a terceros en una conversación de otros. También necesita cifras que solo decide el operador (caducidad y usos por defecto, y sus máximos). Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 6a476d2)

- Los grupos de chat no tienen enlace de invitación. Solo se entra si un miembro te añade (`createSecureGroup` al crear; 108, sin pantalla, para después).
- Nuestro servidor no sabe nada de los grupos de chat: no hay modelo de grupo en `prisma/schema.prisma` y los miembros viven solo en XMTP.
- XMTP no tiene enlaces: en MLS solo entra quien un miembro con permiso añade desde su app. Un enlace siempre necesita que la app de un miembro (o de la administración, según 109) esté abierta para añadir a quien llega.
- Las comunidades sí tienen enlace y sirven de modelo: `Community.joinCode` (único, en Prisma), la página `app/join/[code]/page.tsx` (126 y 133), `POST /api/chat/communities/join` (con `resolveVerifiedCaller`, `refuseIfSuspended`, 20 intentos por minuto en `checkRateLimit`), la aprobación (`lib/communities/join-requests.ts`, en Redis 30 días) y la cola de bienvenida (`lib/communities/welcome-queue.ts`: las apps de los miembros conectados añaden a quien espera).
- `lib/crypto/CommunityInviteEngine.ts` firma invitaciones con caducidad y usos, pero lleva la cuenta de usos en memoria (`usedInviteNonces`), así que «3 de 10 usos» no sobreviviría a un reinicio ni a dos servidores. No sirve tal cual.

## 2. Qué haría

En los detalles del grupo (106), la fila «Enlace de invitación» («Desactivado» o «Activo») abre la hoja del tablero:
- quien puede añadir personas (109) crea el enlace: `ledgerchat.org/g/<código>`, con un código aleatorio que no es el id del grupo;
- debajo, cuándo caduca y cuántos usos van («Caduca el 30 dic · 3 de 10 usos»), y «Copiar», «Compartir» y «Anular» (con `ConfirmDialog`);
- «Pedir aprobación para entrar» (encendido de entrada), «Caducidad» y «Máximo de usos», con los valores que fije el operador;
- quien abre el enlace ve el nombre del grupo y cuántos son, nunca quiénes ni los mensajes; «Pedir entrar» (o «Entrar» sin aprobación);
- con aprobación, la administración ve «N personas piden entrar» en la hoja y aprueba o rechaza; al aprobar, su app añade a la persona con `addGroupMember`;
- sin aprobación, la primera app de un miembro con permiso que esté abierta añade a la persona (como la cola de bienvenida de comunidades); mientras, quien entra ve «Esperando a que alguien del grupo esté conectado».

Estados: sin enlace, activo, caducado, agotado, anulado (133 vale para los grupos), persona suspendida (no entra), bloqueada por un miembro (decisión 4), sin conexión, texto largo en alemán, 200 % y escritorio.

## 3. Datos

Servidor, con una migración nueva de Prisma, solo aditiva y con valores por defecto:

```
model GroupInviteLink {
  id               String    @id @default(cuid())
  codeHash         String    @unique   // HMAC del código; el código no se guarda
  groupRef         String              // HMAC del id del grupo, no el id
  groupName        String              // el que el creador decide enseñar (lo da su app)
  memberCount      Int       @default(0)
  creatorAddress   String
  requireApproval  Boolean   @default(true)
  maxUses          Int       @default(0)   // 0 = sin límite; el valor por defecto lo fija el operador
  uses             Int       @default(0)
  expiresAt        DateTime?
  revokedAt        DateTime?
  createdAt        DateTime  @default(now())
  @@index([groupRef])
}
```

Las peticiones de entrada, como las de comunidades: en Redis con caducidad (dirección y hora). Nada se borra ni se reescribe de lo que ya existe.

## 4. API

Todas con `requireWallet(req)`, `getClientIP(req)` para el límite por IP, `checkRateLimit` y `refuseIfSuspended`; entradas validadas; nunca una cabecera de dirección.

- `POST /api/chat/groups/invite`: crea o renueva el enlace. Solo lo puede pedir quien dice ser miembro con permiso; el servidor no puede comprobarlo (no ve XMTP), así que el enlace no da nada por sí solo: quien añade de verdad es la app de un miembro, y XMTP rechaza a quien no tiene permiso (109).
- `DELETE /api/chat/groups/invite`: anular. Solo `creatorAddress` (IDOR: nadie anula el enlace de otro).
- `GET /api/chat/groups/invite/<código>`: nombre y número, sin miembros. 20 intentos por minuto por persona y por IP, como `community-join`.
- `POST /api/chat/groups/invite/<código>/request`: pedir entrar; idempotente (pedir dos veces es una sola petición); cuenta un uso solo al aprobar.
- `GET` y `POST /api/chat/groups/invite/requests`: la administración lista, aprueba y rechaza; solo para el creador del enlace (o quien él autorice, decisión 3).

## 5. Privacidad

- Hoy nuestro servidor no sabe que un grupo existe. Con el enlace sabría: que un grupo con ese nombre y ese número de personas tiene enlace, quién lo creó y quién pide entrar. No vería los mensajes ni los miembros.
- La pantalla 220 («Qué ve el servidor») añadiría esa fila; sin ella, la función no se publica.
- XMTP ve, como hoy, que una dirección entra en el grupo. Los miembros ven quién entra.
- Quien entra no ve mensajes anteriores (MLS).

## 6. Ajustes

Ninguno de la persona. Las cifras por defecto (caducidad, usos) van en una constante del servidor con su valor decidido por el operador; si no hay decisión, la función no se publica.

## 7. Tests y criterio de aceptación

- Lógica pura: caducado, agotado, anulado, código mal formado; el código nunca se guarda en claro; el uso solo cuenta al aprobar; idempotencia de pedir entrar.
- Rutas: 401 sin sesión; 403 al anular el enlace de otro (IDOR); 429 tras 20 intentos; suspendido no entra; nunca devuelve la lista de miembros.
- Migración: solo `CREATE TABLE` y `CREATE INDEX`; test que lo comprueba en el SQL.
- Pantalla: test de fuente (`t()`, `ConfirmDialog` al anular, nada en hover) y harness `/chat?e2e=group&view=invite` con captura.
- Aceptación en Alpha, con dos cuentas propias: A crea el enlace; B lo abre, pide entrar; A aprueba; B está en el grupo y ve los mensajes nuevos, no los anteriores; tras anular, C ve «El enlace ya no funciona».

## 8. Textos del tablero que cambian

- «Quien tenga el enlace puede pedir entrar. No ve los mensajes hasta que entra.» se queda, y se añade «Al entrar, tampoco ve los anteriores.» y «Para añadirle, alguien del grupo tiene que tener Ledger Chat abierto.»
- «Caduca el 20 dic · 3 de 10 usos» y «7 días», «10»: los números de verdad los da el operador; hasta entonces, entre corchetes.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** ¿se acepta que el servidor sepa que existe un grupo con enlace, su nombre, su tamaño y quién pide entrar? Si no, se retira 110 (es la opción sin datos nuevos).
- **Decisión 2 (el operador):** caducidad y usos por defecto y sus máximos.
- **Decisión 3 (el operador):** ¿quién aprueba: solo quien creó el enlace, o cualquier administrador (114)?
- **Decisión 4 (el operador):** ¿alguien bloqueado por un miembro puede entrar por enlace?
- Riesgo: un enlace reenviado mete a desconocidos; por eso la aprobación va encendida de entrada.
- Riesgo: el servidor no puede comprobar que quien crea el enlace es miembro; el daño queda acotado porque solo una app de miembro con permiso añade de verdad.
- No se hace: enlaces de grupo sin cuenta, vista previa de mensajes, ni historial para quien entra.
