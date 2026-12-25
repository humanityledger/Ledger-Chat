# Dónde corre Ledger Chat

Reescrito el 24-12-2026 leyendo el código y la configuración. La versión anterior describía otra cosa: Clerk, réplicas de lectura, conmutación automática de la base de datos y rutas de salud que no existen. **Lo que el repositorio no puede saber va marcado con «operador».**

```
 Navegador ──────────────► red de XMTP Labs ............ los mensajes, cifrados. No pasan por nosotros
     │      ├────────────► nodo de Aztec Alpha .......... saldos y pagos privados
     │      ├────────────► el otro dispositivo o TURN ... las llamadas
     │      └────────────► api.anthropic.com ............ Ledger Chat Agent, con la clave de cada persona
     ▼
 ledgerchat.org · Railway ........ una instancia de Next.js (dos durante un despliegue)
     ├── PgBouncer ► Postgres ... cuentas, contactos, comunidades, ajustes
     ├── Redis ................... límites, avisos en directo, copias rápidas, latidos
     └── R2 (Cloudflare) ......... fotos y archivos, cifrados
 fly.io · ledgerchat-xmtp ........ servidor propio de XMTP. Solo pruebas: ninguna persona lo usa
```

## Qué pasa si falla cada pieza

Provocado en local el 24-12-2026, salvo donde se dice.

| Pieza | Qué ve la gente | Vuelve sola | Manual |
|---|---|---|---|
| Postgres | Un error claro; conserva lo que tenía en pantalla. No se puede entrar | Sí, en 1 segundo | `runbooks/database.md` |
| Redis | Nada. Los avisos entre dispositivos llegan más tarde | Sí, en 1 segundo | `runbooks/redis.md` |
| La app | La página no abre. Quien la tenga instalada ve lo ya leído (sin comprobar hoy) | Railway la reinicia | `runbooks/oncall.md` |
| R2 | Las fotos y archivos no cargan (sin provocar) | Sí | — |
| Nodo de Aztec | La cartera no enseña saldos nuevos ni paga. El dinero no se mueve | Sí | `/status` |
| XMTP | No se envía ni se recibe. Lo escrito espera en el dispositivo (sin provocar) | Sí | `runbooks/xmtp.md` |
| TURN | Fallan llamadas entre redes cerradas (sin provocar) | Sí | `runbooks/llamadas.md` |

## Despliegue

Cada fusión en `main` se despliega sola: imagen con `Dockerfile`, `start.sh` (migraciones y arranque), `/api/health` en 200, y el tráfico pasa a la nueva. La vieja sigue 30 segundos y tiene otros 30 para terminar (`railway.toml`). Railway **no espera** a las comprobaciones de GitHub. Después corre `.github/workflows/post-deploy.yml`.

## Salud

| Dirección | Qué dice |
|---|---|
| `/api/health` | Siempre 200, con `ok` y qué falla. Lo usa Railway |
| `/api/health?strict=1` | 503 si falla algo esencial. Para vigilantes de fuera |
| `/status`, `/api/status/summary` | Cada parte medida, con 90 días de historia |
| `/api/status/alpha` | Pagos, mensajes, nodo, tareas y avisos |

## Lo que sabe el operador

Región y plan de Railway; si siguen activas las copias diarias, semanales y mensuales que se pusieron el 1-12-2026; `max_connections`; si hay réplica de lectura (`DATABASE_READ_URL`); si alguna tarea programada de Railway ejecuta `scripts/db-maintenance.mjs` o `scripts/alpha/purge.mjs`.

## Variables para crecer

Existen en el código. Las cifras de millones de personas que esta página prometía no están medidas: ver `docs/infra/capacity.md`.

| Para | Variables |
|---|---|
| Archivos en R2 | `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`; el tope por persona y hora, `CHAT_UPLOAD_QUOTA_BYTES_PER_HOUR` |
| Conexiones de Postgres | `DATABASE_URL` (por PgBouncer), `DATABASE_URL_UNPOOLED` (migraciones), `PRISMA_CONNECTION_LIMIT`, `DATABASE_READ_URL` si hay réplica |
| Varias instancias | `REDIS_URL` y `REDIS_REQUIRED_IN_CLUSTER`: sin Redis, varias instancias no se arrancan |
| Avisos en directo | `MAX_CONCURRENT_SSE`, canales por instancia |
| Nodo de Aztec | `AZTEC_NODE_RELAY_UPSTREAMS`, varios nodos por si uno falla |
| Imagen más pequeña | `NEXT_OUTPUT_STANDALONE` |
