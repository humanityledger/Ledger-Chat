# Prompt maestro: sustituir la espera de auditoría externa por una puerta de liberación interna

**Fecha:** 17 de diciembre de 2026. **Decisión de origen:** ADR 007 (`docs/ADR/007-sin-auditoria-externa.md`), ampliada hoy por el operador:
no se busca ni se espera auditoría externa, sello de calidad ni valoración de terceros (tampoco de Aztec Labs) para seguir integrando.

> **Sustituido como guía de trabajo** por `PROMPT_TODO_LO_QUE_FALTA_2026-12-17.md` (17-dic-2026, 14:00). Su §4 sigue vigente. Cambio de procedimiento: una entrada `internalRelease` también puede llegar como commit aparte dentro del PR del bloque; fusionarlo es la aprobación del operador.

**Base:** `main` en `d80c119` más el PR #589. Todo lo que este documento cita se localizó con `git grep` en esa base.

---

## 0. Cómo usar este prompt

1. Pégalo entero al agente al empezar la sesión, junto con `CLAUDE.md` y `EXECUTION_LEDGER.md`.
2. El agente trabaja **por fases (§5)**, una rama y un PR por fase, en el orden indicado salvo que el operador diga otro.
3. Cada PR cumple §7 (verificación) y deja su informe en `docs/audit/VERIFICATION_<fecha>_<fase>.md`.
4. Lo que solo puede hacer el operador está en §8. El agente lo prepara y se detiene ahí, sin inventarlo.

---

## 1. La decisión en una frase, y su alcance exacto

> Donde el código o los documentos dicen «espera a una auditoría externa», esa espera se sustituye por una
> **puerta de liberación interna (PLI)**: pruebas propias reproducibles más una decisión del operador registrada en el repo.

### 1.1 Lo que cambia

- Ninguna función queda bloqueada **solo** porque falte un informe externo.
- Las condiciones del tipo «hasta una auditoría externa» o «hasta una revisión externa» pasan a ser «hasta la PLI de este ámbito».
  Afecta al código, a los tests guardia, a los planes (R15, H2, OD-1, M6) y al texto de la UI.
- La regla R15 de `PROTOCOLO_MAESTRO.md` («subir topes solo con auditoría») se reescribe: los topes suben por decisión registrada del operador con PLI.

### 1.2 Lo que no cambia, y por qué

No son restricciones por auditoría: son **verdad pública**, **física del sistema** o **dinero real**.

| Se mantiene | Motivo |
|---|---|
| `"audit": null` en `deployments/aztec-mainnet.json` y el texto «sin auditoría externa» | Es un hecho. El operador no quiere sello, así que no hay nada que cambiar en la afirmación: solo deja de ser un bloqueo. La PLI **nunca** se presenta como auditoría. |
| `hasAudit()` en `lib/protocol/agreement-gate.ts` | Sigue midiendo solo auditorías. La PLI es una vía paralela con su propio validador. |
| Afiliación en `CLAUDE.md` §5 y en textos públicos | Solo el operador la cambia, con su propio commit, y solo si la puede sostener públicamente. El agente no escribe en ningún texto público que el proyecto forma parte de Aztec Labs. |
| Aprobación explícita del operador para cada transacción en Aztec Alpha (cantidad y destino) | Es dinero real; ninguna PLI firma transacciones. |
| No tocar `keys.ts`, `passkey.ts` ni la derivación de cuentas | Riesgo abierto §11.1 del protocolo maestro. Fuera de alcance. |
| Guard BN254 del portal (`portalProofGuard`) | No depende de ninguna auditoría: la Ethereum Foundation declaró BN254 insegura el 6-dic-2026. Ver §3. |
| OD-8: textos legales vinculantes, entidad legal, `distributor` de la alpha cerrada | Es asunto de abogado y del operador, no de auditoría. |
| G7, exits-only, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en servidor, `check:copy`, `check:patterns` | No dependen de auditoría. |
| `CUSDC_GATES` | Solo pasa a `true` con evidencia real archivada (CLAUDE.md §1), no con una PLI. |

