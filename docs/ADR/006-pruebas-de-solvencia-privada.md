# ADR 006: Cómo demostrar «tengo al menos X» desde la private wallet sin revelar el saldo

Estado: **opción 4 en código desde el 25/12/2026 (`contracts/aztec/solvency_vault`), sin desplegar en ninguna red; las demás esperan a Aztec Labs (Q11 a Q15 en `docs/AZTEC_DECISIONS.md`)** · Fecha: 17/12/2026 · Dueño: el operador · Clase PROTOCOLO: (d) propuesta nuestra · Prompt: `docs/plan/PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO.md` C.0

No hay código de producto: el chat no usa ninguna de estas opciones. Este documento existe para que nadie construya el circuito antes de saber si una de las opciones es posible sin tocar claves.

## Contexto

- Las notas de un token en Aztec son privadas y están aisladas por contrato: solo el contrato del token las lee en un contexto privado, y el PXE le entrega a ese contrato su clave secreta de anulación por aplicación (`nsk_app`).
- Para demostrar a un tercero que unas notas **no están gastadas** hace falta su nullifier, y el nullifier usa `nsk_app`. Ese es el problema central.
- `CLAUDE.md` §5 prohíbe tocar `keys.ts`, `passkey.ts` y la derivación de cuentas (riesgo abierto PROTOCOLO_MAESTRO §11.1).
- Todo lo que hoy se prueba con UltraHonk usa BN254. La Ethereum Foundation pidió tratarla como insegura (6-12-2026), y Aztec ha anunciado que migrará a criptografía basada en hashes con objetivo a finales de 2027. Cualquier circuito de esta ADR es transitorio y debe poder moverse de backend (ver «Requisitos comunes»).
- En mainnet (Alpha) no hay contratos nuestros desplegados (`deployments/aztec-mainnet.json`, `contracts` vacío) ni auditoría externa (`audit: null`).

## Opciones

### 1. Circuito Noir independiente sobre las notas del token

- **Qué prueba:** que conoces K notas (K fijo, con relleno de valor 0) incluidas en el árbol de notas del bloque N, no anuladas en ese bloque, del token T y del propietario P, y que su suma es ≥ X.
- **Entradas públicas:** `threshold`, `token`, `block_number`, raíz de estado, `ctx_hash` y `owner_commit`.
- **Entradas privadas:** notas, caminos de Merkle, pruebas de no anulación y `nsk_app` del token.
- **Bloqueo:** necesita `nsk_app` del contrato del token fuera de ese contrato. Si el PXE no la entrega de forma soportada, obtenerla supondría tocar material de claves. **No se sigue sin la respuesta a Q11 y sin la aprobación del operador.**
- **Coste:** no medido.

### 2. Función privada de un contrato propio con utilidades de historial de aztec-nr

- **Idea:** usar las comprobaciones de inclusión y no anulación contra la cabecera de un bloque pasado.
- **Duda:** probablemente no sirve, porque las notas de otro contrato no son legibles desde el nuestro. Hay que demostrarlo con un test TXE antes de descartarlo, no suponerlo.
- **Coste:** no medido.

### 3. Proof-Carrying Data jerárquico (IACR ePrint 2026/874)

- **Qué es:** el preprint «Hybrid PoA on Aztec» describe pruebas de posesión de activos sobre saldos públicos y privados en Aztec, implementadas en Noir con UltraHonk.
- **Por hacer:** reproducirlo, comprobar cómo resuelve el acceso al nullifier y medir el coste en móvil.
- **Licencia:** compatible por confirmar.

### 4. Saldo bloqueado en un contrato propio (`SolvencyVault`, a partir de `contracts/aztec/escrow`)

- **Cómo funciona:** la persona mueve X a una nota de nuestro contrato, bloqueada hasta una fecha. La prueba demuestra que tiene una nota sin gastar de ese contrato con valor ≥ umbral.
- **Ventajas:** no necesita claves de otro contrato y da garantía hasta la fecha del bloqueo, lo más honesto para el comercio entre personas.
- **Coste:** exige desplegar un contrato (testnet primero; en mainnet, el operador, preflight y auditoría, ADR 005) y mover valor, que en mainnet confirma la propia persona.

