# Escalabilidad del protocolo: qué se integra y qué no (1 de diciembre de 2026)

Este plan responde a la lista de 100 puntos de escalabilidad del 1 de diciembre de 2026. Cada punto se integra solo si cumple dos condiciones:

- Hace escalar Ledger Chat como protocolo.
- Respeta el modelo de Aztec Labs: la privacidad está en el cliente y en la red, el servidor nunca ve saldos ni notas privadas, nada es custodial y el sequencer y el puente no se centralizan.

Las fuentes de verdad sobre la red siguen siendo `deployments/aztec-mainnet.json` y `docs/audit/START_HERE.md`.

## 1. Hecho hoy

| Punto | Qué se hizo | Dónde |
|---|---|---|
| Copias de seguridad de Postgres | Antes no había ninguna copia ni calendario. Ahora el Postgres de producción tiene copias diarias, semanales y mensuales. | Railway, servicio Postgres |
| Copias del backend XMTP propio | Copias diarias y semanales del Postgres de XMTP (staging). | Railway, servicio xmtp-postgres |
| Monitorización de consultas | `pg_stat_statements` 1.12 instalado. Antes no había tiempos por consulta y era imposible encontrar las lentas. | Railway, Postgres |
| Índices duplicados | El 1 de diciembre la auditoría de Railway encontró 15 índices secundarios que repetían un índice único sobre la misma columna, de modo que cada escritura actualizaba dos índices. Se eliminan del schema y con una migración. | `prisma/schema.prisma`, `prisma/migrations/20261201130000_drop_duplicate_indexes` |
| Escaneo de dependencias | Dependabot queda configurado así: en npm solo actualizaciones de seguridad, nunca para `@aztec/*`, que se fija a la versión desplegada; las GitHub Actions se agrupan en una PR semanal. | `.github/dependabot.yml` |
| Sincronización entre dispositivos | El grupo de sincronización ya no se vuelve a confirmar en cada refresco, lo que reduce los commits MLS por usuario. | PR #348, `lib/sync/xmtpSyncChannel.ts` |

## 2. Ya existente en el repositorio (comprobar antes de la auditoría)

Este inventario es una búsqueda de texto en el código y la documentación. No es una verificación en ejecución.

- **Pooling y caché:** PgBouncer delante de Postgres; Redis para caché y para límites de peticiones.
- **Límites de peticiones:** `lib/security/rateLimiter.ts` (`checkRateLimit`, `getClientIP`).
- **Salud del servicio:** `/api/health` y `/api/status/health`; el flujo `aztec-health.yml`.
- **CSP:** en `middleware.ts`.
- **Repo y CI:** Lighthouse, rendimiento, Semgrep y protección de ramas en `.github/`.
- **Llamadas:** documentación de TURN/coturn y de SFU (`docs/CALLS.md`).
- **Pendiente de confirmar uso real:** las referencias a colas (BullMQ), almacenamiento S3/R2, Sentry y OpenTelemetry.

## 3. Siguiente, alineado con Aztec (por orden)

1. **Revisar consultas lentas.** Después de una semana con `pg_stat_statements`, revisar las 20 consultas más lentas y crear con `CREATE INDEX CONCURRENTLY` solo los índices que pidan sus planes.
2. **Probar una restauración.** Al menos una vez al mes, restaurar una copia en un entorno aparte y anotar cuánto tarda. Una copia que nunca se ha restaurado no cuenta como plan de recuperación.
3. **Migrar al backend XMTP propio.** Pasar de staging a producción y migrar a la SDK 8 (`docs/xmtp/SELF_HOSTED_MIGRATION.md`). Esto también resuelve las bifurcaciones de commit log de MLS que aparecen en los logs.
4. **Réplica de lectura de Postgres** para las lecturas públicas: perfiles, historias y directorio. Las escrituras y la autenticación siguen en el primario.
5. **CDN y caché en el borde (Cloudflare)** solo para lo público: landing, documentación e imágenes con hash. Nunca para respuestas con `hl_session`.
6. **Escalado horizontal** de la app en Railway con dos réplicas o más y comprobaciones de salud. Antes hay que confirmar que ningún estado vive en memoria del proceso; hoy los límites ya están en Redis.
7. **Pruebas de carga** de `/api/chat/*` y de la señalización de llamadas antes de abrir más plazas.
8. **Llamadas:** TURN propio en más de una región; SFU para los grupos.
9. **Observabilidad:** tasa de errores y latencia por ruta (Railway `http-error-rate` y `http-response-time`) con alertas, y una página de estado pública que solo muestre datos medidos.
10. **Pagos privados:** el escalado depende de la red Aztec, de los sequencers y de los provers descentralizados, no de nuestro servidor. Por nuestra parte solo: reintentos y estados claros en el cliente, y alertas cuando falle el relayer de pagos.

