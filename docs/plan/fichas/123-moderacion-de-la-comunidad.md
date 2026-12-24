# Ficha 123: moderación de la comunidad, denuncias abiertas

```
Estado: Propuesta
Pantallas: 123 (y la pestaña «Abiertas» que comparte con 141)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 88 (24-dic-2026), bloque B del plan («Falta una parte», ola 55), sobre `main` 6ea38af. **Necesita decisión** del operador (§9): es moderación con efectos sobre terceros (la administración de una comunidad decidiría sobre denuncias contra otras personas y podría borrar lo que escribieron o quitarlas), cambia quién lee las denuncias, que hoy solo lee el operador, y pide PROTOCOLO §8 completo. Es la mitad abierta de la ficha 141 (denuncias resueltas) y comparte con ella la decisión 1. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 6ea38af)

- Las denuncias se guardan en `ModerationReport` (`prisma/schema.prisma`): `kind` (`message`, `account`, `member`, `community`), `reason`, `reportedAddress`, `communityId`, `evidence` (texto que adjunta quien denuncia, apagado por defecto), `status` (`PENDING`, `ESCALATED`, `RESOLVED`), `resolvedAt`, `resolvedBy`, `resolution` (`dismissed`, `actioned`). Las recibe `POST /api/moderation/report`: una denuncia por persona y objetivo, escala a las 3 personas distintas y a la primera si es `child_safety`.
- **Solo las lee el operador:** `GET` y `POST /api/operator/reports` (`requireOperator`, `groupReports` de `lib/moderation/policy.ts`). Ninguna ruta de `app/api/chat/communities` lee `moderationReport`; Gestionar (`components/communities/CommunityManage.tsx`) tiene «Moderación y modo lento» (ajustes), no denuncias.
- **Qué se puede denunciar dentro de una comunidad:**
  - a un miembro, desde su ficha (`components/communities/MemberSheet.tsx`): `member:<comunidad>:<dirección>`, con el motivo fijo «Community member» (no se elige motivo);
  - la comunidad entera, desde Gestionar (`kind: "community"`), que es del operador (la oculta de Descubrir con varias denuncias, `lib/moderation/raid.ts`).
  - **Una publicación no se puede denunciar:** `CommunityReader.tsx` no tiene «Denunciar». El tablero dibuja publicaciones denunciadas («Gana un 30 % diario…»), y eso no existe todavía.
- **Lo que la administración ya puede hacer a otros:** quitar a un miembro de rango menor (`canActOn`, `lib/communities/roles.ts`; `DELETE` en `app/api/chat/communities/[id]/members`) y, **solo en las comunidades abiertas**, borrar una publicación ajena (`deleteOpenPost`, `lib/communities/open-posts.ts`: autor, dueño, admin o moderador). En las cifradas el servidor no ve las publicaciones y no puede borrarlas. **No existe** silenciar a un miembro durante un tiempo.

## 2. Qué haría (si se decide que sí)

- **Antes, una pieza pequeña:** «Denunciar» en el menú de una publicación de comunidad (`CommunityReader`), con la misma hoja `ReportMessageSheet` y sus motivos (`REPORT_REASON_VALUES`). Envía `kind: "message"`, `communityId` y `messageHash: post:<comunidad>:<id de la publicación>`; en las cifradas, «Adjuntar el texto» como en los chats (apagado por defecto). La ficha de miembro pasa a pedir el motivo con la misma hoja.
- **Gestionar › Moderación › Abiertas · N** (dueño, admin y moderador): una fila por objetivo denunciado en **esa** comunidad, la más reciente arriba:
  - quién o qué: foto y nombre de la persona denunciada; si es una publicación, su texto (abiertas: el del servidor; cifradas: el que adjuntó quien denunció, marcado «Texto que adjuntó quien denuncia», o «No se adjuntó el texto»);
  - «Denunciado por <motivo> · N personas» (personas distintas, nunca quiénes) y la hora;
  - acciones, cada una con `ConfirmDialog`: **Mantener** (cierra la denuncia en la comunidad), **Borrar la publicación** (solo en las abiertas, por `deleteOpenPost`), **Quitar de la comunidad** (solo sobre alguien de rango menor, por la ruta de miembros que ya existe). Cada acción resuelve la denuncia con `resolvedScope: community`.
- Estados: sin denuncias («No hay denuncias abiertas en esta comunidad»), cargando sin brillo, error («No se cambió nada»), sin conexión, comunidad congelada o retirada por el operador (solo lectura, `settingsLocked`), sin permiso (un miembro no ve la sección), texto largo y escritorio.
- **No entra en la cola de la comunidad:** las denuncias `child_safety` (van al operador al momento y se quedan allí), las de `kind` `account` y `community`, y las que ya resolvió el operador.

## 3. Datos

- Migración aditiva, común con 141: `resolvedScope String @default("operator")` en `ModerationReport` (`operator` o `community`). Lo resuelto por la comunidad **no** cierra la copia del operador: el operador sigue viéndolo todo, con la nota de qué hizo la comunidad.
- Sin columnas para la publicación: va en `messageHash` (`post:<comunidad>:<id>`), que `HASH_RE` ya admite. `POST /api/moderation/report` necesitaría comprobar que `communityId` coincide con el del prefijo.
- Nada en el dispositivo ni en XMTP.

## 4. API

- `GET /api/chat/communities/[id]/reports?status=open` (la misma ruta que 141 con `status=resolved`): `requireWallet(req)`, `checkRateLimit` con la wallet y `getClientIP(req)` (30 por minuto), y el papel del que llama en **esa** comunidad (dueño, admin o moderador; si no, 403). La consulta filtra siempre por `communityId` del parámetro, `kind` `member` o `message`, sin `child_safety`. Respuesta agrupada por objetivo, paginada (50), **sin `reporterAddress`**. `evidence` solo en las cifradas y solo a quien ya es miembro (lo podría leer en el grupo de todos modos).
- `POST /api/chat/communities/[id]/reports` `{ key, action: "keep" | "delete" | "remove" }`: mismas comprobaciones; `delete` solo si la comunidad es abierta y la publicación es de esa comunidad; `remove` solo con `canActOn`; idempotente (resolver dos veces devuelve el mismo estado). Cada acción queda en `logAction` (`lib/moderation/store.ts`).
- En `POST /api/moderation/report`: una denuncia de publicación o de miembro con `communityId` solo se acepta si quien denuncia es miembro de esa comunidad. Si no, cualquiera podría llenar la cola de otra comunidad.

## 5. Privacidad

- Quien denuncia nunca sale en ninguna respuesta de la comunidad; la persona denunciada no sabe nada hasta que se actúa (como hoy).
- **Lo nuevo:** la administración de la comunidad vería motivos y recuentos que hoy solo ve el operador, y en las cifradas el texto que adjuntó quien denuncia. Eso cambia la pantalla 220 (quién lee las denuncias), la ayuda de moderación y las normas de la comunidad (`lib/docs/pages/community-guidelines.ts`, «User Moderation»), que se proponen al abogado y al operador (OD-8), nunca se reescriben aquí.
- Un recuento muy bajo («1 persona») en una comunidad pequeña puede delatar a quien denunció. Propuesta: con menos de 2 personas, «Denunciado por spam», sin número.
- XMTP no ve nada nuevo.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- Ruta GET y POST con sesión, limitador y Prisma simulados: sin sesión 401; un miembro, alguien de otra comunidad y cabeceras de dirección falsificadas 403 (IDOR); una denuncia de otra comunidad nunca sale; sin `reporterAddress`; `child_safety`, `account` y `community` nunca salen; `delete` en una cifrada 400; `remove` sobre el dueño o alguien de igual rango 403; resolver dos veces, idempotente; comunidad congelada 423; 429 al pasar el límite.
- `POST /api/moderation/report`: una denuncia `post:` con un `communityId` distinto al del prefijo, o de alguien que no es miembro, no entra en la cola.
- Lógica pura: agrupar por objetivo, ocultar el número por debajo de 2, el texto de cada acción de una tabla cerrada.
- Pantalla: textos con `t()`, estados con icono y palabra, `ConfirmDialog` en cada acción, nada solo en hover.
- Aceptación en Alpha con tres cuentas propias: B denuncia una publicación de C en la comunidad abierta de A; A la ve sin saber que fue B, la borra, la publicación desaparece para todos y el operador ve la denuncia con «Borrada por la comunidad».

## 8. Textos del tablero que cambian

- «Silenciar 24 h»: no existe silenciar a un miembro; fuera, o una función nueva aparte.
- «Borrar»: solo en las comunidades abiertas; en las cifradas, fuera (el servidor no puede).
- «[Mensaje denunciado, visible solo para moderación]»: en las cifradas, el texto que adjuntó quien denuncia, marcado como tal, o «No se adjuntó el texto».
- «Quien denuncia no se muestra a la persona denunciada»: se queda corto; tampoco se muestra a la moderación. Propuesta: «Nadie en la comunidad ve quién denunció.»
- «Builders Madrid», «Promo Global», «@nuevo_8841» y las cifras son ejemplos.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador, común con 141):** ¿la administración de una comunidad modera sus propias denuncias, o siguen siendo solo del operador? Recomendación nuestra: sí, solo las de `member` y `message` de esa comunidad, y el operador conserva todas.
- **Decisión 2 (el operador):** ¿quién de la administración modera: dueño, admin y moderador (lo que ya pueden quitar y borrar hoy) o solo dueño y admin? Recomendación nuestra: los tres, como `deleteOpenPost`.
- **Decisión 3 (el operador):** ¿se enseña el texto adjunto de una cifrada a la moderación? Recomendación nuestra: sí, marcado como no comprobado, porque quien modera ya es miembro y puede leer la publicación en el grupo.
- **Decisión 4 (el operador y el abogado, OD-8):** el cambio en las normas de la comunidad y en la ayuda de moderación.
- Riesgos: una administración podría usar la cola contra alguien (por eso nunca sale quién denunció y el operador ve cada acción); un texto adjunto puede ser falso (por eso va marcado); una cola llena de denuncias falsas (por eso solo denuncian miembros, con el límite de 20 por hora que ya existe).
- No se hace: silenciar miembros, borrar en las cifradas, apelaciones (son de Soporte), denuncias de cuentas o de comunidades enteras (del operador), cifras de tiempo de respuesta (141, decisión 3).
