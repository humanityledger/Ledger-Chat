# Thread B (locked until Oxide is live in the wallet)

**Publish only when `oxide.enabled` is true, `oxide.stage` is `live` and `oxide.firstOperation` holds a
real transaction** (`lib/security/bn254.ts` → `oxideIsLive()`). Fill in the hash and block from the
registry, never from memory.

## EN

1/
Ledger Chat's private wallet now uses Oxide for {assets}: a payment leaves the bridge only when Aztec's proof and a hardware enclave both agree. First transaction: {tx} (block {block}).

2/
What the enclave sees: who sends, who receives and how much. Its operators' servers see only encrypted data. We show this before your first Oxide payment.

3/
Messages never relied on BN254. Details and limits: ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254

## ES

1/
La billetera privada de Ledger Chat ya usa Oxide para {assets}: un pago solo sale del puente cuando la prueba de Aztec y un enclave hardware coinciden. Primera transacción: {tx} (bloque {block}).

2/
Qué ve el enclave: quién envía, quién recibe y cuánto. Los servidores de sus operadores solo ven datos cifrados. Lo mostramos antes de tu primer pago con Oxide.

3/
Los mensajes nunca dependieron de BN254. Detalles y límites: ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254