## 4. No se integra

No se integra nada que contradiga el modelo de Aztec, aunque la lista lo incluya:

- **Indexar en el servidor** notas, saldos o contrapartes privadas para acelerar paneles. El panel se calcula en el dispositivo (`docs/DASHBOARD.md`).
- **Custodia** de claves o fondos, o un "modo rápido" que firme en el servidor.
- **Un sequencer, prover o puente propio centralizado** para ganar velocidad en lugar de usar la red Aztec.
- **Analítica de comportamiento** por dirección de wallet, y huellas de dispositivo para frenar Sybil. La prueba de humanidad sigue siendo ZKPassport y anuladores ZK, sin guardar documentos.
- **Guardar mensajes en claro** en el servidor para buscar o moderar. Los mensajes siguen cifrados de extremo a extremo con XMTP/MLS.
- **Afirmaciones públicas sin respaldo** sobre auditorías, entidades o cifras (CLAUDE.md §1).

## Para el operador

- **Calendarios de copias:** necesitan el plan Pro de Railway. Ya están activos.
- **Migración de índices:** se aplica en el siguiente despliegue de `main`. Solo elimina índices duplicados; los índices únicos se mantienen.

## 5. Backend: what PR-5 changed and what each step needs (1 December 2026, afternoon)

This section covers code and documentation only. No paid service was created; each step that needs one says so.

| Point | Status | To turn it on |
|---|---|---|
| Read replica | Already in code: `prismaRead` (`lib/prisma.ts`) reads from `DATABASE_READ_URL` when it is set and differs from `DATABASE_URL`. Used by the read-heavy routes: profiles (`/api/user/profile`, `/api/user/profiles`), stories, user search, contacts, presence, queue, updates, notifications and live stats. Writes and authentication stay on the primary. | Create a Postgres replica in Railway (paid) and set `DATABASE_READ_URL` on the app. |
| Several app replicas | Previously blocked by the communities welcome queue, which was held in memory: a device waiting on one instance was invisible to members polling another. The queue now goes through Redis (`lib/communities/welcome-queue-store.ts`), falling back to the instance's memory when there is no Redis. | Raise the replica count in Railway (paid). Before that, review the per-instance state listed below. |
| Migrations at boot | Each container ran `prisma migrate` in `start.sh`. Two or more replicas would queue on Prisma's advisory lock; this is already visible today with overlapping deploys, where `pg_advisory_lock` was the top statement in `pg_stat_statements` by total time. `start.sh` now skips this step when `MIGRATIONS_IN_PREDEPLOY=1`. | In Railway, set the pre-deploy command to `node scripts/railway-pre-deploy.js`, then `MIGRATIONS_IN_PREDEPLOY=1`, in that order. |
| PgBouncer | Already in front of Postgres. A session advisory lock taken through PgBouncer (transaction mode) can stay held, so `scripts/railway-pre-deploy.js` migrates against the direct host and releases leaked locks. | Nothing. |
| Indexes | The first reading of `pg_stat_statements` (about two hours) shows the app's queries averaging under 1 ms. The most frequent is the `User` lookup by wallet, at 0.05 ms. No new index is justified yet. | Read it again after a week of traffic. |
| CDN | Only public assets and the landing (`/_next/static`, `/landing`, `/brand`, images with a hash). Never a response that carries `hl_session`. | A Cloudflare cache rule by path, with "bypass on cookie `hl_session`". |
| Load tests | Already in the repo: `scripts/load-tests/chat-hot-paths.js`, `scripts/load-tests/aztec-relay-and-r2.js`, and the weekly k6 smoke test in `.github/workflows/perf.yml`. | Run `chat-hot-paths.js` against staging before opening places. |

Remaining per-instance state, which must be checked before running several replicas:
- **Rate limits:** the routes in use count through `checkRateLimit` in Redis, so the limits hold across replicas. The in-memory counters left in `app/api/call/room/**` belong to routes retired in `lib/security/retiredRoutes.ts`; the middleware answers 410 before they run.
- **Enclave PIN:** `/api/auth/enclave-pin` uses an in-memory store only when there is no database.
- **`/api/zk/identity`:** keeps an in-memory registry with an invented `deriveAztecAddress`, which CLAUDE.md §3 says to remove. Its only caller is `lib/zk/zkMoney.ts`. Retiring it is part of PR-6.
- **Caches and request de-duplication** (`inFlight*`, `responseCache`): they hold no state that must be shared between instances.

