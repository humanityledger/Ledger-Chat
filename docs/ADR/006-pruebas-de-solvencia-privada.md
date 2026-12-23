# ADR 006: Cómo demostrar «tengo al menos X» desde la private wallet sin revelar el saldo

Estado: **propuesta, espera al operador y a respuestas de Aztec Labs (Q11 a Q15 en `docs/AZTEC_DECISIONS.md`)** · Fecha: 17/12/2026 · Dueño: el operador · Clase PROTOCOLO: (d) propuesta nuestra · Prompt: `docs/plan/PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO.md` C.0

No hay código de producto en esta fase. Este documento existe para que nadie construya el circuito antes de saber si una de las opciones es posible sin tocar claves.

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
