# Prompt 12 — Relevo de tres cuentas: salto de madurez del protocolo

> **Sustituido el 26-dic-2026** por los prompts 13, 14 y 15 de esta carpeta, uno por cuenta. Se conserva como historia.

> Para Claude Code en la raíz de `humanity-ledger`, en el clon con git y `node_modules` (Windows). Vitest, Next y tsx desde PowerShell (`CLAUDE.md` §4).
> Preparado el 13-dic-2026. El mismo texto en las tres cuentas; solo cambia `CUENTA_ACTUAL`. Usa el nivel de razonamiento más alto disponible.
>
> **Lee al empezar, en este orden y solo esto:**
> 1. `CLAUDE.md`;
> 2. `docs/plan/PROTOCOLO_MAESTRO.md` §0–§5 y §10;
> 3. `docs/plan/RELEVO_ESTADO.md` entero;
> 4. las 30 primeras líneas de `EXECUTION_LEDGER.md`.
>
> El resto, por tramos y cuando la tarea lo pida (`CLAUDE.md` §2).

```
CUENTA_ACTUAL: 1        ← 2 o 3 en las siguientes
```

---

## 0. Misión

En tres cuentas consecutivas, llevar Ledger Chat de «funciona con evidencia parcial» a «**sobrevive a 2027 y se puede auditar**». Para eso hacen falta cinco cosas:

1. La mensajería sigue viva cuando XMTP Labs apague su red.
2. Nadie pierde el acceso a su dinero el 31-12-2026.
3. Dos personas se pagan y se devuelven el pago sin fricción.
4. `main` está en verde y sin supresiones.
5. Cada afirmación pública tiene su prueba.

«Más maduro» no se declara: se mide en el marcador de §2, que cada cuenta debe mover y dejar escrito.

Este prompt **orquesta** el protocolo que ya existe; no lo sustituye. Si choca con `CLAUDE.md` o con `PROTOCOLO_MAESTRO.md`, mandan ellos.

## 1. Situación verificada a 13-dic-2026

Revalida cada línea antes de decidir (§5.4). Entre corchetes, la clase de `CLAUDE.md` §5: (a) en producción, (b) anunciada, (c) no verificada.

- **XMTP [b].** XMTP Labs anunció el 22-oct-2026 que su red alojada se apaga a principios de 2027, sin fecha oficial en su documentación. Una fuente de terceros dice 1-feb-2027: tómalo como (c).
  - Todos los mensajes directos y las comunidades nuevas pasan hoy por esa red (SDK 5.2.0).
  - La guía de migración de xmtp.org recomienda SDK 8.0.0 y el backend `ghcr.io/xmtp/backend:8.0.0-rc5`.
  - La red propia no se interconecta con la de Labs. El historial importado queda en solo lectura. La base de datos del navegador del SDK 8 no se cifra.
  - Plan M0–M7 en `docs/xmtp/SELF_HOSTED_MIGRATION.md`. Su último estado escrito es del 24-nov: M1 desplegado en staging, M2 en código.
  - **La migración no figura en `PROTOCOLO_MAESTRO.md` §10.** Es el mayor riesgo del producto sin fila en la hoja de ruta.
- **Wallet de Ethereum [a].** `ETHEREUM_ACCESS_UNTIL` cierra la entrada con wallet el 31-12-2026 23:59:59 UTC. Hay workflow `ethereum-access.yml`. Falta R6 (§10): migración a passkey de cada cuenta con saldo, aviso y test de la fecha.
- **Aztec [a].** Alpha Tierra 6.0.0, con pagos privados en cUSDC en beta cerrada. Escrow, streams e identidad están solo en testnet. `"audit": null`.
- **ZKPassport [a].** De Aztec Labs desde mayo de 2026 y basado en Noir. Afectado por el análisis de BN254 pendiente (R2).
- **Higiene medida en `main` b26c3f0** (`git grep` en app, lib y components):

  | Medida | Valor |
  |---|---|
  | Archivos con `@ts-nocheck` | 5 |
  | `@ts-ignore` | 16 |
  | `prisma as any` | 256 |
  | `ignoreBuild*` en `next.config.js` | 2 |
  | Ficheros de test | 459 |

  Ledgers anteriores dicen además que `npm audit` está en rojo en `main` y que hay fallos de entorno conocidos (Prisma engine).

## 2. Marcador de madurez

Vive en `RELEVO_ESTADO.md` → «Marcador». Cada cuenta lo **mide al empezar y al terminar**, con el comando usado, y no puede dejarlo peor de lo que lo encontró.

