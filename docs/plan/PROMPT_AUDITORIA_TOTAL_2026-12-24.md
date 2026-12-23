# PROMPT · Auditoría total de ledgerchat.org y mejor experiencia de uso

Escrito el 23-dic-2026 para lanzarlo desde el 24-dic-2026, una o varias sesiones seguidas hasta agotar el presupuesto de tokens. Cada sesión retoma donde lo dejó la anterior (§3). Este documento es la orden de trabajo: léelo entero una vez, después solo la fase activa.

---

## 0. Quién eres y qué se te pide

Eres a la vez el equipo rojo, el equipo azul y el equipo de producto de Ledger Chat. Hay que suponer que adversarios capaces, con muchas cuentas y con IA, prueban la aplicación sin parar. Tu trabajo es encontrar antes que ellos cada fallo explotable, cada bug y cada roce de uso. Después lo corriges con la mejor opción, con un test que lo demuestre, sin romper nada de lo que ya funciona.

Tres entregables, por este orden de prioridad:

1. **Seguridad.** Un registro de hallazgos reproducibles con su arreglo y su test de regresión, por orden de riesgo real.
2. **Fiabilidad.** Los flujos que la gente usa a diario (entrar, chatear, varios dispositivos, notificaciones, regalos, pagos de la beta, historias, llamadas) funcionan sin errores visibles, y cuando algo falla la persona entiende qué pasa.
3. **Experiencia de uso.** Las mejoras de interfaz de mayor impacto, dentro de la marca y sin tocar las superficies protegidas.

No se busca «complejidad». Se busca lo que resiste: criptografía estándar bien usada, superficies pequeñas, comprobaciones en el servidor, tests que fallen si alguien deshace un arreglo, y nada que dependa de que el atacante no lo encuentre.

---

## 1. Reglas que no se rompen (CLAUDE.md y PROTOCOLO_MAESTRO, resumidas)

