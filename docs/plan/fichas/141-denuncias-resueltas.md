# Ficha 141: moderación, denuncias resueltas

```
Estado: Propuesta
Pantallas: 141
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 81 (23-dic-2026), ola 61 del plan («Comunidades II»), sobre `main` fb0e677. **Necesita decisión** del operador (§9): es moderación con efectos sobre terceros, enseña a la administración de una comunidad quién fue denunciado y por qué, y el tablero pide una cifra de respuesta que solo fija el operador. Va detrás de 123 (la cola de moderación de la comunidad), que tampoco existe. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` fb0e677)

- Las denuncias se guardan en `ModerationReport` (`prisma/schema.prisma`): `kind` (`message`, `account`, `member`, `community`), `reason`, `reportedAddress`, `communityId`, `evidence` (solo si quien denuncia la adjunta), `status` (`PENDING`, `ESCALATED`, `RESOLVED`), `resolvedAt`, `resolvedBy` y `resolution` (`dismissed`, `actioned`). Las recibe `POST /api/moderation/report`.
- **Solo las lee el operador:** `GET /api/operator/reports?status=open|resolved` y su `POST` para resolver (`app/api/operator/reports/route.ts`), detrás de la puerta del operador. Ninguna ruta de `app/api/chat/communities` lee `moderationReport`, y Gestionar (`components/communities/CommunityManage.tsx`) no tiene sección de denuncias. La cola de la comunidad es 123, «Falta una parte» en PENDIENTE.
- Lo que la administración puede hacer a otra persona: quitar a un miembro de rango menor (`removeMember`, `lib/communities/roles.ts`) y cambiar su papel. **No existen** silenciar a un miembro durante un tiempo ni borrar publicaciones ajenas: en las comunidades cifradas el servidor no ve las publicaciones.
- No hay ninguna cifra de tiempo de respuesta en el código ni en los textos.

## 2. Qué haría (si se decide que sí)

- **Gestionar › Moderación**, con dos pestañas: «Abiertas · N» (la cola de 123) y «Resueltas · N» (esta pantalla).
- **Resueltas:** una fila por persona o mensaje denunciado en **esa** comunidad (`kind` `member` o `message` con `communityId`): la persona denunciada (foto, nombre), el motivo (de `REPORT_REASON_VALUES`), lo que se hizo («Se quitó de la comunidad», «Se mantuvo: no incumplía las normas»), quién lo resolvió (decisión 2) y cuándo. Nunca quién denunció.
- Estados: sin denuncias resueltas («Todavía no se ha resuelto ninguna denuncia en esta comunidad»), cargando sin brillo, error, sin conexión, comunidad congelada o retirada, texto largo y escritorio.

## 3. Datos

Lo que ya guarda `ModerationReport`. Haría falta, como migración aditiva, separar quién resuelve: hoy `resolvedBy` es el operador. Una columna `resolvedScope String @default("operator")` (`operator` o `community`) evitaría que la administración vea las resoluciones del operador o al revés. Sin columnas nuevas si se decide que la comunidad solo ve las suyas por `resolvedBy` en su lista de administradores.

## 4. API

- `GET /api/chat/communities/[id]/reports?status=resolved`, con `requireWallet(req)`, `checkRateLimit` con `getClientIP(req)` y la comprobación de que el que llama es dueño, admin o moderador de **esa** comunidad (IDOR: la consulta filtra siempre por `communityId` del parámetro y por el papel del que llama). Paginada (50), sin `reporterAddress` ni `evidence` en la respuesta.
- Resolver pertenece a 123 (`POST` en la misma ruta), no a esta pantalla.

## 5. Privacidad

- Quien denuncia nunca sale en la respuesta. La persona denunciada no sabe que hay una denuncia hasta que se actúa (como hoy).
- Lo nuevo: la administración de la comunidad vería motivos y resoluciones que hoy solo ve el operador. Eso cambia lo que dice la ayuda de moderación y lo que dice la pantalla 220 sobre quién lee las denuncias.
- XMTP no ve nada nuevo.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- Ruta: un miembro, alguien de otra comunidad o sin sesión reciben 403/401; una denuncia de otra comunidad nunca aparece; la respuesta no lleva `reporterAddress` ni `evidence`; paginación estable.
- Lógica: el texto de cada resolución sale de una tabla cerrada; denuncias de `kind` `account` o `community` (las del operador) no salen.
- Pantalla: textos con `t()`, estados con icono y palabra, sin acciones solo en hover.
- Aceptación en Alpha con tres cuentas propias: B denuncia a C en la comunidad de A; A la resuelve (123) y la ve en Resueltas sin saber que fue B.

## 8. Textos del tablero que cambian

- «Silenciado 24 h» y «Mensaje borrado»: el código no puede silenciar a un miembro ni borrar publicaciones ajenas; fuera, o funciones nuevas aparte.
- «Tiempo medio de respuesta este mes: 3 h. Objetivo: menos de 24 h.»: `[OBJETIVO DE RESPUESTA]` es del operador; sin él, fuera. La media se calcularía con `timestamp` y `resolvedAt`.
- «Builders Madrid», «Hugo», «Lena», «Promo Global» y las cifras son ejemplos.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** ¿la administración de una comunidad modera sus propias denuncias (123 y 141), o siguen siendo solo del operador? Recomendación nuestra: primero 123 con las denuncias de `kind` `member` de esa comunidad, y el operador conserva todas.
- **Decisión 2 (el operador):** ¿se enseña qué administrador resolvió cada una (el tablero dice «por Hugo»)? Recomendación nuestra: no; «La administración», para no exponer a un moderador ante quien fue denunciado.
- **Decisión 3 (el operador):** `[OBJETIVO DE RESPUESTA]` y si se enseña la media.
- Riesgo: una administración podría usar el historial para señalar a alguien; por eso nunca sale quién denunció ni la evidencia adjunta.
- No se hace: silenciar miembros, borrar publicaciones ajenas, apelaciones (son de Soporte) ni denuncias de comunidades enteras (son del operador).
