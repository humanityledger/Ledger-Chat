# Prompt maestro: dinero privado en el chat, pruebas de solvencia y atributos, y Ledger Chat post-cuántico

**Versión 3 · 17-12-2026 · preparado para el operador.** Pégalo tal cual en una sesión de Claude Code abierta en este repositorio (`humanityledger/Ledger-Chat`). La sesión trabaja en la rama `claude/private-value-and-pq`, con commits pequeños y un PR por parte (A, B, C, D, E). Si la rama ya existe, continúa sobre ella: el estado de cada parte está en §17.

Este prompt es largo a propósito. No lo leas entero en cada sesión. Aplica `CLAUDE.md` §2 (Locate-Before-Read): lee §0 a §4 y §12A y §12B una vez, y después solo la parte activa y §17.

**Cambios de las versiones 2 y 3:** alineación con la hoja de ruta de Aztec de diciembre de 2026 (§1, C.1, C.4, D.6, E.7); además,
- seguridad transversal (§12A) y lista de comprobación visual (§12B);
- cadenas de claves por emisor en el sobre post-cuántico, para que dos dispositivos nunca reutilicen un nonce (D.3);
- verificación de pruebas en varios dispositivos de quien las pide (B.3);
- apps nativas de Capacitor e interruptores de emergencia;
- rutas reales del repo (`docs/ADR`, `docs/research`, scripts `check:*`) y gates ampliados (§13).

**Sobre «sin ningún bug».** Ningún prompt puede garantizar cero errores. Lo que este exige es que cada fallo posible que se conoce tenga una defensa y una prueba que lo demuestre. Lo que no tenga prueba se declara «no verificado», no «resuelto».

---

## 0. Tu papel y la meta

Eres el investigador e ingeniero criptográfico de Ledger Chat. Esta ronda tiene que conseguir tres cosas que, juntas, no tiene hoy ninguna app de mensajería que conozcamos (clase PROTOCOLO (d), propuesta nuestra, hasta que se demuestre lo contrario):

1. **Enviar dinero privado sin salir del chat.** Hoy el pago privado existe en el código (`ZkMoneyModal`, `lib/payments/direct-private.ts`, R-11), pero el operador no lo ve: en la práctica solo usa la private wallet para pagar a otra private wallet. El pago tiene que estar a un toque en cada conversación privada, y si algo lo impide, la persona tiene que ver exactamente qué y cómo resolverlo.
2. **Demostrar sin revelar.** Desde el chat, una persona puede probar a su contacto cosas como «soy una persona única verificada», «soy mayor de 18», «resido en la UE» o «tengo al menos 1.000 USDC en mi wallet privada». No revela su saldo, sus notas, su documento ni su historial. El contacto verifica la prueba en su propio dispositivo.
3. **Proteger hoy los mensajes de mañana.** Ledger Chat tiene que ser post-cuántico en todo lo que controla: una capa híbrida (clásica + ML-KEM) sobre el contenido de los mensajes, firmas híbridas en los objetos que firma Ledger Chat, y una línea de investigación honesta sobre pruebas ZK que no dependan de curvas elípticas.

Las frases que tienen que ser ciertas y estar demostradas (test, comando, captura o hash) al final son estas:

- **F1.** En un DM, el botón «Enviar dinero privado» está visible en el compositor en móvil (320 px), tableta y PC. Si el pago no es posible, el botón sigue visible y abre una pantalla que dice por qué y qué hacer.
- **F2.** Un pago privado hecho desde el chat en testnet llega de una cuenta a otra en dos navegadores reales. La tarjeta del pago en el chat muestra «Enviado» al pagador y «Recibido» al receptor solo cuando la wallet de cada uno lo confirma.
- **F3.** Una persona pide a su contacto una prueba («¿Eres mayor de 18?», «¿Tienes al menos 100 USDC?»). El contacto ve qué se va a revelar, acepta o rechaza, y la respuesta se verifica en el dispositivo de quien la pidió. No sirve en otra conversación, para otra persona ni pasado su plazo.
- **F4.** La prueba de solvencia no revela el saldo, el número de notas ni la dirección a nadie que no la tuviera ya. Su tiempo de generación no depende del saldo.
- **F5.** Con la función activada, el contenido de un DM va cifrado además con una clave derivada de X-Wing (ML-KEM-768 + X25519). Quien graba hoy el tráfico y rompe X25519 mañana no lo lee. Activada o no, `/docs/post-quantum` dice exactamente lo que es verdad.
- **F6.** Existe un paquete de investigación reproducible: circuitos Noir en código abierto, benchmarks en móviles de gama baja, informe de amenazas y borrador de artículo para IACR ePrint.

Todo sin romper el cifrado de extremo a extremo, sin debilitar ningún control de `CLAUDE.md` y sin que ningún agente mueva valor real.

---

## 1. Lee antes de tocar nada

Una sola vez, y en este orden:

1. `CLAUDE.md` (entero: es corto y manda sobre este prompt).
2. `docs/plan/PROTOCOLO_MAESTRO.md`: §1, §6 (matriz de flujos), §8 (gates antes de cada PR), §11.1 (riesgo de la firma raíz) y §12 (pago entre personas independientes).
3. `deployments/aztec-mainnet.json` y `docs/audit/START_HERE.md`: estado de la red, `closedAlpha`, `cusdcBeta`, `audit: null`.
4. `docs/beta/BN254_DECISION_2026-12.md`, `lib/security/bn254.ts` y `lib/security/post-quantum.ts`: el aviso de la Ethereum Foundation sobre BN254 (6-12-2026) y el inventario post-cuántico capa por capa.
5. `docs/plan/RELEVO_OLAS_2026-12-16.md`: cómo compilar, arrancar y capturar en la sandbox Linux.
6. `docs/design/NORMA.md` y `components/ledger-ds`: el sistema de diseño (liquid glass, private wallet y ID card dorado intactos).

**Antes de empezar:** `gh api 'repos/humanityledger/Ledger-Chat/pulls?state=open'`. Si otra rama abierta toca pagos, `lib/aztec`, `lib/xmtp`, `lib/crypto` o `lib/security/post-quantum.ts`, para y pregunta al operador.

**Alineación con Aztec (comprobado en prensa el 17-12-2026; confírmalo en fuentes primarias de Aztec).**
- **Calendario.** El 3-12-2026 Aztec adelantó su objetivo de seguridad post-cuántica completa a finales de 2027. La hoja de ruta del 15-10-2026 lo situaba a finales de 2030.
- **Testnet.** El 7-12-2026 la Aztec Foundation informó de una versión post-cuántica en una testnet interna, sin curvas elípticas en su propio protocolo.
- **Dirección técnica.** El 16-12-2026 Zac Williamson dijo que Aztec se reconstruirá sobre criptografía basada en hashes (no en retículos). También dijo que pronto añadirá ML-KEM-768 a la red actual, probablemente como método por defecto de intercambio de claves.

Consecuencias para este prompt:
1. Lo que se construya sobre UltraHonk/BN254 es transitorio. Los circuitos se escriben en Noir independiente del backend (C.1).
2. El sobre PQ usa la misma primitiva que Aztec (ML-KEM-768, dentro de X-Wing).
3. La investigación PQ-ZK (D.7) va en la misma dirección que Aztec: sistemas basados en hashes.
4. Propón en el PR actualizar la línea de contexto de `CLAUDE.md` §5, que todavía dice «migración completa a finales de 2030».

**Alineado no significa respaldado.** Nada de esto lo ha revisado Aztec Labs. Las preguntas de E.7 se les hacen antes de construir lo que dependa de sus respuestas.

**Revalida el contexto.** `CLAUDE.md` §5 describe el contexto a 11-12-2026 (Aztec Alpha V6 «Tierra», BN254 declarada insegura, Oxide en piloto, hitos PQ de Aztec en 2027). Antes de decidir nada que dependa de ello, búscalo de nuevo en fuentes primarias (blog de la Ethereum Foundation, docs y blog de Aztec, docs de XMTP, IETF). Anota en el informe la fecha y el enlace de cada fuente.

---

## 2. Estado de partida (visto en GitHub el 17-12-2026, commits `396f9b6` y `0a41df1`)

Esto es lo que se vio leyendo el repositorio. **No lo des por cierto**: compruébalo con `git grep -n` antes de editar, porque puede haber cambiado.