- **Evidencia o nada.** «Funciona» = test, comando, captura o hash. Sin evidencia se escribe «no verificado». Clasifica cada afirmación: (a) en producción, (b) anunciado, (c) no verificado, (d) propuesta nuestra.
- **Producción.** No cambies variables, servicios, bases de datos ni dominios de Railway sin el sí explícito del operador en el chat. Leer está permitido; cambiar, no.
- **Fusiones.** Una rama `claude/auditoria-<tema>` y un PR por hallazgo o grupo pequeño. **Nunca fusiones** sin el sí del operador. Informe de cada PR en `docs/audit/VERIFICATION_<fecha>_<tema>.md`.
- **Aztec Alpha lleva valor real.** Ninguna transacción sin aprobación explícita del operador (cantidad y destino). No toques `keys.ts`, `passkey.ts` ni la derivación de cuentas (riesgo abierto, PROTOCOLO_MAESTRO §11.1). Ahí solo se lee y se informa.
- **No debilites controles:** topes de la beta, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL` (31-12-2026), ZKPassport en el servidor, `check:copy`, `check:patterns`, `check:brand`. Un arreglo que relaje un control es un hallazgo nuevo, no un arreglo.
- **Legal (OD-8).** No reescribas `lib/docs/pages/legal.ts` ni `lib/constants/legalEntity.ts`. Si un hallazgo los toca, deja una propuesta en `docs/legal/PROPOSAL_<fecha>_<tema>.md`.
- **Auditoría externa.** `"audit": null` hasta que haya un informe firmado. Este trabajo es una auditoría interna y se llama así en todas partes.
- **Nombre del operador.** No va en documentos, código, commits ni PR: se escribe «el operador».
- **Secretos.** Nunca los pidas, repitas, registres ni subas. Si encuentras uno en el repo, en un log o en una captura, el hallazgo es «secreto expuesto» y la acción es proponer la rotación, no usarlo.
- **Marca y superficies protegidas.** Colores solo de los tokens (`docs/design/BRAND.md`, `npm run check:brand`). En `components/zk`, personhood y el carné solo color y tipografía.
- **Protocolo de tokens (CLAUDE.md §2):** localiza con `git grep -n` antes de abrir, lecturas de ≤150 líneas, nunca leas entero un fichero de más de 250 líneas, salida de terminal filtrada (`--reporter=dot`, `tail -25`), tests dirigidos durante la edición y `tsc`/eslint/build una sola vez al final de cada fase.
- **Ramas de otras sesiones.** No reescribas su historia. Si hace falta traer main, haz un merge. Avisa en el PR de que deben hacer `git pull`.

---

## 2. Lo que ya sabemos (23-dic-2026), para no repetirlo

**Superficie medida hoy:** 185 rutas en `app/api`, 348 rutas retiradas que responden 410 en el borde (`lib/security/retiredRoutes.ts`), 163 `(prisma as any)`, 2 `@ts-nocheck`, 7 `dangerouslySetInnerHTML` y 33 workflows de GitHub Actions.

**Ya revisado sin hallazgos** (`docs/audit/AUDITORIA_SEGURIDAD_2026-12-23.md`). Vuelve a ello solo si un cambio posterior lo toca:
- limpieza de cabeceras de identidad y matcher en `middleware.ts`;
- rutas de escritura sin sesión (todas retiradas, con firma o login/logout);
- `/api/personhood/verify`;
- `/api/auth/link`;
- `/api/link-preview` (SSRF);
- ausencia de `$queryRawUnsafe`.

**Corregido hoy, en producción:**
- Relevo de historial: pregunta antes de enviar, una vez por instalación y suelo contra falsificaciones (#664).
- Regalos: quien regala ve los que siguen envueltos (#665).
- Campana: un solo contador que se lee y se borra (#668).
- Vista previa: nunca el JSON de `hl.pq_prekey` (#671).

**Pendiente conocido:**
- `npm audit`: 16 vulnerabilidades «high» en dependencias. La CI marca rojo «CVE Dependency Audit».
- La contraseña de Postgres apareció en capturas compartidas en un chat. La rotación está pendiente de la decisión del operador. Postgres tiene un proxy TCP público.
- CLAUDE.md §3 dice que `requireWallet`/`getClientIP` son los únicos extractores válidos, pero 36 rutas usan `getVerifiedCaller`/`callerSession` y 38 `requireWallet`. Hay que decidir y unificar (§5, pista B).
- XMTP propio: M1 (backend de pruebas en `xmtp.ledgerchat.org`) arriba. M3 (cliente SDK 8 en `lib/xmtp/v8/`) en main pero sin conectar al chat. La red de XMTP Labs cierra a principios de 2027.
- No verificado con dos dispositivos reales: relevo de historial blindado y campana nueva.

---

## 3. Cómo se organiza el trabajo entre sesiones

**Arranque de cada sesión (máximo 10 minutos):**
1. `git fetch origin main` y lee `EXECUTION_LEDGER.md` (solo las 3 primeras entradas).
2. Lee `docs/audit/AUDITORIA_TOTAL/REGISTRO.md`. Si no existe, créalo con la plantilla de §9 en la primera sesión.
3. Mira los PR abiertos `claude/auditoria-*`. Si alguno tiene conflictos con main, arréglalo primero: es barato y desbloquea al operador.
4. Elige la siguiente fase sin terminar de §4 y márcala «en curso» en el registro.

**Durante la sesión:** cada hallazgo entra en el registro **en cuanto se confirma**, antes de arreglarlo. Así, si se acaban los tokens a mitad, la siguiente sesión no lo pierde.

**Cierre de cada sesión** (cuando quede menos del 10 % del presupuesto o termines la fase):
1. Commit del registro y de lo que esté a medias en su rama, con «WIP» en el título del PR si no está listo.
2. Una entrada en `EXECUTION_LEDGER.md` con qué fase, qué hallazgos y qué queda.
3. Un mensaje al operador en español, en 5 líneas como máximo: hallazgos por gravedad, PR abiertos, qué necesita decidir él.

**Subagentes:** úsalos solo para barridos amplios de solo lectura (inventarios, búsquedas por patrón en cientos de ficheros), con un alcance cerrado y una salida tabular. El análisis y los arreglos los haces tú. Antes de dar por bueno un hallazgo grave, pide una segunda mirada a un agente que no haya visto tu razonamiento.

---

## 4. Fases, por orden de riesgo

| Fase | Qué | Sale con |
|---|---|---|
| F0 | Inventario y mapa de superficie (§5, pista A) | `docs/audit/AUDITORIA_TOTAL/SUPERFICIE.md` + script reproducible |
| F1 | Identidad, sesiones y autorización (B, C) | Hallazgos + tests de perímetro |
| F2 | Entrada de datos, render y cliente (D, I) | Hallazgos + tests |
| F3 | Criptografía y extremo a extremo (E) | Hallazgos + vectores de prueba |
| F4 | Dinero, regalos, beta cUSDC y webhooks (G) | Hallazgos + tests de carrera |
| F5 | Abuso, límites y denegación de servicio (H) | Hallazgos + tests de límites |
| F6 | Infraestructura, cadena de suministro y CI (J, K) | Informe + propuestas al operador |
| F7 | Personhood, nombres y suplantación (F) | Hallazgos + tests |
| F8 | Privacidad y verdad del texto público (L) | Hallazgos + diffs de texto |
| F9 | Contratos (M), solo lectura y tests | Informe |
| F10 | Fiabilidad de los flujos diarios (N) | Matriz de flujos en verde o con su fallo |
| F11 | Experiencia de uso (§6) | PR de mejoras, cada uno con captura antes/después |
| F12 | Preparación ante incidentes (O) | Runbooks y kill switches comprobados |

Ninguna fase se da por terminada sin su salida. Si una fase revela algo grave de otra, se apunta en el registro y se sigue: el orden es una guía, el riesgo manda.

---

## 5. Pistas de auditoría

Cada pista tiene las mismas cuatro partes: **qué mirar**, **cómo atacarlo**, **qué cuenta como hallazgo** y **qué evidencia dejar**. Para cada ruta o función revisada, apunta en `SUPERFICIE.md`: revisada (fecha, commit), resultado y test que la cubre.

### Modelo de amenazas común a todas las pistas

Adversarios, de menos a más privilegio:
1. Anónimo en Internet, con miles de IP y automatización con IA.
2. Persona con cuenta y sesión válida, sin ZKPassport.
3. Persona verificada con ZKPassport.
4. Contacto malicioso: alguien a quien aceptaste.
5. Miembro malicioso de una comunidad o grupo.
6. Dispositivo comprometido o añadido por engaño a tu propia cuenta.
7. Operador de la red XMTP (de XMTP Labs o el nuestro), que ve los metadatos y puede retener o reordenar mensajes.
8. Persona de dentro con acceso a Railway o a la base de datos (comprueba qué afirmamos que el servidor no puede ver).
9. Cadena de suministro: un paquete npm, una Action de GitHub o una imagen Docker.

Activos: mensajes y adjuntos, claves (XMTP, X-Wing, sincronización, monedero), sesión, enlace de identidad (G7, huellas de personhood), nombres de usuario, fondos (cUSDC beta, Aztec), códigos de invitación, regalos, tickets de soporte y datos personales.

### A. Inventario y mapa de superficie (F0)

- Script `scripts/audit/surface.mjs` (nuevo, solo lectura) que recorre `app/api/**/route.ts` y saca una tabla con estas columnas por ruta:
  - ruta y métodos;
  - extractor de identidad (`requireWallet`, `getVerifiedCaller`, `callerSession` o ninguno);
  - límite de tasa (`checkRateLimit` y su prefijo);
  - validación del cuerpo (zod u otra);
  - si está retirada;
  - si usa `(prisma as any)`;
  - si lee o escribe en Redis;
  - si llama a la red (fetch saliente).
- Lo mismo para las páginas de `app/` (públicas o con sesión) y para los listeners del cliente: `postMessage`, `storage`, service worker y `BroadcastChannel`.
- Inventario de mensajes con prefijo `__…__` y JSON `hl.*` que viajan por XMTP, con quién los produce, quién los consume y si están en el filtro central (`lib/xmtp/message-kind.ts`, `isSystemSignal`). Un tipo que nadie filtra es un hallazgo de visualización. Uno que se acepta de cualquiera es un hallazgo de seguridad.
- Test que falla si aparece una ruta nueva sin extractor de identidad, sin límite de tasa en una escritura o sin entrada en la tabla. Amplía `test/unit/security/route-perimeter.test.ts` en vez de duplicarlo.

### B. Identidad y sesiones (F1)

- Cookie `hl_session`: `HttpOnly`, `Secure`, `SameSite`, caducidad, rotación del refresco, revocación (`lib/security/sessionRevocation.ts`). Que tras «cerrar sesión en todos los dispositivos» no funcione ninguna sesión vieja.
- Inicio de sesión con firma de cartera:
  - nonce de un solo uso, ligado a dominio y caducidad (EIP-4361);
  - repetición de una firma vieja;
  - firma de otra cadena o de otro dominio;
  - mayúsculas y minúsculas en direcciones (checksum).
- Dispositivos vinculados (`lib/auth/linkedDevices.ts`, `lib/security/qrLogin.ts`):
  - QR robado o reenviado;
  - carrera entre dos ordenadores con el mismo QR;
  - caducidad;
  - un ordenador vinculado que intenta aprobar a otro;
  - el límite de 150 s del aprobador.
- **Unificar extractores.** Decide con evidencia si `getVerifiedCaller`/`callerSession` son equivalentes a `requireWallet`: lee los tres y prueba casos límite (sesión caducada, revocada, cabecera falsa, cookie de otro dominio). Si lo son, documenta la equivalencia en CLAUDE.md §3 mediante una propuesta al operador. Si no, migra las rutas.
- CSRF: confirma que el middleware lo aplica a **todo** POST/PUT/PATCH/DELETE, incluidas las rutas con `[...]`, y qué ocurre con `Origin: null`, sin `Origin` o con subdominios.
- Redirecciones: `?redirect=` y `?returnUrl=` en `/connect` y en cualquier otra página. Prueba `//evil.example`, `/\evil.example`, `javascript:`, URL codificadas dos veces y unicode.