---

## 2. Inventario completo: todo lo que hoy espera una auditoría o revisión externa

Cada fila es un bloqueo real encontrado en el código o en los planes. La columna «Fase» remite a §5.

### 2.1 Bloqueos en código (fail-closed)

| ID | Dónde | Qué bloquea hoy | Nueva condición | Fase |
|---|---|---|---|---|
| A1 | `lib/aztec/agreement-policy.ts:131-135` | Escrow y streams en cUSDC en Alpha («wait for an external audit») | PLI `agreements-cusdc` **y** el bloqueo técnico B2 resuelto | F4 |
| A2 | `lib/aztec/agreement-policy.ts:131` | Abrir acuerdos en Alpha sin que el usuario reconozca «sin auditoría» | **Se queda**: es consentimiento informado, no espera. El texto pasa a «sin auditoría externa; revisión interna del <fecha>» | F9 |
| A3 | `lib/protocol/agreement-gate.ts:53` (`deployRefusal`) | Desplegar escrow o streams en mainnet sin auditoría (solo la alpha cerrada lo abre) | `hasAudit(audit) \|\| hasInternalRelease(rec, 'agreements')` | F4 |
| A4 | `components/chat/AgreementComposer.tsx:45-48` | Ocultar tokens planificados (cUSDC) en el selector de acuerdos | Misma condición que A1 | F4 |
| A5 | `lib/features/zk.ts:8` (`NEXT_PUBLIC_ZK_MODE='mainnet'` «requires audit + legal sign-off») | Comentario de requisito | «requiere PLI `zk-mainnet` + visto bueno legal (OD-8)» | F8 |
| A6 | `test/unit/crypto/ml-kem-768.test.ts:108` | Importar `lib/crypto/ml-kem` fuera de sus tests | El guard acepta los importadores listados en la PLI `pq-envelope` (lista cerrada, no comodín) | F1 |
| A7 | `components/zk/wallet/ReceiversCard.tsx:98` | Paso «External audit — required before the portal holds anyone's funds» | Paso «Puerta interna del portal» + el guard BN254 (§3) | F6 |
| A8 | `lib/alpha/gate.ts` (alpha cerrada «with no external audit recorded») | Ya funciona sin auditoría; depende de `closedAlpha.enabled` y `distributor` (legal) | Sin cambio de lógica; solo el comentario | F9 |

### 2.2 Bloqueos en planes y procesos

| ID | Dónde | Qué dice | Nueva condición | Fase |
|---|---|---|---|---|
| P1 | `PROTOCOLO_MAESTRO.md` R15 y fila «Topes» (línea 383) | Topes mayores solo con auditoría | PLI `caps` + cifra decidida por el operador en un OD nuevo | F5 |
| P2 | `MASTER_PROMPT_5_ESTRELLAS.md` H2 | Escrow/streams/portal fail-closed hasta informe externo | Fail-closed hasta la PLI del ámbito; H2 pasa a opcional | F0 |
| P3 | `docs/audit/START_HERE.md:104` OD-1 | El portal (ola 2) va después de una revisión externa | PLI `portal-l1` + guard BN254 | F6 |
| P4 | `docs/xmtp/SELF_HOSTED_MIGRATION.md:88` | Antes de M6, un revisor externo lee el cliente nuevo y las rutas de token | PLI `xmtp-cutover` con la revisión interna descrita en F2 | F2 |
| P5 | `ZkCommunityTreasury.tsx:70` | La actualización de contrato para cUSDC «waits for the external review» | Espera a B2 + PLI `agreements-cusdc` | F4 |
| P6 | `docs/MAINNET_READINESS.md` | Lista la auditoría como requisito | Se reescribe con la PLI | F0 |
| P7 | `PRODUCT_GAP_TRIAGE_2026-12-09.md:34` | Bug bounty «sin auditoría previa» | Se puede abrir ya; solo falta presupuesto (el operador) | §8 |