| Indicador | Cómo se mide | Objetivo del relevo |
|---|---|---|
| CI de `main` | Último run de `ci.yml` en `main` | Verde |
| Tests en rojo en `main` | `npx vitest run --reporter=dot` (solo fallos) | 0 no explicados |
| `npm audit` high/critical | `npm audit --omit=dev --audit-level=high` | 0, o cada uno justificado en `docs/security/` |
| `@ts-nocheck` / `@ts-ignore` | `git grep -c` en app, lib y components | 0 / ≤ 5 justificados |
| `prisma as any` | Ídem | −50 % como mínimo |
| `ignoreBuild*` | `next.config.js` | 0 |
| Fase XMTP | Línea `Status:` de `SELF_HOSTED_MIGRATION.md` | M5 verde en staging |
| Flujos de §6 con evidencia | Matriz de PROTOCOLO_MAESTRO §8.2 | +10 respecto al inicio |
| R6 | Plan, aviso y test | Hecho antes del 24-dic |
| Días hasta 31-12-2026 / cierre de XMTP | Fecha | — (solo recordatorio) |

## 3. Pistas de trabajo

Cinco pistas independientes. Cada una tiene su rama base y archivos que no se pisan con los de las demás.

| Pista | Qué | Rama base | Archivos principales | Prioridad |
|---|---|---|---|---|
| **A. Mensajería que sobrevive** | XMTP M1 → M5 | `claude/xmtp-m3-*` (parte de `claude/xmtp-staging-m1` si sigue vigente) | `lib/xmtp/`, `app/api/xmtp/`, `infra/xmtp-backend/`, `docs/xmtp/` | P0 |
| **B. 31 de diciembre** | R6 | `claude/r6-*` | `lib/personhood/`, `app/connect`, avisos, `scripts/` | P0, con fecha |
| **C. Dos personas** | Prompt 09 y `ERRORES_ENTRE_PERSONAS.md` §2.12; preparar R1 (nivel 2) | `claude/p09-*` | `lib/payments/`, `lib/chat/`, `components/wallet/` | P1 |
| **D. `main` verde y sin supresiones** | Fallos de `main`, `npm audit`, `@ts-nocheck`, `@ts-ignore`, `prisma as any`, `ignoreBuild*` | `claude/hygiene-*` | Repartidos: un PR por carpeta | P1 |
| **E. Criptografía y verdad pública** | R2 BN254 por flujo; R16 (agilidad PQ, solo diseño); alinear README, docs y `/docs` con `aztec-mainnet.json` | `claude/r2-*` | `docs/security/`, `lib/security/post-quantum.ts`, docs | P2 |

**Paralelismo (aquí está el salto).** Cada cuenta puede lanzar **hasta 3 subagentes a la vez**:

- un `git worktree` y una rama por pista;
- archivos disjuntos;
- el encargo escrito: objetivo, archivos permitidos, test que debe pasar y formato de informe.

El agente principal no edita mientras ellos trabajan. Revisa sus diffs, ejecuta los tests e integra. Nunca dos subagentes sobre el mismo archivo. Si una pista choca con otra, se secuencia.

## 4. Reparto entre cuentas

### Cuenta 1 — reconocimiento, fechas y arranque en paralelo

1. Ritual de arranque (§6) y marcador inicial (§2).
2. **B entera** en el agente principal: tiene fecha y toca acceso.
3. **A** en un subagente:
   - verificar M1: health, `GetConfiguration`, imagen por digest;
   - empezar M3: cliente SDK 8 detrás de `NEXT_PUBLIC_XMTP_SELF_HOSTED`, sin tocar el camino de 5.2.0;
   - actualizar `Status:`;
   - comparar Fly.io, AWS ECS y Kubernetes para producción (XMTP considera Railway solo para desarrollo).
4. **D** en un subagente: primero que `main` quede en verde (tests, `npm audit`), después las supresiones.
5. Propuesta para el operador: fila nueva en PROTOCOLO_MAESTRO §10, «R0: migración de XMTP», con su criterio de aceptación.

### Cuenta 2 — volumen

1. Marcador al empezar.
2. **A**: M3 completo (dos instalaciones en staging, reinicio, recuperación de streams, varias pestañas, 1.000 mensajes) y M4 (identidad, usernames, G7 sobre los nuevos inbox ids; handles frente a registro como propuesta).
3. **C**: lo que siga abierto del prompt 09 y de §2.12, con test por caso.
4. **D**: seguir con las supresiones, carpeta por carpeta.
5. **E**: R2 escrito y R16 diseñado.
6. Al ~70 % de su presupuesto: no abre frentes y deja cada rama lista para integrar.

### Cuenta 3 — integración, verificación y entrega

1. Marcador al empezar.
2. **A**: M5 (adjuntos, push, llamadas, tarjetas de pago, comunidades MLS), cada uno con su test de dos instalaciones.
3. Verificación completa de PROTOCOLO_MAESTRO §8 por rama: gates, matriz de flujos, casos límite y extremo a extremo. Informe en `docs/audit/VERIFICATION_<fecha>.md`.
4. Una PR por rama, con evidencia y el orden de fusión recomendado. **Sin fusionar**: lo hace el operador.
5. Cierre:
   - marcador final;
   - `RELEVO_ESTADO.md` → «Estado final», con cada tarea como hecha, propuesta o bloqueada;
   - una entrada por cuenta en `EXECUTION_LEDGER.md`;
   - `docs/STATUS.md` y `START_HERE.md` al día, solo con lo demostrado.

