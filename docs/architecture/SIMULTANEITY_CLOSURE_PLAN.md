# Plan de cierre: simultaneidad multidispositivo, alineación con Aztec y escala (versión final)

Estado: 2 de diciembre de 2026. Esta versión sustituye a la de #375. Une lo que ya está en `main` (#369–#376) con los bloques B3–B8 y sus artefactos.

**El cierre lo decide una herramienta, no una opinión.** `node scripts/closure/verify-evidence.mjs` tiene que salir con 0, y para eso los criterios K1–K12 de §4 tienen que estar en PASS con evidencias reales en `docs/evidence/simultaneity/`.

Documentos relacionados:

- `MULTI_DEVICE_INTEGRATION.md`: arquitectura y opciones A–D.
- `docs/sync/HOW_SYNC_WORKS.md`: cómo funciona por dentro.
- `SIMULTANEITY_EXEC_SUMMARY.md`: resumen de una página.

## 0. Estado real

| Pieza | Dónde | Estado |
|---|---|---|
| Presupuesto de sondeos (≈ 0,19 pet./s por pestaña visible) | #369 | En `main` |
| Arquitectura, modelo cuenta/dispositivo | #370 | En `main` |
| `DeviceSyncService` y telemetría anónima | #371 | En `main` |
| Historial nativo preparado y runbook de PR-1 | #372 | En `main` |
| Fase 3: SSE por pestaña con vuelta a sondeos | #373 | En `main`, flag apagado |
| Fase 4: escenario k6 y calculadora | #374 | En `main` |
| Plan v1, guía, frontera con Aztec, tramo de 8 s | #375 | En `main` |
| Test del stream determinista y test del hub con Redis | #376 | En `main` |
| **B3**: control del SDK (`check-sdk.mjs`), rollout por porcentaje, tipo de mensaje a prueba de enums | rama `claude/b3-sdk-upgrade-ready` | PR listo |
| **B4**: sonda de latencia entre dos dispositivos y protocolo V1–V10 | rama `claude/b4-two-device-probe` | PR listo |
| **B5**: k6 endurecido, `preflight.mjs` y `budget --check` | rama `claude/b5-load-test-hardening` | PR listo |
| **B6**: motivo `spent_elsewhere`, frontera con Aztec ampliada, protocolo A1–A7 | rama `claude/b6-aztec-new-device` | PR listo |
| **B7–B8**: verificador de evidencias, este plan y el resumen ejecutivo | rama `claude/b7-b8-closure-evidence` | Este PR |
| Subida real del SDK, ejecución de B4, B5 y B6, y 7 días de telemetría | — | **Requiere npm, dispositivos, staging de pago y tiempo** |

Orden de fusión de las ramas: B3 → B4 → B5 → B6 → B7–B8. No tocan las mismas líneas y cada una pasa sus tests por separado.

## 1. Mapa de integración (criterio → estado → qué lo cierra)

