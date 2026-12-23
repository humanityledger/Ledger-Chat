# Ficha 139: transferir la propiedad de una comunidad

```
Estado: Propuesta
Pantallas: 139
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 77 (23-dic-2026), ola 60 del plan («Comunidades I»). **Necesita decisión** del operador (§9): da a otra persona el poder de borrar la comunidad para todos y de cambiar la administración, y el tablero pide la llave de acceso para confirmarlo (identidad y `passkey.ts`, que esta ejecución no puede tocar). El plan pide además «confirmación fuerte y un test de que nadie se queda sin dueño» (PROMPT_INTEGRACION_TOTAL §7). Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` adc5e0f)

- La propiedad es una sola columna: `Community.ownerAddress` (`prisma/schema.prisma`). Los demás papeles son `CommunityMember.role` (`ADMIN`, `MODERATOR`, `MEMBER`); `roleOf` (`lib/communities/roles.ts`) mira primero `ownerAddress`, así que el dueño puede no tener fila de miembro.
- Solo el dueño borra la comunidad (`DELETE /api/chat/communities` y `DELETE /api/chat/communities/[id]`) y solo el dueño nombra admins (`assignableRoles`, y la ruta de papeles de `app/api/chat/communities/[id]/members/route.ts`, «The owner's role is fixed»).
- **El dueño no puede irse ni ser expulsado** (`DELETE …/members`: «The owner cannot be removed. Delete the community instead.»; Gestionar no le ofrece «Salir», `components/communities/CommunityManage.tsx`). Hoy, quien deja de querer llevar una comunidad solo puede borrarla.
- **No existe transferir la propiedad**: ninguna ruta cambia `ownerAddress` después de crear la comunidad (solo `POST` la escribe al crear, y `recreate` al rehacer una antigua en MLS, con quien la rehace como dueño).
- En las comunidades cifradas, cada canal es un grupo de XMTP cuyo **super admin es quien lo creó**: el canal principal y los que creó el dueño, el dueño; un canal creado por un admin (`createChannelGroup`, `lib/communities/mls.ts`, se ejecuta en la app de quien lo crea), ese admin. `grantAdmins` (misma ruta) solo actúa en la app del super admin de cada grupo. El SDK 5.2.0 tiene `addSuperAdmin`, `removeSuperAdmin` y `listSuperAdmins` (tipos publicados de `@xmtp/browser-sdk` 5.2.0, `dist/index.d.ts`); la app no los usa.
- Los límites contra oleadas de comunidades abusivas cuentan las comunidades que **crea** cada persona (`creationLimit` y `creationCounts`, `app/api/chat/communities/route.ts`); la revisión de nombre y descripción usa el historial del dueño (`decideFor(current.ownerAddress, …)`).
- No hay ninguna confirmación de una acción con la llave de acceso que el servidor compruebe. `navigator.credentials.get` solo aparece en `lib/aztec/wallet/passkey.ts` (la cuenta) y en `lib/chat/record-passkey.ts`, que deriva una clave para los registros con un reto generado en el dispositivo: no confirma nada ante el servidor.

## 2. Qué haría

- **Gestionar › Transferir la propiedad**, solo para el dueño (una capacidad nueva `transferOwnership` en `ROLE_ABILITIES`, solo `OWNER`): la hoja del tablero, con el nombre de la comunidad, la nota «La nueva persona dueña podrá borrar la comunidad y cambiar la administración. Tú pasarás a admin.» y la lista de **admins** actuales (con nombre y papel con icono y palabra). Elegir a alguien y «Transferir a <nombre>» abre `ConfirmDialog` con lo que no se puede deshacer.
- **Confirmación fuerte:** la que decida el operador (§9, decisión 2). Sin decisión, como mínimo, escribir el nombre de la comunidad en el diálogo.
- **Después:** quien transfiere pasa a `ADMIN` y ve en Gestionar «Salir de esta comunidad»; la nueva persona dueña ve «Borrar la comunidad» y una línea de sistema en el canal principal: «<nombre> te ha pasado la propiedad de esta comunidad».
- **Comunidades cifradas:** antes de transferir, la app del dueño hace super admin a la nueva persona en cada grupo de canal donde él lo es (`addSuperAdmin`), y no se quita a sí misma (así nadie se queda sin super admin si algo falla a medias). Si algún grupo no se alcanza, no se transfiere y se dice: «No se pudo preparar el canal <nombre>. No se ha cambiado nada.»
- Estados: sin admins («Primero nombra admin a alguien en Miembros»), cargando, error («No se transfirió. Sigues siendo dueño.»), comunidad congelada o retirada (bloqueado, como el resto de Gestionar), comunidad antigua de solo lectura (sin la opción), sin conexión (botón desactivado), texto largo en alemán, 200 % y escritorio.

## 3. Datos

- Sin columnas nuevas obligatorias. En una transacción: `Community.ownerAddress` = la nueva persona **solo si** sigue siendo el que llama (compare-and-set con `updateMany where { id, ownerAddress: caller }`), la fila de miembro del antiguo dueño se crea o pasa a `ADMIN`, y la de la nueva persona sigue (su papel deja de contar, porque manda `ownerAddress`).
- Opcional (decisión 3): un registro de transferencias para el equipo de moderación (`CommunityOwnershipTransfer`: comunidad, de quién, a quién, cuándo), tabla nueva y aditiva, sin tocar filas existentes.

## 4. API

- `POST /api/chat/communities/[id]/owner` (nueva), con `requireWallet(req)`, `getClientIP(req)` y `checkRateLimit` (por persona e IP), cuerpo `{ to: <dirección> }` validado con la expresión de direcciones de la ruta de miembros.
- Comprobaciones, en este orden: el que llama es el dueño de **esa** comunidad (IDOR); `refuseIfCommunityLocked`; la comunidad no es antigua de solo lectura (`legacyPostsClosed`); `to` es `ADMIN` de esa comunidad y no es el que llama; el compare-and-set cambia una fila (si no, 409: otra transferencia ganó).
- Idempotencia: repetir la misma transferencia ya hecha da 409 con el dueño actual, sin cambiar nada.

## 5. Privacidad

- Sale del dispositivo la dirección de la nueva persona dueña hacia nuestro servidor, que ya la conoce como miembro. En XMTP, el cambio de super admin lo ven todos los miembros del grupo, como cualquier cambio de administración. Nuestro servidor no ve nada nuevo que la pantalla 220 deba contar (salvo el registro de la decisión 3, si se aprueba).

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/communities/ownership.ts`): quién puede transferir y a quién (solo `OWNER` → solo `ADMIN`, nunca a sí mismo), el plan de grupos donde hay que añadir super admin.
- Ruta: un admin, un moderador o alguien de otra comunidad reciben 403; `to` miembro o moderador, 400; congelada, el error de `refuseIfCommunityLocked`; dos transferencias a la vez dejan **un solo dueño** (una gana con el compare-and-set, la otra 409); tras transferir, el antiguo dueño es `ADMIN`, puede salir, y ya no puede borrar; la comunidad **nunca queda sin dueño** en ningún camino de error (test con fallo inyectado entre pasos).
- Con un grupo falso: `addSuperAdmin` se llama una vez por grupo donde el dueño es super admin; si uno falla, no se llama a la ruta.
- Pantalla: textos con `t()`, `ConfirmDialog` presente, sin acciones solo en hover.
- Harness `/chat?e2e=communities&view=transfer` y captura.
- Aceptación en Alpha con dos cuentas propias: A transfiere a B (admin); B borra un canal de prueba; A sale de la comunidad.

## 8. Textos del tablero que cambian

- «La nueva propietaria» y «Tú pasarás a administradora» se escriben sin género de la persona (la app no lo sabe).
- La lista solo trae admins: el tablero ofrece también a una moderadora (Lena Novak), y pasarle la propiedad a quien no administra saltaría el orden de papeles de `roles.ts`. Si el operador quiere ofrecer a moderadores o miembros, se decide (decisión 1).
- «Te pediremos tu llave de acceso» se queda fuera hasta la decisión 2.
- «No se puede deshacer sin que Hugo te la devuelva» es verdad con este diseño (la nueva persona dueña puede transferirla otra vez) y se queda.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** ¿a quién se puede transferir: solo a admins (recomendado), también a moderadores, o a cualquier miembro? ¿Debe aceptar la otra persona antes de serlo?
- **Decisión 2 (el operador):** la confirmación fuerte. Con la llave de acceso haría falta una confirmación nueva sobre `passkey.ts`, que esta línea de trabajo no toca; la alternativa sin claves es escribir el nombre de la comunidad.
- **Decisión 3 (el operador, moderación):** ¿se guarda un registro de transferencias, y se exige que la nueva persona dueña de una comunidad pública esté verificada o pase la misma revisión que quien crea una (`creationLimit`, `decideFor`)? Sin eso, una comunidad revisada podría pasar a una cuenta nueva.
- Riesgo: una transferencia a medias en XMTP (servidor cambiado, super admin no) dejaría a la nueva persona sin poder sincronizar admins; por eso los grupos se preparan antes y el servidor cambia al final.
- No se hace: transferir sin conexión, transferir una comunidad antigua de solo lectura, quitar al antiguo dueño de super admin de XMTP (lo hará la nueva persona si quiere, cuando exista 114 para comunidades), ni recuperar la propiedad de un dueño que ya no entra (eso es soporte, con decisión aparte).