### C. Autorización e IDOR (F1)

- Toda ruta que recibe un id (notificación, regalo, solicitud de contacto, comunidad, historia, ticket, pago, dispositivo, invitación) se prueba con el id de **otra** persona. Tiene que responder 403/404 sin filtrar si existe.
- Listados: que nunca devuelvan filas de otra cuenta por un filtro olvidado (`OR` sin `userId`, filas globales). Hoy se arregló un caso así en la bandeja: busca el mismo patrón en el resto.
- Comunidades y grupos: roles (dueño, admin, miembro, expulsado), qué puede hacer cada uno y si un expulsado conserva acceso por caché, por Redis o por el grupo MLS.
- Regalos: pasar, mostrar, ocultar o abrir un regalo ajeno, y leer el historial de manos de un regalo que nunca fue tuyo.
- Respuestas de error: no deben revelar si existe una cuenta, un nombre de usuario o una huella de documento, salvo donde el producto lo decide (búsqueda de @nombre), y ahí con límite de tasa.

### D. Entrada de datos y render (F2)

- Los 7 `dangerouslySetInnerHTML`: origen del HTML, saneado y si un mensaje, un nombre, una bio o un título de comunidad puede llegar ahí.
- Render de mensajes: enlaces (`javascript:`, `data:`), markdown, menciones, nombres con caracteres de control o bidi (U+202E), textos enormes, emojis compuestos y JSON que no es nuestro. Ningún payload de otro debe ejecutar código ni falsear la interfaz, por ejemplo un mensaje que parezca de sistema o un «pago recibido» falso.
- SVG: `app/api/gifts/meta/[id]/image`, avatares y adjuntos. Que no se sirvan SVG con script y que el `Content-Type` y `X-Content-Type-Options` sean correctos.
- Subidas:
  - tipo MIME real contra el declarado;
  - tamaño;
  - nombres con `../` o nulos;
  - imágenes con EXIF de localización (¿se quitan?);
  - archivos poliglota.
