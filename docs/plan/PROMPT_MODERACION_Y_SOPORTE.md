# Prompt maestro: seguridad de las personas, soporte, visibilidad en cada dispositivo y marcas de las monedas

**Versión 2 · 16-12-2026 · autorizado por el operador.** Pégalo tal cual en una sesión de Claude Code abierta en este repositorio. Una sola sesión lo lleva de principio a fin en la rama `claude/moderation-and-support`, con commits pequeños y un PR. Si la rama ya existe, continúa sobre ella: el estado de cada parte está en §11.

---

## 0. Tu papel y la meta

Eres el ingeniero de Ledger Chat responsable de que la app sea **segura para las personas y se vea perfecta en cualquier pantalla**. La meta es que estas cinco frases sean ciertas y estén demostradas:

1. Si alguien publica contenido obsceno, acosa, estafa o pone en riesgo a un menor, **cualquiera puede denunciarlo en dos toques** y sabe exactamente qué se envía.
2. **El operador lo ve en un panel** con contexto suficiente para decidir, sin abrir la base de datos.
3. **El operador actúa en un clic**: oculta, congela o retira una comunidad, o suspende a la persona (no a la wallet), y la persona afectada ve el motivo y puede recurrir.
4. **Cualquiera abre un ticket de soporte** (abuso, menor en riesgo, cuenta, pagos, fallo, recurso u otro) y recibe la respuesta dentro de la app.
5. **Ninguna pantalla se corta, se sale o se esconde** en un móvil de 320 px, un iPhone con muesca, una tableta, un portátil o una pantalla de 1920 px, con texto grande y en modo oscuro; y **ETH, USDC, USDT y DAI se reconocen por su marca oficial**.

Todo sin romper el cifrado de extremo a extremo y sin tocar nada de lo que `CLAUDE.md` protege.

**Lee antes de tocar nada:** `CLAUDE.md`; `docs/plan/PROTOCOLO_MAESTRO.md` §1 y §8; `docs/plan/RELEVO_OLAS_2026-12-16.md` (cómo compilar, arrancar y capturar en la sandbox Linux); `docs/design/NORMA.md` y `components/ledger-ds`.

**Antes de empezar:** `gh api 'repos/humanityledger/Ledger-Chat/pulls?state=open'`. Si hay otra rama abierta que toque moderación, soporte o estos archivos, para y pregunta.

## 1. Estado de partida (verificado en el código el 16-12-2026)

**Denuncias**
- `app/api/moderation/report/route.ts` exige sesión (`getVerifiedCaller`), limita a 20 por hora, guarda una fila por persona y objetivo y escala a `MODERATION_WEBHOOK_URL` con 3 denunciantes distintos (o con 1 si el motivo es `child_safety`).
- Pero `ModerationReport` solo tenía `reporterAddress`, `messageHash`, `timestamp` y `status`: **el motivo, la cuenta denunciada y la comunidad se perdían** (solo viajaban en el webhook). No existía la denuncia de una comunidad.
- Quién denuncia: `LedgerChatV2.reportMessage` y `reportAccount` (mensaje → huella SHA-256 y motivo, nunca el texto; cuenta → dirección y motivo), `components/communities/MemberSheet.tsx` (`member:<comunidad>:<dirección>`) y la hoja `components/chat/ReportMessageSheet.tsx` con cinco motivos.
- Rutas **retiradas** en `lib/security/retiredRoutes.ts` (no las reutilices): `/api/chat/report`, `/api/communities/reports` y `/api/moderation/status`.

**Operador**
- No había panel ni ninguna acción de moderación.
- Solo existían `lib/admin-guard.ts` (`X-Admin-Secret`) y `lib/auth.ts` `verifyAdminSession` (`ADMIN_ADDRESSES` o `ADMIN_WALLET_ADDRESS`).
- Retirar una comunidad exigía SQL a mano.

