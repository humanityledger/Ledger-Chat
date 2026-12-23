# Estado del relevo entre cuentas

> Estado vivo de `docs/plan/prompts/12-relevo-3-cuentas.md`. Se actualiza y se hace commit al cerrar **cada** tarea. Corto a propósito: el detalle va en commits, PR y `EXECUTION_LEDGER.md`.

## Siguiente paso exacto

Rama `claude/xmtp-m3-v8` (sale de `claude/relevo-3-cuentas`): M3 tiene cargador (`load.ts`, verificado con webpack: apagado no empaqueta el SDK 8) y DM (`dm.ts`). Siguiente: (1) construir una versión de staging con `NEXT_PUBLIC_XMTP_SELF_HOSTED=true` y `NEXT_PUBLIC_XMTP_BACKEND_URL=https://xmtp.ledgerchat.org` y probar con dos cuentas de prueba: crear DM, enviar, recibir por stream, reiniciar y recuperar; (2) conectar `lib/xmtp/v8` al chat detrás del flag sin tocar el camino 5.2.0; (3) medir la carga del WebAssembly de 42 MB en un móvil (riesgo R9). En paralelo, pista D: `npm audit` (30 high).

## Cuenta activa

- Cuenta: 1
- Rama del agente principal: —
- Worktrees y subagentes: —
- Commit de partida: —

## Marcador

| Indicador | Inicio relevo (13-dic, b26c3f0, git grep) | Cuenta 1 fin | Cuenta 2 fin | Cuenta 3 fin |
|---|---|---|---|---|
| CI de `main` | no medido | | | |
| Tests en rojo en `main` | no medido | 9 archivos (5 por Prisma sin generar en Linux; 4 previos: chaos/fault-injection, pxe_boundary_security, chat/scheduled, security/env-example, chat/peer-profiles) sobre 478; 4274 tests en verde | | |
| `npm audit` high/critical | 30 high, 8 moderate (`npm ci` en Windows, 13-dic) | 0 high, 6 moderate (todas de `css-what` 6.x vía RainbowKit y cheerio; arreglo solo con salto mayor a 8.x) | | |
| `@ts-nocheck` (archivos) | 5 | | | |
| `@ts-ignore` | 16 | | | |
| `prisma as any` | 256 | | | |
| `ignoreBuild*` | 2 | | | |
| Fase XMTP | M1 responde (dominio y certificado OK, rc4), M2 en código | M1 en rc5; M3 base hecha, sin conectar al chat | | |
| Flujos §6 con evidencia | no medido | | | |
| R6 | pendiente | aviso en el chat y opción B hechos | | |

## Tareas