## 6. Request budget per open tab (2 December 2026)

Every signed-in tab asks Ledger Chat's own server on timers. At 200,000 open tabs, each request per second per tab becomes 200,000 requests per second. These were the steady-state periods of a visible tab with a chat open, read from the production HTTP logs on 1 December 2026:

| Timer | Before | Now | Why it is safe |
|---|---|---|---|
| `/api/auth/device-key/pending` | 6 s, also in hidden tabs | 8 s for 3 min after opening, then 30 s visible and 2 min hidden; at once on return or when poked | A request lives 15 min, and the person is looking at the old device when they link a new one (it shows up on return). |
| `/api/chat/settings` (GET) | every 9 s (each poll) | at most every 30 s; at once on return | Settings also converge through the XMTP device-sync channel within seconds. |
| `/api/chat/communities/welcome-queue` | 12 s | 20 s (4 s while someone waits) | When nobody is waiting, each poll is a single Redis read. |
| `/api/chat/presence` (POST) | 15 s, 30 s online window | 25 s, 60 s window | Hiding or closing the tab still says "leaving" at once. |
| `/api/chat/contacts/request` (badge) | 30 s | 60 s | The panel itself reloads when opened. |
| `/api/notifications/inbox` | ~30 s | ~60 s | Same. |
| **Total for these timers** | **≈ 0.49 req/s per tab, ≈ 98k req/s at 200k** | **≈ 0.18 req/s per tab, ≈ 36k req/s** | Hidden tabs ask much less still. |

`test/unit/scale/polling-budget.test.ts` keeps these timers below 0.2 requests per second per visible tab, and checks that presence keeps two beats inside its window. Messages, payments and calls do not go through these timers: they travel over XMTP and Aztec.

## 7. Phase 3: one event stream per tab instead of background polls (2 December 2026)

`GET /api/chat/events` is a Server-Sent Events stream, one per signed-in tab (`lib/events/*`, `hooks/useUserEvents.ts`). An event only says "something of this kind changed for you": `devkey`, `contacts`, `inbox`, `settings` or `welcome`. The tab then refetches through the route it already used. It carries no content, amount, address or id, so the server learns nothing new.

Writers publish to Redis (`hl:ev:<account>`). Each app instance has one subscriber and fans out to its own streams. The writers are:

- the device-key request;
- the contact request and its answer (a rejection stays silent for the requester);
- personal notifications;
- settings writes;
- the community welcome queue (owner plus the 300 most recent members).

| Timer | Stream down or flag off (§6) | Stream live |
|---|---|---|
| Device-key pending | 30 s visible / 2 min hidden | event, plus every 5 min |
| Settings GET | ≤ 30 s | event, plus ≤ 10 min |
| Contact-request badge | 60 s | event, plus 10 min |
| Notification inbox | ~60 s | event, plus 10 min |
| Welcome queue (nobody waiting) | 20 s | event, plus 5 min |
| Presence heartbeat | 25 s | 25 s (it also reads the peer's presence) |
| Stream reconnect | — | once per rotation (≈10 min) |
| **Total per visible tab** | **≈ 0.18 req/s** | **≈ 0.054 req/s** (≈ 2,200 req/s at 40,000 tabs) |

**Fallback.** The tab returns to the §6 cadence by itself in each of these cases:

- `NEXT_PUBLIC_EVENTS_SSE` is not `1`;
- the stream errors or answers 503;
- the stream stays silent for 70 s (no ping);
- the server reports `degraded` (Redis subscriber down).

After a drop it fires every kind once, to catch up.

**Server switches.** `EVENTS_SSE_DISABLED=1` turns the stream off without a client deploy. `MAX_EVENT_STREAMS` caps the streams per instance (default 4000; above it, 503 with `Retry-After: 60`). At 40,000 tabs that means 10 instances, or a higher cap once the load test (`docs/ops/LOAD_TEST_40K.md`) shows the memory per stream.

**Activation.** Set `NEXT_PUBLIC_EVENTS_SSE=1` in Railway (a build variable, so redeploy), then watch `events_live` and `events_fallback` in `/api/status/alpha`. To roll back, set `EVENTS_SSE_DISABLED=1` (immediate) or `NEXT_PUBLIC_EVENTS_SSE=0` (next deploy).

`test/unit/events/event-channel.test.ts` covers the stream, the vocabulary, the client states and the producers. `test/unit/scale/polling-budget.test.ts` keeps the live budget under 0.06 req/s.
