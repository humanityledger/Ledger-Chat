# Auditoría de seguridad de las comunidades (16-12-2026)

**Alcance:**
- todas las rutas de comunidades vivas: `app/api/chat/communities/**`, `app/api/communities/**` y `app/api/chat/community-posts`;
- `lib/communities/**` (roles, invitaciones, solicitudes, MLS, cola de bienvenida, sanitizado);
- `lib/crypto/CommunityInviteEngine.ts`;
- las rutas de moderación y operador de #573 y #576.

Base: rama `claude/raid-defense` (main 57deeec más la defensa contra oleadas).

**Método:** lectura línea a línea de cada ruta, siguiendo la identidad (siempre de la sesión: `requireWallet` y `resolveVerifiedCaller` no leen cabeceras), la autorización (rango Owner > Admin > Moderator > Member), las fronteras de confianza (servidor frente a cliente MLS) y los datos que salen hacia desconocidos, miembros y administradores. Las rutas retiradas por `lib/security/retiredRoutes.ts` (410 en el middleware) quedaron fuera salvo para comprobar que lo están.

**Sobre la cifra de 200:** no hay 200 fallos reales en este código y no voy a inventarlos. Un informe de Trail of Bits u OpenZeppelin sobre una superficie de este tamaño (unas 2.300 líneas de rutas) suele traer entre 10 y 40 hallazgos. Aquí hay **34**: **17 corregidos** en este PR, cada uno con su test en `test/unit/security/communities-audit-2026-12-16.test.ts`, y **17 abiertos**, con su recomendación. Al final van los controles revisados que están bien.

## A. Corregidos en este PR

