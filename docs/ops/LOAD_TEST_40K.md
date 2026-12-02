# B5: prueba de carga de 40.000 pestañas y activación del SSE

Estado: 2 de diciembre de 2026. Especificación ejecutable. **No se ha ejecutado**: necesita un staging y generadores de carga de pago, que el operador debe aprobar.

| Archivo | Para qué |
|---|---|
| `scripts/load-tests/chat-tabs-40k.js` | Escenario de k6: una VU es una pestaña con sesión, con los temporizadores reales |
| `scripts/load-tests/preflight.mjs` | Controles antes de lanzar: destino, sesiones, presupuesto, stream `live` |
| `scripts/load-tests/budget.mjs` | Carga esperada, calculada del código (`--check` falla si supera el plan) |
| `test/unit/scale/load-test-spec.test.ts` | Mantiene el escenario igual que el código y los umbrales acordados |

## 1. Qué mide y qué no

Mide el servidor de Ledger Chat: los sondeos, el latido de presencia y los streams de eventos. **No** mide XMTP ni Aztec, porque los mensajes, los pagos y las llamadas no pasan por nuestro servidor. Su latencia la mide B4 (`docs/sync/TWO_DEVICE_VALIDATION.md`), con dos dispositivos abiertos durante la carga.

## 2. Carga esperada

`node scripts/load-tests/budget.mjs 40000`, con un 30 % de pestañas ocultas:

| Modo | Por pestaña visible | Por pestaña oculta | Total con 40.000 |
|---|---|---|---|
| `poll` (stream apagado) | ≈ 0,190 pet./s | ≈ 0,058 pet./s | ≈ 6.000 pet./s |
| `live` (stream activo) | ≈ 0,054 pet./s | ≈ 0,014 pet./s | ≈ 1.700 pet./s + 40.000 streams |

## 3. Precondiciones (todas obligatorias)

| # | Precondición | Cómo se comprueba |
|---|---|---|
| P1 | Staging con la misma imagen que producción y su propio Postgres (PgBouncer) y Redis | Railway: entorno `staging` separado |
| P2 | Al menos 10.000 cuentas de prueba solo de staging, con su `hl_session` en `sessions.json` | `preflight.mjs`: "enough distinct test sessions" |
| P3 | Límites por IP de `lib/security/rateLimiter.ts`: suficientes IP de generadores, o límites subidos **solo en staging** | Prueba de humo sin respuestas 429 |
| P4 | `NEXT_PUBLIC_EVENTS_SSE=1` en staging para el modo `live` (variable de build: redeploy) | `preflight.mjs --mode live`: "stream says live" |
| P5 | `MAX_EVENT_STREAMS` × instancias ≥ pestañas del paso (4000 × 10 para 40k) | Variables de Railway |
| P6 | Generadores: k6 distribuido o k6 Cloud (un k6 sostiene unas 5.000–10.000 VU); en `live`, cada pestaña son dos VU | Plan del proveedor |
| P7 | Panel abierto durante la prueba: CPU, memoria y conexiones por instancia; Postgres; Redis; `/api/status/alpha` | §5 |

```bash
node scripts/load-tests/preflight.mjs --base https://<staging> --sessions ./sessions.json --tabs 40000 --mode live
```

Debe salir con 0. Si no, no se lanza nada.

## 4. Ejecución, flags y vuelta atrás por paso