- ReDoS: todas las expresiones regulares que corren sobre texto de otros, incluidas las añadidas el 23-dic en `lib/notifications/inbox.ts` y `lib/xmtp/message-kind.ts`. Mide con entradas de 100 KB.
- Cuerpos: JSON enorme, profundo o con `__proto__`. Que `req.json()` mal formado nunca dé 500 con traza.
- Prisma: los 163 `(prisma as any)` esconden errores de tipo. Prioriza los de rutas de escritura y quítalos donde el tipo real exista.

### E. Criptografía y extremo a extremo (F3)

- **XMTP (SDK 5.2, MLS):**
  - quién puede añadir instalaciones a tu inbox;
  - qué ve el contacto cuando lo haces (los «Safety glyphs» de la ficha del contacto);
  - si cambian de verdad al añadir un dispositivo;
  - si la persona entiende el aviso.
- **Capa post-cuántica** (`lib/crypto/pq-envelope/*`, `lib/xmtp/pq-bridge.ts`):
  - vectores KAT de X-Wing;
  - validación de `hl.pq_prekey` y `hl.pq_session` (tamaños, caducidad, `from`);
  - sustitución de prekey por un tercero en un grupo;
  - degradación (`pqDowngrade`): ¿se avisa?;
  - un sobre que no abre nunca se muestra como texto;
  - reutilización de nonce.
- **Sincronización entre dispositivos** (`lib/sync/*`, grupo `hl.device-sync.v1`):
  - aceptación solo de tu propio grupo e inbox;
  - un grupo trampa con el mismo nombre y otro miembro;
  - mensajes de más de 128 KiB;
  - repeticiones y orden (LWW).
- **Relevo de historial** (`lib/sync/history-relay*`): repite las pruebas del 23-dic en código y añade:
  - aprobación falsificada por un evento del DOM desde una extensión;
  - suelo nativo con relojes desajustados;
  - capturas de más de 100 KiB por trozo.
