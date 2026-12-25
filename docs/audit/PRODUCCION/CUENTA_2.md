# Cuenta 2 · camino a producción

Último commit de main revisado: `a3a206d` en su zona, y `d29c542` con las pruebas de los archivos tocados · Fecha: 25-dic-2026, 18:45 UTC
Revisión interna. No sustituye a una auditoría externa.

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
**A la 1** · `lib/g8/humanGatePow.worker.ts`: calcular el SHA-256 sin `await` en cada intento. Los 64 caracteres de la semilla llenan justo un bloque, así que cada intento puede costar un solo bloque. Medido con el procesador frenado seis veces: 71.000 intentos por segundo contra 35.000. Prueba que debe pasar: `test/unit/g8/g8-humangate.test.ts`. Permitiría subir un bit el trabajo sin que nadie espere más.

**A la 3**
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

## Trampas del entorno, nuevas
- La máquina se apaga en las pausas largas y se lleva Postgres, Redis y los servidores. Los archivos se conservan. Trabajo largo, en primer plano y por debajo de 10 minutos; la batería entera, con `--shard=1/2` y `--shard=2/2`.
- Al laboratorio le falta `NEXTAUTH_SECRET`: `/api/wallet/address-book` y `/api/network/ledger/watch` contestan 500 por eso, no por un fallo.
- `duplicate()` de ioredis copia las opciones del cliente: una opción nueva en el principal llega a la cola de Stripe.
- Las cabeceras de producción se imitan con `RAILWAY_ENVIRONMENT_ID=lab` y `x-real-ip`.
