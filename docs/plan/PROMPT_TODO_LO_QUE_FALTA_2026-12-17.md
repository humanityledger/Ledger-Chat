# Prompt maestro: todo lo que falta para completar Ledger Chat

**Versión:** 17 de diciembre de 2026, 14:00 (Europa/Bucarest).
**Sustituye como guía de trabajo a:** `PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md`. De ese documento sigue vigente su §4 (la puerta interna y la evidencia por ámbito); aquí se cita como «PLI §4».
**Decisión que lo rige:** ADR 007. El operador, propietario de Ledger Chat, decidió que no se busca ni se espera auditoría externa, sello de calidad ni valoración de terceros.

---

## 0. Cómo usar este documento

1. Al empezar cada sesión, el agente lee este archivo, `CLAUDE.md`, `EXECUTION_LEDGER.md` y la sección del bloque que va a ejecutar. No lee nada más hasta necesitarlo (`CLAUDE.md` §2: localizar antes de leer).
2. El trabajo está dividido en **bloques (§4)**. Cada bloque produce uno o varios PR pequeños, cada uno con su informe `docs/audit/VERIFICATION_<fecha>_<bloque>.md`.
3. El orden de §3 es obligatorio salvo que el operador diga otro. Dentro de un bloque, los pasos van en el orden escrito.
4. Cuando un paso necesita algo que solo puede hacer el operador, el agente lo prepara todo, lo anota en §6 y sigue con el siguiente paso o bloque que no dependa de ello. **Nunca lo simula.**
5. Al terminar cada PR, el agente actualiza la tabla de estado (§1.2) en el mismo PR.

---

## 1. Estado verificado a esta hora

### 1.1 PR abiertos, en cadena

Se fusionan en este orden. Cada uno parte del anterior.

| PR | Rama | Contenido | Estado |
|---|---|---|---|
| #589 | `claude/xwing-kat-and-xmtp-m3` | X-Wing pasa los 3 vectores oficiales del IETF (draft-06); ADR 007 | Tests en verde |
| #591 | `claude/f0-puerta-interna` | Puerta interna (PLI): `lib/protocol/internal-release.ts`, conectada a `agreement-gate`, `agreement-policy` y `AgreementComposer`; `internalRelease: {}`; planes reescritos (R15, H2, R7, G8, topes; OD-1 y OD-3 como propuesta) | Suite completa en verde, `next build` OK |
| #592 | `claude/f1-pq-dm` | Sesiones post-cuánticas (`lib/crypto/pq-envelope/session.ts`), *snapshot/restore* de cadenas, 12 tests | 257 tests de cripto en verde; **sin conectar al chat** |

### 1.2 Tabla de estado por bloque

| Bloque | Qué | Estado | Bloqueado por |
|---|---|---|---|
| B1 | Capa post-cuántica conectada a los chats privados | 50 %: sesión hecha; falta conexión, almacén y UI | — |
| B2 | XMTP en servidor propio (M3 a M7) | M0 y M1 hechos; M2 hecho en código; cliente SDK 8 escrito, sin conectar | S1, S2; versiones estables de XMTP para M6 |
| B3 | Pruebas de atributos (ZKPassport) en el chat | Protocolo hecho (`lib/attest/messages.ts`); sin UI | S6 para la prueba real |
| B4 | Escrow y streams con cUSDC en Alpha | Puerta lista; contratos incompatibles con AIP-20 | S3, S5 |
| B5 | Topes configurables | No empezado | S4, S9 |
| B6 | Portal L1 y direcciones receptoras | Escrito y probado en CI; no desplegado | Guard BN254 (técnico), S3 |
| B7 | Circuito G8 compilado y fijado | Circuito y tests Noir escritos; `G8_CIRCUIT` sin fijar | — |
| B8 | Pruebas de solvencia | Diseño (ADR 006) | Q11: `nsk_app` (técnico, de Aztec) |
| B9 | Modo ZK de mainnet | Comentario; sin lógica | S3, S9 |
| B10 | Textos, documentación e idiomas | 1 frase hecha (compositor) de unas 40 | — |
| B11 | Deuda de CI y decisiones abiertas | 5 rojos previos conocidos | S11 |
| B12 | Pago de nivel 2 entre personas independientes | Nivel 1 demostrado | S7 |

---

## 2. Principios

### 2.1 La decisión