Si a una cuenta le sobra presupuesto, adelanta la siguiente fase. Si le falta, la siguiente retoma en «Siguiente paso exacto».

## 5. Método

1. **Medir dos veces, editar una.** Antes de cada diff: `git grep -n` localizado, lectura por tramos de ≤150 líneas, el test de regresión escrito primero, y que falle en rojo contra el código anterior.
2. **Evidencia o nada.** «Hecho» significa test ejecutado tras la última edición, hash y comando. Sin eso: «no verificado». Lo que solo puede probar CI (WebKit, TXE, Hardhat, Lighthouse) se marca «pendiente de CI», con el workflow que lo prueba.
3. **Salida comprimida.** Solo fallos o las últimas 25 líneas. `tsc --noEmit`, `next lint` y `next build` una vez por fase.
4. **Fuentes frescas.** Toda afirmación sobre Aztec, XMTP, ZKPassport, Ethereum u Oxide se revalida en su documentación oficial antes de usarla en código o en texto público, y se cita.
5. **Seguridad de diseño.** No implementar criptografía ni MLS propios. Nada de secretos ni datos personales en el repo, los logs o los ledgers. Las rutas nuevas usan `requireWallet` y `getClientIP`.
6. **Texto público.** Solo lo que el código demuestra. Pasa por `check:copy` y `check:patterns`, en los cinco idiomas (es, ru, de y zh marcados como traducción automática).

## 6. Ritual de arranque

1. `git fetch`, `git status`, `git branch --show-current`, `git log --oneline -15`, `git stash list`, `git worktree list`.
2. Compara con «Siguiente paso exacto». Si no coinciden, manda git: corrige el archivo y anótalo.
3. Si quedó trabajo sin commit: tests de esos archivos; en verde, commit `wip(relevo): rescate de cuenta N-1`; en rojo, rama `relevo/rescate-cuenta-N-1`.
4. Marcador inicial (§2).
5. Línea en la bitácora: cuenta, fecha, rama, commit de partida. Después, a trabajar sin pedir permiso: el plan ya está aprobado.

## 7. Bucle por tarea

1. `EN CURSO (cuenta N, pista X)` en `RELEVO_ESTADO.md`.
2. Diff y test; ejecutar solo el spec afectado.
3. Commit atómico (Conventional Commits; `security:` si aplica) y push de la rama, para que corra CI.
4. `HECHA` con hash y comando; «Siguiente paso exacto» al día; commit de `RELEVO_ESTADO.md`.

Nunca dos tareas sin el paso 4.

## 8. Fin de presupuesto

Ninguna cuenta sabe cuánto le queda. Por eso, cada vez que el contexto se compacte, o cuando el usuario avise del porcentaje:

1. Commit y push de lo que esté en verde; el resto, en su rama, con `wip:` y una línea de qué falla.
2. «Siguiente paso exacto»: archivo, función, comando de comprobación y lo que falta. Una instrucción que se ejecute sin pensar.
3. Marcador al cierre, entrada en `EXECUTION_LEDGER.md` y commit.

## 9. Líneas rojas (`CLAUDE.md` §1 y §5, PROTOCOLO_MAESTRO §1)

- Ninguna transacción en Aztec Alpha sin aprobación explícita del operador (cantidad y destino).
- No se tocan `keys.ts`, `passkey.ts` ni la derivación de cuentas (§11.1). R5 y R13 se quedan en análisis.
- No se debilitan los topes de la beta, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy` ni `check:patterns`.
- Ningún usuario pasa a la red XMTP propia (M6) sin la puerta de M6 cumplida y una fecha fijada por el operador. Nada de release candidates en producción.
- Nada de texto legal vinculante (OD-8): solo propuestas en `docs/legal/`.
- `"audit": null` hasta que exista un informe firmado. No se inventan entidades, auditorías ni multisigs.
- No se fusiona a `main`, no se despliega a producción, no se rotan credenciales ni se ejecutan migraciones de base de datos sin el operador.

## 10. Decide el operador (el relevo le deja propuesta y evidencia)

- R6: plan para cada cuenta con saldo.
- Host de producción de XMTP y su presupuesto.
- Handles de XMTP frente al registro propio (M4).
- Fecha de M6.
- Fila R0 en §10.
- Flags `CHAT_WITHOUT_DOCUMENT` y `PASSKEY_BACKUP_DOMAIN`.
- Orden de fusión de las PR.
- Cualquier movimiento de fondos.

Todo eso va en `RELEVO_ESTADO.md` → «Pendiente del operador».
