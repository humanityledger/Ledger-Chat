# Runbook hasta el 15 de diciembre de 2026 (y la apertura del 1 de enero)

Estado: 2 de diciembre de 2026. Lo que se puede hacer en código ya está en `main` o en un PR abierto. Lo que queda necesita personas, dispositivos físicos, infraestructura de pago o días de telemetría. Este documento dice qué, cuándo, con qué comando y qué cuenta como aprobado. Los criterios son los de `docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md` §4; el verificador es `node scripts/closure/verify-evidence.mjs`, que hoy da K9 PASS y el resto PENDING.

## 0. La fecha que manda

K12 necesita **7 días UTC distintos** con `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC` y `NEXT_PUBLIC_EVENTS_SSE` al 100 %. Para cerrar el 15, los dos flags tienen que estar al 100 % **antes del 9 de diciembre a las 00:00 UTC**. Cada día de retraso mueve el cierre un día.

## 1. Calendario

| Día | Quién | Qué | Comando o documento | Aprobado si |
|---|---|---|---|---|
| 2 dic | El operador | Fusionar #385 (y el PR de seguridad P0 de hoy) | GitHub | CI en verde (Vitest, TypeScript + ESLint) |
| 2 dic | El operador | Railway: `DATABASE_URL_UNPOOLED`, ≥ 2 réplicas web, `PRISMA_CONNECTION_LIMIT` | Railway | `/api/health` sin `multiReplicaWarning` |
| 2 dic | El operador | Migraciones pendientes | `npx prisma migrate deploy` contra producción | Sale con 0 |
| 2–3 dic | El operador (con npm) | B3: subir `@xmtp/browser-sdk` ≥ 7.0.0 | `node scripts/xmtp/pr1-upgrade.mjs <x.y.z>`; `docs/xmtp/SDK_UPGRADE_PR1.md` | `b3-sdk.json` → K1 PASS; probar antes con un perfil 5.2.0 existente en iPhone Safari |
| 3 dic | El operador | Desplegar B3 con el historial nativo al 5 % | `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC=5%` + redeploy | `history_failed` < 5 % de `history_sent` en 24 h |
| 3–4 dic | El operador | B5: carga de 40k pestañas en staging de pago | `node scripts/load-tests/preflight.mjs`; `docs/ops/LOAD_TEST_40K.md` §3–§4 | `b5-poll-*.json` y `b5-live-*.json` → K10, K11 PASS |
| 4 dic | El operador | SSE al 5 % | `NEXT_PUBLIC_EVENTS_SSE=5%` + redeploy | `events_fallback` < 2 % de `events_live` |
| 4–6 dic | El operador + otra persona | B4: dos pares (iPhone + PC, Android + PC), V1–V14 | `docs/sync/TWO_DEVICE_VALIDATION.md` | `b4-*.json` → K2–K7 PASS |
| 4–6 dic | El operador | B6: Aztec en el dispositivo nuevo, A1–A7 | `node scripts/closure/new-evidence.mjs b6 --pair <par>`; `docs/aztec/NEW_DEVICE_PAYMENT_CHECK.md` | `b6-*.json` → K8 PASS |
| 4–6 dic | El operador + otra persona | R8: pago privado entre dos personas distintas | `docs/MAINNET_READINESS.md` | Registrado con su bloque |
| 6–8 dic | El operador | Subir los dos flags: 25 % y después `1` | Railway + redeploy | Errores dentro del presupuesto 24 h a cada paso |
| 9–15 dic | El operador | Una captura al día, a la misma hora | `node scripts/closure/new-evidence.mjs b8` | 7 archivos `b8-status-*.json`, todos PASS |
| 15 dic | El operador | Cierre | `node scripts/closure/verify-evidence.mjs` | Sale con 0; se firma el §7 del plan de cierre |

Cada archivo de evidencia va en su propio PR (`docs: evidence <bloque> <fecha>`), con el commit desplegado en la descripción (`docs/evidence/simultaneity/README.md`).

## 2. Qué mirar cada día en `/api/status/alpha`

| Campo | Umbral | Si falla |
|---|---|---|
| `sync.newDeviceFull.p95` | `lt8s` o mejor | Ver `HOW_SYNC_WORKS.md` §5 |
| `sync.communityJoin.p95` | `lt10s` con miembros abiertos | Mirar `join_stuck` y `join_ask_failed` en `sync.counts` |
| `sync.counts.history_failed` / `history_sent` | < 5 % | Bajar el flag al valor anterior |
| `sync.counts.events_fallback` / `events_live` | < 2 % | `EVENTS_SSE_DISABLED=1` (inmediato) y revisar Redis |
| `devices_heard` / `devices_announced` | Orientativo | Pocos `heard` = los otros dispositivos rara vez están abiertos (R2, no es un fallo) |

Un día malo deja K12 en FAIL: se corrige, se mueve el archivo a `superseded/` y se empiezan de nuevo los 7 días.

## 3. Antes del 1 de enero (no bloquea el 15)

| Tema | Estado | Quién |
|---|---|---|
| Landing en WebKit (`.github/workflows/landing-webkit.yml`) | En rojo desde el 28 nov: 12 pantallas en blanco y 3 fallos de la landing móvil | Código: investigar con el log del job |
| Auditorías de dependencias (npm audit, CVE, lockfile) | En rojo desde antes de #384 | Código + revisión de cada aviso |
| `lib/docs/pages/legal.ts` (vinculante, OD-8) | Dice "solo red de pruebas" y que las publicaciones de comunidades están en nuestro servidor | Abogado + el operador, con el diff de `docs/LEGAL_REVIEW_25NOV.md` |
| Token HLC con el nombre "Humanity Ledger Corp." | `renamePending: true` | Redeploy en Alpha: `docs/alpha/HLC_REDEPLOY_RUNBOOK.md` |
| CSP (`connect-src https: wss:`, `frame-src https:`) | Amplia | Cerrar con la lista real de orígenes, probando XMTP, Aztec, WalletConnect y TURN |
| `next.config.js` `ignoreBuildErrors` / `ignoreDuringBuilds` | Activos; CI exige `tsc --noEmit` y `next lint` en cada PR | Quitarlos cuando el build de Railway tenga memoria y tiempo para el type-check |
| Geofence (SEG-H1) | Corregido en código; solo actúa si la petición llega con `cf-ipcountry` o `x-vercel-ip-country` | Confirmar que producción va detrás de Cloudflare o Vercel; ajustar `GEOBLOCK_RESTRICTED_COUNTRIES` |

## 4. Lo que no cambia con nada de esto

- **R1**: con el SDK 5.2, un dispositivo nuevo no recibe los mensajes anteriores a él. Con B3 y el flag, llegan cuando otro dispositivo propio está abierto.
- **R2**: un dispositivo nuevo no puede entrar solo en un canal MLS. Hace falta que esté abierto otro dispositivo propio o el de un miembro.
- No hay auditoría externa (`audit: null`) ni multisig 4-de-7. Nada de esto se anuncia como auditado ni como lanzamiento público de cUSDC.
