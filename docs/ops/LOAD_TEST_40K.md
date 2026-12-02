# Prueba de carga: 40.000 pestañas abiertas (fase 4)

Estado: 2 de diciembre de 2026. Especificación ejecutable. No se ha ejecutado: necesita un entorno de staging y generadores de carga de pago, que el operador debe aprobar.

Archivos:

- `scripts/load-tests/chat-tabs-40k.js`: escenario de k6. Una pestaña virtual hace lo mismo que una real.
- `scripts/load-tests/budget.mjs`: carga esperada, leída de los temporizadores del código. Funciona sin red.
- `test/unit/scale/load-test-spec.test.ts`: mantiene el escenario igual que el código.

## 1. Qué mide y qué no

Mide el servidor de Ledger Chat:

- los sondeos de cada pestaña;
- el latido de presencia;
- con la fase 3, un stream de eventos abierto por pestaña.

**No** mide XMTP ni Aztec. Los mensajes, los pagos y las llamadas no pasan por nuestro servidor, y simular 40.000 clientes XMTP cargaría una red de terceros. Para la latencia de mensajes y de chats se usa la sonda de §5.

## 2. Carga esperada (calculada del código)

Ejecutar `node scripts/load-tests/budget.mjs 40000` sobre main, con un 30 % de pestañas ocultas:

| Modo | Por pestaña visible | Por pestaña oculta | Total con 40.000 |
|---|---|---|---|
| Sondeos (§6, stream apagado) | ≈ 0,19 pet./s | ≈ 0,06 pet./s | ≈ 6.000 pet./s |
| Stream en vivo (§7, fase 3) | ≈ 0,054 pet./s | ≈ 0,014 pet./s | ≈ 1.700 pet./s + 40.000 streams abiertos |

## 3. Preparación (staging, nunca producción)

1. **Entorno de staging** con la misma imagen que producción, su propio Postgres (con PgBouncer) y su propio Redis. `NEXT_PUBLIC_EVENTS_SSE=1` para el modo `live`.
2. **Cuentas de prueba.** Al menos 10.000 cuentas solo de staging (TABS / 4), con su cookie `hl_session` en `sessions.json`. No se usan sesiones de personas reales.
3. **Límites por IP.** Los límites de `lib/security/rateLimiter.ts` cortarán a pocos generadores. Repartir la carga entre suficientes IP o subir los límites **solo en staging** con su configuración. Nunca desactivar la seguridad en producción.
4. **Generadores.** Hacen falta varios: un k6 sostiene unos 5.000–10.000 VU según la máquina. Se usa k6 distribuido o k6 Cloud, y en modo `live` cada pestaña son dos VU (sondeos y stream).
5. **Streams por instancia.** Con `MAX_EVENT_STREAMS=4000`, 40.000 streams necesitan 10 instancias. La otra opción es subir el tope tras medir la memoria por stream (§4, paso 2).

## 4. Ejecución

| Paso | Comando | Duración |
|---|---|---|
| 1. Humo | `k6 run -e SMOKE=1 -e BASE_URL=… -e SESSIONS_FILE=… scripts/load-tests/chat-tabs-40k.js` | 1 min |
| 2. Memoria por stream | `MODE=live TABS=4000` contra **una** instancia; anotar el RSS antes y en el pico | 75 min |
| 3. Sondeos a 40k | `MODE=poll TABS=40000` | 75 min (rampa de 40 min y 30 min sostenidos) |
| 4. Stream a 40k | `MODE=live TABS=40000` | 75 min |
| 5. Corte del stream | Durante el paso 4, `EVENTS_SSE_DISABLED=1` 5 min y después quitarlo | — |
| 6. Corte de Redis | Durante el paso 4, reiniciar el Redis de staging | — |

## 5. Sonda de latencia real (dos dispositivos, durante los pasos 3 y 4)

Dos navegadores reales con una cuenta de prueba, en el entorno de XMTP de desarrollo, abiertos durante la carga:

- **Chats en un dispositivo nuevo:** abrir sesión en el segundo navegador. `/api/status/alpha` → `sync.newDeviceFull.p95` (fase 0).
- **Mensaje entre dispositivos:** 20 mensajes del primero al segundo; se mide en pantalla con el modo de depuración (`localStorage hl.debug.sync = 1`).
- **Evento de servidor:** pedir un dispositivo nuevo y medir el tiempo hasta que aparece el aviso en el primero.

## 6. Criterios de éxito

| Medida | Umbral |
|---|---|
| Errores HTTP (`http_req_failed`) | < 0,5 % |
| Sondeos, p95 / p99 | < 300 ms / < 1 s |
| Presencia, p95 / p99 | < 200 ms / < 800 ms |
| Streams abiertos con éxito (`hl_stream_opened`) | > 99,5 % |
| 503 del stream a la capacidad configurada | < 1 % |
| CPU por instancia en el tramo sostenido | < 70 % |
| Conexiones a Postgres | < 80 % del pool de PgBouncer |
| Redis | < 50 % de CPU; publicaciones sin errores |
| Memoria | Sin crecimiento sostenido en 30 min (sin fugas) |
| Paso 5 (corte del stream) | Las pestañas vuelven a la cadencia de §6 en < 70 s; errores < 0,5 % |
| Paso 6 (corte de Redis) | El stream informa `degraded`; ninguna pestaña se queda sin datos más de lo que marca su sondeo normal |
| Sonda §5 | Chats en el dispositivo nuevo, p95 < 8 s; mensajes < 3 s; aviso de dispositivo nuevo < 3 s |

Un umbral incumplido bloquea la activación del modo `live` en producción. Lo que falle se documenta en este archivo con la fecha y la corrección.

## 7. Resultado

Pendiente: ninguna ejecución hasta hoy. Al ejecutarla, anotar aquí la fecha, el commit, el modo, las cifras de §6 y el enlace al informe de k6.