| Id | Gravedad | Hallazgo | Arreglo |
|---|---|---|---|
| C-00 | **Crítica** | `POST /api/communities` (viva, sin uso en la app) creaba comunidades saltándose todo: suspensión, límites diarios, revisión antes de Descubrir, grupo MLS obligatorio y la regla de solo lectura. Su `GET` alimenta la página pública `/communities` y listaba comunidades **ocultas, congeladas o retiradas** con su enlace de entrada. | `POST` responde 410. `GET` lista solo comunidades `ACTIVE` y públicas, con campos mínimos. |
| C-04 | Alta | `PATCH /api/chat/communities` `UPDATE_INFO` renombraba una comunidad pública sin pasar la revisión (la de #576 solo estaba en la otra ruta). Una oleada podía crear nombres inocentes y renombrarlos. | Pasa por `decideFor` como el resto de caminos. |
| C-06 | Alta | Un administrador podía añadir **cualquier dirección** sin su consentimiento: personas suspendidas, o miles de víctimas metidas en una comunidad obscena que les aparece en su lista. En MLS, ser miembro también entrega el historial cifrado. | Solo se añade a quien lo pidió (solicitud pendiente) o a quien tiene guardado al admin como contacto. Nunca a una persona suspendida. |
| C-03 | Media | Todos los miembros recibían el código de invitación, aunque `addUsers` está desactivado por defecto. Era un salto de permiso: cualquiera podía invitar. | El código solo llega al propietario, a administradores, a moderadores o a todos si `addUsers` está activado. |
| C-05 | Media | Al pasar de pública a privada se conservaba el código que Descubrir había mostrado a todo el mundo, así que desconocidos podían entrar en la ya privada. | Hacerla privada genera un código nuevo, en las dos rutas. |
| C-01 | Media | Descubrir devolvía la fila entera: ids de grupos XMTP de los canales, notas de moderación e imagen. | Campos de Descubrir sin `xmtpGroupId`, sin `moderationReason` y sin `avatarUrl`. |
| C-02 | Media (DoS) | Imágenes en línea de hasta 400 KB dentro de cada listado de Descubrir (50 × 400 KB por petición). | Fuera de Descubrir; máximo de 150 KB y solo PNG, JPEG o WebP. |
| C-07 | Media | Nombres y descripciones admitían caracteres de control, de inversión de dirección (U+202E…) e invisibles: «Ledger Chat» falsos que se leen igual. | `cleanCommunityText` los elimina al crear, al editar y en los canales. |
| C-11 | Media | Nada impedía una comunidad pública llamada «Ledger Chat Support» o «ZKPassport help», que es el vehículo típico de phishing. | Los nombres reservados mandan la comunidad a revisión, también escritos con puntos o guiones. |
| C-17 | Media | (Código de #576) Tres cuentas recién creadas, o una sola con el motivo «menor en riesgo», podían sacar de Descubrir cualquier comunidad pública. | Solo cuentan quienes denuncian con una cuenta de 7 días o más. |
| C-08 | Media | «Seguir a la comunidad re-creada» ignoraba que Ledger Chat la hubiera congelado o retirado. | Aplica `refuseJoin`. |
| C-14 | Media | Las publicaciones de una comunidad pública retirada seguían legibles para cualquiera con su id, en dos rutas. | Una comunidad retirada es solo para sus miembros, en ambas rutas. |
| C-09 | Baja | La imagen admitía GIF, 400 KB y URLs de cualquier longitud. | Límites de §C-02 y URL https de 2.048 caracteres como máximo. |
| C-13 | Media | Canales: precio `parseFloat` sin comprobar (NaN, negativo, Infinity), `currency` y `position` de cualquier tipo (errores 500 de Prisma), nombre vacío y **canales ilimitados**. | Validación de cada campo y un máximo de 50 canales. |
| C-15 | Baja | `limit`, `before` y `since` mal formados en `/api/chat/communities/posts` daban 500. | Responden 400. |
| C-16 | Baja | Un propietario sin fila de miembro rompía su lista de miembros (`mine.role` sobre `null`). | `mine?.role`. |
| C-18 | Baja | `PATCH /api/chat/communities` con un cuerpo que no es JSON daba 500. | Responde 400. |

## B. Abiertos, con su recomendación

| Id | Gravedad | Hallazgo | Recomendación |
|---|---|---|---|
| O-01 | **Alta (arquitectura)** | La pertenencia MLS la decide el servidor: los clientes administradores añaden a quien la base de datos lista y le envían la cápsula de historial (`lib/communities/mls.ts`, `reconcile`). Un servidor comprometido, o cualquier fallo que escriba en `CommunityMember`, da lectura del historial cifrado. | Cada alta firmada por un cliente administrador y verificada por los demás clientes antes de añadir, o confirmación del administrador para las altas que no vienen de un enlace suyo. Requiere diseño y tu visto bueno. |
| O-02 | Media | Las invitaciones firmadas sobreviven a «Revocar enlace»: solo caducan (hasta 30 días) o cuando su autor deja de ser admin. La ruta que las emite está retirada, pero las ya emitidas siguen valiendo. | Añadir `inviteEpoch` a la comunidad y a la firma, e incrementarlo al revocar. |
| O-03 | Baja | La clave HMAC de invitaciones cae a `JWT_SECRET` si falta `INVITE_SECRET_KEY`: falta separación de dominios. | Definir `INVITE_SECRET_KEY`, o derivarla con HKDF y etiqueta propia. |
| O-04 | Baja | Las invitaciones de varios usos (`maxUses: 0`) no tienen tope de usos. | Contador en Redis por nonce. |
| O-05 | Media | Las solicitudes de entrada en Redis se leen, modifican y escriben sin atomicidad (se pierden solicitudes simultáneas), y con 500 pendientes una oleada bloquea a la gente legítima. | `HSET` atómico y tope por antigüedad de cuenta. |
| O-06 | Media (condicional) | Las rutas antiguas de publicaciones unen solas a quien no es miembro de una comunidad pública y no miran `sendMessages` ni el límite de velocidad. Hoy no se alcanzan porque el interruptor de solo lectura está activo; si se apaga, saltan suspensión, congelación y aprobación. | Retirar esos `POST`. |
| O-07 | Baja | El limitador de velocidad falla abierto sin Redis (20 intentos de unirse por minuto). | Límite en memoria por proceso como respaldo. |
| O-08 | Baja | Las comunidades sembradas en memoria no se pueden moderar desde `/operator`, y su propietario se compara con la variable de entorno sin pasar a minúsculas. | Pasar a minúsculas y moverlas a la base de datos o quitarlas. |
| O-09 | Baja | `avatarUrl` admite cualquier host https. Hoy no se muestra en ninguna pantalla; cuando se muestre, el navegador de quien mira contactaría a un tercero. | Servirlas por la ruta propia de adjuntos o un proxy. |
| O-10 | Media (privacidad) | Todo miembro recibe las direcciones de todos los miembros. | Opción para ocultar tu dirección a quien no es admin. |
| O-11 | Baja | Expulsar en la base de datos depende de que un cliente admin esté en línea para sacar a la persona del grupo MLS; mientras tanto, sigue recibiendo mensajes nuevos. | Aviso inmediato a los dispositivos admin (como la cola de bienvenida) y estado «salida pendiente». |
| O-12 | Baja | `X-Admin-Secret` es un único secreto compartido con todo el poder de moderación, registrado como `admin-secret`. | Desactivarlo en producción para `/api/operator/*`, o rotarlo y atarlo a una persona. |
| O-13 | Info | Una comunidad `PENDING_REVIEW` se puede unir por id sin invitación (ruta C). | Aceptable mientras el id no se liste; o exigir invitación hasta la aprobación. |
| O-14 | Baja | El cliente crea el grupo MLS antes de que el servidor compruebe los límites; si el servidor rechaza, queda un grupo vacío en el dispositivo. | Comprobación previa (`HEAD`) antes de crear el grupo. |
| O-15 | Baja | `GET /api/chat/communities` responde con la lista en memoria ante cualquier error y oculta fallos de la base de datos. | Responder 503 con un código, como el resto. |
| O-16 | Baja | `/api/chat/stories` está en la lista de prefijos públicos del middleware; la ruta comprueba la sesión, pero `stories/media/[id]` sirve texto cifrado sin sesión. | Fuera del alcance de comunidades; revisarlo en la fase 1 de `PROMPT_STORIES.md`. |
| O-17 | Info | Los mensajes de sistema de las comunidades antiguas guardan la dirección completa en el texto (`__SYSTEM__0x… joined`). | Guardar solo el evento y resolver el nombre al mostrarlo. |

## C. Revisado y correcto

- **Identidad:** solo de la sesión. Ninguna ruta de comunidades lee `x-web3-address` ni la dirección del cuerpo para decidir quién es el llamante; la cabecera que envía `LedgerCommunitiesTab` se ignora.
- **Roles:** el rango se respeta al añadir, cambiar rol y expulsar. Nadie da un rol igual o superior al suyo y el propietario es intocable.
- **Comunidades privadas:** responden 404, igual que una inexistente, así que no se pueden sondear ids.
- **Códigos de unión:** 80 bits (160 tras revocar), con 20 intentos por minuto.
- **Invitaciones firmadas:** comparación en tiempo constante. Exigen caducidad y que su autor siga siendo admin, y las de un solo uso se reclaman con `SET NX`.
- **Publicaciones:** son texto plano, sin HTML del cliente (`lib/communities/postBody.ts`).
- **CSRF:** las mutaciones pasan por la comprobación de `Sec-Fetch-Site` y `Origin` del middleware.
- **Rutas del operador:** todas comprueban `requireOperator` en cada manejador (test en `moderation-and-support.test.ts`).
- **Borrado de comunidad:** solo el propietario, también en memoria, y en una transacción con sus publicaciones.