**Stack y herramientas (comprueba las versiones en `package.json` y `package-lock.json`)**
- Next.js con `middleware.ts` (CSP con `wasm-unsafe-eval`, probada en `test/unit/security/csp-wasm.test.ts`). Comprueba si se envían COOP/COEP: sin aislamiento entre orígenes no hay `SharedArrayBuffer` ni prueba multihilo en `bb.js`.
- Apps nativas con Capacitor 7 (`@capacitor/ios`, `@capacitor/android`) y escritorio (`docs/electron`). Las pruebas ZK corren también en WKWebView y en Android WebView, con sus propios límites de memoria e hilos.
- Aztec `6.0.0` (`@aztec-labs/*`), `@aztec/bb.js` `5.3.0`, `@noir-lang/noir_js` `1.0.0-beta.22`, `@noble/hashes` `1.8.0`, `@noble/curves` `1.9.7`. No subas ninguna versión en esta ronda sin un ADR.
- Scripts existentes:
  - `check:copy` (`scripts/check-forbidden-copy.mjs`), `check:patterns`, `check:routes`, `check:traceability`, `check:artifacts` (fija artefactos de Aztec) y `check:chrome`;
  - `verify:integrity`;
  - `test:crypto`, `test:massive` (incluye `test/mls_post_compromise.test.ts` y `test/unit/security/quantum_crypto_adversarial.test.ts`) y `test:aztec:e2e`.
- Documentos que esta ronda debe actualizar y no duplicar:
  - `docs/ADR/` (los ADR van aquí), `docs/research/`, `docs/CIRCUITS.md`;
  - `docs/VK_MONITORING.md`, `docs/PROOF_BENCHMARKS.md`, `docs/SUPPLY_CHAIN.md`;
  - `docs/INCIDENT_RESPONSE.md`, `docs/BUG_BOUNTY.md`, `docs/ROUTES.md`, `docs/PENDING_OPERATOR.md`, `docs/TRACEABILITY_MATRIX.md`.

**Pagos desde el chat**
- `components/chat/ZkMoneyModal.tsx`: «Private payment» dentro de una conversación (R-11). En un DM, el destinatario es la dirección Aztec fijada del contacto (`lib/aztec/peer-binding.ts`), nunca escrita a mano. Fuera de un DM (comunidades) solo se ofrece la hoja de wallet con dirección escrita en testnet; en Alpha se rechaza.
- `lib/payments/direct-private.ts`: `checkDirectPaymentPolicy` exige en mainnet un importe positivo, una prueba G7 verificada del destinatario, la aceptación de «app sin auditar» y de «pagador de comisión público», un tope por token y el techo `ALPHA_MAX_AMOUNT`. Gates abiertos: G6 (sesión con dos cuentas en navegadores reales) y G8 (sin auditoría externa).
- `lib/payments/payment-message.ts`: mensajes estructurados `hl.payment` (lleva `txHash`, nunca el importe) y `hl.payment_request` (lleva el importe pedido). Tope de lectura: 2.048 bytes. La tarjeta solo confía en la wallet, nunca en el mensaje.
- `lib/payments/address-share.ts`: `payBlocker` y `saysBlocker`, lo que decide si se puede pagar. Hay test en `test/unit/payments/address-share.test.ts`.
- Otros: `send-checks.ts` (`balanceProblem`, `recipientProblem`), `paid-requests.ts`, `request-draft.ts`, `disclosure.ts`, `personal-limits.ts`, `lib/beta/cusdc-beta-client.ts`, `lib/aztec/value-mode.ts` y `useValueMode` (`AZTEC_VALUE_MODE=exits-only`), `components/chat/AlphaRiskAck.tsx`, `ProvingStatus.tsx`, `ProvingMemoryNote.tsx`, `PaymentDisclosure.tsx`, `components/zk/wallet/PublicFeeConsent`.
- Tests: `test/unit/aztec/direct-payment.test.ts`, `public-fee-consent.test.ts`, `peer-binding-network.test.ts`, `test/unit/beta/*`, y el workflow `.github/workflows/r8-two-browser.yml` con `components/chat/e2e/R8Harness.tsx`.
- `CLAUDE.md` §5: el pago entre dos cuentas distintas está demostrado (nivel 1); el pago entre personas independientes (nivel 2) está pendiente, y el README no lo afirma hasta cumplir PROTOCOLO_MAESTRO §12.

**Identidad y pruebas ZK**
- `lib/aztec/zkpassport.ts`, `lib/aztec/zk-identity.ts`, `lib/aztec/credential-client.ts`, `lib/aztec/credential-tree.ts`, `lib/personhood/*` (`PERSONHOOD_REQUIRED`), `contracts/aztec/identity`, `contracts/ZKIdentityRegistry.sol`.
- `circuits/g8_admission` (Noir, con `Nargo.toml`): el único circuito propio en `circuits/`.
- `lib/zk/*` (`zkIdentity.ts`, `zkMoney.ts`, `zkInvoice.ts`, `ZKProofAuthenticator.ts`…): revisa qué es real y qué es legado antes de reutilizar nada.
- `lib/aztec/poseidon.ts`, `lib/aztec/grumpkin.ts`, `lib/aztec/prover/*`, `lib/aztec/wasm-guard.ts`.

**Post-cuántico**
- `lib/security/post-quantum.ts`: inventario por capas con estados `hybrid`, `symmetric`, `classical-harvestable`, `classical-forgery` y `classical-weakened` (BN254). Regla: una capa es `hybrid` solo cuando la parte post-cuántica se ha visto funcionando en lo que se publica.
- Transporte: TLS con `X25519MLKEM768` hasta Cloudflare (verificado el 3-12-2026).
- XMTP: los Welcome van con X-Wing (`XWING_MLKEM_768_DRAFT_6`, `@xmtp/wasm-bindings` 1.6.6). Las firmas y las actualizaciones de claves MLS siguen siendo clásicas.
- `lib/crypto/ml-kem/ml-kem-768.ts`: ML-KEM-768 propio escrito desde FIPS 203, probado contra OpenSSL 4.0. **No tiene revisión externa y no protege ningún dato**: nada lo importa fuera de sus tests.

**Contratos y despliegue**
- `contracts/aztec/escrow`, `streams`, `portal_token`, `identity`, `test_token`, `test_identity_app`.
- En `deployments/aztec-mainnet.json`, `contracts` está vacío en mainnet: no hay escrow ni stream nuestro desplegado. Además `closedAlpha.enabled` es `false`, `audit` es `null` y la beta cerrada de cUSDC tiene como mucho 100 miembros.

---

## 3. Reglas innegociables

Además de todo `CLAUDE.md`:

1. **Ningún agente mueve valor real.** En mainnet (Aztec Alpha) no se envía, firma ni despliega nada sin la aprobación explícita del operador en el chat, con importe y destino. Toda prueba con dinero va a la red local (sandbox) o a testnet.
2. **No toques** `keys.ts`, `passkey.ts`, la derivación de cuentas ni la firma raíz (PROTOCOLO_MAESTRO §11.1). Si una opción de diseño necesita material de claves nuevo (por ejemplo, una clave de anulación por aplicación fuera del PXE), para y escribe la decisión para el operador en un ADR (§16).
3. **No debilites ningún control.** Mantén `CUSDC_GATES`, los topes por token, `ALPHA_MAX_AMOUNT`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy` y `check:patterns`. Un botón visible no es un pago permitido: la política decide y la interfaz lo explica.
4. **Criptografía propia sin revisión no protege datos de nadie.** El ML-KEM propio, cualquier circuito nuevo y cualquier esquema híbrido nuevo van detrás de un feature flag apagado por defecto en producción hasta que haya una revisión externa firmada. En la interfaz se llaman «experimental». En `/docs/post-quantum` no se marcan `hybrid` hasta que se hayan visto funcionando.
5. **Evidencia o nada.** Cada afirmación del PR, del informe y de la interfaz se clasifica: (a) en producción en Tierra, (b) anunciada, (c) no verificada, (d) propuesta nuestra. Nada de «el primero del mundo» ni «inquebrantable». No hables en nombre de Aztec Labs, la Aztec Foundation, la Ethereum Foundation, XMTP Labs ni human.tech.
6. **BN254 se dice siempre.** Toda prueba UltraHonk (ZKPassport, Aztec y los circuitos nuevos) usa BN254. Toda tarjeta de prueba y toda página que la describa enlaza `/docs/bn254`. El estado de esas capas en el inventario es `classical-weakened`.
7. **Nada sale del dispositivo sin decirlo.** Cada ficha nueva (`docs/plan/fichas/`) dice qué sale del dispositivo y qué ve nuestro servidor. El servidor no ve saldos, notas, documentos ni pruebas en claro: las pruebas viajan dentro de XMTP, cifradas de extremo a extremo.
8. **Texto legal vinculante (OD-8):** solo propuestas de cambio para el abogado y el operador, nunca reescrito en silencio.
9. **Sin supresiones nuevas** (`@ts-nocheck`, `@ts-ignore`, `as any`). Cada clave nueva de ajustes tiene su valor por defecto en `lib/settings/schema.ts`.
10. **Todo lo que llega de otra persona es hostil.** Mensajes `hl.*`, pruebas, memos, nombres, importes y fechas se validan con listas cerradas de valores. Nunca se interpretan como HTML ni como Markdown, y nunca deciden por sí solos que algo está verificado o pagado (§12A).
11. **Interruptor de emergencia para cada función nueva.** Pruebas de atributos, solvencia y sobre post-cuántico tienen su flag en `lib/feature-flags`, que el operador puede apagar sin redeploy, igual que `AZTEC_VALUE_MODE`. Apagarlo nunca deja mensajes ilegibles: el descifrado de `hl.pq` sigue funcionando aunque se dejen de crear sobres nuevos.
12. **Sin rutas de API nuevas salvo necesidad demostrada.** Si una hace falta, usa solo `requireWallet(req)` y `getClientIP(req)`, tiene límite de uso, va en `docs/ROUTES.md` y pasa `check:routes`. Las pruebas, los saldos y las claves no pasan nunca por el servidor.
13. **Ninguna dependencia nueva sin entrada en `docs/SUPPLY_CHAIN.md`:** versión exacta, licencia, mantenedor, estado de auditoría y motivo. Todo se sirve desde nuestro origen; no se carga WASM ni JS desde un CDN.

---

## 4. Arquitectura de conjunto

```
                 ┌──────────────── Dispositivo de quien prueba ────────────────┐
                 │ PXE / private wallet ── notas ── testigos de Merkle          │
                 │ ZKPassport (pasaporte/DNI) ── credencial                     │
                 │ Prover Noir/UltraHonk (WASM, Web Worker, memoria acotada)    │
                 │ Clave X-Wing + ML-DSA del dispositivo (vault local)          │
                 └───────────────┬──────────────────────────────────────────────┘
                                 │ hl.attestation / hl.payment (dentro de MLS)
                                 │ + sobre híbrido hl.pq (Parte D)
                 ┌───────────────▼──────────────── XMTP (E2EE, MLS) ────────────┐
                 └───────────────┬──────────────────────────────────────────────┘
                 ┌───────────────▼──────── Dispositivo de quien verifica ──────┐
                 │ Verificador UltraHonk (WASM) ── vk fijadas por hash          │
                 │ Raíz de estado de Aztec del bloque N (≥2 fuentes)            │
                 │ Contexto: conversación, personas, nonce, caducidad           │
                 └──────────────────────────────────────────────────────────────┘
       Servidor de Ledger Chat: no ve pruebas, saldos ni documentos; solo límites de uso y moderación.
