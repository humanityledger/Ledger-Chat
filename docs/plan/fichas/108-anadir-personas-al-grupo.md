# Ficha 108: añadir personas a un grupo que ya existe

```
Estado: Propuesta
Pantallas: 108
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 40 (16-dic-2026). PENDIENTE la daba como «Solo diseño» porque `addMembers` existe en `lib/xmtp/groups.ts`, pero en la app no hay ninguna pantalla ni botón que la use para un grupo de chat: es una función nueva con efectos sobre terceros. Hasta que el operador la apruebe no hay código de esta función. **Necesita decisión** (§9).

## 1. Hoy

- `addGroupMember(client, groupId, address)` (`lib/xmtp/groups.ts`) añade una dirección con `group.addMembersByIdentifiers`, dentro de `runGroupSerial`. Solo la llaman las comunidades (`lib/communities/mls.ts`, `syncGroupMembers` y `addMissingMembers`). Ningún componente de chat la llama.
- Los grupos se crean con `createSecureGroup` y `permissions: 0` (`GroupPermissionsOptions.Default` del SDK de XMTP). El comentario de `addGroupMember` dice «Only current group admins can add members (enforced by XMTP MLS)», pero la política por defecto del SDK, tal como la leemos, deja añadir a cualquier miembro. **No verificado aquí** (sin SDK instalado en este entorno): hay que comprobarlo con dos clientes antes de escribir ningún texto.
- La privacidad de quien recibe la invitación ya se respeta al crear un grupo: `CreateGroupModal` pregunta a `/api/user/privacy/invite?address=` y no añade a nadie si la respuesta es «no» o si no se puede leer.
- El tope de 100 miembros solo se comprueba al crear (`createSecureGroup`, `CreateGroupModal`). El tope definitivo es la decisión 113 del operador.
- Los mensajes anteriores no llegan a quien entra: MLS no le da las claves de épocas pasadas (comentario de cabecera de `lib/xmtp/groups.ts`). Las comunidades sí reenvían el historial (`lib/communities/mls-history-backfill.ts`); los grupos de chat no.
- Los detalles del grupo (106, integrada en esta ola) ya muestran cuántos son y quiénes, leído de `group.members()` (`readGroupRoster`).

## 2. Qué haría

Una hoja «Añadir personas» desde los detalles del grupo (106), como el tablero:
- buscador de contactos (los de `lib/contacts`), lista con casillas, sin quien ya está en el grupo (sale de `readGroupRoster`);
- por cada persona elegida, la misma comprobación de privacidad que `CreateGroupModal`; si falla, esa persona no se añade y se dice por qué, con icono y palabra;
- botón «Añadir a N personas»; al terminar, un resumen: añadidas, rechazadas por su privacidad y sin cuenta de XMTP;
- nota fija: «Las personas que añadas verán los mensajes desde ahora, no los anteriores.» (verdad por MLS);
- si la política del grupo no deja añadir a este miembro, el botón no aparece y la fila de 106 lo dice.

Estados: cargando contactos, sin contactos, sin conexión (nada se envía), una persona rechazada, el tope alcanzado, error de XMTP («No se añadió a nadie» solo si es verdad), texto largo en alemán, 200 % y escritorio.

## 3. Datos

Nada nuevo en el servidor ni en Prisma. Los miembros viven en el grupo de XMTP.

## 4. API

Ninguna ruta nueva. Se usa `/api/user/privacy/invite` (ya con `requireWallet`; hoy **sin** límite de frecuencia propio: hay que añadirlo con `getClientIP` antes de llamarla una vez por persona elegida).

## 5. Privacidad

- XMTP ve, como hoy al crear un grupo, que esa dirección entra en el grupo; los demás miembros ven quién entra (mensaje de sistema del grupo).
- Nuestro servidor ve la consulta de privacidad: quién pregunta por quién. Ya pasa al crear un grupo; la pantalla 220 lo debe decir si no lo dice.
- La persona añadida no ve mensajes anteriores.

## 6. Ajustes

Ninguno nuevo. Se respeta el ajuste de privacidad «Grupos» de cada persona.

## 7. Tests y criterio de aceptación

- Lógica pura: quién se puede elegir (sin repetidos, sin ti, sin quien ya está), el tope, el resumen de resultados.
- Con un cliente falso: privacidad «no» → no se llama a `addGroupMember`; respuesta ilegible → no se añade; error de XMTP para una persona → las demás siguen.
- Test de fuente: el texto pasa por `t()`, `ConfirmDialog` si se añaden más de N, nada solo en hover.
- Harness `/chat?e2e=group&view=add` con captura.
- Aceptación: en Alpha, con dos cuentas propias, A añade a B a un grupo existente; B ve los mensajes nuevos y no los anteriores; C, con privacidad «Nadie», no entra.

## 8. Textos del tablero que cambian

- Ninguno hoy: el tablero 108 ya dice la verdad sobre el historial. Si el operador fija el tope (113), la barra lo dice con su número; si no, sin número.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** ¿quién puede añadir? Cualquier miembro (lo que creemos que hace hoy `permissions: 0`) o solo quien creó el grupo. Si es lo segundo, hay que crear los grupos nuevos con otra política y los existentes se quedan como están.
- **Decisión 2 (el operador, 113):** el tope de miembros de un grupo.
- No se quitan personas ni se cambian administradores: eso es 114.
- No se reenvía el historial a quien entra (sería una función aparte, como el backfill de comunidades).
