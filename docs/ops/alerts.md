# Avisos: quién se entera y cuándo

Última comprobación: 24-12-2026, provocando los fallos en local. Lo que no está en esta página no existe.

## Dos capas

| Capa | Qué ve | Qué no ve |
|---|---|---|
| **Dentro**: el servidor se mira a sí mismo cada 5 minutos (`lib/ops/watch.ts`) | Base de datos, Redis, migraciones, entrada, pagos y mensajes que fallan, nodo de Aztec, tareas que no corren | Que el servidor entero esté caído |
| **Fuera**: un servicio que visita la app | Que la app no conteste, que algo esencial falle, que la vigilancia de dentro haya muerto | Los detalles |

### Dentro

Funciona sola desde que se despliega. Para que llegue al teléfono hace falta una de las dos primeras variables en Railway:

- `OPS_ALERT_WALLETS`: tu cuenta de Ledger Chat (la dirección). Recibe una notificación en cada aparato donde la tengas activada en Ajustes.
- `OPS_ALERT_EMAIL`: un correo. Usa `RESEND_API_KEY`.
- `OPS_DB_ALERT_GB`: a partir de cuántos gigas avisa de lo que ocupa la base de datos. Pon el 75 % del disco. **Un disco lleno no avisa de otra forma hasta que Postgres se para.**

Avisa la segunda vez seguida que ve el problema (entre 5 y 10 minutos), junta varios en un mensaje, lo repite cada 6 horas y dice cuándo termina. Sin ninguna de las dos variables solo queda escrito en el registro del servidor.

### Fuera

El operador creó la cuenta de UptimeRobot y puso `OPS_ALERT_WALLETS` el 24-12-2026. Falta ver llegar el primer aviso de cada uno: el 25-12-2026 el servidor llevaba 233 intentos de avisar por `OPS_ALERT_WALLETS` y ninguno llegó a un aparato. El registro del servidor dice ahora el motivo en `ops alert` → `notDelivered`. Para recibirlos, en el móvil: Ajustes → Notificaciones, encendidas, con esa misma cuenta.

**Sin esto, si el servidor se cae de noche no se entera nadie.** El aviso programado de GitHub (`.github/workflows/alpha-alerts.yml`) dice «cada 30 minutos», pero GitHub no lo cumple: 95 ejecuciones de 1.639 entre el 19-11 y el 24-12, con casi 8 horas entre una y otra. Sirve de tercera red, no de alarma.

Qué vigilar, en cualquier servicio:

| Dirección | Debe contestar |
|---|---|
| `https://ledgerchat.org/api/health?strict=1` | 200. Da 503 si falla la base de datos, Redis o una migración, o si la vigilancia de dentro se ha parado |

**Solo esa, y con `/api/health?strict=1` al final.** La portada contesta 200 aunque la base de datos esté apagada (probado en local), así que vigilar `ledgerchat.org` a secas no avisa de casi nada. Y `/connect` da 451 desde Estados Unidos, donde la app está cerrada y desde donde miran muchos de estos servicios: avisaría de una caída que no existe.

Opciones, con lo que publicaban en diciembre de 2026:

| Servicio | Gratis | De pago |
|---|---|---|
| **UptimeRobot** (recomendado para empezar) | 50 direcciones, cada 5 minutos, uso comercial permitido, sin tarjeta | Cada minuto, desde unos 9 o 13 dólares al mes |
| **Better Stack** | 10 direcciones, cada 3 minutos; lo ofrecen para proyectos personales | Llamadas de teléfono sin límite, desde 29 o 34 dólares al mes por persona |

## Qué hace saltar un aviso

| Aviso | Regla | Primer paso |
|---|---|---|
| La base de datos no responde | 2 comprobaciones seguidas | `docs/runbooks/database.md` |
| Redis no responde | 2 seguidas | `docs/runbooks/redis.md` |
| La base de datos no coincide con esta versión | 2 seguidas | `docs/runbooks/MIGRATIONS.md` |
| No se puede entrar | 2 seguidas | Variables de la entrada en Railway |
| Fallan pagos | Más del 10 % en 24 h, con 5 intentos o más | `/status` y el nodo de Aztec |
| Fallan envíos de mensajes | Más del 5 % en 24 h, con 20 informes o más | `docs/runbooks/xmtp.md` |
| El nodo de Aztec está parado o no responde | 10 minutos | Esperar: no depende de nosotros |
| Muchas verificaciones nuevas | `lib/personhood/new-count.ts` | `PERSONHOOD_DAILY_NEW_MAX=0` las detiene |
| La base de datos ocupa mucho | Más de `OPS_DB_ALERT_GB`, si la has puesto | `docs/runbooks/db-size-alert.md` |
| Quedan pocas conexiones | El 80 % de las que admite Postgres | `docs/runbooks/database.md` |
| Redis se queda sin memoria | El 80 % de su límite, si tiene límite | `docs/runbooks/redis.md` |
| Comprobación de GitHub «…» | La última vez que corrió sola, o tras un despliegue, falló. Se dice una vez, y otra cuando se arregla | GitHub, pestaña Actions, ese nombre |
| Una tarea no ha corrido a su hora | 2 periodos y 10 minutos | `GET /api/status/alpha`, campo `jobs` |

## Lo que todavía no avisa

Errores 5xx, tiempo de respuesta, y cuánto disco queda de verdad. Railway los mide y permite crear avisos por correo; configurarlos es cambiar producción y lo hace el operador. Propuesta: 5xx por encima del 1 % durante 3 minutos y p95 por encima de 1.000 ms durante 5 minutos en `/api/chat/*`.

## Copias

Que exista una copia no avisa de nada. Los pasos para restaurarla y comprobarla están en `docs/runbooks/backup.md`; el resultado se apunta en `docs/ops/restore-log.md`.

## TURN en varias regiones

- **Si se usa Cloudflare Realtime TURN** (`CLOUDFLARE_TURN_KEY_ID` y `CLOUDFLARE_TURN_API_TOKEN`), una sola configuración ya da cobertura en varias regiones: el servicio es anycast. No hay nada que cambiar.
- **Si se usa coturn propio**, `TURN_URLS` ya acepta una lista separada por comas (`app/api/calls/ice/route.ts`). Ejemplo: `turns:turn-eu.ledgerchat.org:5349,turns:turn-us.ledgerchat.org:5349,turns:turn-ap.ledgerchat.org:5349`. Todos los servidores comparten `TURN_SECRET`. ICE prueba todos y se queda con el que responde antes. Cada región es un servidor más, y por tanto un coste.
