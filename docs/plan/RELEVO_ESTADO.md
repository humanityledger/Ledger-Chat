# Estado del relevo entre cuentas

> Estado vivo de `docs/plan/prompts/12-relevo-3-cuentas.md`. Se actualiza y se hace commit al cerrar **cada** tarea. Corto a propósito: el detalle va en commits, PR y `EXECUTION_LEDGER.md`.

## Siguiente paso exacto

Cuenta 1: ritual de arranque (prompt 12, §6), marcador inicial (§2), pista B (R6) en el agente principal, y pistas A y D en subagentes (§4).

## Cuenta activa

- Cuenta: 1
- Rama del agente principal: —
- Worktrees y subagentes: —
- Commit de partida: —

## Marcador

| Indicador | Inicio relevo (13-dic, b26c3f0, git grep) | Cuenta 1 fin | Cuenta 2 fin | Cuenta 3 fin |
|---|---|---|---|---|
| CI de `main` | no medido | | | |
| Tests en rojo en `main` | no medido | | | |
| `npm audit` high/critical | no medido (rojo según ledger 09-dic) | | | |
| `@ts-nocheck` (archivos) | 5 | | | |
| `@ts-ignore` | 16 | | | |
| `prisma as any` | 256 | | | |
| `ignoreBuild*` | 2 | | | |
| Fase XMTP | M1 desplegado, M2 en código (24-nov) | | | |
| Flujos §6 con evidencia | no medido | | | |
| R6 | pendiente | | | |

## Tareas

| ID | Pista | Tarea | Cuenta | Estado | Rama / commit | Verificado con |
|---|---|---|---|---|---|---|
| B1 | B | R6: inventario de cuentas solo-wallet con saldo (solo lectura) | 1 | PENDIENTE | | |
| B2 | B | R6: aviso en la app y test de la fecha | 1 | PENDIENTE | | |
| B3 | B | R6: plan de migración a passkey (propuesta) | 1 | PENDIENTE | | |
| A1 | A | M1: health, GetConfiguration, imagen por digest | 1 | PENDIENTE | | |
| A2 | A | M3: cliente SDK 8 detrás del flag | 1–2 | PENDIENTE | | |
| A3 | A | Comparativa de host de producción (propuesta) | 1 | PENDIENTE | | |
| A4 | A | M3 en staging: dos instalaciones y 1.000 mensajes | 2 | PENDIENTE | | |
| A5 | A | M4: identidad, usernames, G7 en inbox nuevos | 2 | PENDIENTE | | |
| A6 | A | M5: adjuntos, push, llamadas, pagos, comunidades | 3 | PENDIENTE | | |
| R0 | — | Fila «R0: migración de XMTP» en PROTOCOLO_MAESTRO §10 (propuesta) | 1 | PENDIENTE | | |
| D1 | D | `main` en verde: tests y `npm audit` | 1 | PENDIENTE | | |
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

## Pendiente de Stefan

<!-- Cada decisión con su propuesta y su evidencia (prompt 12, §10). -->

- Decidido (13-dic-2026): solo ledgerchat.org y sus subdominios; NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN se queda vacío.

## Bitácora

| Fecha | Cuenta | Evento | Commit |
|---|---|---|---|
| 13-dic-2026 | — | Relevo preparado: prompt 12 y este archivo | |

## Estado final

<!-- Cuenta 3: hecho / propuesta / bloqueado, sin adornos. -->
