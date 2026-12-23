# Ficha 114: administradores del grupo

```
Estado: Propuesta
Pantallas: 114 (va con 108 y 109)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 74 (23-dic-2026), ola 59 del plan («Grupos»). **Necesita decisión** del operador (§9): dar o quitar a alguien poderes sobre los demás miembros es un efecto sobre terceros. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 6a476d2)

- XMTP ya tiene administradores en cada grupo, también en los de chat: el SDK 5.2.0 da `listAdmins()`, `listSuperAdmins()`, `addAdmin(inboxId)`, `removeAdmin(inboxId)`, `addSuperAdmin` y `removeSuperAdmin` (tipos del paquete publicado). Quien crea el grupo es su super administrador (`metadata().creatorInboxId`; por verificar con dos clientes).
- La app los lee en un solo sitio para grupos de chat: `listUserGroups` (`lib/xmtp/groups.ts`) calcula `isAdmin` e `isSuperAdmin` de uno mismo, y nadie los enseña. Solo las comunidades los cambian: `grantAdmins` (`lib/communities/mls.ts`) hace administradores de XMTP a los `ADMIN` de la comunidad y a nadie más, desde la app del super administrador.
- En los grupos de chat no hay papeles en el servidor (no hay modelo de grupo en Prisma): el papel solo vive en XMTP.
- Con la política de hoy (`permissions: 0`, ficha 109), ser administrador cambia poco dentro de la app: la app no tiene pantalla para quitar a nadie ni para cambiar el nombre, y añadir personas (108) puede que lo pueda hacer cualquiera. **Por eso 114 solo tiene sentido con 109** (o con una pantalla de quitar personas, que no se propone aquí).

## 2. Qué haría

Desde los detalles del grupo (106), la fila «Miembros» abre «Administración», como el tablero:
- arriba, la administración (de `listAdmins()` y `listSuperAdmins()` tras `sync`), con «Tú» y el papel con palabra: «Creó el grupo» o «Administración»;
- debajo, los demás miembros (de `readGroupRoster`), cada uno con su nombre (`getDisplayName`);
- quien creó el grupo ve «Hacer admin» en cada miembro y «Quitar» en cada administrador, los dos con `ConfirmDialog` («Marc podrá añadir y quitar personas y cambiar los permisos que lo permitan.»);
- los demás ven la lista sin botones;
- cada cambio lo ven todos los miembros (mensaje de sistema de XMTP; la app lo dice en una línea del chat).

Estados: cargando, no se pudo leer, sin conexión (sin botones), cambio rechazado (vuelve a como estaba, con icono y palabra), un solo miembro, texto largo en alemán, 200 % y escritorio.

## 3. Datos

Nada nuevo en el servidor ni en Prisma: los papeles viven en el grupo de XMTP.

## 4. API

Ninguna ruta nueva.

## 5. Privacidad

Los miembros ya ven quién está; con esto ven también quién administra. Nuestro servidor no ve nada nuevo; la pantalla 220 no cambia.

## 6. Ajustes

Ninguno nuevo.

## 7. Tests y criterio de aceptación

- Lógica pura: de las listas de XMTP a las dos secciones (sin repetidos, «Tú» arriba, quien creó el grupo primero); quién ve botones; nunca «Quitar» sobre quien creó el grupo ni sobre uno mismo si eso deja el grupo sin super administrador.
- Con un grupo falso: «Hacer admin» llama a `addAdmin` con el `inboxId` de esa persona y no con su dirección; un error no cambia la lista; nada sin conexión.
- Test de fuente: `ConfirmDialog`, textos con `t()`, nada solo en hover.
- Harness `/chat?e2e=group&view=admins` con captura.
- Aceptación en Alpha, con dos cuentas propias: A (creó el grupo) hace admin a B; B lo ve en su lista; A le quita el papel y B deja de verse arriba.

## 8. Textos del tablero que cambian

- «Administradora» o «Administrador» por persona pasa a «Administración» (sin género que la app no sabe) y, para quien creó el grupo, «Creó el grupo».
- La hoja dice qué puede hacer la administración según la política del grupo (109), no una lista fija.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** ¿se ofrece nombrar administradores en los grupos de chat? Si 109 se queda en `Default` y no hay pantalla de quitar personas, el papel casi no cambia nada y lo honrado sería retirar 114.
- **Decisión 2 (el operador):** ¿más de un super administrador (`addSuperAdmin`), o solo quien creó el grupo? La propuesta es solo quien lo creó.
- Riesgo: confundir `inboxId` y dirección al llamar a XMTP; se fija con un test.
- No se hace: quitar personas del grupo, transferir el grupo ni papeles en el servidor.
