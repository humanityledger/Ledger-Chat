# Verificación F0 — puerta de liberación interna (17-dic-2026)

**Rama:** `claude/f0-puerta-interna`, sobre `claude/xwing-kat-and-xmtp-m3` (PR #589), que parte de `main` en `d80c119`.
**Decisión:** ADR 007, ampliado hoy. Prompt: `docs/plan/PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md`.

## Qué cambia

| Archivo | Cambio |
|---|---|
| `lib/protocol/internal-release.ts` (nuevo) | Ámbitos cerrados y validador fail-closed (`entryProblems`, `internalReleaseProblems`, `releaseEntry`, `hasInternalRelease`) |
| `lib/protocol/agreement-gate.ts` | `deployRefusal` acepta `internalRelease`; el ámbito `agreements` sustituye a la espera de auditoría en Alpha |
| `lib/aztec/agreement-policy.ts` | `authorizedMainnetRecord` deja pasar solo entradas bien formadas; la regla de cUSDC espera `agreements-cusdc` en vez de una auditoría |
| `lib/aztec/agreements.ts`, `components/chat/AgreementComposer.tsx` | Pasan `internalRelease` a la puerta; el selector de tokens usa la misma regla |
| `deployments/aztec-mainnet.json` | `internalRelease: {}` con su comentario; el comentario del guard BN254 ya no menciona la auditoría |
| Texto del compositor (en, es, de, ru, zh) | «se abrirán tras una auditoría externa» → «aún no están abiertos: antes hay que actualizar sus contratos para cUSDC» (bloqueo técnico B2, que es el real) |
| Planes | R15 y topes en `PROTOCOLO_MAESTRO.md`; H2 en `MASTER_PROMPT_5_ESTRELLAS.md`; R7, G8 y la lista de topes en `MAINNET_READINESS.md`; OD-1 y OD-3 en `START_HERE.md` como **propuestas** para el operador; ADR 007 ampliado |

## Qué no cambia (comprobado)

- Con `internalRelease` vacío, el comportamiento es el mismo que antes: `deployRefusal` devuelve `AUDIT_REFUSED` en Alpha y `checkAgreementPolicy` rechaza cUSDC (tests «without a release, nothing changes» y «refuses cUSDC without the release»).
- `hasAudit` no lee `internalRelease`, y una auditoría no crea una PLI.
- Con la PLI activa siguen aplicándose:
  - el reconocimiento de riesgo;
  - G7;
  - los topes por token y `ALPHA_MAX_AMOUNT`;
  - la tesorería;
  - el bloqueo de recompilación pendiente.
- `audit` sigue en `null`. Los textos «sin auditoría externa» siguen, porque son ciertos.

## Casos límite cubiertos (`test/unit/protocol/internal-release.test.ts`)

- **Entradas mal formadas, todas rechazadas:**
  - ámbito desconocido;
  - entrada que no es objeto, es array o es null;
  - `decidedBy` con nombre propio;
  - fecha mal escrita o imposible;
  - ADR fuera de `docs/ADR/`;
  - commit en mayúsculas o corto;
  - evidencia vacía, con ruta absoluta o con `..`;
  - `importers` fuera de `pq-envelope`, o con comodín.
- **Aislamiento:**
  - un ámbito no libera otro;
  - las propiedades heredadas no cuentan;
  - `authorizedMainnetRecord` descarta las entradas mal formadas y las de ámbito inventado.
- **Registro real:**
  - bien formado y separado de `audit`;
  - cada entrada futura debe apuntar a evidencia existente y a un commit de esta historia (la comprobación de ascendencia se omite en clones superficiales).

## Resultados

| Comprobación | Resultado |
|---|---|
| Tests protocol, aztec, alpha, beta | 107 archivos, 877 tests en verde |
| `vitest` completo | 537 archivos en verde; 1 fallo (`address-share.test.ts`, que fijaba la línea antigua), corregido y en verde (7/7) |
| `tsc --noEmit` | Sin errores en los archivos tocados |
| `eslint` (archivos tocados) | 0 errores |
| `check:copy`, `check:patterns`, `check:routes`, `check:traceability` | OK |
| `next build` | OK (288 páginas estáticas) |

## Entrada propuesta (no aplicada)

Ninguna todavía. F0 solo crea la puerta. Cada fase siguiente dejará aquí, en su propio informe, el diff exacto de su entrada `internalRelease` para que el operador lo copie en un commit suyo.