Donde el código o un plan esperaban una auditoría o revisión externa, ahora esperan la **PLI del ámbito**: pruebas propias reproducibles más una entrada en `deployments/aztec-mainnet.json` → `internalRelease`.

**Cómo nace una entrada.** El agente la propone como un commit aparte dentro del PR del bloque, con su evidencia completa. Fusionar ese PR es la aprobación del operador. Si el operador prefiere escribirla él mismo, el agente deja el diff en el informe.

Validación: `lib/protocol/internal-release.ts` (fail-closed) y `test/unit/protocol/internal-release.test.ts`, que comprueba que la evidencia existe y que el commit pertenece a la historia.

### 2.2 Lo que no cambia

No son límites por auditoría.

- **Verdad pública.**
  - `"audit": null`, y la frase «sin auditoría externa» en la app y en los documentos.
  - La PLI no se llama nunca auditoría, certificación ni aprobación de terceros, ni en texto, metadatos, SEO, JSON-LD o badges.
  - La afiliación con Aztec Labs no se escribe en ningún texto público; si el operador quiere afirmarla, la cambia él en `CLAUDE.md` §5 y en la web.
- **Dinero real.** Ninguna transacción en Aztec Alpha sin aprobación explícita del operador con cantidad y destino. Las salidas (reclamar, reembolsar, retirar, cancelar) nunca se bloquean.
- **Cuentas.** No se tocan `keys.ts`, `passkey.ts` ni la derivación de cuentas (riesgo abierto §11.1 del protocolo maestro).
- **Física del sistema.**
  - Guard BN254 del portal en Ethereum mainnet.
  - `nsk_app` para las pruebas de solvencia.
  - Las versiones candidatas (RC) de XMTP no reciben usuarios.
- **Ley.** OD-8 (textos vinculantes, entidad legal, `distributor` de la alpha cerrada) y `CUSDC_GATES` solo con evidencia archivada.
- **Controles de siempre.** G7, exits-only, `ETHEREUM_ACCESS_UNTIL` (31-12-2026), ZKPassport en el servidor, `check:copy`, `check:patterns`, `requireWallet`/`getClientIP` como únicos extractores (`CLAUDE.md` §3).
- **Secretos.** No se leen variables de Railway ni se escriben claves. Las claves las genera el operador.

### 2.3 Calidad

- **Evidencia o nada.** Cada afirmación de un informe lleva una de estas marcas:
  - (a) en producción en Tierra;
  - (b) anunciada;
  - (c) no verificada;
  - (d) propuesta nuestra.
- **Fail-closed.** Ante un dato ausente o mal formado, se niega.
- **Funciones nuevas detrás de un interruptor,** apagado por defecto, hasta que su PLI esté fusionada y su prueba con dos aparatos sea verde.
- **Idiomas:** cada texto visible existe en `en` (fuente) y en `es`, `de`, `ru` y `zh` (`lib/i18n/messages` y `lib/i18n/docs`).
- **Ajustes:** cada clave nueva tiene valor por defecto en `lib/settings/schema.ts` (`CLAUDE.md` §3).

---

## 3. Orden y dependencias

```
B1 capa PQ ────────────────────────────────┐
B7 circuito G8 ────────────────────────────┤ (independientes; empiezan ya)
B10 textos (en paralelo, por lotes) ───────┤
B11 deuda de CI ───────────────────────────┘

B2 XMTP propio ── necesita S1, S2 ──► M3 ► M4 ► M5 ► (versiones estables) ► M6 ► M7
       └─ B1 se adapta a SDK 8 en M3 (mismo punto de paso)

B3 atestaciones ── tras B1 (comparte la conexión de mensajes) ── S6 para la prueba real
B4 escrow/streams AIP-20 ── TXE + testnet ── S3 (PLI) ── S5 (despliegue en Alpha)
B5 topes ── tras B4 ── S4 (cifras) ── S9 (textos legales)
B6 portal ── PLI portal-l1 ── en mainnet además portalProofGuard
B8 solvencia ── solo si Aztec responde Q11 (S8)
B9 modo ZK mainnet ── al final, con B4 a B6 y S9
B12 pago nivel 2 ── el operador, en cualquier momento
```