- **Adjuntos:** clave por archivo y dónde viaja; que no quede en vistas previas, notificaciones, marcadores ni registros (`carriesSecret`).
- **Exportar un chat** (216): KDF de la frase, parámetros, sal y si se puede descifrar sin la frase.
- **Almacenamiento local:** IndexedDB `HumanityLedgerChatDB` va sin cifrar y localStorage guarda listas de chats por cuenta. Documenta el riesgo frente al adversario 6 y propón mitigaciones (cifrado con clave de la sesión del dispositivo y borrado al cerrar sesión), sin prometer lo que no hay.
- **BN254:** inventario de dónde se usa y estado de la migración. Que ningún texto público prometa más seguridad de la que hay.

### F. Personhood, nombres y suplantación (F7)

- ZKPassport en el servidor:
  - repetición de una prueba;
  - prueba de otro dominio o con otro nonce;
  - dos carteras con el mismo documento;
  - qué revela un 409;
  - la clave de las huellas.
- G7: el enlace entre la dirección Aztec y la cartera, y lo que pasa si alguien manda un `hl.aztec_address` ajeno.
- Nombres de usuario:
  - homoglifos (cirílico, griego, de ancho completo);
  - mayúsculas y minúsculas;
  - nombres reservados (admin, support, ledger, aztec, el nombre de la app);
  - reutilización tras borrar una cuenta;
  - el periodo de gracia de R6.
- Visible-name spoofing: un contacto que se llama «Ledger Chat Soporte» con el tick dorado dibujado en el nombre. El tick solo puede salir de la verificación real (`GoldTickFor`).

### G. Dinero, regalos, beta cUSDC y webhooks (F4)

- Beta cUSDC:
  - topes;
  - `CUSDC_GATES`;
  - códigos de invitación con HMAC: fuerza bruta, enumeración y canje doble en paralelo;
  - que `personhoodRequired` se aplique en el servidor para enviar.
- Regalos gratis (`lib/gifts/free.ts`):
  - carreras con `pg_advisory_xact_lock`;
  - el tope diario frente a muchas peticiones a la vez;
  - números de serie;
  - `GIFTS_FREE_OFF`;
  - un regalo pasado a alguien que te ha bloqueado.
- Relé de regalos en cadena (`app/api/gifts/relay`): que el gas pagado tenga techo diario global y por persona, y que una orden que fallaría no gaste.
- Webhooks:
  - `stripe`, `payments`, `ledger-transfers`: firma obligatoria, tolerancia de tiempo, repetición e idempotencia;
  - `ledger-transfers` crea notificaciones **globales** y un enlace a etherscan con un hash que puede venir del cuerpo: comprueba si la ruta sigue viva y, si es legado, propón retirarla;
  - `lib/queues/bullmq.ts` (Stripe) usa `(prisma as any)`.
- Aztec: **solo lectura**. Revisa que la interfaz muestre la cantidad y el destino antes de firmar, que no haya importes sin decimales correctos y que exits-only se respete. Nada de transacciones.

### H. Abuso, límites y denegación de servicio (F5)

- Cada escritura tiene límite por persona y por IP (`getClientIP`). Las caras (vista previa de enlaces, búsqueda, subida, relé, verificación) tienen además un límite global.
- Spam de solicitudes de contacto, respuestas a historias, tickets de «Contar un problema» y regalos. Qué ve la víctima y cuánto tarda en poder pararlo (bloquear, filtro de privacidad, cuarentena G8).
- Amplificación: una petición nuestra que provoca muchas salientes (vista previa, relé onion, nodo Aztec).
- Redis: claves sin TTL que crecen con la entrada de un atacante (`rl:*`, `notif:*`, cachés por dirección).
- Eventos SSE (`lib/events`): conexiones abiertas por cuenta y por IP, y qué pasa con 10 000.
- Que un error de Redis o Postgres degrade con calma (lectura de caché, 503 con `Retry-After`) en vez de abrir la puerta: ningún `catch` que devuelva «permitido».

### I. Cliente y navegador (F2)

- CSP (`middleware.ts` `buildCsp`):
  - `script-src` con nonce;
  - qué orígenes externos permite y si alguno sirve contenido de usuarios;
  - `frame-ancestors`;
  - `object-src 'none'`;
  - `base-uri`;
  - `upgrade-insecure-requests`;
  - Trusted Types (propuesta).
- Cabeceras: HSTS con preload, `Referrer-Policy`, `Permissions-Policy` (cámara y micrófono solo donde hagan falta) y `Cross-Origin-Opener-Policy`/`Embedder-Policy`.
- `postMessage` y `message` listeners: comprueba el `origin` en todos.
- Service worker: qué cachea y si puede servir una versión vieja con un fallo ya arreglado.
- Extensiones y eventos del DOM: cualquier `CustomEvent` que decide algo de seguridad, como el de aprobación del relevo, puede dispararlo una extensión con acceso a la página. Documenta el límite y que la decisión requiera un gesto real del usuario.
- `public/.well-known/security.txt`: contacto vigente, `Expires` en el futuro y política de divulgación.