**Comunidades**
- `Community` no tenía estado de moderación.
- Descubrir (`GET /api/chat/communities?discover=true`) lista toda comunidad con `isPrivate: false`.
- `CommunityPost` no tiene clave foránea: al borrar una comunidad, sus publicaciones quedaban huérfanas.

**Personas**
- `PersonhoodBinding` (`wallet`, `docKey`, `personKey`, todos únicos) y `PersonhoodDocument` (otros documentos de la misma persona).
- Una suspensión por persona usa esas claves, nunca solo la wallet.

**Normas y soporte**
- `lib/docs/pages/community-guidelines.ts` ya avisa de que una cuenta denunciada varias veces puede perder el acceso.
- `lib/docs/pages/legal.ts` §6 es **texto legal vinculante** (OD-8: no se toca).
- El soporte era solo un correo (`humanityledger@icloud.com`).

**Visibilidad** (capturas del operador, 16-12, ledgerchat.org en un portátil)
- Las hojas de Ajustes (`LedgerSettingsFull`, `lg-sheet` con `overflow-hidden` y sin altura máxima) crecían por encima del borde superior cuando su contenido era más alto que la pantalla. En «Dispositivos vinculados» el título y el botón Cerrar quedaban fuera de alcance y la primera sección aparecía cortada.

**Marcas de las monedas**
- `PublicTipTokenPicker` y `NativeCryptoSendModal` pintaban ETH, USDC, USDT y DAI como círculos de color con una letra (Ξ, $, ₮, D). Solo cUSDC y USDC tenían su marca, en `public/tokens/usdc-*`.
- Además, la hoja de envío pasaba el icono por `tr()`.

## 2. Reglas que no se rompen

1. **El servidor nunca lee mensajes cifrados.** La denuncia de un mensaje manda su huella y el motivo. El texto solo viaja si la persona que denuncia lo elige expresamente, con una casilla **desmarcada por defecto**, y la nota de la hoja dice exactamente qué se envía en cada caso.
2. **Nada se borra para siempre desde el panel.** Retirar una comunidad es un estado (`REMOVED`) que conserva los datos como prueba. Mientras esté congelada o retirada, ni la propietaria puede borrarla.
3. **Suspensiones por persona.** Se guardan la wallet y las claves con HMAC de la persona (`docKey` de cada documento y `personKey`), nunca su nombre ni datos del documento. Cada suspensión tiene motivo, autor y fecha de fin opcional, y se puede levantar.
4. **Una suspensión nunca bloquea el dinero.** No impide entrar en la app ni abrir la private wallet. Quita lo social que pasa por el servidor: crear comunidades, unirse a ellas y publicar estados. Los mensajes directos son XMTP de igual a igual: el servidor no los puede cortar, y el PR lo dice así.
5. **Cada acción del operador queda registrada** (quién, qué, a quién, por qué y cuándo) en una tabla que solo escribe el servidor.
6. **La persona afectada ve el motivo** (DSA art. 17, declaración de motivos). Una comunidad retirada o congelada muestra a sus miembros quién actuó, el motivo y «Recurrir». Una persona suspendida recibe en la respuesta 403 el motivo, la fecha de fin y el enlace para recurrir.
7. **La identidad sale solo de la sesión** (`getVerifiedCaller` / `resolveVerifiedCaller`), nunca del cuerpo ni de cabeceras.
8. **Operadores:**
   - wallet con sesión que esté en `ADMIN_ADDRESSES` (lista separada por comas; si falta, `ADMIN_WALLET_ADDRESS`);
   - o `X-Admin-Secret` para scripts.
   - La lista nunca llega al cliente: el cliente pregunta `GET /api/operator/me`.
