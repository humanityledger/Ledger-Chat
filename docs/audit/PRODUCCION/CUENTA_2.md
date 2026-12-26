# Cuenta 2 · camino a producción

Último commit de main revisado: `6a666250`, con la batería entera (796 archivos, 7.533 pruebas, ningún fallo) · Fecha: 26-dic-2026
Revisión interna. No sustituye a una auditoría externa.

## 26 de diciembre, por bloques de `docs/plan/prompts/14-cuenta-2-servidor.md`
| Bloque | Estado | Evidencia | Siguiente paso exacto |
|---|---|---|---|
| A · Lo pedido y medido | Publicado con #862, menos las dos cookies | `retry-after`, `humangate-pow`, `retention` | `system_handshake` y `wallet-auth`: primero dejar de leerlas. Las leen 12 archivos (`git grep -n "system_handshake"`), casi todos de las cuentas 1 y 3 |
| B · Permisos | Lectura dirigida de `app/api` hecha con tres revisores; de ahí salen C2-015 a C2-036 | Abajo | Los papeles que faltan en `scripts/audit/matriz-autorizacion.mjs` |
| C · Abuso | Inventario de lo que hace una cuenta nueva, hecho; en privado | C2-019, C2-020, C2-030 a C2-034 | Límites propios en las rutas que solo tienen el general |
| D · Escala | Sin empezar hoy | | Compilar y medir el techo con PgBouncer |
| E · Cuando algo cae | Sin empezar hoy | | Guion que restaura una copia en una base vacía |
| F · Cadena de suministro | Leída: sin `pull_request_target`, acciones fijadas por SHA menos el generador SLSA, permisos en todos los flujos | | `npx` sin versión exacta en `release.yml`, `perf-baseline.yml` y `portal-testnet.yml` |
| K · Criptografía | K2 y K1 leídas; de ahí C2-023 a C2-026 | | Tabla de tokens y la prueba de cada uno en el sitio de los demás |

Un laboratorio sin `binaries.prisma.sh`: el cliente de Prisma se genera con `engineType = "client"` y el adaptador `@prisma/adapter-pg`, y las tablas con `prisma db push` y `engine: "js"`. Con eso cargan los ocho archivos de prueba que aquí nunca cargaban, y pasan.