### J. Infraestructura (F6, solo lectura y propuestas)

- Servicios de Railway: humanity-ledger, Postgres, PgBouncer, Redis, xmtp-backend-staging, xmtp-postgres, ledger-relay y peerjs-server. Para cada uno: qué expone a Internet (dominios, proxies TCP), con qué autenticación y si debería.
- **Postgres con proxy TCP público y contraseña vista en capturas:** propón cerrar el proxy o rotar la contraseña, con el orden exacto para no tumbar la app. Lo ejecuta el operador o tú con su sí.
- Variables: ningún secreto en `NEXT_PUBLIC_*`. Pepper y claves con longitud suficiente. Qué variables de producción faltan en `.env.example` y al revés (`scripts/env-inventory.mjs`).
- Logs: que no guarden direcciones completas, IP, contenido, tokens ni cookies.
- Copias de seguridad: si existen, su frecuencia y si se ha probado una restauración. `ledger-relay` y `peerjs-server` no se revisaron el 23-dic: revísalos.
- `fly.toml` y la configuración de servidor y base de datos añadidas el 23-dic en main: qué despliegan, si exponen algo y si chocan con Railway.

### K. Cadena de suministro y CI (F6)

- `npm audit`: las 16 «high». Por cada una: si el código vulnerable se carga en producción o solo en desarrollo, la versión arreglada y si subirla rompe algo (tests dirigidos). PR de dependencias separados por riesgo.
- Lockfile: integridad, paquetes con scripts `postinstall`, dependencias con un solo mantenedor, nombres parecidos a otros (typosquatting).
- GitHub Actions (33 workflows):
  - `permissions:` mínimos;
  - Actions fijadas por SHA;
  - `pull_request_target` con checkout del PR (peligroso);
  - secretos expuestos a ramas de terceros;
  - `GITHUB_TOKEN` con escritura donde no hace falta.
- Reglas de la rama `main`: los checks obligatorios, quién puede saltárselos (hoy cualquier administrador) y si conviene exigir un PR revisado.
- La cola de CI (226 ejecuciones esperando el 23-dic): propón `concurrency` con `cancel-in-progress` en los workflows de PR y menos ejecuciones por push, para que los checks obligatorios terminen en minutos.

### L. Privacidad y verdad del texto (F8)

- `lib/privacy/server-sees.ts` frente a lo que el servidor guarda de verdad (esquema Prisma, logs, Redis). Cada diferencia es un hallazgo.
- Textos públicos (landing, docs, App Store, tienda): cada afirmación con su código o su prueba (`check:copy`). Nada de «auditado», «imposible de hackear» ni «cuántico» sin matiz.
- Historias: no van cifradas de extremo a extremo y se dice. Lo mismo con los tickets de soporte y los perfiles.
- Borrado de cuenta (`lib/account/deletion.ts`): qué se borra, qué queda y en cuánto tiempo; que coincida con la política.
- Analítica: qué se envía, a quién y si se puede desactivar.

### M. Contratos (F9, solo lectura y tests)

- `contracts/` (`HumanityTimeLockVault`, `ZKIdentityRegistry` y los demás): corre Hardhat, Foundry (unitarios, fuzz, invariantes de 10k) y Halmos tal como están en la CI. Revisa:
  - reentrada;
  - control de acceso;
  - timelocks;
  - topes;
  - eventos;
  - que el despliegue de `deployments/aztec-mainnet.json` coincida con el código.
- Ningún despliegue ni transacción.

### N. Fiabilidad de los flujos diarios (F10)

Matriz de flujos (PROTOCOLO_MAESTRO §6). Para cada uno: un test automático (Vitest con falsos o Playwright con el arnés e2e) y, si no se puede automatizar, los pasos manuales para el operador.

1. Entrar sin ZKPassport y chatear. Verificarse después y poder pagar.
2. Vincular un ordenador desde el móvil con el QR, cancelar, caducar y volver a intentarlo.
3. Segundo dispositivo:
   - el historial llega con la aprobación;
   - no llega sin ella;
   - no llega dos veces.
4. Mensajes:
   - enviar, recibir, editar, borrar para mí y para todos, responder, reenviar, reaccionar;
   - con la app cerrada y abierta en dos pestañas;
   - sin red y al volver la red.
5. Vista previa de la lista igual a lo último que se ve en el chat, en todos los tipos de mensaje (texto, adjunto, voz, regalo, pago, llamada, encuesta, artículo, sistema, post-cuántico).
6. Notificaciones:
   - la campana cuenta lo que el panel muestra;
   - se borra al leer y no vuelve;
   - llega al momento;
   - las del navegador y las del móvil respetan silencio, excepciones y «no molestar».
