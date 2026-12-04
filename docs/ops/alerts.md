# Configuración de Alertas de Producción (Incident Alerting)

---

## Reglas de Disparo de Alertas

| Regla de Alerta | Condición de Disparo | Nivel de Severidad | Canal de Notificación |
| :--- | :--- | :--- | :--- |
| **Error Rate Spiking** | Tasa de errores 5xx > 1% durante 3 minutos consecutivos | P1 (Crítica) | PagerDuty / Slack #incidents |
| **Latency Degradation** | Latencia p95 > 1.000 ms durante 5 minutos en rutas core | P2 (Alta) | Slack #incidents |
| **DB Connection Saturation** | Conexiones PostgreSQL activas > 80% de `max_connections` | P1 (Crítica) | PagerDuty / SMS On-Call |
| **Redis Memory Pressure** | Uso de memoria de Redis > 85% de `maxmemory` | P2 (Alta) | Slack #alerts |
| **SSE Reconnection Storm** | Conexiones `/api/events` superan 60.000 req/s | P2 (Alta) | Slack #alerts |

## Lo que funciona hoy (1 de diciembre de 2026)

La tabla de arriba es el objetivo. Esto es lo que funciona hoy:

- **`.github/workflows/alpha-alerts.yml`**, a los minutos 7 y 37 de cada hora. Lee `/api/status/alpha` y aplica `lib/ops/alerts.ts`:
  - más del 10 % de pagos fallidos, con al menos 5 intentos;
  - más del 5 % de envíos de mensajes fallidos, con al menos 20 informes;
  - nodo de Aztec parado 10 minutos o sin respuesta.
- **Contadores por hora** de entrega y de pagos en Redis (`lib/ops/counters.ts`). Los alimentan `/api/chat/delivery-report` y `/api/wallet/payment-report`. Desde el 2 de diciembre de 2026 también hay un grupo `sync` (`/api/chat/sync-report`, `lib/sync/telemetry-codes.ts`): cuánto tarda un dispositivo nuevo en ver todos sus chats, solo por tramos (<2 s, <8 s, <10 s, <30 s, <120 s, ≥120 s), sin ningún identificador. `/api/status/alpha` muestra el p50 y el p95 por tramo.
- **Railway**: muestra la tasa de errores y la latencia por ruta (`http-error-rate`, `http-response-time`) y las métricas de Postgres. `pg_stat_statements` está instalado desde el 1 de diciembre.
- **Sin integrar:** el repositorio no tiene PagerDuty, SMS ni Slack. Las reglas de 5xx, latencia, conexiones de Postgres y memoria de Redis de la tabla todavía no se disparan solas.

Siguiente paso, sin coste: crear en Railway monitores de tasa de 5xx (más del 1 % durante 3 minutos) y de p95 (más de 1.000 ms durante 5 minutos) para `/api/chat/*`. Avisarían por correo al propietario del proyecto.

## Restauración de copias, una vez al mes

1. En Railway, `list-service-backups` del servicio Postgres para elegir la copia más reciente.
2. Restaurarla en un entorno aparte, nunca sobre producción.
3. Anotar en `docs/ops/restore-log.md` la fecha, cuánto tardó y si `/api/health` respondió bien contra la base restaurada.

## TURN en varias regiones

- **Si se usa Cloudflare Realtime TURN** (`CLOUDFLARE_TURN_KEY_ID` y `CLOUDFLARE_TURN_API_TOKEN`), una sola configuración ya da cobertura en varias regiones: el servicio es anycast. No hay nada que cambiar.
- **Si se usa coturn propio**, `TURN_URLS` ya acepta una lista separada por comas (`app/api/calls/ice/route.ts`). Ejemplo: `turns:turn-eu.ledgerchat.org:5349,turns:turn-us.ledgerchat.org:5349,turns:turn-ap.ledgerchat.org:5349`. Todos los servidores comparten `TURN_SECRET`. ICE prueba todos y se queda con el que responde antes. Cada región es un servidor más, y por tanto un coste.

## `npm audit`

`main` tiene 1 vulnerabilidad crítica y 4 altas. Arreglarlas exige actualizar paquetes y regenerar `package-lock.json`, y eso necesita red. Se hará junto a PR-1 (SDK 8) en un chat con red, con estas condiciones:

- `@aztec/*` queda fijado a la versión desplegada;
- cada actualización se revisa y se prueba con `npm audit --audit-level=high`, `tsc` y los tests.