**Urgencia.** B2 es lo más urgente para el negocio: la red de XMTP Labs cierra a principios de 2027. Depende de S1 y S2, así que **el operador debe hacer S1 hoy**. Mientras tanto, el agente avanza B1, B7, B10 y B11.

---

## 4. Bloques

### B1 — Capa post-cuántica conectada a los chats privados

**Objetivo.** Un chat privado entre dos personas puede activar la capa X-Wing. Desde ese momento, cada mensaje va dentro de un sobre `hl.pq`, además de MLS, y se lee igual en todos los aparatos actualizados de las dos personas.

**Ya hecho (PR #592):**
- `session.ts`: prekeys, sesiones, sobres, verificación de instalación contra XMTP y rotación;
- `envelope.ts`: cadenas.

**Pasos:**

1. **`lib/crypto/pq-envelope/runtime.ts`.** Crea X-Wing con `lib/crypto/ml-kem/ml-kem-768` y exporta `getXWing()`.
   - Es el único importador nuevo de ML-KEM.
   - Cambiar los dos guards para que acepten exactamente los `importers` de la PLI `pq-envelope`, y ningún otro:
     - `test/unit/crypto/ml-kem-768.test.ts`, «nothing outside its own tests imports it»;
     - `test/unit/crypto/pq-envelope.test.ts`, «nothing outside tests imports lib/crypto/pq-envelope».
   - Lista de importadores: `runtime.ts`, `lib/chat/pq-store.ts` y `lib/xmtp/pq-bridge.ts`.
   - Commit aparte: la entrada `internalRelease["pq-envelope"]` con evidencia, ADR 007, commit e `importers`.

2. **`lib/chat/pq-store.ts`.** Implementa `PqStore` sobre IndexedDB (`hl-pq-v1`), con el patrón de `lib/chat/record-keys.ts`: clave AES no extraíble del perfil y cada fila cifrada con AES-GCM.
   - Estado por conversación y caché de texto por id de mensaje, en almacenes separados.
   - Borrado en `wipeLocalChatData` (`lib/settings/localWipe.ts`) y en el borrado de cuenta.
   - Tests con `fake-indexeddb`: ida y vuelta, filas alteradas y borrado.

3. **`lib/xmtp/pq-bridge.ts`.** El único punto de paso entre el chat y `session.ts`. Gestiona una `PqConversation` por id de DM, con:
   - `members`: el propio buzón y el del par;
   - `installationsOf`: desde `client.preferences.inboxStateFromInboxIds([inbox], true)` (como `resolveInboxIdToAddress` en `lib/xmtp/client.ts`), con caché de 5 minutos e invalidación cuando XMTP avisa de instalaciones nuevas;
   - `selfInstallationId`: `client.installationId`.

   Funciones:
   - `outgoing(dmId, text)`: devuelve el texto o el sobre. Antes publica `hl.pq_session` si `maybeStartSession` lo pide.
   - `incoming(dmId, msg)`: devuelve `Incoming`.
   - `afterSend(dmId, id, text)`: llama a `rememberSent`. Se llama con el id que da `sendOptimistic`, **antes** de `publishMessages`, para que el stream propio encuentre el texto.

4. **Conexión, detrás de `NEXT_PUBLIC_PQ_DM=1`** (apagado por defecto; añadir a `.env.example` y al inventario de ajustes).
   - **Envío.** En `sendMessage` (`lib/xmtp/client.ts`, ruta DM, justo antes de `dm.sendOptimistic(content)`): `content = await pqBridge.outgoing(...)`.
     - Nunca para recibos, señales efímeras ni grupos.
     - Si la capa está activa y sellar falla, **no se envía en claro**: se muestra un error y se ofrece reintentar.
   - **Lectura.** En `getMessages`, `streamMessages`, `recentDmMessagesFull`, `recentDmMessages` y en la vista previa de la lista de chats:
     - el contenido pasa por `incoming`;
     - `control` no se muestra;
     - `text` sustituye al contenido y el mensaje lleva `pq: true`;
     - `unavailable` se muestra con `unavailableText(reason)`, traducido;
     - `plain` con `warn` lleva un aviso.
   - **Contenido interno.** Lo que se descifra entra al flujo normal. Un `hl.payment` o una atestación dentro de un sobre funcionan igual, y los parsers existentes no cambian.
   - **Notificaciones.** Nunca muestran el texto de un sobre que no se ha descifrado; usan «Mensaje cifrado».

5. **SDK 8.** `lib/xmtp/v8/dm.ts` (`sendText`) llama al mismo `pq-bridge`, de modo que B2 hereda la capa sin otra integración.

6. **Interfaz.**
   - En el panel de la conversación, un interruptor «Cifrado post-cuántico» con tres estados:
     - apagado;
     - «Esperando a N dispositivos» (`waiting`);
     - activo, con el número de epoch abreviado.
   - En la cabecera, un distintivo «PQ» con descripción accesible (`aria-label`).
   - Cada mensaje cifrado lleva un pequeño candado PQ en sus metadatos.
   - Ajuste global `pqDmDefault` (por defecto `false`, en `lib/settings/schema.ts`) para activarlo en chats nuevos.
   - Comprobar a 320, 375 y 430 px y en escritorio, en los 5 idiomas, con contraste ≥ 4.5:1 y sin texto recortado.

7. **Renovación.** Al abrir una conversación activa, y luego cada 12 horas, `prekey()`. Si devuelve algo, se publica.

8. **Documentación.** Reescribir `lib/docs/pages/post-quantum.ts`: qué protege (un registro del tráfico de hoy contra un ataque cuántico futuro), qué no (metadatos, un aparato desbloqueado, la clave del perfil del navegador) y cómo se activa. Quitar «protects no data until an external review».

**Tests obligatorios (además de los 12 de la sesión):**
- Puente con el cliente XMTP simulado: envío, flujo propio antes de publicar y lectura del historial tras recargar.
- Con la capa activa, un fallo al sellar no envía nada en claro.
- Grupos, recibos y señales nunca se sellan.
- Una app sin la capa nunca recibe un sobre (bloqueo de `session.ts`).
- Pago dentro de un sobre, reconocido como `hl.payment`.
- Interruptor apagado: el comportamiento es idéntico al de `main` (un test compara los contenidos enviados).
- En CI contra `xmtp-backend-staging`, cuando S1 esté hecho: dos usuarios, tres instalaciones, mensajes en los dos sentidos.

**Hecho cuando:** PLI `pq-envelope` fusionada; tests en verde; capturas en el informe; interruptor publicado apagado y activado por el operador en Railway después.

---

### B2 — XMTP en servidor propio (M3 a M7)

**Objetivo.** Ledger Chat funciona sobre `xmtp.ledgerchat.org` antes del cierre de la red de XMTP Labs, sin perder conversaciones.

**Requisitos del operador:** S1 (claves M2 y `XMTP_JWKS_URL`) y S2 (decisión de M4).

1. **M3.** Conectar `lib/xmtp/v8` detrás de `NEXT_PUBLIC_XMTP_BACKEND=self` (por defecto `labs`), cubriendo:
   - firma;
   - `Client.create` con credenciales de `/api/xmtp/token`, renovadas antes de caducar;
   - `createDm`, envío y publicación;
   - streams con `onConnectionStateChange` y reconexión;
   - sincronización.

   **Pruebas solo desde la CI de GitHub** (el sandbox recibe 403), con un workflow `xmtp-staging-e2e`:
   - dos usuarios con dos instalaciones cada uno;
   - mensajes en los dos sentidos;
   - reconexión tras cortar el stream;
   - detección de bifurcación MLS.
2. **M4.**
   - Si el operador elige los *handles* de XMTP, se crea un mapa desde el registro actual.
   - Si no decide, se mantiene el registro actual.
   - En ambos casos, G7 (enlace de dirección Aztec) se vuelve a probar sobre los ids de buzón nuevos.
3. **M5.**
   - Adjuntos: almacén S3, retención cero por defecto.
   - Notificaciones *push*.
   - Volver a probar en la red nueva, con dos instalaciones cada uno: llamadas, tarjetas de pago, atestaciones, recibos, grupos de comunidades y la capa PQ de B1.
   - Medir la carga del WebAssembly de 42 MB en un teléfono medio y cargarlo solo dentro del chat.
4. **M6, el corte.** Solo cuando haya versiones estables del backend y del SDK y la PLI `xmtp-cutover` esté fusionada. La PLI sustituye al revisor externo de `SELF_HOSTED_MIGRATION.md`, y la entrada se apoya en:
   - revisión interna escrita de las rutas de token: ES256, caducidad corta, audiencia, rotación y revocación;
   - prueba completa con cuentas reales de prueba;
   - plan de vuelta atrás ensayado;
   - archivo del historial con `prepareMigrationArchive`, importado como solo lectura;
   - «reconectar» de un toque;
   - fecha anunciada en la app con dos semanas de antelación.
5. **M7.** Alertas Prometheus, copia de Postgres antes de cada despliegue, *runbook* de actualización ensayado, `server.min_libxmtp_version` y página de incidentes.
6. **Documentación.** Actualizar `SELF_HOSTED_MIGRATION.md` (el requisito previo a M6 apunta a la PLI), `docs/privacy/DATA_INVENTORY.md` y las páginas de seguridad, incluido el riesgo R3: la base de datos local del SDK 8 no está cifrada.

**Hecho cuando:** M3 a M5 en verde en CI y M6 ejecutado con fecha. Si las versiones estables llegan tarde, *staging* queda lista y el corte espera. Nunca se mueven usuarios a versiones RC.

---

### B3 — Pruebas de atributos en el chat

**Objetivo.** En un chat se puede pedir y responder una prueba de un atributo (mayor de edad, nacionalidad dentro de un conjunto, humano único) generada con ZKPassport en el aparato, y verificarla en el chat sin revelar nada más.

1. **Compositor.** Menú «Pedir prueba» con las afirmaciones de `lib/attest/messages.ts` (`Claim`, máximo `MAX_CLAIMS`) y caducidad máxima `MAX_REQUEST_TTL_MS`.
2. **Tarjeta de solicitud.** Quién pide, qué y hasta cuándo, con los botones «Responder» y «Rechazar». Al responder se genera la prueba con el SDK de ZKPassport en el aparato.
3. **Tarjeta de resultado.** Verificación local y estado verificada, caducada o inválida, con el motivo. `matchResponse` ya exige que quien responde sea el par (#586).
4. **Tamaño.** Las respuestas pueden llegar a `MAX_RESPONSE_BYTES` (64 KB); el límite de 4 KB de `lib/aztec/agreement-message.ts` no se aplica a estos tipos. Hay que comprobar que el límite de contenido del chat las admite; si no, la prueba viaja como adjunto cifrado y el mensaje lleva su hash.
5. **Servidor.** Cuando una prueba da acceso a algo (por ejemplo, entrar en una comunidad con requisito de edad), se verifica también en el servidor, con la regla de ZKPassport en servidor intacta.
6. **Tests:** respuesta reenviada por un tercero, respuesta caducada, prueba de otra persona, afirmación distinta de la pedida, tamaño máximo y doble respuesta.

**Hecho cuando:** los tests están en verde, la interfaz está comprobada en los 5 idiomas y el operador ha hecho una prueba real con su pasaporte (S6), con captura en el informe.

---

### B4 — Escrow y streams con cUSDC en Alpha

**Objetivo.** Los acuerdos privados funcionan con cUSDC en Alpha.

1. **Contratos.** Reescribir `contracts/aztec/escrow` y `contracts/aztec/streams` para la interfaz AIP-20 de cUSDC: transferencias privadas con `transfer_private_to_private` y autorización por *authwit*, en lugar de `transfer_in_private`.
   - Se mantienen: tesorería, comisiones, anuladores de depósito y creación, y todas las salidas.
2. **Evidencia** (PLI §4.3):
   - TXE completo;
   - invariantes: conservación del saldo, cada salida posible desde cada estado, doble gasto y reentrada por *authwit*;
   - *fuzz* de importes: 0, 1, tope, tope + 1 y el máximo de u128;
   - *mutation testing* de las salidas;
   - ciclo completo en testnet con el hash de cada transacción;
   - revisión interna línea a línea en `docs/audit/`;
   - exits-only probado.
3. **Recompilación** en el workflow «Aztec contracts» y actualización de `deployments/aztec-testnet.json` y de `aztec-pending-recompile.json`.
4. **Commit aparte con la PLI** `agreements` y `agreements-cusdc`.
5. **Despliegue en Alpha.** Script listo, con estimación de Fee Juice, direcciones y *preflight*. **Lo ejecuta el operador (S5)**. Después, `contracts` se rellena con la transacción y el bloque.

**Hecho cuando:** el selector del compositor muestra cUSDC en Alpha solo con la PLI fusionada y el contrato registrado (comprobado por tests en los dos sentidos).

---

### B5 — Topes

1. Llevar `ALPHA_MAX_AMOUNT`, el tope de la beta y los topes por token al registro, bajo la PLI `caps`. Sin PLI, los valores siguen siendo los actuales.
2. Las cifras nuevas las fija el operador en un OD (S4). El agente no elige números.
3. Los textos del README, la página legal y la beta que citan «100 cUSDC hasta el 23-feb-2027» cambian solo como propuesta OD-8 (S9).

---

### B6 — Portal L1 y direcciones receptoras

1. PLI `portal-l1` para Sepolia y testnet, con `forge test`, `slither` sin hallazgos altos y tests de pausa, *timelock*, *sunset* y topes.
2. En Ethereum mainnet hace falta **además** `portalProofGuard`: una segunda comprobación al estilo de Oxide, o pruebas que no usen BN254. El test existente de `portalAllowedOnChain` (chainId 1 sin guard devuelve `null`) no cambia.
3. `components/zk/wallet/ReceiversCard.tsx`: el paso «External audit» pasa a «Puerta interna del portal» y se añade el paso «Segunda comprobación (BN254)».

---

### B7 — Circuito G8 compilado y fijado

1. En CI (el sandbox no tiene `nargo`): `nargo test` y `nargo compile` en `circuits/g8_admission`, más `bb write_vk --scheme ultra_honk`. Se publican el artefacto y su hash.
2. Fijar `G8_CIRCUIT` en `lib/g8/verifier.ts` con el hash del artefacto y de la VK.
3. **Tests:** prueba válida aceptada; prueba alterada, entradas públicas cambiadas, ámbito distinto y prueba repetida rechazadas. Los vectores de `lib/g8/hash.ts` coinciden con el circuito.
4. Commit aparte con la PLI `g8-admission`.

---

### B8 — Pruebas de solvencia

Bloqueadas por un límite técnico: demostrar que una nota no está gastada exige `nsk_app`, que solo usa el contrato del token.

1. Dejar Q11 (`docs/AZTEC_DECISIONS.md`) en forma de mensaje listo para enviar a Aztec (S8).
2. Documentar como propuesta (d) la alternativa de un token propio que exponga una prueba de no-anulación.
3. No implementar nada mientras Q11 no tenga respuesta.

---

### B9 — Modo ZK de mainnet

Actualizar `lib/features/zk.ts`: «requiere PLI `zk-mainnet` y visto bueno legal (OD-8)». Con un test que lo compruebe. Sin las dos cosas, el modo no cambia.

---

### B10 — Textos, documentación e idiomas

1. **Regla para cada frase:**
   - se queda si describe un hecho («No external audit yet», «internal review, not an external audit»);
   - se reescribe si promete una espera («until an external audit», «after review», «waits for the external review»), con la condición real.
2. Lista de partida:
   - `AlphaNetworkBanner.tsx`, `AlphaRiskAck.tsx`, `PaymentsAvailability.tsx`, `SecurityCenter.tsx`, `AboutPanel.tsx`, `ZkCommunityTreasury.tsx`, `ZkStreamManager.tsx`, `ReceiversCard.tsx`;
   - `lib/docs/pages/{security,protocol,guide,developers,post-quantum,ledger-chat,getting-started,diagrams}.ts`;
   - `app/{record,trust,security,brief,alpha}/page.tsx`;
   - `README.md`, `lib/security/integrity.ts`, `lib/dashboard/model.ts`;
   - comentarios de `lib/alpha/gate.ts`, `escrow/src/main.nr:49` y `streams/src/main.nr:93` (solo comentarios; no se recompila por ellos).
3. `/docs/security` y `/record` muestran una línea por PLI activa, leída del registro: «Liberado por revisión interna el <fecha>; sin auditoría externa».
4. Cada lote es un PR, con `check:copy`, el test de cobertura de documentos y el de mensajes en verde. Entrada en `lib/docs/pages/changelog.ts`.

---

### B11 — Deuda de CI y decisiones abiertas

Cada punto es un PR propio o una pregunta al operador (S11).

| Rojo o riesgo | Acción del agente | Decisión del operador |
|---|---|---|
| `npm audit`: 15 vulnerabilidades moderadas que exigen saltos de versión mayor | PR por paquete con la versión mayor, tests y *build*; lista de las que no tienen arreglo | Aceptar el riesgo de las que queden |
| Escaneo de IP: el nombre completo del operador en `CLAUDE.md` | Proponer «el operador» en `CLAUDE.md` y en los planes | Sí o no |
| Análisis estático: `new Function` en `docs/design/canvas/verify/dcshim.js` | Quitar el *shim* si no se usa, o sustituirlo | — |
| `findSuspensionForWallet` falla abierto | Dejar las dos opciones escritas, con tests | Cerrado o abierto |
| Lighthouse y rendimiento de la landing en WebKit (p95 de 51 a 66 ms frente a ~30) | Perfilar `requestAnimationFrame` en la landing y reducir el trabajo por fotograma | — |

---

### B12 — Pago de nivel 2

Lo hace el operador con una persona independiente, según `PROTOCOLO_MAESTRO.md` §12. El agente prepara la lista de pasos y la plantilla de evidencia (hashes, capturas). Después actualiza el README solo con la evidencia archivada.

---

## 5. Verificación de cada PR

1. Durante el trabajo, solo el test del archivo tocado. Al final del PR:
   - `vitest` completo;
   - `tsc --noEmit`, `eslint` y `next build`;
   - `check:copy`, `check:patterns`, `check:routes` y `check:traceability`;
   - TXE y `forge test` si se tocan contratos.
   - Las salidas largas, filtradas (`CLAUDE.md` §2).
2. Casos límite del bloque, más los de la PLI: registro vacío, ámbito mal escrito, evidencia borrada, commit ajeno, `audit` y PLI a la vez.
3. Interfaz: capturas a 320, 375 y 430 px y en escritorio, en los 5 idiomas, con contraste ≥ 4.5:1 y sin texto recortado.
4. Interruptor apagado: se comprueba que el comportamiento es el de `main`.
5. Rojos previos conocidos: npm audit, escaneo de IP, `dcshim.js`, Lighthouse y rendimiento de la landing en WebKit. Se listan como tales; un rojo nuevo bloquea el PR.
6. Informe `docs/audit/VERIFICATION_<fecha>_<bloque>.md`, con la evidencia, el diff de la PLI si lo hay y lo que queda pendiente del operador.

---

## 6. Lo que solo puede hacer el operador, en orden

| # | Acción | Desbloquea | Cuándo |
|---|---|---|---|
| S1 | Generar las claves M2 y poner `XMTP_JWKS_URL` en Railway (*staging*) | B2, prueba de dos aparatos de B1 | **Hoy** |
| S2 | Decidir M4: *handles* de XMTP o registro actual | B2 | Esta semana |
| S3 | Fusionar cada PR que contiene una PLI, después de leer su informe | B1, B4, B6, B7, B9 | Al llegar cada uno |
| S4 | Fijar las cifras nuevas de los topes en un OD | B5 | Tras B4 |
| S5 | Aprobar y ejecutar el despliegue en Alpha (cantidad de Fee Juice y destino) | B4 | Tras la PLI de B4 |
| S6 | Prueba real de una atestación con su pasaporte | B3 | Tras la UI de B3 |
| S7 | Pago de nivel 2 con una persona independiente | B12, README | Cuando quiera |
| S8 | Enviar Q11 a Aztec | B8 | Cuando quiera |
| S9 | Decisiones legales OD-8 (`distributor`, textos vinculantes, topes legales) | B5, B9 | Con abogado |
| S10 | Activar `NEXT_PUBLIC_PQ_DM` en Railway | B1 en producción | Tras fusionar B1 |
| S11 | Decisiones de §B11 | CI | Esta semana |
| S12 | Si quiere afirmarla en público: la afiliación, en `CLAUDE.md` §5 y en la web, con su commit | — | — |

---

## 7. Primera instrucción para el agente

> Lee este archivo, `CLAUDE.md` y `EXECUTION_LEDGER.md`. Continúa en la rama `claude/f1-pq-dm` (PR #592) con B1, pasos 1 a 8, en commits separados (la PLI `pq-envelope` en su propio commit).
> En cuanto B1 tenga su PR, empieza B7 en otra rama desde la misma base, y B10 por lotes.
> Si el operador confirma S1, cambia la prioridad a B2 (M3).
> Al terminar cada PR, actualiza §1.2 y deja la lista de §6 al día en tu mensaje al operador.