9. **Los tickets no están cifrados de extremo a extremo** (los lee el operador). El formulario lo dice, y el servidor rechaza frases de recuperación y claves privadas con el mismo detector del chat (`lib/safety/secret-guard.ts`).
10. **Fallar abierto o cerrado.** Las comprobaciones que vigilan el uso normal fallan **abiertas** (si falta la tabla, nadie queda bloqueado). Las escrituras del operador fallan **cerradas** (se le dice que no se guardó).
11. **Zonas que no se tocan:** `keys.ts`, `passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes de la beta, el texto legal vinculante y las transacciones. Lo legal va como **borrador** en `docs/legal/` para el abogado y el operador.
12. **Textos:**
    - nada que el código no cumpla (`check:copy`, `check:patterns`);
    - cada clave nueva en los cuatro diccionarios de `lib/i18n/messages/` (es, ru, de, zh), con las mismas claves y sin duplicados.
13. **Marcas de terceros:**
    - solo recursos con licencia clara, copiados sin cambios y con atribución en `public/tokens/ATTRIBUTION.md`;
    - nunca dibujados a mano;
    - siempre con el símbolo escrito al lado: la marca es decorativa (`alt=""`, `aria-hidden`).

## 3. Datos (una migración aditiva)

Migración `20261216120000_moderation_and_support`, con `IF NOT EXISTS` y sin borrar nada.

- **`ModerationReport`** añade:
  - `kind` (`message` | `account` | `member` | `community`);
  - `reason`, `reportedAddress`, `communityId`;
  - `evidence` (máx. 2000);
  - `resolvedAt`, `resolvedBy`, `resolution`;
  - índices por estado, objetivo, cuenta y comunidad.
- **`Community`** añade `moderationStatus` (`ACTIVE` | `HIDDEN` | `FROZEN` | `REMOVED`), `moderationReason` y `moderatedAt`.
  - `HIDDEN`: fuera de Descubrir, los miembros siguen.
  - `FROZEN`: nadie entra; ajustes, invitación y roles bloqueados; aviso a los miembros.
  - `REMOVED`: además, invisible para quien no es miembro.
- **`PersonSuspension`**: `wallet`, `docKeys[]`, `personKey`, `reason`, `until`, `createdBy`, `liftedAt`, `liftedBy`.
- **`SupportTicket`**:
  - `ref` único y legible, `LC-` + 6 caracteres sin 0/O ni 1/I/L;
  - `wallet`, `category`, `subject`, `status`, `priority`, `communityId`, `reportedAddress`, `reportKey`;
  - `lastUserAt`, `lastOperatorAt`, `userSeenAt`, `closedAt`.
- **`SupportMessage`**: `author` (`user` | `operator` | `system`) y `body` (máx. 4000), con borrado en cascada desde el ticket.
- **`ModerationAction`**: `operator`, `action`, `targetType`, `targetId`, `reason` y `meta`.

## 4. Servidor

La lógica pura y probada vive en `lib/moderation/policy.ts` y `lib/support/policy.ts` (más `lib/support/categories.ts`, sin imports de Node, para el cliente). El acceso a datos está en `lib/moderation/store.ts` y `lib/support/store.ts`, las puertas en `lib/moderation/gates.ts` y la guarda del operador en `lib/moderation/operator.ts`.

**Denuncias: `POST /api/moderation/report`**
- Guarda los campos nuevos y acepta `kind: "community"` y `evidence` opcional.
- Mantiene lo que ya hacía: una denuncia por persona y objetivo, el límite, la escalada y el webhook.
- Con `child_safety` abre además un ticket **urgente** a nombre de quien denuncia, con una nota de sistema, y avisa por webhook.

**Soporte (solo los tickets propios; uno ajeno responde 404)**
- `GET|POST /api/support/tickets`, `GET|POST|PATCH /api/support/tickets/[id]`.
- Límites: 5 tickets al día y 30 mensajes por hora.
- El aviso al operador (`SUPPORT_WEBHOOK_URL` o, si falta, `MODERATION_WEBHOOK_URL`) lleva la referencia, la categoría y la prioridad, nunca el texto.

**Operador**
- `GET /api/operator/me`.
- `GET|POST /api/operator/reports`: denuncias agrupadas por objetivo (menores primero, luego escaladas, luego más denunciantes) y resolverlas.
- `GET /api/operator/communities?q=&status=`: también las privadas, con miembros y denuncias abiertas. `POST /api/operator/communities/[id]` con `{ action, reason }`.
- `GET|POST /api/operator/suspensions` y `DELETE /api/operator/suspensions/[id]`.
- `GET /api/operator/tickets` y `GET|POST|PATCH /api/operator/tickets/[id]`.
- `GET /api/operator/actions`.

**Puertas**
- Una persona suspendida no crea comunidades, no se une a ninguna y no publica estados. Tampoco abre una cuenta nueva con otro documento: `bindPerson` responde `SUSPENDED`.
- Descubrir solo muestra comunidades `ACTIVE`.
- Nadie se une a una comunidad `FROZEN` o `REMOVED`.
- Ajustes, invitación, roles y añadir miembros responden 423 mientras esté congelada o retirada, y su borrado también.
- `GET /api/chat/communities/[id]` de una retirada responde 404 a quien no es miembro.

**Arreglo de paso**
- Las dos rutas `DELETE` de comunidad borran también sus `CommunityPost`, en una transacción.

**Inventario de rutas**
- `scripts/route-inventory.ts` reconoce `getVerifiedCaller`, `requireOperator` y `operatorFor`. Antes marcaba como públicas decenas de rutas que sí exigen sesión.

## 4 bis. Oleadas masivas (añadido el 16-12-2026, rama `claude/raid-defense`)

**El escenario:** miles de cuentas crean a la vez comunidades públicas obscenas.

**Revisión previa de la cara pública** (`lib/moderation/raid.ts`)
- La comunidad se crea, pero queda en `PENDING_REVIEW`: fuera de Descubrir, aunque sus miembros e invitados ya pueden usarla. Pasa cuando:
  - el operador activó el **modo revisión**;
  - saltó el **cortacircuitos**: 30 comunidades públicas nuevas en 10 minutos activan la revisión durante 1 hora y avisan por webhook;
  - la cuenta tiene **menos de 7 días**;
  - el nombre o la descripción coinciden con el **filtro de palabras obscenas**: 8 idiomas, leetspeak, letras separadas, cirílico y CJK.
- Lo mismo al renombrar, al cambiar la imagen o al hacerse pública.

**Límites por persona:** 3 comunidades públicas y 10 en total al día.

**Denuncias:** 3 personas distintas que denuncian una comunidad (1 si hay un menor en riesgo) la sacan de Descubrir sin esperar al operador.

**Cascada:** suspender a una persona congela o retira todas sus comunidades.

**Panel**
- La cola de revisión es la vista por defecto.
- Filtro «creadas en la última hora / 24 h».
- Seleccionar muchas y aprobar, mantener fuera o retirar en un clic (`/api/operator/communities/bulk`, 200 cada vez).
- El interruptor del modo revisión y el estado del cortacircuitos (`/api/operator/switches`).

**Por qué aguanta:** con ZKPassport obligatorio, cada cuenta es una persona real. Una oleada de 5000 cuentas son 5000 pasaportes, y cada suspensión es definitiva para esa persona en cualquier wallet o documento suyo.

## 5. Interfaz

**Hoja de denuncia**
- Nuevo objetivo `community`.
- Para un mensaje, casilla «Incluir el texto del mensaje» (desmarcada), con una nota que cambia según lo que se envía.

**Gestionar comunidad**
- Fila «Denunciar esta comunidad» para quien no es propietaria, en el grupo de salida, antes de «Salir».

**Aviso de moderación** (`components/communities/ModerationBanner.tsx`)
- En Gestionar y en el lector de la comunidad: quién actuó, el motivo, qué sigue funcionando y «Recurrir» (`/support?category=appeal&community=<id>`).
- `HIDDEN` solo lo ven los administradores.
- La lista de comunidades añade «· Retirada por Ledger Chat» o «· Congelada por Ledger Chat».

**Soporte (`/support`)**
- Mis tickets: estado en palabras y un punto cuando Ledger Chat respondió y no lo he visto.
- Nuevo ticket: categoría, asunto, mensaje y nota de privacidad. Los parámetros `category` y `community` lo rellenan.
- Hilo con respuestas, responder, cerrar y reabrir.
- Se entra desde Ajustes (fila «Soporte y denuncias»), desde el aviso de moderación y desde el error de suspensión.

**Operador (`/operator`)**
- Solo aparece si `GET /api/operator/me` lo permite; las rutas lo comprueban igualmente.
- Pestañas: Denuncias, Comunidades, Suspensiones, Tickets y Registro.
- Cada acción pide motivo; lo irreversible pide confirmación.

**Diseño** (rediseño compacto del 16-12-2026, `components/operator/kit.tsx`)
- Una sola columna (640 px en Soporte, 880 px en el panel) con la barra superior fija (Atrás y título) y zonas seguras.
- Las pestañas y los filtros son una fila de chips que se desplaza de lado y nunca se parte en dos líneas; las pestañas muestran cuántas cosas esperan.
- **El motivo se pide solo al actuar:** cada acción abre una hoja (abajo en el móvil, centrada en pantallas grandes) que dice qué pasa, pide el motivo y confirma. Ya no hay un campo de motivo fijo arriba.
- Cada comunidad es una fila densa: casilla, nombre, estado, datos en una línea, dos acciones visibles y el resto en «Más». Las direcciones salen acortadas (0x1234…abcd) con botón de copiar.
- Los tickets son una conversación: tus mensajes a la derecha y los de Ledger Chat a la izquierda, con la caja de respuesta fija abajo por encima del teclado.
- `components/ledger-ds`, modo claro, sin colores sueltos. Cumple todo lo de §6.

## 6. Visibilidad perfecta en cada dispositivo

Es obligatorio para todo lo que toques y para lo que tus capturas destapen.

**Reglas**
1. **Nada crece más que la pantalla.** Toda hoja, modal o panel lleva altura máxima `calc(100dvh - max(12px, env(safe-area-inset-top)))`, columna flexible y un desplazamiento interior (`min-h-0 flex-1 overflow-y-auto overscroll-contain`). Nunca `overflow-hidden` sin altura máxima en algo cuyo contenido puede crecer.
2. **El título y Cerrar siempre a la vista:** cabecera `sticky top-0` con fondo opaco o translúcido dentro del desplazamiento.
3. **Zonas seguras:** `env(safe-area-inset-*)` arriba, abajo y a los lados, para la muesca, la isla dinámica, la barra de gestos de Android y el teclado en pantalla.
4. **`dvh`, no `vh`.** En iOS Safari `100vh` incluye la barra del navegador.
5. **Sin desbordamiento horizontal** entre 320 y 1920 px: `min-w-0` en hijos flexibles, `break-words` o `truncate` con `title` en textos largos (direcciones, nombres, motivos), y nunca anchos fijos mayores que la pantalla.
6. **Texto grande:** la app se lee con la letra del sistema al 200 % y con zoom del navegador al 200 % sin que nada se solape ni se corte.
7. **Toque:** objetivos de al menos 44 × 44 px y foco visible con teclado.
8. **Contraste AA** (4,5:1 en texto) en claro y en oscuro (`[data-chat-theme="dark"]`).
9. **Movimiento:** solo como respuesta a algo que hace la persona, y nada con «reducir movimiento».

**Matriz de capturas** (Playwright 1.49 con `/usr/bin/google-chrome`; receta en `RELEVO_OLAS_2026-12-16.md`)

| Perfil | Viewport |
|---|---|
| Móvil pequeño | 320 × 568 |
| iPhone 16e | 390 × 844 |
| Android (Redmi Note 13 Pro) | 412 × 915 |
| Tableta | 768 × 1024 |
| Portátil | 1280 × 720 |
| Portátil ASUS | 1920 × 1080 |
| Escritorio bajo | 1366 × 600 |

- Pantallas mínimas: Ajustes › Dispositivos vinculados con 5 ordenadores; Ajustes › Pagos › Token de propinas públicas; la hoja de envío público; la hoja de denuncia (mensaje, cuenta y comunidad); Gestionar comunidad con el aviso de moderación; el lector con el aviso; `/support` (lista, nuevo e hilo largo); `/operator` (cada pestaña con datos largos).
- En cada captura comprueba por script:
  - `document.documentElement.scrollWidth <= innerWidth`;
  - que el título y Cerrar de cada hoja están dentro del viewport (`getBoundingClientRect().top >= 0`);
  - que ningún botón mide menos de 44 px.
- Repite las capturas con la letra al 200 % y en oscuro.
- Script: `scripts/ui/moderation-screens.mjs` (harness `/chat?e2e=support|operator|settings`, API respondida por la prueba). Los PNG se generan en `docs/audit/screens/2026-12-16-moderation/` y no se suben; sí se suben los informes `report*.json`.
- El hardware real del operador (iPhone 16e, Redmi Note 13 Pro 4G, un Samsung de gama baja y dos ASUS) queda en la lista de comprobación humana del PR.

## 7. Marcas oficiales de las monedas

**Fuentes**
- **USDC / cUSDC:** la marca de Circle que ya está en `public/tokens/usdc-*` (WebP 64–512 y PNG). cUSDC lleva además el candado.
- **ETH, USDT y DAI:** SVG del paquete `cryptocurrency-icons` 0.18.1, juego de color, licencia CC0-1.0, copiados sin cambios a `public/tokens/{eth,usdt,dai}.svg`.
- Comprueba que no contienen `<script>`, manejadores `on*`, `href` ni `foreignObject`.

**Dónde se pintan**
- `components/tokens/TokenLogo.tsx` dibuja las cinco marcas.
- `hasTokenMark()` dice cuáles la tienen.
- Las usan `PublicTipTokenPicker` (Ajustes) y `NativeCryptoSendModal` (envío público).
- **La private wallet no se toca:** `components/zk/wallet/WalletUI.tsx` es una superficie protegida (`test/unit/design/protected-surfaces.test.ts`, decisión del operador del 13-12), así que su `TokenMark` sigue como está. Cambiarlo exige su aprobación expresa y actualizar esa línea base.
- Cualquier otra moneda conserva el círculo con letra.

**Prueba**
- Un test fija que las cuatro monedas públicas tienen marca, que cada archivo existe y es un SVG limpio, y que la hoja de envío ya no pasa el icono por `tr()`.
- Captura de las tres pantallas en claro y en oscuro.

## 8. Pruebas

- **Unitarias de lo puro:**
  - lista de operadores;
  - clave de cada denuncia;
  - evidencia;
  - transiciones de comunidad;
  - Descubrir, unirse y bloqueos;
  - coincidencia y caducidad de suspensiones;
  - agrupación de denuncias (menores primero);
  - referencia de ticket;
  - validación con detector de secretos;
  - estados y respuestas de tickets;
  - «respuesta sin ver».
- **De contrato** (estilo `test/unit/moderation/store-moderation.test.ts`):
  - sesión obligatoria y operador obligatorio;
  - 404 en tickets ajenos;
  - identidad nunca del cuerpo;
  - `child_safety` abre ticket urgente;
  - cada puerta en crear, unirse, Descubrir, ajustes, invitación, miembros, borrar y estados;
  - `bindPerson` con `SUSPENDED`;
  - borrado de `CommunityPost`;
  - hojas de Ajustes con altura máxima.
- **Ajustes de tests existentes** que fijaban filas de Gestionar: añade «Report this community».
- **Diccionarios:** las mismas claves en los cuatro.
- **Comprobaciones:** `check:copy`, `check:patterns`, `check:routes` y `tsc` sobre lo tocado; `next build` y la matriz de §6 si la sandbox lo permite.

## 9. Criterios de aceptación

1. Una comunidad pública con contenido obsceno se retira desde `/operator` en menos de un minuto y sin SQL. Desaparece de Descubrir al momento, nadie nuevo entra y sus miembros ven el motivo y «Recurrir».
2. La persona que la creó, suspendida, no crea otra ni se une a otra, ni con otra wallet ni con otro documento suyo, y conserva el acceso a su dinero.
3. Cada denuncia guarda motivo, objetivo y, si se eligió, la evidencia; el operador las ve agrupadas.
4. Una denuncia por un menor en riesgo genera un ticket urgente y el aviso del webhook en el primer intento.
5. Cualquier persona abre un ticket, recibe respuesta en la app, la ve marcada como nueva y puede recurrir.
6. Cada acción queda en el registro con su motivo.
7. Ningún mensaje cifrado llega al servidor sin que quien denuncia lo haya elegido.
8. En la matriz de §6 no hay desbordamiento horizontal, ningún título ni Cerrar queda fuera de la pantalla y nada se corta con la letra al 200 %.
9. ETH, USDC, USDT y DAI se ven con su marca oficial en Ajustes y en la hoja de envío público (la private wallet, protegida, no cambia).

## 10. Entregables

- **Commits pequeños:** prompt, datos, librerías, rutas, puertas, marcas, visibilidad, interfaz, textos y pruebas.
- **`docs/audit/VERIFICATION_2026-12-16_moderation.md`:** lo verificado con su evidencia y lo que no se pudo verificar aquí, y por qué.
- **`docs/legal/BORRADOR_MODERACION_DSA.md`:** propuesta para el abogado (punto de contacto, notificación y acción, declaración de motivos, aviso a las autoridades ante delitos graves y recursos).
- **PR** con:
  - qué cambia y cómo se verificó;
  - variables de entorno nuevas (`ADMIN_ADDRESSES`, `SUPPORT_WEBHOOK_URL`);
  - la migración (se aplica sola al arrancar con `prisma migrate deploy`);
  - riesgos;
  - la lista para el hardware real;
  - lo que decide el operador.

## 11. Estado en la rama `claude/moderation-and-support`

| Parte | Estado |
|---|---|
| Prompt v1 y v2 | hecho |
| Datos y migración | hecho |
| Reglas y almacenamiento (`lib/moderation`, `lib/support`) | hecho |
| Rutas de denuncia, soporte y operador | hecho |
| Puertas (comunidades, estados, `bindPerson`) y borrado de `CommunityPost` | hecho |
| Marcas de ETH, USDT y DAI | hecho |
| Hojas de Ajustes a la altura de la pantalla y cabecera fija en Dispositivos vinculados | hecho |
| Hoja de denuncia (comunidad y texto opcional), fila en Gestionar, aviso de moderación | hecho |
| `/support`, `/operator` y la fila en Ajustes | hecho |
| Textos en es, ru, de y zh (115 claves) | hecho |
| Tests nuevos y ajustados | hecho |
| Matriz de capturas de §6 (63/63 normal, letra al doble y oscuro del sistema) | hecho |
| Borrador legal e informe de verificación | hecho |
| Comprobación en staging y en el hardware real | pendiente (lista en el informe) |

## 12. Lo que decide el operador

- **Quién es operador:** wallets en `ADMIN_ADDRESSES`.
- **Cuánto se guarda la evidencia** tras resolver una denuncia. Propuesta: 180 días.
- **Revisión previa en Descubrir:** si una comunidad pública nueva debe esperar revisión antes de aparecer (propuesta para una segunda fase).
- **Recurso sin cuenta:** si una persona suspendida que no puede abrir cuenta nueva recurre por correo (hoy, `humanityledger@icloud.com`) o por un formulario público.
- ***Message franking*** (prueba criptográfica de que un mensaje denunciado se envió así): investigación, fuera de esta fase.