```

Principios:
- **Desafío y respuesta, siempre.** Quien verifica pide (`hl.attestation_request`) con un nonce suyo. Quien prueba responde (`hl.attestation`) atando la prueba a ese nonce, a la conversación y a las dos personas. Una prueba no pedida no se muestra como verificada.
- **Verificación local.** Ninguna API nuestra dice si una prueba es válida.
- **Claves de verificación fijadas.** Cada circuito tiene su `vkHash` en un registro versionado en el repo (`lib/attest/vk-registry.ts`), como `lib/aztec/artifact-pins.ts`. Si llega una vk desconocida, se rechaza.
- **Tamaño de circuito fijo.** El tiempo de prueba no puede filtrar cuántas notas, qué saldo ni qué atributos tiene la persona.

---

## 5. Parte A · Dinero privado directamente en el chat

Rama de trabajo: `claude/private-value-and-pq`, PR «A: pagos privados en el chat». Esta parte va primero porque es lo que el operador echa en falta hoy.

### A.1 Diagnóstico: ¿por qué no se ve?

Antes de cambiar nada, responde con evidencia (capturas en 320 px, 390 px, 768 px y 1440 px, y el código que decide cada caso):

1. ¿Dónde está el punto de entrada a `ZkMoneyModal` en `LedgerChatV2.tsx` y en el compositor? Usa `git grep -n "ZkMoneyModal" -- app components` y lee solo los trozos que necesites. ¿Está oculto tras un menú, un flag, una condición de red o una condición de verificación?
2. Para cada valor que puede devolver `payBlocker` y `saysBlocker`, ¿qué ve la persona? Haz una tabla con el bloqueo, la condición en el código, lo que se ve hoy y lo que debería verse.
3. Comprueba en concreto:
   - el contacto no tiene dirección Aztec fijada (`peer-binding`);
   - la prueba G7 del contacto no verifica ahora;
   - la propia wallet está cerrada o no existe;
   - no hay tokens privados (`NO_PRIVATE_TOKENS_MESSAGE`);
   - la persona no es miembro de la beta de cUSDC o no aceptó el aviso vigente;
   - no hay tope configurado para el token en mainnet;
   - `AZTEC_VALUE_MODE=exits-only`;
   - la red del nodo no coincide con la del build;
   - la conversación es un grupo o una comunidad.
4. Reproduce el flujo del operador en su caso real: un DM entre dos personas verificadas con ZKPassport en Alpha. Anota qué bloqueo aparece.

Escribe el resultado en `docs/audit/VERIFICATION_<fecha>_pagos_chat.md` antes de proponer cambios.

### A.2 Diseño de la experiencia

- **Entrada fija.** En el compositor de un DM hay un botón de valor (icono de moneda en el estilo de `components/ledger-ds`) siempre visible. Lo mismo en el menú «+» y en la ficha del contacto. Con un toque se abre `ZkMoneyModal` con dos pestañas: «Enviar» y «Pedir».
- **Bloqueo convertido en acción.** Si `payBlocker` dice que no, la hoja no desaparece: muestra una sola frase con el motivo y un solo botón para resolverlo. Por ejemplo:
  - «Pídele su dirección privada» → envía `address-request`;
  - «Abre tu wallet privada» → `onOpenWallet`;
  - «Su verificación de dirección ha caducado: pídele que la renueve»;
  - «Los pagos nuevos están en pausa: puedes mover tus propios fondos».
- **Pasos del envío.** Importe → token con su logo oficial (`TokenSelectMark`) → resumen con comisión, quién la paga y aviso de app sin auditar (`AlphaRiskAck`) → «Enviar». Después, `ProvingStatus` («Generando la prueba en tu dispositivo…») con barra de progreso y **sin cifras de tiempo ni de latencia** (decisión 159 y decisión del operador del 29-11-2026).
- **Importe sin errores.** Solo `bigint` en unidades base (`parseUnits`), nunca `number` ni `parseFloat`. Se aceptan coma y punto decimal según el idioma, y se rechazan más decimales de los que tiene el token (USDC: 6). El texto pegado se limpia de espacios y separadores de miles. Si el saldo no alcanza, se dice antes de generar la prueba (`balanceProblem`).
- **Contra estafas.** El resumen muestra el nombre verificado con tick dorado y la huella de la dirección (`useAddressFingerprint`). En el primer pago a un contacto se avisa: «Es tu primer pago a esta persona. Comprueba la huella con ella por otro medio». Una `hl.payment_request` de alguien con quien no tienes una conversación aceptada no muestra el botón «Pagar». Una petición caducada, ya pagada (`paid-requests`) o de otra red se muestra desactivada con el motivo.
- **Tarjeta en el chat.** Se mantiene `hl.payment`: el mensaje lleva el `txHash` y nunca el importe. La tarjeta del pagador lee el importe de su propio historial; la del receptor muestra «Recibido» solo cuando su wallet encuentra la transferencia. Estados: «Enviando», «Enviado», «Recibido», «No encontrado aún» (con reintento) y «Fallido» (con motivo).
- **Pedir dinero.** `hl.payment_request` con importe, nota de hasta 140 caracteres y caducidad. Al pagar desde la tarjeta, el importe y el token llegan fijados (`PayPrefill`).
- **Grupos y comunidades.** No se paga a una dirección escrita a mano en Alpha (regla vigente). Propón en una ficha, sin implementarlo, «pagar a un miembro desde su ficha», que reutilice su dirección fijada y G7.
- **Accesibilidad.** Todo con texto grande, modo oscuro y lector de pantalla. Los importes se leen como «12,50 USDC», no como unidades base.

### A.3 Implementación

1. Añade el punto de entrada siguiendo los patrones de `LedgerChatV2.tsx`, sin reescribirlo: lee bloques de 150 líneas como máximo.
2. Crea `lib/payments/pay-entry.ts`, una función pura `payEntryState(ctx) → { visible: true, enabled, blocker?, action? }` con tests de tabla para cada bloqueo de A.1.
3. Reutiliza `sendDirectPrivatePayment`. No dupliques política: toda decisión de importe, tope o consentimiento vive en `direct-private.ts`.
4. `singleFlight` en el botón «Enviar» para impedir el doble envío. La idempotencia va por `id` del mensaje.
5. Recibos: si el receptor abre la conversación con la wallet cerrada, la tarjeta dice «Abre tu wallet privada para comprobar este pago».
6. Telemetría: ninguna con importes ni direcciones. Solo contadores agregados del tipo `pay_entry_opened` o `pay_blocked{reason}`, si el sistema de analítica actual lo permite sin datos personales.

### A.4 Pruebas de la Parte A

- Unitarias: `pay-entry.test.ts` (cada bloqueo), `payment-message` (parseo, tamaño máximo, versiones desconocidas) y `direct-payment.test.ts` ampliado.
- Integración en red local (sandbox de Aztec): dos cuentas, fijación de direcciones, G7, envío, tarjeta «Enviado» y «Recibido».
- Extremo a extremo en dos navegadores con el workflow `r8-two-browser.yml` ampliado: el pago va del navegador A al B en testnet y las tarjetas cambian de estado.
- Mainnet: **no lo ejecutes.** Prepara el guion paso a paso para que el operador haga él mismo un pago de importe mínimo entre dos personas independientes (nivel 2, PROTOCOLO_MAESTRO §12). Deja la casilla de §17 en «espera al operador».

---

## 6. Parte B · Pruebas de atributos en el chat (ZKPassport)

PR «B: pruebas de atributos». Ficha: `docs/plan/fichas/ATESTACIONES_EN_CHAT.md`.

### B.1 Qué se puede probar

| Afirmación | Fuente | Qué ve quien verifica |
|---|---|---|
| Persona única verificada | Vínculo de personhood existente | «✓ Persona verificada con ZKPassport» |
| Mayor de 18 (o de N años) | Consulta de edad de ZKPassport | «✓ Mayor de 18» |
| Nacionalidad o residencia dentro de un conjunto (UE, EEE, lista) | Consulta de pertenencia de ZKPassport | «✓ Nacionalidad en la UE», sin el país |
| Documento no caducado | Fecha de caducidad ≥ hoy | «✓ Documento en vigor» |

**Revisa la documentación actual del SDK de ZKPassport** antes de fijar la lista: qué consultas admite (rangos de edad, pertenencia a conjuntos, caducidad), cómo ata un `scope` o dominio, qué devuelve como nullifier y cómo se verifica sin servidor. Lo que el SDK no admita no se ofrece.

**No se ofrece nunca:** nombre completo, número de documento, fecha de nacimiento exacta, país exacto (salvo que la persona lo elija), foto ni datos biométricos.

### B.2 Mensajes

```jsonc
// Quien verifica pide:
{ "type": "hl.attestation_request", "version": 1,
  "id": "<8-64 [A-Za-z0-9_-]>",
  "claims": [ { "kind": "age_gte", "value": 18 }, { "kind": "nationality_in", "set": "EU" } ],
  "nonce": "<32 bytes aleatorios, hex>",
  "expiresAt": "<ISO, ≤ 10 min>" }

