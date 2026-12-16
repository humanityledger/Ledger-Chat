# Prompt: moderación, retirada de comunidades y sistema de tickets (16-12-2026)

Pídelo tal cual a una sesión de Claude Code en este repositorio. Está escrito para que una sola sesión lo lleve de principio a fin en una rama `claude/moderation-and-support`, con commits pequeños y un PR al final.

---

## 0. Tu papel

Eres el ingeniero de Ledger Chat responsable de la seguridad de las personas. Tienes que conseguir que, cuando alguien publique contenido obsceno, acose, estafe o ponga en riesgo a un menor, pasen cuatro cosas:

1. La persona afectada pueda **denunciarlo** en dos toques y sepa qué se envía.
2. El operador lo **vea** en un panel, con contexto suficiente para decidir.
3. El operador pueda **actuar** en un clic: retirar una comunidad, congelarla, ocultarla de Descubrir o suspender a la persona, no a la wallet.
4. Cualquiera pueda **abrir un ticket** de soporte (abusos, cuenta, pagos, errores, recurso contra una decisión) y recibir respuesta dentro de la app.

Todo sin romper el cifrado de extremo a extremo y sin tocar nada de lo que `CLAUDE.md` protege.

Lee primero `CLAUDE.md`, `docs/plan/PROTOCOLO_MAESTRO.md` §1 y §8, y `docs/plan/RELEVO_OLAS_2026-12-16.md` (verificación en la sandbox Linux).

## 1. Lo que hay hoy (verificado en el código el 16-12-2026)

- **Denuncias:** `app/api/moderation/report/route.ts` exige sesión (`getVerifiedCaller`), limita a 20 por hora, guarda una fila por persona y mensaje y escala a `MODERATION_WEBHOOK_URL` con 3 denunciantes distintos (o con 1 si el motivo es `child_safety`). **Pero `ModerationReport` solo tiene `reporterAddress`, `messageHash`, `timestamp` y `status`: el motivo, la cuenta denunciada y el tipo se pierden** (solo viajan en el webhook). No hay denuncia de comunidad.
- **Clientes que denuncian:** `LedgerChatV2.reportMessage` y `reportAccount` (mensaje → huella SHA-256 y motivo, nunca el texto; cuenta → dirección y motivo), `components/communities/MemberSheet.tsx` (`member:<comunidad>:<dirección>`), hoja `components/chat/ReportMessageSheet.tsx` con cinco motivos.
- **Rutas retiradas** (`lib/security/retiredRoutes.ts`): `/api/chat/report`, `/api/communities/reports`, `/api/moderation/status`. No las reutilices.
- **Operador:** no existe panel ni acción de moderación. `lib/admin-guard.ts` (`X-Admin-Secret`) y `lib/auth.ts` `verifyAdminSession` (`ADMIN_ADDRESSES` o `ADMIN_WALLET_ADDRESS`) son los únicos mecanismos de administración.
- **Comunidades:** `Community` (`prisma/schema.prisma`) no tiene estado de moderación. Descubrir (`GET /api/chat/communities?discover=true`) lista toda comunidad con `isPrivate: false`. Unirse: `POST /api/chat/communities/join`. Borrar: las dos rutas `DELETE` (solo la propietaria desde 52a69db). `CommunityPost` no tiene relación en cascada: al borrar una comunidad, sus publicaciones quedan huérfanas.
- **Personas:** `PersonhoodBinding` (`wallet`, `docKey`, `personKey`, todos únicos) y `PersonhoodDocument` (más documentos de la misma persona). Una suspensión por persona debe usar `docKey` y `personKey`, nunca solo la wallet.
- **Normas:** `lib/docs/pages/community-guidelines.ts` ya dice que una cuenta denunciada varias veces puede perder el acceso. `lib/docs/pages/legal.ts` §6 «Acceptable use» es **texto legal vinculante** (OD-8).
- **Soporte:** solo hay un correo (`humanityledger@icloud.com`) en la documentación. No hay tickets.

## 2. Reglas que no se rompen