## Por dónde voy
| Tarea | Estado | Evidencia | Siguiente paso exacto |
|---|---|---|---|
| 5.5 | Fusionado y publicado (25-dic, 18:39 UTC). En producción arranca sin errores; que cuente a cada persona está sin verificar allí. Revisión ajena hecha una vez sobre #846 y #848; lo que encontró está arreglado, la segunda vuelta falta | #846, #848, #849 | Comprobar en los registros de Railway que `http{http_status=429}` por `path` no sube con más gente. Después, la segunda vuelta de la revisión |
| S0 | Hecho lo que se puede leer | «Pido al operador», abajo | Comparar `node scripts/audit/surface.mjs` con `SUPERFICIE.md`: faltan ocho rutas nuevas en la tabla |
| S1 | A medias | Tabla de límites en `VERIFICATION_2026-12-25_MULTITUD_UNA_DIRECCION.md` (#848) | `Retry-After` en los 429 que aún no lo llevan (`git grep -n "status: 429" -- app/api`), y los límites de la lista «quedan por mirar» |
| S3 | A medias | Matriz, abajo | PgBouncer en medio, en el modo de producción. Después, los cuatro casos de `ESTADO_EN_PROCESO.md` |
| S5 | A medias. Llamadas a Redis aún sin tiempo máximo: `lib/cache/redis-cache.ts`, `lib/rpc-router.ts`, `lib/session.ts`. No vale ponerlo en la conexión: la cola de Stripe usa una copia | Matriz, abajo | Toda clave con caducidad: `redis-cli --scan` tras un recorrido completo, y mirar las que no tienen |
| S7 | A medias | Matriz, abajo | Añadir a `matriz-autorizacion.mjs` el ordenador vinculado, el moderador y el operador |
| S2, S4, S6, S8 a S12 | Sin empezar | | S8 primero: qué puede hacer una cuenta recién creada |

**S1, quedan por mirar:** solicitud de la beta (5 por hora y dirección), contador de visitas (10 por minuto y dirección: cuenta de menos), `/api/ping` (120), relé de la red de cebolla (30, y corta la dirección), PIN por correo (10 por hora, en memoria de una instancia), la entrada con documento (`personhood/challenge`, 1.500 cada 10 minutos y dirección), relé del nodo de Aztec sin sesión (120).

## Hallazgos
| Id | Gravedad | Qué ve la persona | Estado | Propuesta | Test |
|---|---|---|---|---|---|
| C2-001 | Bloqueante | No puede empezar la prueba humana si muchos entran por su misma operadora | Publicado, sin verificar en producción | #848 | `crowd-behind-one-address` |
| C2-002 | Bloqueante | Y no se le vuelve a abrir mientras siga llegando gente | Publicado, sin verificar en producción | #848 | `refused-requests` |
| C2-003 | Alto | En privado | Publicado, sin verificar en producción | #846 | `client-address` |
| C2-004 | Bajo (era Medio) | Nada en producción: el sustituto en memoria solo entra sin `REDIS_URL`, no cuando Redis se cae | Publicado, sin verificar en producción | #849 | `redis-long-life` |
| C2-005 | Bloqueante | Lo mismo que C2-001, al firmar y en cualquier petición antes de entrar | Publicado, sin verificar en producción | #848 | `crowd-behind-one-address` |
| C2-006 | Bloqueante | Un límite se reparte entre personas que no tienen nada que ver | Publicado, sin verificar en producción | #846 | `client-address`, `relay` |
| C2-007 | Alto | La entrada espera más de 20 segundos si Redis no contesta | Publicado, sin verificar en producción | #848 | `refused-requests` |
| C2-008 | Alto | En privado | Publicado, sin verificar en producción | #848 | `refused-requests` |
| C2-009 | Alto | Tras un minuto sin Redis, la app no vuelve a conectar hasta el siguiente despliegue | Publicado, sin verificar en producción | #848 | `refused-requests` |
| C2-010 | Medio | Solo tres personas por hora podían borrar su cuenta desde una misma dirección | Publicado, sin verificar en producción | #848 | |
| C2-011 | Medio | En privado | Abierto | | |
| C2-012 | Medio | `ledger-relay` no se publica: la carpeta que busca no está en el repositorio que tiene puesto | Lo cambia el operador | | |
| C2-013 | Medio | `main` se publica en Railway sin esperar a que GitHub termine sus comprobaciones | Lo decide el operador | | |
| C2-014 | Bajo | En privado, sospecha sin reproducir | Abierto | | |
| C2-015 | Bloqueante | Un enlace, con una página hecha a propósito, dejaba el servidor sin contestar a nadie: buscar sus etiquetas costaba el cuadrado del tamaño | Fusionado (#868), sin verificar en producción | #868 | `html-head`, `bounded-answers`, `public-fetch-stop` |
| C2-016 | Bloqueante | Un servicio de avisos que contestara sin fin llenaba la memoria del servidor | Fusionado (#868), sin verificar en producción | #868 | `push/deliver` |
| C2-017 | Bloqueante | En privado | Arreglado en la rama | `claude/c2-grupo-de-la-comunidad` | `own-group`, `group-in-use` |
| C2-018 | Bloqueante | El teléfono firmaba para un ordenador vinculado cualquier texto que este le mandara | Lo cerró la cuenta 3 con #866. Mi arreglo, hecho a la vez, se descarta; el suyo acepta los textos reales del motor y rechaza los demás | #866 | `known-asks` |
| C2-019 | Alto | En privado | Arreglado en la rama; segunda lectura hecha, ocho puntos, siete arreglados y uno de la cuenta 1 | #864 | `status-audience` |
| C2-020, C2-021 | Alto | En privado | Abierto | | |
| C2-022 | Alto | Qué puede hacer un ordenador vinculado: lo mismo que AT-014 y algo más | Lo decide el operador | | |
| C2-023 a C2-029 | Medio | En privado | Abierto. C2-029 es de la cuenta 3 | | |
| C2-030 a C2-034 | Medio | En privado | Abierto | | |
| C2-035 | Alto | En privado, de la cuenta 1 | Abierto | | |
| C2-036 | Medio | Con diez dispositivos en la cuenta y el móvil entre los más antiguos, un ordenador nuevo no puede abrir los chats | Abierto, de la cuenta 1 | | |
| C2-037 | Bajo | Nada. `lib/audit/audit-trail.ts` escribe en `AuditLog` columnas que son de `SystemAuditLog`: cada apunte falla y solo queda en el registro. Nadie llama a la ruta | Abierto | Quitar la ruta y el archivo | |
| C2-038 | Medio | Quien tiene más de 200 chats solo guarda 200 en la lista del servidor, y en un dispositivo nuevo faltan los demás (`contacts` POST corta en 200; el cliente manda la lista entera) | Arreglado en la rama | #864 | `status-audience` |

## Matrices

### Varias instancias (S3), en el laboratorio
| Caso | Resultado |
|---|---|
| Tres servidores y un repartidor que cambia en cada petición: una cuenta en varios aparatos | ok, 25 de 25 (874, 874 y 873 peticiones por servidor) |
| Registro completo de 5.000 personas repartido entre tres | ok, 4.995 dentro, ningún 429 |
| Matar una instancia en plena carga · desplegar en plena carga · PgBouncer en medio | sin verificar |

### Redis (S5)
| Caso | Antes de #848 | Ahora |
|---|---|---|
| Lento o sin contestar | falla (C2-007) | ok |
| Lleno | en privado (C2-008) | ok |
| Caído | en privado (C2-008) | ok |
| De vuelta tras 70 s | falla (C2-009) | ok |

### Permisos (S7), `scripts/audit/matriz-autorizacion.mjs`
714 llamadas por papel. Hasta hoy, 107 de ellas chocaban con un límite y no decían nada; ahora ninguna.

| Papel | Lee o cambia algo de Ana |
|---|---|
| Nadie | ok, nada |
| Otra persona | ok, nada |
| Persona suspendida | ok, nada |
| Ordenador vinculado, moderador, operador | sin verificar |

## Puertas mías
| Puerta | Estado | Prueba |
|---|---|---|
| P4 | En el laboratorio, cumplida; en producción, sin verificar: 4.995 de 5.000 en 520 s | `VERIFICATION_2026-12-25_MULTITUD_UNA_DIRECCION.md` |
| P5, P7, P15 | Sin empezar | |
| P14 | En rojo. El registro dice por qué: ningún aparato de las cuentas de `OPS_ALERT_WALLETS` recibe el aviso; hay que encender las notificaciones en uno | `logs{"ops alert"}` en Railway |
| P6 | A medias | Matriz de S3 |
| P8 | A medias | Matriz de S7 |

## Pido a la cuenta 1 / 2 / 3
**A la 1**
- El servidor ya acepta `db_cut_change` (#862), pero el dispositivo solo lo apunta: `lib/xmtp/db-lock.ts:65` llama a `diag`. Que lo mande también con `reportDelivery`, con `what` como texto.
- C2-036: `selectInstallationsToRevoke` (`lib/xmtp/client.ts:632`) elige los más antiguos sin saber cuál es el móvil. Que el móvil diga su instalación al vincular, y que esa nunca entre en la lista. Prueba: diez instalaciones, la del móvil la más antigua, y no sale.
- C2-035 y la parte del cliente de C2-019: en privado, con el operador.
- C2-038, arriba.

**A la 3**
- C2-029, en privado, con el operador.
- `components/connect/HumanGateCard.tsx`: cuando el servidor contesta 429, la tarjeta dice «comprueba tu conexión». `fetchChallenge` ya lanza `rate` en ese caso. Que diga que hay mucha gente entrando y vuelva a pedirla sola pasados los segundos de `Retry-After`. Ya existe el texto «Too many attempts to sign in from this network…» en los cinco idiomas.
- `lib/docs/pages/changelog.ts:175` dice que los límites de entrada cuentan por aparato. No era así; con #848 cuentan por persona después de la prueba humana, y por dirección antes.
- `NEXT_PUBLIC_PEERJS_HOST` no está puesta en Railway y `ledger-relay` no se publica: mira por dónde va hoy la señal de las llamadas.

## Pido al operador
Leído en Railway el 25-dic (solo nombres de variables, ningún valor):

| Pregunta del encargo | Respuesta |
|---|---|
| ¿Canal en directo? | Apagado: `NEXT_PUBLIC_EVENTS_SSE` no está |
| ¿`NEXT_PUBLIC_PEERJS_HOST`? | No está |
| ¿`OPS_JOBS`? | No está: lo caducado no se borra |
| ¿`STRICT_START`? | No está: si una migración falla, la app arranca igual |
| ¿`ledger-relay` apunta al repositorio nuevo? | Apunta a `ledgerchatapp/ledger-relay`, carpeta `relay`, que allí no existe. El código está en `ledgerchatapp/Ledger-Chat`, carpeta `relay` |

Solo lo sabe él: el plan de Resend y el de Reown, y cuántas personas a la vez espera el primer mes (decide la prueba de carga, P5).

## Intentado y no cae
- Leer o cambiar algo de otra persona con su dirección o sus identificadores en la ruta, la consulta o el cuerpo: 714 llamadas por papel, tres papeles.
- Repartir a una misma persona entre tres servidores, petición a petición: entra, vincula y sigue.
- Mil peticiones a la vez contra un límite de 30: pasan 30.
- 26-dic, leído de punta a punta: un ordenador vinculado que intenta vincular otro, invitar o aprobar un teléfono (403 en las cinco rutas); `Origin: null`, `Referer` ajeno y `sec-fetch-site` distintos (403); la dirección de vuelta con barras raras en `safeRedirect.ts`; un moderador que asciende, se mezcla de comunidad o toca al dueño; SSRF con direcciones en decimal, octal, IPv6, nombres internos y cambios de DNS; los cinco webhooks sin secreto.

## Trampas del entorno, nuevas
- Una rama subida se convierte enseguida en PR y se fusiona: `c2-bloque-a` se publicó sin mi segunda lectura y dejó una prueba en rojo en `main` (#865). Solo se sube lo terminado.
- La máquina se apaga en las pausas largas y se lleva Postgres, Redis y los servidores. Los archivos se conservan. Trabajo largo, en primer plano y por debajo de 10 minutos; la batería entera, con `--shard=1/2` y `--shard=2/2`.
- Al laboratorio le falta `NEXTAUTH_SECRET`: `/api/wallet/address-book` y `/api/network/ledger/watch` contestan 500 por eso, no por un fallo.
- `duplicate()` de ioredis copia las opciones del cliente: una opción nueva en el principal llega a la cola de Stripe.
- Las cabeceras de producción se imitan con `RAILWAY_ENVIRONMENT_ID=lab` y `x-real-ip`.