### 2.3 Texto de UI y documentación

Unas 40 frases en inglés, cada una con traducción en `lib/i18n/docs/*.json` y `lib/i18n/messages/*.json`. Ejemplos:

- `AlphaNetworkBanner.tsx`, `AlphaRiskAck.tsx`, `PaymentsAvailability.tsx`, `SecurityCenter.tsx`, `AboutPanel.tsx`;
- `lib/docs/pages/{security,protocol,guide,developers,post-quantum,ledger-chat,getting-started,diagrams}.ts`;
- `app/{record,trust,security,brief,alpha}/page.tsx`, `README.md`, `lib/security/integrity.ts`, `lib/dashboard/model.ts`.

Regla para F9:

- **se quedan** las frases que **describen un hecho** («No external audit yet», «internal review, not an external audit»);
- **se reescriben** las que **prometen una espera** («until an external audit», «after review», «waits for the external review»), usando la condición real nueva;
- la frase de ML-KEM en `post-quantum.ts:159` («protects no data until an external review») se reescribe solo cuando F1 esté en producción.

---

## 3. Lo que NO se desbloquea con esta decisión (bloqueos técnicos o de terceros)

Ninguna autorización los mueve. El agente no los presenta como resueltos.

| ID | Bloqueo | Por qué | Salida posible |
|---|---|---|---|
| B1 | **Pruebas de solvencia** (ADR 006, Q11) | Demostrar que una nota no está gastada exige `nsk_app`, que solo usa el contrato del token | Preguntar a Aztec por una API de prueba de no-anulación, o un token propio que lo exponga; la pregunta Q11 ya está redactada |
| B2 | **Escrow/streams con cUSDC** | cUSDC es AIP-20 y solo mueve fondos privados con `transfer_private_to_private`; los contratos usan `transfer_in_private` | Reescribir escrow y streams contra la interfaz AIP-20 (con autorización por *authwit*), recompilar, TXE y testnet |
| B3 | **Portal L1 en Ethereum mainnet** | Guard BN254: hace falta `portalProofGuard` con `second-check` (patrón Oxide) o pruebas que no usen BN254 | Oxide fuera del piloto (R3) o esperar los hitos PQ de Aztec |
| B4 | **XMTP propio en producción** | Faltan las claves M2 / `XMTP_JWKS_URL` (las genera el operador); el backend 8.0.0 sigue en RC | El operador genera claves; las pruebas se hacen desde la CI de GitHub, porque el sandbox no llega a `xmtp.ledgerchat.org` |
| B5 | **Alpha cerrada con el token de prueba** | `distributor: null` hasta decisión legal (MiCA art. 4(1)(a)) | El operador, con abogado (OD-8) |
| B6 | **Despliegue de contratos en Alpha** | `contracts: []`; desplegar cuesta Fee Juice | Transacción aprobada por el operador (cantidad y destino) |
| B7 | **Pago entre personas independientes (nivel 2)** | Requiere dos personas reales y dinero real | El operador, según `PROTOCOLO_MAESTRO` §12 |

---

## 4. La puerta de liberación interna (PLI)

### 4.1 Registro

Un campo nuevo en `deployments/aztec-mainnet.json`, separado de `audit` e `internalReview`:

```json
"internalRelease": {
  "agreements-cusdc": {
    "decidedBy": "operator",
    "date": "2026-12-..",
    "adr": "docs/ADR/007-sin-auditoria-externa.md",
    "commit": "<sha que contiene la evidencia>",
    "evidence": ["docs/audit/VERIFICATION_2026-12-.._agreements.md", "..."],
    "importers": []
  }
}
```