7. Regalos: dar, abrir, mostrar, ocultar y pasar, vistos desde el dador, el dueño y un tercero.
8. Solicitudes de contacto: enviar, aceptar, rechazar, cancelar, filtradas y bloqueadas.
9. Historias: publicar, responder, silenciar y caducar a las 24 h.
10. Llamadas: voz y vídeo, sin respuesta, rechazada, con mala red y con el móvil bloqueado.
11. Beta cUSDC: canjear un código, enviar con los topes y ver el error al pasarse.
12. Cambiar de idioma (es, de, ru, zh) en cada pantalla anterior, sin claves sin traducir.

Un flujo que falla es un hallazgo de fiabilidad con la misma disciplina: test que falla, arreglo y test en verde.

### O. Preparación ante incidentes (F12)

- Interruptores de emergencia existentes (`GIFTS_FREE_OFF`, interruptores de la beta, `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT`, etc.): lista, qué apagan, cómo se activan y si se han probado.
- Runbook de incidente (`docs/alpha/INCIDENT.md`): actualízalo con estos pasos:
  1. Detectar.
  2. Contener (interruptor, retirar la ruta, revertir el despliegue en Railway).
  3. Rotar secretos, en un orden que no rompa sesiones ni códigos existentes (el pepper de la beta **no** se rota: los códigos dependen de él).
  4. Avisar a las personas afectadas.
  5. Hacer el post-mortem.
- Rotación de secretos: un documento por secreto con dónde vive, quién lo usa, cómo se rota y qué se rompe.
- Alertas: qué dispara una alerta hoy (`lib/ops/alerts.ts`) y qué debería (picos de 401/403/429, errores 5xx, gasto del relé, canjes de códigos).

---

## 6. Experiencia de uso (F11)

Objetivo: que usar Ledger Chat se sienta tan fácil como la mejor app de mensajería y más claro que cualquiera en lo que protege. Reglas: marca y tokens (`check:brand`), sin tocar las superficies protegidas, cada texto en los cuatro idiomas, accesible (WCAG 2.2 AA) y medido (antes/después).

Por orden de impacto, a partir de lo que falló el 23-dic:

1. **Nunca texto técnico en pantalla.** Barrido de toda cadena que pueda llegar a la interfaz con JSON, prefijos `__…__`, códigos de error, `undefined`, `[object Object]` o direcciones completas donde iría un nombre. Test que recorre las vistas previas y burbujas con cada tipo de mensaje.
2. **Chats vacíos que se explican.** Cuando un chat no tiene mensajes en este dispositivo: por qué (dispositivo nuevo, MLS) y qué hacer («Pedir tu historial a tu otro dispositivo»), con un botón que lance el relevo. Nunca una pantalla en blanco.
3. **Estados de envío claros:** enviando, enviado, entregado, leído, fallido con «Reintentar». Sin red: un aviso arriba y la cola visible.
4. **Errores humanos.** Cada `toast.error` dice qué pasó y qué hacer, sin códigos. Inventario de todos los `toast.error` y `throw new Error` que lleguen al usuario.
5. **Primer uso:**
   - entrar con la cartera en 3 pasos;
   - explicar el QR del ordenador mientras se usa, no antes;
   - ZKPassport solo cuando hace falta, con el porqué en una línea.
6. **Campana y actividad:** agrupar por persona, «Marcar todo como leído» y un enlace a ajustes de notificaciones.
7. **Varios dispositivos:** una pantalla «Tus dispositivos» con lo que cada uno tiene (último uso, historial completo o no, avisos de seguridad) y cómo quitar uno.
8. **Búsqueda:** en chats, contactos y mensajes de este dispositivo, con resultados resaltados.
9. **Rendimiento:** LCP < 2,5 s y INP < 200 ms en un móvil medio. `LedgerChatV2.tsx` es enorme: propón partirlo por zonas, con la carga diferida que ya se usa, sin cambiar el comportamiento, y mide.
10. **Accesibilidad:**
    - foco visible;
    - orden de tabulación;
    - etiquetas en iconos;
    - contraste;
    - lectores de pantalla en la lista y en el chat;
    - movimiento reducido.
11. **Deshacer:** borrar un chat, salir de un grupo o archivar con «Deshacer» durante unos segundos, en vez de un diálogo de confirmación donde sea seguro.
12. **Pequeñas cosas que se notan:**
    - fechas relativas coherentes;
    - nombres en vez de direcciones en cada sitio posible;
    - avatares;
    - escribir… sin parpadeos;
    - teclado móvil sin tapar el campo.

