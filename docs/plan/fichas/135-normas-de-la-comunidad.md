# Ficha 135: normas de la comunidad

```
Estado: Aprobada por el operador (26-12-2026), forma B: «135 Normas (cifradas)» (docs/plan/DECISIONES_2026-12-26.md)
Pantallas: 135 (y la fila «Normas» de la columna derecha de 125)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 77 (23-dic-2026), ola 60 del plan («Comunidades I»). **Necesita decisión** del operador (§9): pone en nuestro servidor un texto nuevo escrito por la administración, que en las comunidades privadas hoy no existe fuera del grupo cifrado, y en las públicas tendría que pasar por la misma revisión que el nombre y la descripción (moderación). Sin código hasta que la apruebe; el encargo de esta ejecución deja fuera la moderación con efectos sobre terceros y los datos que solo decide el operador.

## 1. Hoy (comprobado con `git grep` en `main` adc5e0f)

- Una comunidad tiene `name` (60), `description` (280), `isPrivate`, `openPosts`, `ownerAddress` y su estado de moderación (`model Community` en `prisma/schema.prisma`). **No hay normas** en el modelo ni en ninguna pantalla. Las únicas «reglas» del código son los permisos de `CommunityPermission` (`lib/communities/settings.ts`: quién publica, archivos, enlaces, modo lento), que la app de cada miembro aplica (`ENFORCEMENT_NOTE_MLS`).
- El nombre y la descripción se cambian con `UPDATE_INFO` (`PATCH /api/chat/communities`, `app/api/chat/communities/route.ts`) o con `PATCH /api/chat/communities/[id]`. En una comunidad pública activa, el cambio pasa por `decideFor` (`lib/moderation/raidStore`) y puede quedar en `PENDING_REVIEW` (auditoría C-04).
- La descripción del grupo de XMTP de cada canal no sirve para guardar normas: lleva la marca `hl.community.v1` (`COMMUNITY_GROUP_MARK`, `lib/communities/group-marker.ts`), con la que la app distingue un canal de un chat de grupo.
- Lo que más se parece hoy: la administración puede **fijar** una publicación con título propio (145, integrada; `PIN_MESSAGE` en `PATCH /api/chat/communities`: el dueño, los admins, los moderadores y, si la comunidad lo permite, los miembros), y quien entra la ve en la barra de fijados. En una comunidad privada esa publicación va cifrada en el grupo.

## 2. Qué haría

- **Gestionar › Normas** (solo `OWNER` y `ADMIN`, la capacidad `editInfo` de `lib/communities/roles.ts`): un campo de texto de hasta `[LÍMITE]` caracteres, una norma por línea, con «Guardar las normas». Vacío = sin normas.
- **Leer las normas:** una fila «Normas» en la información de la comunidad (y en la columna derecha del escritorio, 125) que abre la hoja del tablero: título «Normas», nombre de la comunidad, las líneas como lista y «Última actualización: <fecha>». Una acción, «Entendido», que solo cierra la hoja.
- **Antes de entrar** (solo opción A): en Descubrir y en `/join/[code]`, «Ver las normas» bajo la descripción.
- Estados: sin normas (la fila no aparece; en Gestionar, «Esta comunidad no tiene normas»), cargando (esqueleto sin brillo), error al guardar («No se guardó. Las normas siguen como estaban.»), en revisión («Las normas nuevas se verán cuando Ledger Chat las revise»), comunidad congelada o retirada (solo lectura, como el resto de Gestionar), texto largo en alemán, 200 % y escritorio.

## 3. Datos (dos opciones; decide el operador)

- **A. En el servidor, como la descripción.** Migración aditiva de Prisma: `Community.rules String?` y `Community.rulesUpdatedAt DateTime?`, ambos nulos por defecto; ninguna fila existente cambia. El servidor las lee en claro, también en las comunidades privadas.
- **B. Cifradas, como una publicación fijada.** Sin columnas nuevas: «Guardar las normas» publica en el canal principal una publicación con el título «Normas» y la fija (lo que ya hace 145); la fila «Normas» abre la última fijada con ese título. El servidor no ve nada nuevo en las privadas. Solo la ven los miembros; no hay normas antes de entrar, ni en las comunidades antiguas de solo lectura (`lib/communities/legacy.ts`).

## 4. API

- **A:** una acción nueva `UPDATE_RULES` en `PATCH /api/chat/communities` (donde ya están `UPDATE_INFO` y `UPDATE_PERMISSIONS`), solo para `OWNER` y `ADMIN` de **esa** comunidad (IDOR: el `communityId` del cuerpo se comprueba contra la membresía del que llama, como hacen las acciones vecinas); texto con `cleanCommunityText` y el límite; `refuseIfCommunityLocked`; en una pública activa, `decideFor` con las normas; límite de frecuencia por persona e IP (`checkRateLimit` con `getClientIP(req)`). La sesión sale de `requireWallet(req)`, como en el resto de esa ruta (cookie firmada, nunca cabeceras de dirección). `GET /api/chat/communities/[id]` devuelve `rules` y `rulesUpdatedAt` a quien ya ve la descripción.
- **B:** ninguna ruta nueva: `PIN_MESSAGE` ya comprueba quién puede fijar. La app ofrece «Gestionar › Normas» solo con `editInfo` (dueño y admins), aunque fijar lo puedan más papeles.

## 5. Privacidad

- **A:** sale del dispositivo el texto de las normas hacia nuestro servidor, que lo guarda en claro y lo enseña a cualquiera que vea la comunidad (en una pública, a cualquiera con sesión). Es un dato nuevo: la pantalla 220 (`lib/privacy/server-sees.ts`) gana la fila «Las normas de las comunidades» y Gestionar › Normas lo dice bajo el campo: «Las normas no van cifradas: nuestro servidor las guarda para enseñarlas antes de entrar.»
- **B:** nada nuevo sale del dispositivo; la publicación va cifrada a los miembros como cualquier otra. 220 no cambia.
- En las dos: no se guarda quién pulsó «Entendido».

## 6. Ajustes

Ninguno: las normas son de la comunidad, no de la persona.

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/communities/rules.ts`): de texto a líneas (vacías fuera, límite, recorte), y quién puede editarlas (`editInfo`).
- Ruta (A): un miembro, un moderador o alguien de otra comunidad reciben 403; un admin guarda; una comunidad congelada da el error de `refuseIfCommunityLocked`; una pública activa con normas de raid queda en `PENDING_REVIEW`; idempotencia (guardar lo mismo dos veces no cambia `rulesUpdatedAt`); el límite de frecuencia corta.
- Pantalla: textos con `t()`, la hoja con un `h1`, sin acciones solo en hover, «Entendido» no envía nada (test de fuente: ninguna llamada de red en el cierre).
- Harness `/chat?e2e=communities&view=rules` y captura.
- Aceptación en Alpha con dos cuentas propias: A (admin) guarda tres normas; B (miembro) las ve en la información de la comunidad con la fecha; B no ve «Gestionar › Normas».

## 8. Textos del tablero que cambian

- «Última actualización: 2 dic · por Lucía Romero» pasa a «Última actualización: <fecha>»: en A no se guarda quién (como «Fijado por», omitido en 145); en B el autor es el de la publicación.
- Las cuatro normas del tablero son ejemplos; ninguna sale de la app.
- La fila «Normas» de 125 solo aparece con normas.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** A (servidor, visibles antes de entrar, revisadas en las públicas) o B (cifradas, solo para miembros, sobre lo que ya existe). Recomendación nuestra: B para empezar, porque no añade nada al servidor ni a la moderación; A si las normas deben verse antes de entrar.
- **Decisión 2 (el operador, solo A):** `[LÍMITE]` de caracteres (la descripción tiene 280) y si las normas de una comunidad pública pasan por la revisión de `decideFor`.
- No se hace: aceptar las normas como requisito para entrar, sanciones automáticas por incumplirlas, ni denuncias «por saltarse las normas» (moderación, 123 y 141).
- Riesgo (A): un texto ofensivo en las normas de una comunidad privada no lo revisa nadie, igual que hoy la descripción de una privada.