- `decidedBy` dice `"operator"`, no un nombre propio: el escaneo de IP de la CI ya marca el nombre completo en `CLAUDE.md`.
- **Ámbitos cerrados:** `agreements`, `agreements-cusdc`, `caps`, `portal-l1`, `pq-envelope`, `xmtp-cutover`, `zk-mainnet`, `g8-admission`. Un ámbito desconocido es un error de validación, nunca un permiso.
- **Solo el operador añade una entrada**, en un commit suyo. El agente prepara la evidencia y el diff propuesto en el informe, pero no escribe el campo.

### 4.2 Validador

Archivo nuevo `lib/protocol/internal-release.ts`:

- `hasInternalRelease(record, scope): boolean` es fail-closed: falso si falta cualquier campo, si la fecha no es ISO, si `evidence` está vacío o si el ámbito no está en la lista.
- `internalReleaseProblems(record): string[]` lo usa un test de CI que además comprueba:
  - que cada ruta de `evidence` existe en el repo;
  - que `commit` es ancestro de `HEAD` (`git merge-base --is-ancestor`);
  - que el ADR existe.
- `hasAudit()` no se toca. Un test comprueba que `hasInternalRelease` nunca hace verdadero a `hasAudit`, y al revés.

### 4.3 Evidencia mínima por ámbito

La PLI vale lo que valen sus pruebas. Sin esta lista completa y en verde, el agente no propone la entrada.