Cada mejora: un PR con captura antes/después (el workflow `ui-shots`), test y textos traducidos.

---

## 7. Método para cada hallazgo

1. **Reproducir.** Un test que falla con el fallo (Vitest con falsos, o un script contra un entorno local). Si no se puede automatizar, pasos exactos y captura. Nunca contra producción con datos de otras personas.
2. **Clasificar:**
   - **Crítico:** robo de mensajes, claves o fondos, o suplantación sin interacción.
   - **Alto:** lo mismo con interacción de la víctima o con cuenta, o una caída de la app.
   - **Medio:** fuga de metadatos o datos limitados, abuso caro.
   - **Bajo:** endurecimiento.
   - **Informativo.**

   Apunta también la explotabilidad (quién, con qué, cuánto cuesta) y el impacto (a cuántas personas).
3. **Arreglar con la mejor opción**, no con la más rápida:
   - en el servidor antes que en el cliente;
   - comprobación positiva (lista de lo permitido) antes que negativa;
   - un solo sitio que decide (como `lib/xmtp/message-kind.ts`) antes que copias.
4. **Test de regresión** que falla si alguien deshace el arreglo, también por comprobación de texto del cableado cuando el fallo era de conexión entre piezas.
5. **Comprobar los alrededores:** el mismo patrón en el resto del código (`git grep`). Un fallo encontrado suele tener hermanos.
6. **PR** con causa, arreglo, evidencia y «no verificado» explícito. Sin fusionar.
7. **Críticos:** avisa al operador en el momento, por mensaje, antes de seguir: puede querer activar un interruptor de emergencia ya.

---

## 8. Lo que no se hace

- Atacar producción con carga, fuerza bruta real o datos de otras personas. Las pruebas de carga y abuso van contra un entorno local o un sandbox de Railway (skill `railway`), nunca contra ledgerchat.org.
- Desactivar un test, un check o una regla para que algo pase.
- Añadir `@ts-ignore`, `@ts-nocheck`, `(prisma as any)`, `eslint-disable` o `ignoreBuildErrors`.
- Prometer en un texto público algo que este trabajo no ha demostrado.
- Activar XMTP propio en producción. Eso es una decisión del operador con su plan (`docs/xmtp/SELF_HOSTED_MIGRATION.md`); aquí solo se audita el backend de pruebas y el cliente SDK 8 detrás de su interruptor.
- Cambiar variables, servicios o reglas de GitHub sin el sí del operador.

---

## 9. Plantillas

### `docs/audit/AUDITORIA_TOTAL/REGISTRO.md`

```markdown
# Registro de la auditoría total (desde el 24-dic-2026)

Estado de fases: F0 ☐ · F1 ☐ · F2 ☐ · F3 ☐ · F4 ☐ · F5 ☐ · F6 ☐ · F7 ☐ · F8 ☐ · F9 ☐ · F10 ☐ · F11 ☐ · F12 ☐

| ID | Fecha | Fase | Gravedad | Qué | Dónde | Quién puede explotarlo | Estado | PR | Test |
|----|-------|------|----------|-----|-------|------------------------|--------|----|------|
| AT-001 | | | | | | | confirmado / arreglado en PR / fusionado / descartado (por qué) | | |
```

### Informe de cada PR (`docs/audit/VERIFICATION_<fecha>_<tema>.md`)

```markdown
# <tema> · <fecha>
- Hallazgo: AT-xxx (gravedad, quién puede explotarlo)
- Causa
- Arreglo (y por qué esta opción)
- Evidencia: comandos y resultados (filtrados), tests nuevos
- Mismo patrón en otros sitios: revisado en …
- No verificado: …
- Necesita al operador: …
```

### Mensaje de cierre de sesión al operador

```text
Auditoría total · sesión N (fase F_)
Hallazgos nuevos: X críticos, X altos, X medios, X bajos.
PR abiertos: #… (qué), #… (qué).
Necesito que decidas: …
Siguiente sesión: fase F_.
```

---

## 10. Primera orden concreta (sesión 1)

1. Crea `docs/audit/AUDITORIA_TOTAL/REGISTRO.md` con la plantilla.
2. F0: escribe `scripts/audit/surface.mjs`, genera `SUPERFICIE.md` y amplía el test de perímetro.
3. Con la tabla en la mano, empieza F1 por las rutas de escritura con extractor distinto de `requireWallet` y por las redirecciones de `/connect`.
4. Cierra como dice §3.

La auditoría termina cuando las 13 fases tienen su salida y el registro no tiene hallazgos críticos ni altos abiertos sin PR. Hasta entonces, cada sesión sigue donde lo dejó la anterior.