### 5. Descartada como prueba: simular `balance_of_private`

No produce nada verificable por un tercero. Si alguna vez se muestra, la interfaz dice «Declarado, no demostrado».

## Requisitos comunes a cualquier opción

- **Contexto:** la prueba se ata a `ctx_hash` (conversación, quién prueba, quién verifica, nonce y caducidad; `lib/attest/messages.ts` `contextDigest` para la app y Poseidon2 dentro del circuito).
- **Tamaño fijo:** K fijo y relleno, para que el tiempo no revele el número de notas.
- **Umbrales:** solo de la escalera `BALANCE_LADDER`, con límite de peticiones por contacto y día.
- **Raíz de estado:** de al menos dos fuentes independientes (Q12).
- **Portabilidad:** Noir puro, sin primitivas atadas a BN254 (ni Grumpkin ni suposiciones sobre KZG). El formato de nota y nullifier va en un módulo `aztec_state_v6` intercambiable (Q14).
- **Verificador en L1:** aplazado, porque depende de los precompilados BN254.

## Recomendación provisional

1. Con lo que se sabe hoy, la opción 4 en testnet es la única que se puede construir sin depender de Aztec ni tocar claves.
2. En paralelo, reproducir la opción 3 como investigación.
3. Elegir la opción 1 solo si Aztec Labs responde a Q11 con una vía soportada.

## Decisiones del operador

1. Elegir opción (o esperar a Aztec).
2. Autorizar `SolvencyVault` en testnet.
3. Número máximo de peticiones de prueba por contacto y día.
4. Enviar Q11 a Q15 a Aztec Labs, y por qué canal.

## Opción 4, construida (25/12/2026)

El operador pidió seguir con lo que hace única a la app. De las cuatro opciones es la que no depende de nadie, y al construirla cambió para mejor en dos puntos:

- **La respuesta es una nota, no un fichero.** `attest` crea una nota que solo puede leer quien preguntó. Si la nota está en su dispositivo es porque la red aceptó la transacción, y la red solo la acepta si la bóveda existe, no se ha gastado y cubre lo que se afirma. Quien pregunta no necesita un verificador propio ni la raíz de estado de dos fuentes: **Q12 deja de bloquear esta opción**, y también el formato de la prueba (Q14), que es el de Aztec en cada momento.
- **Dice hasta cuándo es verdad.** El dinero no puede salir antes de su día, así que la respuesta sigue siendo cierta aunque se lea tarde.

| Función | Puertas | Qué hace |
|---|---:|---|
| `lock` | 8.732 | Guarda mis tokens hasta un día (31 días como mucho). Aparte va la transferencia del token |
| `attest` | 39.391 | Le dice a una persona «al menos X, hasta tal día» |
| `release` | 12.248 | Me lo devuelve todo pasado el día. Aparte va la transferencia del token |

Medidas con Barretenberg sobre el artefacto compilado (`deployments/aztec-gate-budget.json`). Una transferencia privada del token son 102.757: responder cuesta menos que pagar. Falta medir el tiempo en un móvil.

**Lo que ve cada uno.** Quien pregunta: el umbral, el día y quién responde. Nunca la cantidad. La red: que hubo una transacción de esta bóveda, su comisión y quién la pagó.

**Lo que no dice.** Que el dinero esté reservado para quien pregunta (una bóveda puede responder a muchos), ni que no sea prestado.

**Antes de usarla en el chat:**

1. Desplegarla en testnet, una bóveda por persona, con sus claves (como `PrivateEscrow`, `lib/aztec/keyed-deploy.ts`).
2. Que el dispositivo de quien pregunta compruebe por sí mismo la clase y el token de la bóveda a partir de su dirección, y que `holder` sea la dirección de su contacto (G7). Sin eso, una bóveda falsa podría decir cualquier cosa.
3. Atar `ctx_hash` a `contextDigest` de `lib/attest/messages.ts` y añadir el sistema a `PROOF_SYSTEMS`.
4. En Alpha no se despliega: ADR 005 y 007. Las pruebas de Aztec siguen siendo sobre BN254 (`/docs/bn254`): quien pudiera falsificarlas podría inventar una respuesta.

