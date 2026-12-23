# Ficha 109: permisos del grupo

```
Estado: Propuesta
Pantallas: 109 (va con 108 y 114)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 74 (23-dic-2026), ola 59 del plan («Grupos»). **Necesita decisión** del operador (§9): cambia lo que unos miembros pueden hacer a otros. Sin código hasta que la apruebe; esta ficha no se aprueba por la delegación del 16-12-2026, porque el encargo de esta ejecución deja fuera lo que tiene efectos sobre terceros.

## 1. Hoy (comprobado con `git grep` en `main` 6a476d2)

- Todos los grupos de chat se crean con `permissions: 0` (`createSecureGroup` en `lib/xmtp/groups.ts`, en `newGroupOptimistic` y en `newGroupWithIdentifiers`). En `@xmtp/wasm-bindings` 1.6.6 (la que usa `@xmtp/browser-sdk` 5.2.0), `GroupPermissionsOptions` es `Default = 0`, `AdminOnly = 1`, `CustomPolicy = 2`.
- El SDK 5.2.0 deja leer y cambiar la política de un grupo ya creado: `group.permissions()` devuelve `policyType` y `policySet` (`addMemberPolicy`, `removeMemberPolicy`, `addAdminPolicy`, `removeAdminPolicy`, `updateGroupNamePolicy`, `updateGroupDescriptionPolicy`, `updateGroupImageUrlSquarePolicy`, `updateMessageDisappearingPolicy`), y `group.updatePermission(PermissionUpdateType, PermissionPolicy, MetadataField?)` la cambia. `PermissionPolicy`: `Allow`, `Deny`, `Admin`, `SuperAdmin`, `DoesNotExist`, `Other`. Leído de los tipos del paquete publicado (`index.d.ts` y `bindings_wasm.d.ts`), no de la app: la app no llama a ninguna de las dos.
- **No hay ningún permiso de «enviar mensajes» ni de «enviar archivos»** en la política de XMTP: el conjunto de arriba es todo lo que el protocolo hace cumplir.
- Qué deja hacer `Default` a cada papel: **no verificado aquí.** Lo que creemos (cualquier miembro añade y cambia el nombre; solo la administración quita; solo quien creó el grupo nombra administradores) no se ha podido contrastar: la documentación de XMTP no se pudo leer en esta ejecución y no hay dos clientes en este entorno. La pantalla no lo daría por supuesto: lo leería con `group.permissions()`.
- En la app no hay ninguna pantalla que cambie el nombre o la imagen de un grupo, ni que quite a alguien (`removeGroupMember` solo la usan las comunidades y el harness R8). Los mensajes temporales del grupo son de la app (el temporizador de cada uno, pantalla 115), no los de XMTP.
- Los detalles del grupo (106, integrada) no tienen fila «Permisos».

## 2. Qué haría

Una fila «Permisos» en los detalles del grupo (106) que abre la hoja del tablero, con lo que XMTP hace cumplir:
- «Todos los miembros pueden»: **Añadir personas** (`AddMember`: `Allow` o `Admin`) y **Cambiar el nombre, la descripción y la imagen** (`UpdateMetadata` para `GroupName`, `Description` e `ImageUrlSquare` a la vez: `Allow` o `Admin`).
- Nota fija: «La administración siempre puede hacer todo esto.» (verdad con `Admin`).
- Quien no puede cambiarla ve la hoja en solo lectura, con «Solo quien creó el grupo puede cambiarlo». El `policySet` del SDK no trae quién puede cambiar la propia política: se ofrece solo a quien es `superAdmins` del grupo, y si XMTP rechaza el cambio, se dice (por verificar con dos clientes).
- Cada cambio lo ven todos: XMTP manda su mensaje de sistema; la app lo dice en una línea del chat («Ana ha cambiado quién puede añadir personas»).
- Grupos nuevos: si el operador lo decide (D1 de la ficha 108), se crean con `AdminOnly` en lugar de `Default`; los existentes no cambian solos.

Estados: cargando (lee `permissions()` tras `sync`), no se pudo leer («No se pudo leer. No se ha cambiado nada.»), sin conexión (interruptores desactivados), cambio rechazado por XMTP (vuelve a como estaba, con icono y palabra), texto largo en alemán, 200 % y escritorio.

## 3. Datos

Nada nuevo en el servidor ni en Prisma. La política vive en el grupo de XMTP y la ve cada miembro.

## 4. API

Ninguna ruta nueva.

## 5. Privacidad

Nada sale del dispositivo salvo el cambio de política, que XMTP reparte cifrado a los miembros. Nuestro servidor no ve nada nuevo; la pantalla 220 no cambia.

## 6. Ajustes

Ninguno nuevo (la política es del grupo, no de la persona).

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/xmtp/group-permissions.ts`): de `policySet` a los dos interruptores y vuelta; `Other` o `DoesNotExist` → solo lectura con «Personalizado»; quién puede editar.
- Con un grupo falso: un cambio llama a `updatePermission` con el tipo y la política exactos; un error deja el interruptor como estaba; nada se llama sin conexión.
- Test de fuente: textos con `t()`, sin acciones solo en hover, sin «Enviar mensajes» ni «Enviar archivos».
- Harness `/chat?e2e=group&view=permissions` con captura.
- Aceptación en Alpha, con dos cuentas propias: A pone «Añadir personas» en administración; B, miembro, ya no ve «Añadir personas» (108) y, si lo intenta con otro cliente, XMTP lo rechaza.

## 8. Textos del tablero que cambian

- Fuera «Enviar mensajes» y «Enviar archivos»: XMTP no tiene ese permiso; un interruptor que solo esconda el botón en nuestra app no impediría nada.
- «Cambiar nombre e imagen» pasa a «Cambiar el nombre, la descripción y la imagen» (van juntos) y solo tiene sentido cuando exista la pantalla para cambiarlos; hasta entonces, la fila dice que afecta a otras apps de XMTP.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador, la misma que D1 de 108):** ¿los grupos nuevos nacen con `Default` (lo de hoy) o con `AdminOnly`?
- **Decisión 2 (el operador):** ¿se ofrece la hoja para cambiar la política de los grupos que ya existen, o solo se muestra?
- Riesgo: cambiar la política mal por un valor de enumeración equivocado entre versiones del SDK (5.2.0 hoy, v8 en `lib/xmtp/v8`). Se fija con un test contra los valores publicados.
- No se hace: permisos para enviar mensajes o archivos, quitar personas (sería moderación con efectos sobre terceros, ficha aparte), ni nombrar administradores (114).
