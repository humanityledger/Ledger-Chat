# The post: the full cycle through Oxide, with real money

**Publish when** ledgerchat.org/docs/bn254 says that the first real money went the whole way. It replaces `x-post-oxide-integrated.md` and
`x-post-first-oxide-payment.md`. No one is tagged: nobody at Aztec Labs or the Ethereum Foundation has reviewed it, and the post must not
suggest that they did. Every part fits in 280 characters.

| Statement | Evidence |
|---|---|
| Deposit, private payment and withdrawal, with real DAI, on 7 December 2026 | `docs/aztec/OXIDE_INTEGRATION.md` §5, read on the public explorers |
| The bridge needs a proof and an enclave's signature to pay | Oxide's `OxidePortal.withdraw` |
| What the wallet verifies on the device | `lib/aztec/oxide/enclave.ts`, `operation.ts`, `withdraw.ts`, and their tests |
| The limits | `NEXT_PUBLIC_OXIDE=pilot`; `OXIDE_INTEGRATION.md` §2 and §7 |

**Privacy.** The thread links the payment only. The deposit and the withdrawal name the operator's Ethereum address, and all of them share one public Aztec fee payer,
so someone who looks can connect them.

## EN

### 1

Ethereum → private on Aztec → Ethereum.

Today Ledger Chat completed the full cycle through Oxide, on mainnet, with real DAI: deposited, paid privately to a second account, withdrawn.

Oxide's bridge pays out only with both a validity proof and a hardware enclave's signature.

### 2

Before anything is sent, our wallet verifies on your device:

• the enclave's AWS Nitro attestation
• its code hash, as approved on Ethereum
• its registered keys
• every signature, against our own computation of the transaction

### 3

Why it matters: the BN254 warning concerns the proofs that private payments rely on.

With Oxide, a proof is necessary but not sufficient. An independent enclave must also have signed before funds leave the bridge.

### 4

The limits, stated plainly:

• a pilot with our own accounts and small amounts
• no outside audit of our integration yet
• the enclave sees sender, recipient and amount
• our cUSDC payments do not go through Oxide

### 5

The private payment, on Aztec mainnet:
aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f

Method, evidence and open risks:
ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254

## ES

### 1

Ethereum → privado en Aztec → Ethereum.

Hoy Ledger Chat ha completado el ciclo entero con Oxide, en mainnet y con DAI reales: depósito, pago privado a otra cuenta y retirada.

El puente de Oxide solo paga con una prueba de validez y la firma de un enclave de hardware.

### 2

Antes de enviar nada, nuestra billetera verifica en tu dispositivo:

• la atestación AWS Nitro del enclave
• el hash de su código, aprobado en Ethereum
• sus claves registradas
• cada firma, contra nuestro propio cálculo de la transacción

### 3

Por qué importa: el aviso sobre BN254 trata de las pruebas en las que se apoyan los pagos privados.

Con Oxide, la prueba es necesaria, pero no suficiente: un enclave independiente también debe haber firmado antes de que salgan fondos del puente.

### 4

Los límites, con claridad:

• un piloto con cuentas nuestras e importes pequeños
• aún sin auditoría externa de nuestra integración
• el enclave ve quién envía, quién recibe y cuánto
• nuestros pagos en cUSDC no pasan por Oxide

### 5

El pago privado, en la red principal de Aztec:
aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f

Método, pruebas y riesgos abiertos:
ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254