| Paso | Flags en staging | Comando | Vuelta atrás si falla |
|---|---|---|---|
| 1. Humo | SSE como en el paso siguiente | `k6 run -e SMOKE=1 -e BASE_URL=… -e SESSIONS_FILE=… -e MODE=live …chat-tabs-40k.js` | Corregir y repetir |
| 2. Memoria por stream | `NEXT_PUBLIC_EVENTS_SSE=1`, **una** instancia | `-e MODE=live -e TABS=4000 -e SUMMARY_FILE=b5-memory.json` | Si la memoria por stream × 4000 supera el 70 % de la instancia, bajar `MAX_EVENT_STREAMS` |
| 3. Sondeos a 40k | `NEXT_PUBLIC_EVENTS_SSE` sin valor | `-e MODE=poll -e TABS=40000 -e SUMMARY_FILE=docs/evidence/simultaneity/b5-poll-<fecha>.json` | k6 se detiene solo con 5 % de errores durante 2 min |
| 4. Stream a 40k | `NEXT_PUBLIC_EVENTS_SSE=1` | `-e MODE=live -e TABS=40000 -e SUMMARY_FILE=docs/evidence/simultaneity/b5-live-<fecha>.json` | Ídem; además `EVENTS_SSE_DISABLED=1` corta los streams al instante |
| 5. Corte del stream (durante el 4) | `EVENTS_SSE_DISABLED=1` 5 min y quitarlo | — | — (es la propia vuelta atrás) |
| 6. Corte de Redis (durante el 4) | Reiniciar el Redis de staging | — | — |

Las duraciones por defecto suman 75 minutos: 40 de rampa, 30 sostenidos y 5 de bajada. `HOLD=60m` alarga el tramo sostenido.

## 5. Qué mirar durante la prueba

| Fuente | Señal | Alarma |
|---|---|---|
| k6 | `http_req_failed`, `http_req_duration{kind:poll}` y por `endpoint`, `hl_stream_opened`, `hl_stream_rejected` | Umbrales de §6 |
| Railway, por instancia | CPU, memoria (RSS) y conexiones abiertas | CPU > 70 % sostenida; memoria que crece sin parar durante 30 min |
| Postgres / PgBouncer | Conexiones en uso y espera de cola | > 80 % del pool |
| Redis | CPU, `PUBLISH` por segundo, clientes conectados | CPU > 50 %; errores de publicación |
| `/api/status/alpha` | `sync.counts.events_live` y `events_fallback` | `events_fallback` > 2 % de `events_live` fuera de los pasos 5 y 6 |
| Sonda B4 | `hlSyncProbe.run(20)` en los dos dispositivos de prueba | `oneWayMs.p95` ≥ 3.000 |

## 6. Criterios de éxito (cualquiera que falle = fracaso)

| Medida | Umbral |
|---|---|
| Errores HTTP | < 0,5 % |
| Sondeos (y cada endpoint): p95 / p99 | < 300 ms / < 1 s |
| Presencia: p95 / p99 | < 200 ms / < 800 ms |
| Streams abiertos con éxito | > 99,5 % |
| 503 del stream | < 1 % |
| CPU por instancia en el tramo sostenido | < 70 % |
| Conexiones a Postgres | < 80 % del pool |
| Redis | < 50 % de CPU; publicaciones sin errores |
| Memoria | Sin crecimiento sostenido en 30 min |
| Paso 5 | Las pestañas vuelven a sondear en < 70 s; errores < 0,5 % |
| Paso 6 | El stream informa `degraded`; ninguna pestaña se queda sin datos más de un sondeo normal |
| Sonda B4 durante la carga | Chats en un dispositivo nuevo < 8 s; mensajes p50 < 2 s y p95 < 3 s |

`thresholdsOk: true` en el JSON de k6 cubre las seis primeras filas. Las demás se anotan a mano en §7.

## 7. Activación en producción (solo si pasa todo)

1. `NEXT_PUBLIC_EVENTS_SSE=5%` y redeploy. Durante 24 h: `events_fallback` < 2 % de `events_live` y ningún aumento de errores 5xx.
2. `25%` durante 48 h, con los mismos criterios y la sonda B4 en verde.
3. `1` (todos).

Vuelta atrás en cualquier momento: `EVENTS_SSE_DISABLED=1` (inmediato, sin deploy) o quitar el flag y redeploy.

## 8. Resultados

Pendiente. Ninguna ejecución hasta hoy. Al ejecutarla:

- guardar los JSON de k6 en `docs/evidence/simultaneity/` (formato en `templates/b5-load.json`);
- anotar aquí la fecha, el commit, las cifras de §6 que no salen en el JSON y el enlace al informe;
- pasar `node scripts/closure/verify-evidence.mjs`.