// Quien prueba responde:
{ "type": "hl.attestation", "version": 1,
  "id": "<id propio>", "requestId": "<id de la petición>",
  "claims": [ ... exactamente las pedidas o un subconjunto ... ],
  "context": { "conversation": "<XMTP conversation id>", "prover": "<inboxId>",
               "verifier": "<inboxId>", "nonce": "<el de la petición>",
               "issuedAt": "<ISO>", "expiresAt": "<ISO>" },
  "proof": { "system": "zkpassport-ultrahonk", "curve": "bn254", "vkHash": "0x…",
             "publicInputs": [ "0x…" ], "bytes": "<base64>" },
  "sig": { "ed25519": "<base64>", "mldsa65": "<base64, Parte D>" } }
```

- El parser nuevo vive en `lib/attest/messages.ts`, con el mismo estilo defensivo que `payment-message.ts`: prefijo exacto, tamaño máximo medido (no inventado) y versión desconocida rechazada.
- `ctxHash = Poseidon2("hl.attestation.v1", conversation, prover, verifier, nonce, expiresAt)`. Usa el Poseidon2 del stack de Aztec/Noir (`lib/aztec/poseidon.ts`); si no es Poseidon2, documenta cuál. Ese hash va como entrada pública o como scope de la prueba, para que no se pueda reutilizar en otro sitio.
- Las afirmaciones se muestran en la conversación como «Prueba recibida». El contenido criptográfico solo se ve en «Detalles».

### B.3 Verificación en el dispositivo de quien pide

La persona que pide puede tener varios dispositivos: puede pedir desde el móvil y abrir la respuesta en el portátil. Por eso la petición se busca en el historial de la propia conversación (el mensaje `hl.attestation_request` con ese `id`, enviado por mi inbox), no solo en una memoria local del dispositivo.

1. El `requestId` existe en esta conversación, lo envió mi inbox (cualquiera de mis instalaciones) y no ha caducado. Se admite un margen de reloj de ±2 min; las fechas que manda el otro solo se usan para rechazar, nunca para aceptar.
2. El `nonce` coincide con el de esa petición y no se ha aceptado antes otra respuesta a la misma petición: la primera válida gana y las siguientes se muestran como «Duplicada». El registro de respuestas aceptadas se guarda en IndexedDB, con poda.
3. El `vkHash` está en el registro fijado.
4. La prueba verifica en el verificador WASM, dentro de un Web Worker y con tiempo máximo.
5. El `prover` es el inbox del otro participante del DM.
6. Si alguna comprobación falla, se muestra «No verificada» con el motivo. Nunca se muestra «verificada» por defecto.

### B.4 Privacidad

- La persona ve, antes de aceptar, la frase exacta que verá el otro («Verá que eres mayor de 18. No verá tu edad ni tu fecha de nacimiento»).
- Tiene un botón «Rechazar» que envía una respuesta neutra («No compartido») o ninguna, a su elección.
- Límite: N peticiones por contacto y día, en el cliente, para evitar el acoso con peticiones. La cifra N es decisión del operador (§16).
- Las pruebas recibidas se guardan solo en el dispositivo y caducan. No van a copias de seguridad sin cifrar (`lib/backup`, `lib/sync`) y se borran al cerrar sesión.
- Solo se pueden pedir pruebas en conversaciones aceptadas, nunca en solicitudes de mensaje de desconocidos. Si bloqueas a alguien, sus peticiones dejan de llegar. «Denunciar» en una petición abusiva usa la moderación existente.
- Las tarjetas `hl.attestation` y `hl.payment` no se pueden reenviar (el reenvío está desactivado en su menú). Al citarlas, la cita muestra solo «Prueba» o «Pago», sin datos.
- Avisos push y vista previa de la lista de chats: un texto genérico («Te han pedido una prueba»), nunca la afirmación ni el importe.
- **Edad mínima:** si la app exige ser mayor de 18 para alguna función, lo decide el operador con el abogado (§16). Este prompt no añade ninguna barrera de edad nueva por su cuenta.

---

## 7. Parte C · Pruebas de solvencia desde la private wallet

PR «C: solvencia». Ficha: `docs/plan/fichas/SOLVENCIA_PRIVADA.md`. **Es la parte más difícil y la que más puede sorprender técnicamente.** Va en tres fases, y no pases a la siguiente sin la anterior.

### C.0 Fase de investigación (obligatoria y sin código de producto)

Escribe `docs/ADR/ADR-solvencia-privada.md` (con el formato y la numeración de los ADR que ya hay en esa carpeta) con estas opciones, cada una con diagrama, entradas públicas y privadas, quién genera los testigos, qué material de claves necesita, coste estimado en restricciones o puertas, coste en móvil y riesgos:

1. **Circuito Noir independiente sobre notas del token.** Demuestra que conoces K notas (K fijo, por ejemplo 8 o 16, con notas de relleno de valor 0) que están en el árbol de notas del bloque N, que no están anuladas en ese bloque, que son del token T y del propietario P, y que su suma es ≥ X. **Problema que debes resolver o descartar:** para demostrar que no están anuladas hace falta calcular el nullifier, y en Aztec el nullifier usa una clave secreta de anulación por aplicación (`nsk_app`) que el PXE solo entrega al contrato del token. Explica con el código y la documentación actual de Aztec si se puede obtener sin tocar la derivación de cuentas. Si no se puede, esta opción se para y pasa a §16.
2. **Prueba dentro de Aztec con historial de bloques.** Investiga las utilidades de historial de `aztec-nr` (inclusión de notas y no anulación contra la cabecera de un bloque pasado) y si una función privada de un contrato propio puede usarlas sobre notas de otro contrato. Probablemente no, porque las notas están aisladas por contrato. Demuéstralo con un test TXE en vez de suponerlo.
3. **Proof-Carrying Data jerárquico.** Lee y reproduce el preprint IACR ePrint 2026/874, «Hybrid PoA on Aztec: Proof of Asset Ownership over Public and Private Balances via Hierarchical Proof-Carrying Data», implementado en Noir con UltraHonk. Evalúa si su construcción resuelve el problema de la opción 1 y qué coste tiene en móvil. Cítalo bien y no copies código sin licencia compatible.
4. **Saldo bloqueado en un contrato propio (escrow).** La persona mueve X a una nota de un contrato `SolvencyVault` (partiendo de `contracts/aztec/escrow`). La prueba demuestra que tiene una nota sin gastar de ese contrato con valor ≥ umbral. Es lo más sencillo de demostrar y lo más honesto para comercio entre personas, porque el dinero sigue ahí mientras dure el bloqueo. Exige desplegar un contrato: **solo en testnet**. En mainnet necesita al operador, el preflight y, según `deployments/aztec-mainnet.json`, auditoría.
5. **Descartada salvo como dato sin garantía:** mostrar el resultado de simular `balance_of_private`. No es una prueba para terceros; si se usa, la interfaz dice «Declarado, no demostrado».

El ADR termina con una recomendación argumentada, las decisiones que tiene que tomar el operador y un plan para la opción elegida.

### C.1 Especificación del circuito (para la opción elegida)

Escríbela en `circuits/solvency_v1/README.md` antes de escribir el `main.nr`:

- **Entradas públicas:** `threshold` (unidades base), `token` (dirección del contrato), `block_number`, `state_root` (la raíz que corresponda: árbol de notas o archivo), `ctx_hash` (de B.2), `owner_commit` y `version`.
- **Entradas privadas:** K notas (valor, propietario, aleatoriedad, nonce), sus caminos de Merkle, las pruebas de no anulación y el material que pida la opción elegida.
- **Restricciones:**
  - cada nota real está incluida en el árbol de la raíz pública;
  - cada nota real no está anulada;
  - todas son del token T;
  - todas son del mismo propietario, y ese propietario abre `owner_commit`;
  - no hay notas repetidas (todos los nullifiers son distintos);
  - las notas de relleno tienen valor 0 y no se comprueban como incluidas, mediante un selector;
  - la suma no desborda (comprobación de rango sobre cada valor y sobre la suma);
  - suma ≥ `threshold`.
- **Propietario y privacidad.** En un DM, el otro ya conoce la dirección Aztec fijada (`peer-binding`). Entonces `owner_commit` puede ser esa dirección, y el verificador comprueba que coincide con la que tiene fijada. Esto no revela nada nuevo. En cualquier otro contexto, `owner_commit = Poseidon2(address, ctx_hash)`, para que no se pueda enlazar entre conversaciones.
- **Preparado para el cambio de Aztec.** Aztec dejará BN254 y pasará a pruebas basadas en hashes, con objetivo a finales de 2027. El circuito se escribe en Noir puro, sin primitivas atadas a BN254: nada de operaciones sobre Grumpkin ni de suposiciones sobre KZG. El hash del árbol, el formato de nota y el de nullifier van en un módulo `aztec_state_v6` intercambiable. Escribe en el ADR qué habría que cambiar cuando Aztec cambie esas piezas, y un test que falle si el circuito importa algo específico del backend.
- **K fijo.** Un K mayor permite más notas, pero aumenta el tiempo. Mide K = 4, 8 y 16 en los dispositivos de §11 y propón uno. Si la persona tiene más notas que K, la wallet ofrece primero juntar notas (una transferencia a sí misma). Eso es un movimiento de valor: en mainnet, solo con la confirmación explícita de la propia persona.

### C.2 Frescura y raíz de estado

- La prueba dice «tenía ≥ X en el bloque N», no «tiene ≥ X ahora». La tarjeta lo dice con esas palabras y muestra la antigüedad («hace 3 min»).
- Quien verifica obtiene la raíz del bloque N de al menos dos fuentes independientes (el nodo configurado y otro, o el contrato del rollup en L1 si da esa raíz), y rechaza la prueba si no coinciden. Investiga qué raíz está autenticada en L1 y cuál solo en L2; documéntalo en el ADR.
- Antigüedad máxima aceptada: configurable, con un valor por defecto propuesto en el ADR (por ejemplo, 20 bloques). Pasado ese límite: «Prueba antigua».
- Para acuerdos de comercio, la opción 4 (saldo bloqueado hasta una fecha) es la que da garantía hasta esa fecha. La tarjeta lo distingue: «Fondos bloqueados hasta el 24-12» frente a «Saldo en el bloque N».

### C.3 Ataques y defensas

| Ataque | Defensa |
|---|---|
| Búsqueda binaria del saldo pidiendo umbrales distintos | Umbrales solo de una escalera fija (por ejemplo 10, 100, 1.000, 10.000, en la unidad del token), límite de peticiones por contacto y día, y aviso a la persona: «Ya ha pedido 3 pruebas de saldo hoy» |
| Reenviar la prueba a un tercero | `ctx_hash` con conversación, personas, nonce y caducidad |
| Usar la misma nota dos veces para inflar la suma | Nullifiers distintos dentro del circuito |
| Desbordamiento del cuerpo finito | Rango de 128 bits sobre cada valor y sobre la suma |
| Saber cuántas notas tienes por el tiempo de prueba | K fijo y relleno |
| Gastar justo después de probar | Se dice en la tarjeta; para garantías, opción 4 |
| Raíz falsa de un nodo malicioso | Dos fuentes independientes como mínimo, más L1 si es posible |
| vk cambiada | `vkHash` fijado en el registro versionado |
| BN254 debilitada (aviso de la EF) | Estado `classical-weakened`, enlace a `/docs/bn254` y línea de investigación PQ (D.7) |
| Hacer pruebas sin consentimiento | Cada prueba exige confirmación de la persona, sin respuesta automática |

### C.4 Producto

- En la private wallet, una acción nueva: «Demostrar saldo». El diseño y las animaciones de la private wallet no se tocan; solo se añade una entrada siguiendo `NORMA.md`.
- En el chat, la pestaña «Pedir» de `ZkMoneyModal` tiene «Pedir prueba de saldo» con la escalera de umbrales y el token.
- La tarjeta recibida muestra «✓ Tiene al menos 1.000 USDC · bloque 1.234.567 · hace 2 min», con «Detalles» para el sistema de prueba, el `vkHash`, las fuentes de la raíz y el aviso BN254.
- **Prueba combinada.** «Persona única + mayor de 18 + residente en la UE + ≥ 1.000 USDC» en una sola respuesta, con dos pruebas (ZKPassport y solvencia) atadas al mismo `ctx_hash` y al mismo propietario. Investiga en el ADR si la agregación recursiva (una sola prueba UltraHonk que verifica las dos) es viable en móvil. Si no lo es, van dos pruebas en el mismo mensaje.
- **Verificador en L1: aplazado.** Un verificador en Solidity de UltraHonk depende de los precompilados BN254 de Ethereum. La Ethereum Foundation pide tratar esa curva como insegura y Aztec la va a abandonar, así que desplegarlo ahora iría en contra de los dos. Queda como pregunta en el ADR: se retoma cuando Aztec elija su sistema de pruebas post-cuántico, con la verificación que Ethereum ofrezca entonces. No se despliega nada en Sepolia ni en mainnet en esta ronda.

### C.5 Pruebas de la Parte C

- Tests Noir (`nargo test`): casos válidos, umbral exacto, suma uno por debajo, nota duplicada, nota anulada, nota de otro token, nota de otro propietario, desbordamiento, relleno mal formado y raíz equivocada.
- Fuzz de entradas públicas y de bytes de prueba en el verificador TS: nunca acepta lo que no debe.
- Tests de propiedad: para notas aleatorias, la prueba verifica si y solo si la suma ≥ umbral.
- TXE o red local: flujo completo con notas reales de un token de prueba (`contracts/aztec/test_token`).
- Dos navegadores en testnet: A pide, B prueba y A verifica.
- Rendimiento: §11.

---

## 8. Parte D · Ledger Chat post-cuántico

PR «D: post-cuántico». Ficha: `docs/plan/fichas/POSTCUANTICO.md`. Todo detrás del flag `pq.experimental`, apagado por defecto en producción.

### D.1 Inventario primero

Actualiza `lib/security/post-quantum.ts` (con `PQ_INVENTORY_DATE` nuevo) y el test de afirmaciones para que cada capa nueva aparezca con su estado real:

- mensajes con sobre híbrido (D.3): `classical-harvestable` hasta que el flag esté activo y verificado en producción; después, `hybrid`;
- firmas de objetos de Ledger Chat (D.5);
- vault de claves del dispositivo (D.4);
- pruebas de atributos y de solvencia: `classical-weakened`;
- pagos en Aztec: lo que diga Aztec, con su fuente.

### D.2 Qué biblioteca

- Decide entre `lib/crypto/ml-kem/ml-kem-768.ts` (propio, sin revisión externa) y una biblioteca mantenida y revisada (por ejemplo `@noble/post-quantum` para ML-KEM y ML-DSA; comprueba su estado de auditoría actual y su versión). Escribe la decisión en un ADR.
- Regla: **en producción, solo una implementación con revisión externa.** El ML-KEM propio puede quedarse como vector de pruebas cruzadas (los dos tienen que dar el mismo resultado con las mismas semillas).
- Para X-Wing usa el draft que ya usa XMTP (`XWING_MLKEM_768_DRAFT_6`) o la versión publicada del IETF, si existe ya. Fija la versión y prueba con sus vectores oficiales.
- Tamaños de referencia (compruébalos con los vectores): ML-KEM-768 tiene clave pública de 1.184 bytes y texto cifrado de 1.088; X-Wing, 1.216 y 1.120; ML-DSA-65, clave pública de 1.952 bytes y firma de 3.309.

### D.3 Sobre híbrido para el contenido de los DM

Objetivo: aunque alguien rompa en el futuro la parte clásica de MLS (actualizaciones de claves con X25519), el contenido grabado hoy no se lee.

1. **Anuncio de capacidad.** Cada dispositivo publica en la conversación un `hl.pq_key`: su clave pública X-Wing, firmada con su clave de instalación de XMTP y con ML-DSA-65 (D.5). Caduca a los 30 días.
2. **Acuerdo.** Cuando los dos lados han anunciado, el que inicia encapsula a la clave del otro, `(ct, ss) = XWing.Encaps(pk_peer)`, y envía `hl.pq_init { ct, epoch, transcriptHash }`.
3. **Clave de conversación.** `K_pq = HKDF-SHA-256(ikm = ss ‖ mls_secret, salt = transcriptHash, info = "hl.pq.v1")`. Aquí `mls_secret` es un secreto exportado por MLS para la época actual, si el SDK de XMTP lo expone (búscalo: `export_secret` o el equivalente en `@xmtp/wasm-bindings`). Si no lo expone, `K_pq` sale solo de `ss`: el sobre sigue cifrando dentro de MLS, así que la confidencialidad nunca es peor que hoy. Documéntalo.
4. **Mensajes, con una cadena por emisor.** Una misma persona puede escribir a la vez desde el móvil y el portátil. Si los dos usaran la misma clave y el mismo contador, se reutilizaría un nonce y el cifrado quedaría roto. Por eso cada instalación tiene su propia cadena: `CK_0 = HKDF(K_pq, info = "hl.pq.chain" ‖ installationId)`; para cada mensaje, `K_msg = HKDF(CK_i, "msg")` y `CK_{i+1} = HKDF(CK_i, "chain")`. La clave anterior se borra en cuanto se usa. El cifrado es `AEAD(K_msg, nonce, contenido, ad = "hl.pq.v1" ‖ conversation ‖ installationId ‖ i ‖ epoch)`. AEAD: XChaCha20-Poly1305 (nonce aleatorio de 192 bits, sin riesgo de colisión) o AES-256-GCM con nonce derivado; elige uno y justifícalo. Prueba que dos instalaciones del mismo inbox enviando a la vez nunca producen el mismo par (clave, nonce).
   - **Mensajes desordenados o perdidos.** Se guardan como mucho 1.000 claves saltadas por cadena (como `MAX_SKIP` en Signal), durante 7 días como máximo. Un mensaje que exige saltar más se rechaza: así nadie puede agotar memoria o CPU con un contador enorme.
   - **Claves en reposo.** Las claves secretas X-Wing y ML-DSA y las cadenas se guardan cifradas con la clave del vault del dispositivo (`device-key-vault`), nunca en claro en IndexedDB ni en `localStorage`. Se borran al cerrar sesión o al retirar el dispositivo.
5. **Renovación.** Nuevo `hl.pq_init` cada 24 h, cada 1.000 mensajes o con cada dispositivo nuevo o retirado.
6. **Contra la degradación.** Cuando una conversación tiene PQ activo, se fija `pqRequired`. Si después llega un mensaje sin sobre, se muestra un aviso («Este mensaje no lleva la protección post-cuántica») y no se trata como normal.
7. **Varios dispositivos.** Una encapsulación por instalación del otro. El coste crece con el número de dispositivos: mídelo. En grupos y comunidades no se activa en esta ronda (O(n)); queda como investigación junto al borrador de MLS post-cuántico del IETF.
8. **Compatibilidad.** Las versiones antiguas de la app que no conozcan `hl.pq` ven «Mensaje protegido: actualiza Ledger Chat» y no el texto. Por eso el flag se activa por conversación y solo cuando los dos lados lo anuncian.
9. **Rendimiento.** Medido en los dispositivos de §11. Objetivo: menos de 5 ms por mensaje en el Samsung de gama baja, y menos de 50 ms por `hl.pq_init`.
10. **Pruebas.** Vectores conocidos, ida y vuelta, mensaje cambiado (falla), reordenación, mensaje repetido (rechazado), degradación, rotación, dispositivo retirado (no descifra lo nuevo) y borrado de claves viejas comprobado.

### D.4 Vault de claves del dispositivo

Revisa `lib/xmtp/device-key-vault.ts` y `lib/xmtp/db-key.ts`. Si alguna copia de claves sale del dispositivo (vinculación de dispositivos aprobada desde el otro dispositivo, decisión del 29-11-2026), propón protegerla con X-Wing en vez de solo X25519. No cambies el flujo de vinculación sin la aprobación del operador: escríbelo como propuesta en la ficha.

### D.5 Firmas híbridas en lo que firma Ledger Chat

Los objetos que firma Ledger Chat (`hl.pq_key`, `hl.attestation`, la vinculación de direcciones de `peer-binding` si la firma la app) llevan la firma Ed25519 y además ML-DSA-65. Un verificador nuevo exige las dos; uno antiguo, la clásica. Las firmas de XMTP y las de las cuentas de Aztec no son nuestras: no se tocan. Se apuntan en el inventario con su propietario.

### D.6 Lo que depende de otros

- XMTP: sigue el borrador de MLS post-cuántico del IETF y el trabajo de Cryspen sobre OpenMLS post-cuántico. Abre una issue en el repo de XMTP solo si el operador lo aprueba, aportando benchmarks en móviles de gama baja.
- Aztec: objetivo de PQ completo a finales de 2027, sobre criptografía basada en hashes, y ML-KEM-768 próximamente en la red actual (§1). Cuando Aztec publique su cambio de ML-KEM-768 para la entrega de notas, se actualiza el PXE con su versión oficial: no se adelanta nada propio en la wallet. Mientras tanto, solo inventario y `/docs/post-quantum`, con la fecha y la fuente de cada anuncio.
- Ethereum: firmas de cuentas y L1 fuera de nuestro control; se apunta.

### D.7 Investigación: pruebas ZK sin curvas elípticas

Fuera del producto, en `research/pq-zk/` (con `README` propio y excluido de `tsconfig.json`, del build de Next, de `.railwayignore` y del `Dockerfile`, para que no llegue nunca a producción), con las conclusiones escritas en `docs/research/`:

- Reimplementa el circuito de solvencia (versión simplificada: inclusión en Merkle con Poseidon2 + suma ≥ umbral) en un sistema basado en hashes (tipo STARK, FRI). Elige uno maduro y con licencia compatible; justifica la elección.
- Mide, en los mismos dispositivos, el tiempo de prueba, la memoria, el tamaño de la prueba y el tiempo de verificación. Compáralo con UltraHonk.
- Conclusión honesta: qué haría falta para que Aztec o ZKPassport usaran algo así, y qué coste tendría en móvil.
- Nada de esto llega a la app en esta ronda.

---

## 9. Parte E · Paquete de investigación y demo

PR «E: investigación». Es lo que puede hacer que gente de Ethereum y de Aztec lo mire con atención, siempre que sea reproducible y no exagere.

1. **Código abierto.** `circuits/solvency_v1`, `lib/attest`, el sobre `hl.pq` y los benchmarks, con licencia MIT/Apache como el resto del repo, `README` y `nargo test` en verde en CI.
2. **Benchmarks reproducibles.** `perf/zk/` con un script que mide en navegador real (Playwright) y publica una tabla. Para cada dispositivo (§11): tiempo de prueba, pico de memoria, tamaño, verificación y batería por 10 pruebas si se puede medir. Incluye versión del navegador, de `bb.js` y de Noir, y el commit.
3. **Informe de seguridad.** `docs/research/AMENAZAS_SOLVENCIA_Y_PQ.md` con el modelo de amenazas de C.3 y D.3, supuestos, lo que no se protege y preguntas abiertas.
4. **Borrador de artículo.** `docs/research/paper/` en LaTeX o Markdown, titulado de forma neutra, por ejemplo «Private solvency and attribute proofs inside an end-to-end encrypted messenger, with a hybrid post-quantum layer: design and measurements on low-end phones». Secciones: introducción, trabajo relacionado (con citas reales comprobadas, incluido ePrint 2026/874 y el trabajo sobre MLS post-cuántico), modelo, construcción, seguridad (argumentos, sin pruebas formales que no se hayan hecho), implementación, evaluación, limitaciones (BN254, sin auditoría) y conclusión. **No se envía a ningún sitio sin el operador.**
5. **Demo de 90 segundos.** Guion para grabar con dos móviles reales (iPhone 16e y Redmi Note 13 Pro): pedir prueba → aceptar → verificada → pagar desde el chat → recibido, más un plano de `/docs/post-quantum`. Sin cifras inventadas: lo que se ve en pantalla es lo que pasa.
6. **Lo que no se hace:** anunciar nada en nombre de Aztec o de la Ethereum Foundation, decir «auditado» o decir «primero del mundo». Cada afirmación lleva su clase (a) a (d).
7. **Preguntas para Aztec Labs.** Prepáralas para que el operador las envíe, por el foro de Aztec como `docs/AZTEC_FORUM_POST_FINAL.md` o por su contacto directo, y apúntalas en `docs/AZTEC_DECISIONS.md` con sus respuestas cuando lleguen. No construyas C.1 hasta tener respuesta a la primera, o hasta que el ADR elija una opción que no dependa de ella.
   1. ¿Cuál es la forma recomendada de demostrar «tengo al menos X de un token en notas privadas» a un tercero, fuera del contrato del token? ¿Se puede obtener la clave de anulación por aplicación del token desde el PXE de forma soportada, o hay que hacerlo con un contrato o una utilidad de historial?
   2. ¿Qué raíz de estado de un bloque está autenticada en L1 y cuál recomiendan que use un verificador fuera de la cadena?
   3. ¿Cuándo y cómo llegará ML-KEM-768 a la entrega de notas y al PXE? ¿Afectará al formato de las notas o de los nullifiers?
   4. ¿Los circuitos Noir de hoy podrán compilarse para el sistema de pruebas post-cuántico sin reescribirse? ¿Qué primitivas conviene evitar ya?
   5. ¿Les parece bien que una app cite su hoja de ruta post-cuántica en su documentación, y con qué fórmula?

---

## 10. Textos de la interfaz (tono serio, ES y EN)

Revísalos con `check:copy`. Ejemplos:

- Botón: «Enviar dinero privado» / «Send private money».
- Bloqueo: «Para pagar a Ana necesitas su dirección privada. ¿Se la pedimos?» / «To pay Ana you need her private address. Ask for it?»
- Petición de prueba: «Ana te pide demostrar que eres mayor de 18. Verá solo eso: ni tu edad ni tu fecha de nacimiento.»
- Solvencia: «Ana te pide demostrar que tienes al menos 1.000 USDC. Verá solo eso, en el bloque actual. No verá tu saldo ni tus movimientos.»
- Tarjeta: «✓ Tiene al menos 1.000 USDC · bloque 1.234.567 · hace 2 min» con la línea secundaria «Prueba verificada en este dispositivo».
- Aviso BN254 en «Detalles»: «Esta prueba usa la curva BN254. La Ethereum Foundation recomendó el 6-12-2026 tratarla como insegura. Qué significa: /docs/bn254.»
- PQ: «Protección post-cuántica (experimental) activa en esta conversación» / «Post-quantum protection (experimental) on in this chat».

---

## 11. Rendimiento y dispositivos

Dispositivos del operador: iPhone 16e, Redmi Note 13 Pro 4G, un Samsung Galaxy de gama baja y dos portátiles ASUS gaming. En la sandbox, usa además emulación de CPU lenta (×4 y ×6) en Chromium.

| Operación | Objetivo en Samsung de gama baja | Medir también |
|---|---|---|
| Prueba de atributos (ZKPassport) | lo que dé el SDK; mídelo | memoria pico |
| Prueba de solvencia, K = 8 | < 15 s, < 1 GB de memoria | K = 4 y 16 |
| Verificación de una prueba | < 1 s | — |
| Pago privado desde el chat | igual que desde la wallet | — |
| Sobre `hl.pq` por mensaje | < 5 ms | — |
| `hl.pq_init` | < 50 ms | con 3 dispositivos |

Mide cada operación en el navegador y en la app de Capacitor del mismo dispositivo: WKWebView en iOS tiene un límite de memoria distinto al de Safari. Estas cifras son para los benchmarks y el informe; en la interfaz no se enseñan tiempos (§5 A.2).

Si un objetivo no se cumple, no se baja la seguridad: se dice, se propone una alternativa (K menor, prueba en el portátil vinculado, agregación) y se deja la decisión en §16. La prueba corre en un Web Worker, con `ProvingMemoryNote` si la memoria es justa, y se puede cancelar.

---

## 12. Modelo de amenazas resumido

- **Servidor de Ledger Chat comprometido:** no ve pruebas ni saldos (van por XMTP con E2EE). Puede negar el servicio, pero no fabricar una prueba válida.
- **Nodo de Aztec malicioso:** puede mentir sobre la raíz → dos fuentes como mínimo y L1 si es posible.
- **Contacto curioso:** solo aprende lo que la persona aceptó revelar. Defensa contra la búsqueda binaria (C.3).
- **Contacto que reenvía:** la prueba está atada al contexto.
- **Atacante cuántico futuro con grabaciones de hoy:** el sobre `hl.pq` y los Welcome de XMTP con X-Wing protegen el contenido. Las firmas y las pruebas sobre curvas elípticas no se pueden grabar ahora para falsificarlas después, pero sí falsificarse el día en que exista ese ordenador → D.7.
- **Atacante clásico contra BN254:** riesgo comunicado; las pruebas de solvencia son señales, no garantías de custodia; los topes de pago siguen.
- **Dispositivo robado:** el vault de claves y el bloqueo de la app (existentes) protegen; las pruebas guardadas caducan.

---

## 12A. Seguridad transversal (cada punto con su test)

**Entrada hostil y XSS**
- Cada parser `hl.*` tiene prefijo exacto, `version` conocida, tamaño máximo medido, campos con expresiones regulares cerradas y claves desconocidas rechazadas. Si un parser falla, el mensaje se muestra como texto plano escapado y nunca como tarjeta.
- Memos, nombres y símbolos se renderizan como texto de React, sin `dangerouslySetInnerHTML` ni Markdown. Se eliminan los caracteres de control bidireccionales (U+202A a U+202E y U+2066 a U+2069) y los de ancho cero en importes y símbolos. Un símbolo que imite otro con letras de otro alfabeto (por ejemplo «UЅDC» con una letra cirílica) se rechaza: el token se identifica por dirección, nunca por símbolo.
- Fuzz de cada parser con entradas aleatorias y con un corpus de cadenas peligrosas: JSON enorme, anidado, con `__proto__` o `constructor`, números gigantes, Unicode raro. Ningún parser modifica prototipos ni lanza una excepción sin capturar.

**Denegación de servicio**
- Las pruebas recibidas se verifican cuando la tarjeta se ve, no al llegar. Hay una sola cola de verificación (concurrencia 1), con tiempo máximo por prueba y presupuesto por contacto (por ejemplo, 10 verificaciones por contacto y hora; las demás quedan en «Pendiente: toca para verificar»).
- Generar una prueba nunca bloquea la interfaz: Web Worker, cancelable, con memoria comprobada antes de empezar (`ProvingMemoryNote`).
- Las cadenas de claves PQ tienen límite de claves saltadas (D.3).

**Secretos**
- Testigos, notas, claves y bytes de prueba no se escriben nunca en `console`, `logger.ts`, analítica, informes de errores ni en el servidor. Hay un test que recorre los transportes de logs con datos marcados y falla si aparecen.
- Las variables con secretos se sobrescriben al terminar cuando el tipo lo permite (`Uint8Array.fill(0)`). Dónde JavaScript no lo garantiza, se documenta.
- Ningún secreto en URL, query string ni `postMessage` hacia otro origen.

**Cadena de suministro**
- Circuitos nuevos compilados con versión de `nargo` fija; CI recompila y comprueba que el hash del artefacto y el `vkHash` coinciden con los fijados. Se amplía `check:artifacts` y `docs/VK_MONITORING.md`.
- `bb.js`, `noir_js` y las bibliotecas PQ, con versión exacta en `package-lock.json`, servidas desde nuestro origen y cubiertas por `verify:integrity`.
- La CSP no se relaja más allá de `wasm-unsafe-eval`, que ya existe. Si el Worker necesita algo nuevo, se justifica y se prueba en `csp-wasm.test.ts`.

**Aislamiento y navegador**
- Si el prover multihilo necesita COOP/COEP, comprueba antes que no rompe nada que dependa de otros orígenes (ZKPassport, imágenes, llamadas, WalletConnect). Si rompe algo, se usa el prover de un solo hilo y se dice en los benchmarks.
- Prueba en Capacitor (WKWebView y Android WebView), Safari iOS, Chrome Android, Chrome, Firefox y Edge de escritorio, y Electron.

**Coherencia de estado**
- Doble toque, doble pestaña o doble dispositivo no generan dos pagos ni dos pruebas (`singleFlight`, `tab-presence`, idempotencia por `id`).
- Si la app se cierra o pasa a segundo plano a mitad de una prueba o de un pago, al volver se ve el estado real (consultando la wallet), nunca «Enviado» sin `txHash`. Durante la prueba se pide Wake Lock donde exista.
- Mensajes con temporizador de desaparición: `hl.payment` ya va sin temporizador. Decide y prueba qué pasa con `hl.attestation` (propuesta: sigue el temporizador de la conversación).

**Incidentes**
- Añade a `docs/INCIDENT_RESPONSE.md` qué hacer si se descubre un fallo en un circuito, en el verificador o en el sobre PQ: apagar el flag, invalidar el `vkHash` en el registro, avisar a los miembros y publicar el postmortem en `docs/postmortems`.
- Propón (sin publicarla) la ampliación del alcance de `docs/BUG_BOUNTY.md` a los circuitos y al sobre PQ.

**Privacidad y legal**
- Borrador de evaluación de impacto (RGPD) en `docs/privacy/` para las pruebas de atributos y de solvencia: qué datos, dónde se procesan (en el dispositivo), quién los ve y cuánto tiempo se guardan. El texto de la política de privacidad solo como propuesta para el abogado y el operador (OD-8).

---

## 12B. Cero fallos de visualización (lista de comprobación)

Cada pantalla y tarjeta nueva o tocada (botón de valor, `ZkMoneyModal` con sus dos pestañas, hoja de bloqueo, petición y respuesta de prueba, tarjetas de prueba y de pago con todos sus estados, «Demostrar saldo» en la wallet, aviso PQ y página `/docs/post-quantum`) se comprueba así. Captura de cada combinación en `docs/evidence/` y test de regresión visual con Playwright.

**Tamaños y orientación**
- Anchos 320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440 y 1920 px, en vertical y horizontal.
- Zoom del navegador al 200 %, texto del sistema al máximo (Dynamic Type XXL en iOS, escala de fuente 2,0 en Android) y modo claro y oscuro.

**Bordes del dispositivo**
- `env(safe-area-inset-*)` para la muesca, la Dynamic Island, el indicador de inicio y la barra de gestos de Android.
- Alturas con `dvh` y no `100vh`.
- Con el teclado abierto en iOS y Android (`visualViewport`), el campo de importe y el botón «Enviar» siguen visibles y no quedan bajo el teclado ni bajo el dock (`CrystalNavBar`).

**Hojas inferiores**
- Altura máxima con desplazamiento interno y el fondo bloqueado.
- Foco atrapado dentro de la hoja.
- Se cierran con Esc, con el gesto atrás de iOS y con el botón atrás de Android, que cierra la hoja, no la app.
- Ningún `z-index` queda por debajo del dock, los toasts o los menús.

**Contenido extremo**
- Importes de 39 dígitos, símbolos de 12 caracteres, nombres largos, con emojis o en alfabetos de derecha a izquierda, y memos de 140 caracteres sin espacios.
- Truncado con puntos suspensivos y el valor completo en «Detalles».
- Cifras con `tabular-nums`.
- Nada se sale, se superpone ni se corta.

**Estados**
- Cargando (esqueleto sin saltos de diseño), vacío, sin conexión, error con motivo y acción, éxito, caducada, duplicada, no verificada y en pausa (exits-only).
- Al cambiar de estado, la tarjeta no salta de tamaño (CLS ≈ 0).

**Liquid glass**
- Contraste WCAG AA (4,5:1 en texto) sobre cualquier fondo.
- Con «reducir transparencia» activo, fondo sólido.
- Con «reducir movimiento», sin animaciones.
- En el Samsung de gama baja, `backdrop-filter` medido; si baja de 50 fps, versión sin desenfoque.
- La private wallet y el ID card dorado, intactos.

**Logos y vistas previas**
- Logos oficiales de ETH, USDC, USDT y DAI en SVG, nítidos a 1×, 2× y 3×, con el tamaño y el espacio de `TokenLogo`.
- Lista de chats, citas, respuestas y avisos push muestran un texto legible para cada tipo nuevo, nunca JSON.

**Idiomas y accesibilidad**
- Todos los textos nuevos en todos los idiomas de `lib/i18n`, sin cadenas fijas en el código. Si algún idioma es de derecha a izquierda, diseño espejado.
- Lectores de pantalla (VoiceOver y TalkBack): cada botón con nombre, cada estado anunciado y los importes leídos como cantidades.

**Herramientas**
- `check:chrome`, `lighthouserc.mobile.json` (Lighthouse móvil sin regresiones) y revisión manual en los dispositivos reales del operador antes de dar una parte por terminada.

---

## 13. Pruebas y gates antes de cada PR

1. Tests dirigidos de la parte (Vitest con `--reporter=dot`, `nargo test`, TXE). Solo líneas de fallo en el contexto.
2. Al final de cada parte, una sola vez:
   - `tsc --noEmit` (en la sandbox Linux, `node node_modules/typescript/bin/tsc`), `eslint` y `next build`;
   - `check:copy`, `check:patterns`, `check:routes`, `check:traceability`, `check:artifacts` y `check:chrome`;
   - `verify:integrity`, `test:crypto` y los tests de seguridad de `test:massive` que toquen la parte;
   - la lista de §12A y la de §12B.
3. PROTOCOLO_MAESTRO §8: gates de `MASTER_PROMPT_5_ESTRELLAS` Parte VII, matriz de flujos §6, casos límite y extremo a extremo.
4. Informe `docs/audit/VERIFICATION_<fecha>.md` con evidencia por cada frase F1 a F6 y su clase (a) a (d).
5. Capturas en 320, 390, 768 y 1440 px, en claro y oscuro, con texto grande.
6. `git diff --stat` revisado: ningún archivo protegido tocado (`keys.ts`, `passkey.ts`, `deployments/aztec-mainnet.json` salvo que el operador lo pida, `lib/docs/pages/legal.ts`).

---

## 14. Orden de trabajo y commits

1. A.1 diagnóstico → informe.
2. A.2 a A.4 → PR A.
3. C.0 ADR (en paralelo con B, porque B y C comparten `lib/attest`).
4. B completo → PR B.
5. C.1 a C.5 según la opción que apruebe el operador → PR C.
6. D.1 y D.2 → D.3 a D.5 detrás del flag → PR D.
7. D.7 y E → PR E.

Commits pequeños con mensajes claros, por ejemplo `feat(pay): entrada fija de pago privado en DM`, `test(attest): nonce reutilizado rechazado` o `docs(pq): inventario 2026-12`. Actualiza `EXECUTION_LEDGER.md` una vez, justo antes del commit final de la sesión.

---

## 15. Definición de terminado

Una parte está terminada cuando sus frases F tienen evidencia, sus tests están en verde, el informe existe, `/docs` dice lo que el código hace y el operador tiene en §16 todas las decisiones que le tocan, escritas para decidir en un minuto.

---

## 16. Decisiones que esperan al operador

Prepáralas con opciones, consecuencias y cómo revertir cada una, como en `docs/beta/BN254_DECISION_2026-12.md`:

1. Prueba de pago de nivel 2 en mainnet entre dos personas independientes: importe, token y quién.
2. Opción de solvencia (C.0, de 1 a 4) y, si hace falta, el material de claves que exige.
3. Despliegue de `SolvencyVault` en testnet y, más adelante, en mainnet (con preflight y auditoría).
4. Escalera de umbrales y límite de peticiones de prueba por contacto y día.
5. Biblioteca post-cuántica para producción y cuándo activar `pq.experimental` para todos.
6. Cambios en la vinculación de dispositivos (D.4).
7. Enviar las preguntas de E.7 a Aztec Labs, y por qué canal.
8. Publicación del artículo (ePrint) y del vídeo, y a quién se le enseña antes.
9. Cualquier texto legal o de privacidad que cambie (OD-8, con el abogado), incluida la evaluación de impacto de §12A.
10. Si alguna función de prueba o de pago exige ser mayor de 18 (con el abogado).
11. Qué pasa con `hl.attestation` en conversaciones con temporizador de desaparición.
12. Activar COOP/COEP para el prover multihilo, si rompe algo de otro origen.
13. Ampliar el alcance del bug bounty a circuitos y sobre PQ.

Escribe todas en `docs/PENDING_OPERATOR.md`, con enlace a su ADR o ficha.

---

## 17. Estado (se rellena al trabajar)

| Parte | Estado | PR | Evidencia | Notas |
|---|---|---|---|---|
| A.1 Diagnóstico | pendiente | — | — | — |
| A Pagos en el chat | pendiente | — | — | Mainnet: espera al operador |
| B Atributos | pendiente | — | — | — |
| C.0 ADR solvencia | pendiente | — | — | — |
| C Solvencia | pendiente | — | — | Depende de la decisión 2 |
| D Post-cuántico | pendiente | — | — | Flag apagado |
| D.7 PQ-ZK | pendiente | — | — | Solo investigación |
| E Investigación | pendiente | — | — | Publicar: espera al operador |
| §12A Seguridad transversal | pendiente | — | — | Se revisa en cada PR |
| §12B Visualización | pendiente | — | — | Capturas en `docs/evidence/` |

---

## 18. Al terminar cada sesión

Deja en el PR y en `EXECUTION_LEDGER.md`:
- qué frases F son ciertas ahora, con evidencia;
- qué queda y en qué orden;
- las decisiones de §16 pendientes;
- todo lo que encontraste y que contradiga este prompt. Si el código dice otra cosa, manda el código: corrige el prompt en el mismo PR.