| Ámbito | Evidencia obligatoria |
|---|---|
| `agreements` / `agreements-cusdc` | Contratos (`contracts/aztec/escrow`, `contracts/aztec/streams`): <br>• TXE completo; <br>• tests de invariantes (conservación de saldo, cada salida posible para cada estado, doble gasto, reentrada por authwit); <br>• fuzz de importes en los límites (0, 1, tope, tope+1, u128 max); <br>• mutation testing sobre las funciones de salida; <br>• despliegue y ciclo completo en testnet con hash de cada transacción; <br>• revisión interna escrita línea a línea (plantilla en `docs/audit/`); <br>• exits-only probado: con `value-mode` en exits, reclamar, reembolsar, retirar y cancelar siguen funcionando |
| `caps` | Cifras nuevas en un OD firmado por el operador; tests de `ALPHA_MAX_AMOUNT`, de los topes por token y de los topes personales con la cifra nueva; matriz de casos límite |
| `portal-l1` | `forge test` + `slither` sin hallazgos altos; tests de pausa, timelock, sunset y topes; **además** `portalProofGuard` registrado (B3). Sin el guard, la PLI no basta para chainId 1 |
| `pq-envelope` | Los 3 KAT oficiales de X-Wing (PR #589); vectores ML-KEM contra OpenSSL; propiedades: <br>• descifra solo el destinatario; <br>• cada clave de la cadena se usa una vez; <br>• `MAX_SKIP` respetado; <br>• caducidad de 7 días. <br>Compatibilidad con clientes antiguos (§F1); prueba de tiempo constante razonable (comparaciones con `timingSafeEqual` o equivalente, sin ramas dependientes del secreto en decapsulación) |
| `xmtp-cutover` | M3 a M5 en verde en staging desde la CI; dos instalaciones por usuario; migración de historial; plan de vuelta atrás probado; revisión interna de las rutas de token JWT (expiración, audiencia, rotación, revocación) |
| `zk-mainnet` | Todas las anteriores que apliquen + visto bueno legal (OD-8) |
| `g8-admission` | Circuito compilado con la versión fijada de Noir; artefacto y hash fijados; tests de prueba válida, prueba alterada y entradas públicas cambiadas |

---

## 5. Fases de trabajo

Una rama y un PR por fase. El orden sigue la urgencia: el cierre de la red de XMTP Labs a principios de 2027 manda.

### F0 — La puerta (requisito de todo lo demás)

1. Crear `lib/protocol/internal-release.ts` (§4.2) con sus tests.
2. Añadir `internalRelease: {}` vacío a `deployments/aztec-mainnet.json` con un `$internalReleaseComment`.
3. Actualizar los planes:
   - R15 y la fila «Topes» de `PROTOCOLO_MAESTRO.md`;
   - H2 de `MASTER_PROMPT_5_ESTRELLAS.md` («opcional; sustituido por PLI»);
   - `docs/MAINNET_READINESS.md`;
   - OD-1 en `START_HERE.md` (propuesta, porque OD-1 es una decisión de operador);
   - ADR 007 (sección «Sustitución por PLI»).
4. **Criterio:** tests nuevos en verde; con `internalRelease` vacío ningún comportamiento cambia (test de no regresión sobre `deployRefusal` y `checkAgreementPolicy`).

### F1 — Sobre post-cuántico en los chats privados

1. Cambiar el guard de `ml-kem-768.test.ts` para que permita solo los importadores listados en la PLI `pq-envelope`, más el inyector actual (`createXWing(kem)`).
2. Integrar el sobre (`lib/crypto/pq-envelope`) en el envío y la recepción de mensajes directos:
   - activable **por conversación**;
   - publicación de la clave X-Wing por instalación con un mensaje de contenido propio (`hl.pq_prekey`), firmado por la instalación;
   - mensajes `hl.pq_envelope` dentro del MLS existente. Es una capa adicional: si falla, MLS sigue protegiendo el mensaje.
3. **Compatibilidad:** un cliente antiguo que recibe `hl.pq_envelope` muestra un texto de respaldo («Este mensaje usa cifrado post-cuántico; actualiza la app»), nunca un error ni un mensaje vacío. Hay tests con el decodificador actual.
4. **UI:**
   - indicador en la cabecera del chat («PQ» con explicación accesible);
   - interruptor en el panel de la conversación;
   - estados: activando, activo, el otro lado no lo admite.
   - Comprobar a 320, 375 y 430 px en todos los idiomas de `lib/i18n` (en, es, de, ru, zh).
5. Rotación y caducidad: prekeys de 7 días, renovación automática, borrado de claves caducadas.
6. **Criterio:** evidencia de §4.3; matriz con dos instalaciones por usuario y un cliente antiguo; `lib/docs/pages/post-quantum.ts` reescrito (se quita «until an external review»; se dice qué protege y qué no).

### F2 — XMTP en servidor propio (M3 → M6)

1. **M3:** conectar `lib/xmtp/v8` detrás de `NEXT_PUBLIC_XMTP_BACKEND=self` (apagado por defecto), con el cliente 5.2.0 como camino por defecto. Tests de dos instalaciones contra `xmtp-backend-staging` desde la CI de GitHub (el sandbox recibe 403).
2. **M4:** según la decisión del operador (*handles* de XMTP o registro actual). Si no decide, se usa el registro actual, que no requiere migración.
3. **M5:** migración de historial y de grupos; vuelta atrás probada (volver a la red de XMTP Labs sin perder mensajes mientras exista).
4. **M6:** cambio de producción tras la PLI `xmtp-cutover` (sustituye al revisor externo de `SELF_HOSTED_MIGRATION.md:88`).
5. **Criterio:** evidencia de §4.3; un runbook de corte en `docs/xmtp/`; fecha límite visible en el plan, anterior al cierre de la red de XMTP Labs.

### F3 — Pruebas de atributos en el chat

1. UI para pedir y responder una atestación (`lib/attest`):
   - menú del compositor: «Pedir prueba» con mayor de edad, país, humano único y similares;
   - tarjeta de solicitud;
   - generación de la prueba ZKPassport en el dispositivo;
   - tarjeta de resultado verificable.
2. Ampliar el límite de 4 KB de `lib/aztec/agreement-message.ts`, o mandar la prueba como adjunto cifrado con hash en el mensaje, con tests de tamaño máximo.
3. Verificación también en el servidor cuando la prueba da acceso a algo (ZKPassport en servidor, regla intacta).
4. **Criterio:** `matchResponse` exige que el emisor sea el par (ya hecho en #586); tests de respuesta reenviada, respuesta caducada y prueba de otra persona. La prueba real con pasaporte la hace el operador (§8).

### F4 — Acuerdos (escrow y streams) en Alpha, también con cUSDC

1. **B2 primero:** reescribir escrow y streams para AIP-20 (`transfer_private_to_private` con authwit), con TXE y testnet.
2. Aplicar las condiciones A1, A3 y A4 con `hasInternalRelease`.
3. Mantener sin cambios: reconocimiento de riesgo (A2), G7, topes por token, `ALPHA_MAX_AMOUNT` salvo F5, exits-only y `do-not-use`.
4. Preparar el despliegue en Alpha (script, cantidad estimada de Fee Juice, direcciones). **Lo ejecuta el operador** (B6) y se registra en `contracts` con transacción y bloque.
5. **Criterio:** evidencia de §4.3. Hasta que el operador añada la PLI, el selector sigue sin mostrar cUSDC: comprobado con un test en los dos sentidos.

### F5 — Topes

1. Mover las cifras (`ALPHA_MAX_AMOUNT`, el tope de 100 cUSDC de la beta y los topes por token) para que se lean del registro con la PLI `caps`, con valores por defecto iguales a los actuales.
2. Ningún número nuevo lo elige el agente. El operador lo fija en un OD.
3. El tope de la beta hasta el 23-feb-2027 aparece en textos legales y del README: cualquier cambio es una **propuesta** OD-8.

### F6 — Portal L1 y direcciones receptoras

1. PLI `portal-l1` para Sepolia y testnet; en mainnet sigue haciendo falta `portalProofGuard` (B3).
2. `ReceiversCard.tsx`: el paso «External audit» pasa a «Puerta interna del portal» y se añade el paso «Segunda comprobación BN254».
3. **Criterio:** `portalAllowedOnChain` sigue devolviendo `null` en chainId 1 sin guard (test existente intacto).

### F7 — Circuito G8 y solvencia

1. Compilar el circuito de admisión G8 con la versión fijada de Noir, fijar el artefacto y el hash y añadir los tests de §4.3. Si el sandbox no tiene `nargo`, compilar en la CI.
2. Solvencia: no se implementa mientras B1 siga abierto. Se deja la pregunta Q11 lista para enviar y una variante con token propio documentada como propuesta (d).

### F8 — Modo ZK de mainnet

Actualizar `lib/features/zk.ts` (A5) y su test. Sin PLI `zk-mainnet` y sin visto bueno legal, el modo no cambia.

### F9 — Textos, documentación e idiomas

1. Aplicar la regla de §2.3 a las ~40 frases y a sus traducciones en todos los idiomas de `lib/i18n` (en, es, de, ru, zh). `check:copy`, el test de cobertura de docs y el de mensajes en verde.
2. Añadir a `/docs/security` y a `/record` una línea con la PLI de cada ámbito activo: «Liberado por revisión interna el <fecha>; sin auditoría externa». Se lee del registro, no se escribe a mano.
3. Corregir los comentarios de `lib/alpha/gate.ts` (A8) y de los contratos (`escrow/src/main.nr:49`, `streams/src/main.nr:93`) sin cambiar el código Noir; los artefactos no se recompilan por un comentario.
4. Entrada en `lib/docs/pages/changelog.ts`.

### F10 — Lo que queda fuera del código

Pago de nivel 2, bug bounty y decisiones abiertas: ver §8.

---

## 6. Reglas invariantes durante todas las fases

1. **Evidencia o nada.** Cada afirmación del informe se clasifica:
   - (a) en producción en Tierra;
   - (b) anunciada;
   - (c) no verificada;
   - (d) propuesta nuestra.
2. **Fail-closed.** Un registro mal formado, un ámbito desconocido o una evidencia ausente niegan el permiso.
3. **La PLI no es una auditoría.** Ningún texto, metadato, badge, SEO ni JSON-LD la llama auditoría, certificación ni aprobación de terceros.
4. **Sin secretos.** No se leen variables de Railway ni se escriben claves. Las claves M2 las genera el operador.
5. **Sin transacciones en Alpha** sin aprobación explícita del operador con cantidad y destino.
6. **Exits nunca bloqueadas.** Ninguna fase puede impedir reclamar, reembolsar, retirar o cancelar.
7. **Protocolo de tokens de `CLAUDE.md` §2.** Localizar antes de leer, lecturas acotadas y salidas de terminal filtradas.

---

## 7. Verificación por PR

1. Tests del archivo tocado durante el trabajo. Al final:
   - `vitest` completo;
   - `tsc --noEmit`, `eslint` y `next build`;
   - `check:copy`, `check:patterns`, `check:routes` y `check:traceability`;
   - TXE y `forge test` si se tocan contratos.
2. Casos límite: registro vacío, registro con un ámbito mal escrito, PLI presente pero evidencia borrada, commit que no es ancestro, `audit` y PLI a la vez.
3. UI:
   - capturas a 320, 375 y 430 px, más escritorio;
   - en todos los idiomas de `lib/i18n` (en, es, de, ru, zh) para cada texto nuevo;
   - contraste ≥ 4.5:1;
   - sin texto recortado.
4. CI: los rojos conocidos y previos se listan como tales:
   - npm audit con 15 vulnerabilidades moderadas;
   - escaneo de IP;
   - `dcshim.js`;
   - lighthouse;
   - rendimiento de la landing en WebKit.
   Un rojo nuevo bloquea el PR.
5. Informe `docs/audit/VERIFICATION_<fecha>_<fase>.md` con la evidencia de §4.3 y el diff propuesto de la entrada `internalRelease`, para que el operador lo copie.

---

## 8. Lo que solo puede hacer el operador

| # | Acción | Desbloquea |
|---|---|---|
| S1 | Generar las claves M2 y poner `XMTP_JWKS_URL` en Railway; permitir `xmtp.ledgerchat.org` en claude.ai o aceptar pruebas desde la CI | F2 |
| S2 | Decidir M4: *handles* de XMTP o registro actual | F2 |
| S3 | Añadir cada entrada `internalRelease` en un commit suyo, tras leer el informe de la fase | F1, F2, F4, F5, F6, F8 |
| S4 | Fijar las cifras nuevas de los topes en un OD | F5 |
| S5 | Aprobar y ejecutar el despliegue de contratos en Alpha (Fee Juice, cantidad y destino) | F4 |
| S6 | Probar F3 con un pasaporte real | F3 |
| S7 | Pago de nivel 2 entre personas independientes | README, PROTOCOLO_MAESTRO §12 |
| S8 | Enviar la pregunta Q11 a Aztec | B1 (solvencia) |
| S9 | Decisión legal del `distributor` y de cualquier texto vinculante (OD-8) | B5, F5 legal |
| S10 | Si quiere, cambiar la afiliación en `CLAUDE.md` §5 y en los textos públicos, con su commit y solo si la puede sostener en público | — |
| S11 | Decisiones abiertas: <br>• vulnerabilidades moderadas; <br>• su nombre en `CLAUDE.md` (escaneo de IP); <br>• `new Function` en `dcshim.js`; <br>• `findSuspensionForWallet` que falla abierto; <br>• presupuesto del bug bounty | CI y seguridad |

---

## 9. Primera instrucción para el agente

> Lee este documento, `CLAUDE.md` y `EXECUTION_LEDGER.md`. Crea la rama `claude/f0-puerta-interna` desde `main` actualizado y ejecuta F0.
> No cambies ningún comportamiento con `internalRelease` vacío.
> Abre el PR con el informe de §7 y sigue con F1 en otra rama sin esperar al merge, salvo que F1 dependa de algo que F0 aún no tenga en `main`.