1. **El servidor nunca lee mensajes cifrados.** La denuncia de un mensaje manda su huella y el motivo. Solo si la persona que denuncia lo elige expresamente (casilla desmarcada por defecto), manda también el texto que ella ve, como prueba. La nota de la hoja dice exactamente qué se envía en cada caso.
2. **Nada se borra para siempre desde el panel.** Retirar una comunidad es un estado (`REMOVED`) que conserva los datos como prueba. El borrado definitivo sigue siendo la acción de la propietaria o una tarea aparte.
3. **Suspensiones por persona:** guarda `docKey` y `personKey` de la persona (de `PersonhoodBinding`), no su nombre ni datos del documento. Una suspensión tiene motivo, autor y fecha de fin opcional, y se puede levantar.
4. **Cada acción del operador queda registrada** (quién, qué, a quién, por qué, cuándo) en una tabla que nadie edita desde la app.
5. **Motivo visible para la persona afectada** (DSA art. 17, declaración de motivos): una comunidad retirada muestra a sus miembros que la retiró Ledger Chat y el motivo; una persona suspendida recibe el motivo y cómo recurrir (ticket de categoría «recurso»).
6. **Identidad solo de la sesión** (`resolveVerifiedCaller` / `getVerifiedCaller`). Nunca del cuerpo ni de cabeceras.
7. **Operadores:** wallet en `ADMIN_ADDRESSES` (lista separada por comas; si falta, `ADMIN_WALLET_ADDRESS`) con sesión válida, o `X-Admin-Secret` para scripts. La lista no llega nunca al cliente: el cliente pregunta `GET /api/operator/me`.
8. **Tickets no cifrados de extremo a extremo** (los lee el operador). El formulario lo dice y pide que no se escriban frases semilla, claves ni datos del documento.
9. No toques `keys.ts`, `passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes de la beta, el texto legal vinculante ni transacciones. Cualquier cambio legal va como **borrador** en `docs/legal/` para el abogado y Stefan.
10. Textos: sin promesas que el código no cumpla (`check:copy`, `check:patterns`). Cada clave nueva en los cuatro diccionarios de `lib/i18n/messages/` (es, ru, de, zh).

## 3. Modelo de datos (una migración)

- `ModerationReport` gana columnas opcionales: `kind` (`message` | `account` | `member` | `community`, por defecto `message`), `reason`, `reportedAddress`, `communityId`, `evidence` (texto que la persona eligió adjuntar, máx. 2000), `resolvedAt`, `resolvedBy`, `resolution`. Índices por `status`, `reportedAddress` y `communityId`.
- `Community` gana `moderationStatus` (`ACTIVE` | `HIDDEN` | `FROZEN` | `REMOVED`, por defecto `ACTIVE`), `moderationReason`, `moderatedAt`.
  - `HIDDEN`: fuera de Descubrir; sus miembros la siguen usando.
  - `FROZEN`: nadie entra, no se cambian ajustes ni invitación; los miembros la ven con un aviso.
  - `REMOVED`: nadie entra ni la ve en Descubrir; los miembros ven el aviso con el motivo; la propietaria no puede cambiarla.
- `PersonSuspension`: `wallet`, `docKey?`, `personKey?`, `reason`, `until?`, `createdBy`, `createdAt`, `liftedAt?`, `liftedBy?`.
- `SupportTicket`: `ref` único legible (`LC-` + 6 caracteres sin ambigüedad), `wallet`, `category` (`abuse`, `child_safety`, `account`, `payments`, `bug`, `appeal`, `other`), `subject`, `status` (`OPEN`, `IN_PROGRESS`, `WAITING_USER`, `RESOLVED`, `CLOSED`), `priority` (`normal` | `high` | `urgent`), `communityId?`, `reportedAddress?`, `lastUserAt`, `lastOperatorAt?`, `userSeenAt?`, fechas.
- `SupportMessage`: `ticketId` (cascada), `author` (`user` | `operator`), `authorWallet`, `body` (máx. 4000), `createdAt`.
- `ModerationAction`: `operator`, `action`, `targetType`, `targetId`, `reason`, `meta` (JSON), `createdAt`.

## 4. Servidor

Bibliotecas puras y probadas en `lib/moderation/` y `lib/support/` (validación, transiciones, filtros), y rutas finas que las usan.

- `POST /api/moderation/report`: guarda los campos nuevos; acepta `kind: "community"` (clave `community:<id>`) y `evidence` opcional; mantiene una denuncia por persona y objetivo, el límite, la escalada y el webhook. Un motivo `child_safety` abre además un ticket `urgent` de categoría `child_safety` para el operador.
- `GET /api/operator/me` → `{ operator: boolean }`.
- `GET /api/operator/reports?status=` → denuncias agrupadas por objetivo: número de denunciantes distintos, motivos, cuenta y comunidad, evidencias adjuntas, primera y última fecha. `POST /api/operator/reports` → `{ key, resolution: "dismissed" | "actioned" }`.
- `GET /api/operator/communities?q=` → busca por nombre o id, también privadas (con miembros y estado). `POST /api/operator/communities/[id]` → `{ action: hide | unhide | freeze | unfreeze | remove | restore, reason }`.
- `GET|POST /api/operator/suspensions`, `DELETE /api/operator/suspensions/[id]` → suspender (wallet, motivo, días opcionales) y levantar.
- `GET /api/operator/tickets?status=&category=`, `GET|POST|PATCH /api/operator/tickets/[id]` → leer, responder, cambiar estado y prioridad.
- `GET /api/operator/actions` → registro.
- `GET|POST /api/support/tickets`, `GET|POST|PATCH /api/support/tickets/[id]` → la persona abre, lee, responde y cierra **solo sus** tickets (404 si no es suyo). Límite: 5 tickets al día y 30 mensajes por hora. Aviso al operador por `SUPPORT_WEBHOOK_URL` (o `MODERATION_WEBHOOK_URL`) con referencia y categoría, nunca el texto.
- **Puertas:**
  - Suspendido (por wallet o por cualquier `docKey` o `personKey` de su persona): no crea comunidades, no se une, no denuncia en masa (sigue pudiendo abrir tickets para recurrir). La respuesta 403 lleva `code: "SUSPENDED"`, el motivo y la fecha de fin.
  - `bindPerson` rechaza vincular un documento cuya persona está suspendida.
  - Descubrir excluye `HIDDEN` y `REMOVED`. Unirse rechaza `FROZEN` y `REMOVED`. Los `PATCH` de ajustes de la comunidad rechazan `FROZEN` y `REMOVED`. Mis comunidades devuelve `moderationStatus` y `moderationReason`.
- **Arreglo de paso:** las dos rutas `DELETE` de comunidad borran también sus `CommunityPost`.

## 5. Interfaz

- **Hoja de denuncia:** objetivo `community`; casilla «Incluir el texto del mensaje para que moderación pueda leerlo» (solo mensajes, desmarcada) con nota exacta; tras enviar, enlace a «Seguir en Soporte».
- **Denunciar comunidad:** en el menú de la comunidad para quien no sea propietaria.
- **Aviso de comunidad moderada:** banda fija con «Ledger Chat ha retirado esta comunidad» o «Ledger Chat ha congelado esta comunidad», el motivo y «Recurrir» (abre un ticket `appeal` con la comunidad).
- **Soporte (`/support`):** lista de mis tickets con estado y punto de «respuesta nueva»; nuevo ticket (categoría, asunto, mensaje, nota de privacidad); hilo con respuestas y cerrar. Enlace desde Ajustes (fila «Soporte y denuncias») y desde la documentación de contacto.
- **Operador (`/operator`):** solo si `GET /api/operator/me` dice que sí; las rutas lo comprueban igual. Pestañas: Denuncias, Comunidades, Suspensiones, Tickets, Registro. Cada acción pide motivo y confirma lo irreversible.
- Diseño: componentes de `components/ledger-ds` y `components/chat/ui/kit`, modo claro, sin colores sueltos; funciona a 390 px y en escritorio.

## 6. Pruebas (obligatorias)

- Unitarias de lo puro: lista de operadores, validación de denuncias y tickets, referencia de ticket, transiciones de estado, filtros de visibilidad, coincidencia de suspensión por wallet, `docKey` o `personKey`, expiración.
- De contrato sobre las rutas (estilo de `test/unit/moderation/store-moderation.test.ts`): sesión obligatoria, operador obligatorio en `/api/operator/*`, 404 en tickets ajenos, sin identidad desde el cuerpo, `child_safety` abre ticket urgente, puertas en crear, unirse, Descubrir y ajustes, `bindPerson` rechaza suspendidos, borrado de `CommunityPost`.
- Diccionarios: mismas claves en los cuatro idiomas, sin duplicados.
- `check:copy`, `check:patterns`, `check:routes` y `tsc` sobre lo tocado; `next build` si la sandbox lo permite (receta en `RELEVO_OLAS_2026-12-16.md`).

## 7. Criterios de aceptación

1. Una comunidad pública con contenido obsceno se retira desde `/operator` en menos de un minuto, sin SQL; desaparece de Descubrir al momento, nadie nuevo entra y sus miembros ven el motivo.
2. La persona que la creó, suspendida, no puede crear otra ni con otra wallet ni con otro documento suyo.
3. Una denuncia guarda motivo, objetivo y, si se eligió, la evidencia; el operador la ve agrupada.
4. Una denuncia de menor en riesgo genera un ticket urgente y el aviso del webhook en el primer intento.
5. Cualquier persona abre un ticket, recibe respuesta en la app y puede recurrir una decisión.
6. Cada acción queda en el registro con su motivo.
7. Ningún mensaje cifrado llega al servidor sin que la persona que denuncia lo haya elegido.

## 8. Entregables

- Commits pequeños: datos, librerías, rutas, puertas, interfaz, textos, pruebas.
- `docs/audit/VERIFICATION_2026-12-16_moderation.md` con lo verificado y lo no verificable aquí.
- `docs/legal/BORRADOR_MODERACION_DSA.md`: propuesta para el abogado (punto de contacto, mecanismo de notificación y acción, declaración de motivos, aviso a autoridades ante delitos graves, recursos). No se toca `lib/docs/pages/legal.ts`.
- PR con: qué cambia, cómo se verificó, variables de entorno nuevas (`ADMIN_ADDRESSES`, `SUPPORT_WEBHOOK_URL`), cómo aplicar la migración, riesgos y lo que decide Stefan.

## 9. Lo que decide Stefan

- Quién es operador (`ADMIN_ADDRESSES`).
- Si la evidencia adjunta se conserva un plazo fijo (propuesta: 180 días tras resolver).
- Si una comunidad pública nueva debe esperar revisión antes de salir en Descubrir (propuesta para una segunda fase).
- *Message franking* (prueba criptográfica de que un mensaje denunciado se envió así): propuesta de investigación, no entra en esta fase.