| ID | Pista | Tarea | Cuenta | Estado | Rama / commit | Verificado con |
|---|---|---|---|---|---|---|
| B1 | B | R6: inventario de cuentas solo-wallet con saldo (solo lectura) | 1 | BLOQUEADA | 5318dfa | Imposible por diseño: el servidor no ve saldos privados (docs/design/R6_CIERRE_ENTRADA_ETHEREUM.md §1) |
| B2 | B | R6: aviso en la app y test de la fecha | 1 | HECHA | cb10b82 | `npx vitest run test/unit/access test/unit/i18n/coverage.test.ts` 31/31; rojo sin el cambio; check:copy y check:patterns |
| B3 | B | R6: opción B (/wallet abierta para sacar el dinero tras el 31-dic) | 1 | HECHA | ver git log «R6 opcion B» | Decidido por el operador el 13-dic; vitest access/i18n/beta/landing 37 archivos, 326 tests |
| A1 | A | M1: health, GetConfiguration, imagen por digest | 1 | EN CURSO (cuenta 1) | | 13-dic: backup `antes-rc5-2026-12-13` y paso a rc5 (despliegue d705f2ce, «backend ready to serve»). Falta grpc-health-probe externo y digest |
| A2 | A | M3: cliente SDK 8 detrás del flag (base + cargador + DM en `claude/xmtp-m3-v8`) | 1–2 | EN CURSO (cuenta 1) | ver git log «base del cliente SDK 8» | `npx vitest run test/unit/xmtp` 19 archivos, 147 tests; tsc de lib/xmtp/v8 contra los tipos reales del SDK 8: 0 errores |
| A3 | A | Comparativa de host de producción (propuesta) | 1 | PENDIENTE | | |
| A4 | A | M3 en staging: dos instalaciones y 1.000 mensajes | 2 | PENDIENTE | | |
| A5 | A | M4: identidad, usernames, G7 en inbox nuevos | 2 | PENDIENTE | | |
| A6 | A | M5: adjuntos, push, llamadas, pagos, comunidades | 3 | PENDIENTE | | |
| R0 | — | Fila «R0: migración de XMTP» en PROTOCOLO_MAESTRO §10 (propuesta) | 1 | PENDIENTE | | |
| D1 | D | `main` en verde: tests y `npm audit` | 1 | EN CURSO (cuenta 1) | rama `claude/deps-audit` | `npm audit`: 37 → 6 (0 high). Suite completa igual antes y después: 464 archivos verdes, los mismos 9 rojos |
| D2 | D | Supresiones: ts-nocheck, ts-ignore, prisma as any, ignoreBuild | 1–2 | PENDIENTE | | |
| C1 | C | Prompt 09 y §2.12: casos abiertos | 2 | PENDIENTE | | |
| E1 | E | R2: análisis BN254 por flujo | 2 | PENDIENTE | | |
| E2 | E | R16: diseño de agilidad PQ | 2 | PENDIENTE | | |
| V1 | — | Verificación §8 e informe | 3 | PENDIENTE | | |
| V2 | — | PR por rama con orden de fusión | 3 | PENDIENTE | | |
| V3 | — | Cierre: marcador, ledger, STATUS, START_HERE | 3 | PENDIENTE | | |

Estados: PENDIENTE · EN CURSO (cuenta N) · HECHA · PROPUESTA · PENDIENTE DE CI · BLOQUEADA (motivo)

## Trabajo a medias

<!-- Archivo, función, qué falta, comando para comprobarlo, rama wip. -->

## Pendiente del operador

<!-- Cada decisión con su propuesta y su evidencia (prompt 12, §10). -->

- Decidido (13-dic-2026): solo ledgerchat.org y sus subdominios; NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN se queda vacío.
- Decidido (13-dic-2026): R6 opción B. Hecho en la rama; falta revisar y fusionar la PR.
- Decidido (13-dic-2026): staging de XMTP a rc5. Hecho.
- Autorización general del operador (13-dic-2026) para avanzar de forma coherente. No cubre mover fondos en Alpha ni fusionar a `main` sin revisar la PR.

## Bitácora

| Fecha | Cuenta | Evento | Commit |
|---|---|---|---|
| 13-dic-2026 | — | Relevo preparado: prompt 12 y este archivo | 6522c80 |
| 13-dic-2026 | 1 | Inicio cuenta 1 sobre b26c3f0 (rama claude/relevo-3-cuentas). Tests en Linux: Vitest funciona; tsc da 579 errores, todos del cliente Prisma sin generar (binaries.prisma.sh bloqueado en este entorno) | b5ca49f |
| 13-dic-2026 | 1 | B2 hecha, B1 bloqueada por diseño, B3 propuesta, A1 verificada en Railway | cb10b82, 5318dfa |
| 13-dic-2026 | 1 | Pista D: `ws` 8.23.2, `minimatch` 11.0.13 y `glob` 14.0.9 (parches de la misma versión mayor); 29 altas → 0, sin regresiones | |
| 13-dic-2026 | 1 | M3: cargador y DM en rama `claude/xmtp-m3-v8`; webpack confirma que con el flag apagado no entra el SDK 8; riesgo R9 (42 MB de WebAssembly) | |
| 13-dic-2026 | 1 | M3 empezado: SDK 8 como alias y lib/xmtp/v8 con tests; e2e Ethereum access adaptado al flujo vigente | |
| 13-dic-2026 | 1 | El operador autoriza. Staging XMTP a rc5 con backup previo; R6 opción B implementada; arreglado un test que ya fallaba en main (connect-landing) | |

## Estado final

<!-- Cuenta 3: hecho / propuesta / bloqueado, sin adornos. -->