| Criterio (origen) | Estado | Artefacto que lo cierra | Evidencia | Depende de |
|---|---|---|---|---|
| Chats en el dispositivo nuevo p95 < 8 s (P1; C pedía < 10 s, se adopta el más estricto) | Mecanismo hecho | `bootstrap` y `cover`, tramo `lt8s`, sonda B4 | K2, K12 | B4, B8 |
| Mensaje, reacción, edición, borrado, leído y escritura: p50 < 2 s, p95 < 3 s | Mecanismo hecho | Stream XMTP y canal device-sync; sonda de ida y vuelta | K4 | B4 |
| Con el otro dispositivo cerrado o con red mala | Parcial (límite de XMTP) | `bootstrap` sin otro dispositivo; recuperación V9 y V10 | K2, K7; riesgos R1 y R2 | B4 |
| Invisible y sin fantasmas | Hecho / por medir | Señales `__SIGNAL_` filtradas; unión de DM; borrado sincronizado | K6 | B4 |
| SDK con historial nativo, flag y vuelta atrás | Código listo; falta la subida | `check-sdk.mjs`, rollout `N%`, runbook | K1, K5 | B3 (npm) |
| Aztec idéntico en el dispositivo nuevo | Por diseño; falta la prueba | Frontera ampliada, `spent_elsewhere`, protocolo A1–A7 | K8 | B6 |
| Presupuesto ≤ 0,2 / ≤ 0,06 pet./s | Hecho | Tests de presupuesto | K9 | — |
| 40k pestañas, SSE y vuelta a sondeos | Especificado | k6 endurecido, `preflight.mjs` | K10, K11 | B5 (staging) |
| Telemetría de producción estable | Instrumentado | `/api/status/alpha` | K12 | B8 (7 días) |
| Privacidad: el servidor no ve contenido ni montos | Hecho | Tests de frontera, de lista de códigos, de eventos sin datos y de evidencias sin ids | CI | — |
| /connect con dos paneles y diseño ZKPassport sin animaciones molestas | Hecho (#368) | — | Revisión U1 | — |
| Documentación y guía para desarrolladores | Hecho | Este documento, `HOW_SYNC_WORKS`, runbooks de B3–B6 y `docs/evidence/simultaneity/README.md` | — | — |

## 2. Plan unificado B3–B8

| Bloque | Responsable sugerido | Entrada | Artefactos (en el repo) | Salida verificable | Vuelta atrás |
|---|---|---|---|---|---|
| **B3** Subir el SDK | Ingeniería, en una sesión con npm | Rama B3 fusionada | `docs/xmtp/SDK_UPGRADE_PR1.md` §3, `scripts/xmtp/check-sdk.mjs`, `lib/flags/rollout.ts` | `b3-sdk.json` con `ok` y `nativeReady`; CI en verde; fase 0 del rollout 24 h sin subida de errores | Flag sin valor, o revertir la PR |
| **B4** Dos dispositivos | QA (iPhone + PC y Android + PC) | B3 en producción con `5%`–`25%`, cuenta de prueba en el grupo del rollout | `docs/sync/TWO_DEVICE_VALIDATION.md`, `lib/sync/latency-probe.ts` | ≥ 2 archivos `b4-*.json` | — (solo mide) |
| **B5** 40k y SSE | Ops (staging y generadores) con aprobación del operador para el gasto | Ramas B5 fusionadas, staging P1–P7 | `docs/ops/LOAD_TEST_40K.md`, `chat-tabs-40k.js`, `preflight.mjs` | `b5-poll-*.json` y `b5-live-*.json` con `thresholdsOk`; SSE en producción al 5 % → 25 % → 100 % | `EVENTS_SSE_DISABLED=1` (inmediato) |
| **B6** Aztec en el dispositivo nuevo | QA con cuenta de prueba en Alpha | B4 hecho | `docs/aztec/NEW_DEVICE_PAYMENT_CHECK.md` | `b6-*.json` con A1–A7 a `true` | Si A1 falla: parar los pagos desde dispositivos nuevos |
| **B7** Pulido | Ingeniería | Resultados de B4 y B6 | Solo si U1–U3 o A2 fallan: PR pequeño de texto (un único PR de i18n) | U1–U3 en verde | Revertir ese PR |
| **B8** Cierre | Operador | Todo lo anterior y 7 días al 100 % | `scripts/closure/verify-evidence.mjs`, `b8-status-*.json` | El verificador sale con 0 y se escribe la declaración de §7 | — |

Dependencias reales:

- B3 → B4 (K5).
- B4 → B6.
- B3, B4 y B5 → B8.
- B5 es independiente de B3: se puede hacer antes si el staging está disponible.

**Decisión de orden.** El prompt de continuación pedía primero el SDK y así se mantiene. Pero ningún bloque espera a otro si no depende de él: el código de B4–B8 ya está listo y apagado, de modo que si la subida del SDK hubiera que revertirla, no arrastra nada más.

## 3. Estado final del `DeviceSyncService` y del canal de eventos

### 3.1 Máquina de estados de la sincronización (por instalación)

```
  client listo ─▶ BOOTSTRAP ──boot_*──▶ COVER ◀── visibilidad, red de vuelta, dispositivo nuevo descubierto (device-sync)
                                         │  20 s si falta algo · 120 s en reposo
                                         ▼  missing = 0 y waiting = 0
                                        FULL ──full_* (una vez; tramos <2 s, <8 s, <10 s, …)──▶ sigue en COVER cada 120 s

  Solo si NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC incluye la inbox ("1" o "N%") y el SDK tiene sendSyncRequest:
  H0 ─sendSyncRequest─▶ H1 REQUESTED (sentAt) ─5/15/45/120 s─▶ H2 PULLING ─archivo─▶ H3 PULLED (pulledAt)
   ▲                                        │ sin archivo y > 10 min
   └──────────── siguiente apertura ────────┘
  Como dispositivo antiguo: syncAllDeviceSyncGroups como mucho cada 30 s dentro de COVER (atiende al nuevo).
```

### 3.2 Máquina de estados del canal de eventos (por pestaña)

```
 off ──start (NEXT_PUBLIC_EVENTS_SSE incluye la cuenta)──▶ connecting ──hello "live"──▶ live ⇄ degraded (mode)
  ▲                                                          │                         │  bye: reconecta y sigue live
  └──────────── stop / cierre de sesión ─────────────────────┴── error, 503, 70 s sin ping ──▶ down ──15 s…5 min──▶ connecting
                                                                         al volver a live: se dispara cada tipo una vez
```

Sondeos: `live` → seguridad cada 5–10 min (`LIVE_FALLBACK_MS`); cualquier otro estado → la cadencia de `SCALABILITY_PLAN` §6.

### 3.3 Flags y rollout

| Flag | Valores | Clave del reparto | Vuelta atrás |
|---|---|---|---|
| `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC` | `1` (todos), `N%`, otro valor = apagado | inbox de XMTP: todos los dispositivos de una persona juntos | Sin valor y redeploy |
| `NEXT_PUBLIC_EVENTS_SSE` | Igual | Cuenta de la sesión | `EVENTS_SSE_DISABLED=1` (inmediato) |
| `MAX_EVENT_STREAMS` | Número (por defecto 4000) | Por instancia | Bajarlo → 503 → sondeos |

### 3.4 Telemetría y logs

| Punto | Código o log | Dónde se ve |
|---|---|---|
| Contactos abiertos | `boot_<tramo>`, `[hl-sync] boot` | `/api/status/alpha` → `sync.contactsOpened` |
| Todos los chats | `full_<tramo>` (incluye `lt8s`), `[hl-sync] full` | `sync.newDeviceFull` |
| Cobertura | `cover_missing`, `cover_signal` | `sync.counts` |
| Historial | `sdk_native`, `history_sent`, `history_pulled`, `history_none`, `history_failed`, `history_unsupported` | `sync.counts` |
| Instalaciones | `installations_revoked` | `sync.counts` |
| SSE | `events_live`, `events_fallback`, `[hl-sync] events-*` | `sync.counts` |
| Canal de comunidad (2 dic.) | `join_<tramo>`, `join_stuck`, `join_ask_failed` | `sync.communityJoin`, `sync.counts` |
| Dispositivo anunciado / oído | `devices_announced`, `devices_heard` | `sync.counts` |
| Pagos | `failed_spent_elsewhere` y el resto de motivos | `payments.failedByReason` |
| Exacto, solo local | `__hlSyncTimings`, `hlSyncProbe` (modo de depuración) | Evidencia B4 |

### 3.5 Garantías respecto a Aztec (comprobadas por `aztec-boundary.test.ts`)

1. Sincronización, eventos y flags no importan nada de `lib/aztec` ni de G7; `lib/aztec` no importa XMTP, sincronización ni eventos.
2. Ningún código de sincronización maneja claves, notas, nullifiers, saldos ni montos, ni guarda nada del PXE.
3. Ningún tipo de evento SSE se refiere a pagos, y la telemetría de pagos no lleva montos ni destinatarios.
4. Misma raíz → misma cuenta. Cada PXE redescubre sus notas. Los secretos de Fee Juice se derivan de la raíz. El vínculo G7 es por cuenta.
5. Un doble gasto desde dos dispositivos lo rechaza la red. La persona ve "Already done…" y se cuenta como `spent_elsewhere`.

## 4. Criterios finales verificables (K1–K12)

| ID | Criterio | Umbral | Evidencia |
|---|---|---|---|
| K1 | SDK con todas las funciones que la app usa y con historial nativo | `ok` y `nativeReady` | `b3-sdk.json` |
| K2 | Todos los chats en el dispositivo nuevo | `fullMs` < 8.000 en cada par; ≥ 2 pares; todos los chats presentes | `b4-*.json` |
| K3 | Contactos abiertos en el dispositivo nuevo | `bootMs` < 8.000 | `b4-*.json` |
| K4 | Mensajes entre dispositivos | Sonda ≥ 20 pings y todos respondidos; un sentido p50 < 2.000 ms y p95 < 3.000 ms; manual: todos entregados, máximo < 3 s, leído < 3 s | `b4-*.json` |
| K5 | Historial antiguo con el dispositivo antiguo en línea | < 120 s | `b4-*.json` (`historyS`) |
| K6 | Sin fantasmas ni duplicados | `v6NoGhost` | `b4-*.json` |
| K7 | Recuperación | `v9Recovered` y `v10Resumed` | `b4-*.json` |
| K8 | Aztec en el dispositivo nuevo | A1–A7 a `true` y tiempo del PXE anotado | `b6-*.json` |
| K9 | Presupuesto del código | < 0,2 pet./s (sondeos) y < 0,06 pet./s (SSE) por pestaña visible | Se calcula del código |
| K10 | Carga de 40k pestañas con sondeos | `thresholdsOk` (errores < 0,5 %, p95 < 300 ms, p99 < 1 s, presencia p95 < 200 ms) | `b5-poll-*.json` |
| K11 | Carga de 40k pestañas con SSE | `thresholdsOk` (streams > 99,5 %, 503 < 1 %); CPU < 70 %, PgBouncer < 80 %, Redis < 50 %, memoria estable, vuelta a sondeos < 70 s, `degraded` al cortar Redis | `b5-live-*.json` |
| K12 | Producción tras 7 días al 100 % | `full_lt2s + full_lt8s` ≥ 95 % de `full_*`; `history_failed` < 5 % de `history_sent`; `events_fallback` < 2 % de `events_live` | `b8-status-*.json` |

Además, siempre: CI sin fallos nuevos, con los tests de frontera, de privacidad, de presupuesto y del verificador en verde.

## 5. Checklist de cierre

✅ = se puede cerrar ahora (código y CI) · 📱 = necesita dispositivos reales · 🧪 = necesita staging de pago · 📦 = necesita una sesión con npm · ⏳ = necesita 7 días en producción

| # | Punto | Tipo | Estado |
|---|---|---|---|
| 1 | Fusionar las ramas B3 → B4 → B5 → B6 → B7–B8 con CI en verde | ✅ | Pendiente de fusión |
| 2 | Tests de frontera con Aztec, de privacidad (eventos, telemetría, evidencias) y de presupuesto | ✅ | En verde en CI |
| 3 | `node scripts/load-tests/budget.mjs 40000 --check` sale con 0 | ✅ | Sale con 0 |
| 4 | Subir el SDK y guardar `b3-sdk.json` (K1) | 📦 | Pendiente |
| 5 | Rollout del historial: fase 0 → `5%` → `25%` → `1` con sus métricas | 📦 ⏳ | Pendiente |
| 6 | B4 V1–V10 con iPhone + PC y Android + PC (K2–K7) | 📱 | Pendiente |
| 7 | B5 pasos 1–6 y `b5-*.json` (K10, K11) | 🧪 | Pendiente (aprobación del gasto) |
| 8 | SSE en producción `5%` → `25%` → `1` | 🧪 ⏳ | Pendiente |
| 9 | B6 A1–A7 (K8) | 📱 | Pendiente |
| 10 | U1: /connect sin animaciones molestas y con los dos paneles redondeados, en el móvil real | 📱 | Hecho en código (#368); revisar en el dispositivo |
| 11 | U2: ninguna espera sin texto en el primer inicio del dispositivo nuevo | 📱 | Pendiente |
| 12 | U3: la wallet no muestra 0 como saldo definitivo mientras el PXE sincroniza (A2) | 📱 | Pendiente |
| 13 | Guardar `b8-status-*.json` tras 7 días al 100 % (K12) | ⏳ | Pendiente |
| 14 | `node scripts/closure/verify-evidence.mjs` sale con 0 y se escribe la declaración de §7 | — | Pendiente |

## 6. Matriz de riesgos residuales

| # | Riesgo | Probabilidad / impacto | Por qué no se elimina | Mitigación | Dónde se vigila |
|---|---|---|---|---|---|
| R1 | El historial antiguo necesita otro dispositivo propio en línea | Alta / medio | Diseño de MLS y del history sync de XMTP | Se repite la petición cada vez que se abre (si pasaron > 10 min); el dispositivo antiguo atiende al abrirse; la copia en servidor (opción C) queda descartada por privacidad | `history_none`, `history_pulled`; K5 |
| R2 | Un grupo necesita un miembro en línea para añadir la instalación | Media / medio | Solo un miembro puede añadir instalaciones en MLS | `cover` desde los propios dispositivos; evento `devices` al aparecer un dispositivo nuevo; cola de bienvenida con `welcome` también para la propia cuenta (2 dic.); sincronización dirigida a la comunidad que espera; texto que explica la espera a los 45 s | `cover_missing`, `join_*`, `join_stuck`; K2; V11–V12 |
| R3 | 10 instalaciones activas y 256 actualizaciones por inbox | Baja / alto si se agota | Límite de XMTP | Revocación de las antiguas; vigilar las cuentas que rotan mucho | `installations_revoked` |
| R4 | El PXE tarda en mostrar el saldo en un dispositivo nuevo | Alta / bajo | Aztec redescubre las notas desde la cadena; no se copian por diseño | Se mide en A2; texto "sincronizando" si hace falta (U3) | K8 (`a2PxeSyncS`) |
| R5 | Los navegadores móviles congelan las pestañas en segundo plano | Alta / bajo | Política del sistema operativo | Al volver: `syncAll`, `cover` y recuperación del SSE; notificaciones push | V9, V10 |
| R6 | La memoria por stream SSE limita las conexiones por instancia | Media / medio | Una conexión abierta por pestaña | `MAX_EVENT_STREAMS`, réplicas; 503 → sondeos | B5 paso 2; K11 |
| R7 | Las latencias por debajo de cada tramo no se distinguen en la telemetría | — / bajo | Los tramos son a propósito, por privacidad | La sonda B4 mide con exactitud en local | K4 |
| R8 | La subida del SDK cambia tipos o almacenamiento | Media / alto | Dependencia externa | `check-sdk.mjs`, comparaciones a prueba de enums, rollout por porcentaje, vuelta atrás ensayada | K1; runbook §6 |

## 7. Declaración final (condicional)

**Hoy no se puede firmar:** el verificador da K1–K8 y K10–K12 en PENDING. Cuando salga con 0, se añadirá aquí, con la fecha y el commit del verificador:

> "Tras la ejecución de este plan integrado, Ledger Chat cumple todos los criterios de simultaneidad multidispositivo, alineación con Aztec Network, escalabilidad y robustez definidos en los prompts de continuación y de perfección (K1–K12, verificados por `scripts/closure/verify-evidence.mjs` sobre las evidencias de `docs/evidence/simultaneity/`). El sistema queda en estado de producto pulido, con los límites residuales R1–R8 documentados y vigilados."

Ya terminado, sin trabajo pendiente:

- el presupuesto de peticiones;
- la telemetría anónima y su lista cerrada;
- la frontera con Aztec;
- el límite de instalaciones;
- la invisibilidad de las señales;
- el canal SSE y su vuelta a sondeos (en código);
- el diseño de /connect;
- la sincronización entre dispositivos de leído, archivado, silenciado y borrado.
