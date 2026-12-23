# The post: the first real payment through Oxide

Two versions. **B is the stronger one**, and it waits for a real withdrawal (`docs/aztec/OXIDE_INTEGRATION.md` §10). Publish one, not both.
It replaces `x-post-oxide-integrated.md`, which says "not sent, still switched off".

**Publish when** ledgerchat.org/docs/bn254 says that the first real payment went through it. No one is tagged: nobody at Aztec Labs or
the Ethereum Foundation has reviewed it, and the post must not suggest that they did.

| Statement | Evidence |
|---|---|
| A real private payment, mined | [Aztec block 82,317](https://aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f) |
| It spent DAI deposited from Ethereum, and the other account received it | The operator's two accounts, 7 December 2026 (`OXIDE_INTEGRATION.md` §5) |
| The enclave's attestation and signatures are checked on the device first | `lib/aztec/oxide/enclave.ts`, `operation.ts`, and their tests |
| A pilot, two accounts of ours, no outside audit | `NEXT_PUBLIC_OXIDE=pilot`, `oxide.stage` is `spike` |
| B only: the withdrawal | The Ethereum transaction. **Not done yet** |

## A. Now

### EN

Ledger Chat has made its first real private payment through Oxide, on Aztec mainnet.

DAI deposited from Ethereum. Spent privately on Aztec. Signed by a hardware enclave that our wallet verified first. Received by a second account.

Block 82,317: aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f

It is a pilot with our own accounts, and not audited yet.

### Replies, in order

Why it matters: the Ethereum Foundation's warning about BN254 is about the proofs that private payments rely on. Oxide's bridge does not release funds on a proof alone. An independent enclave must also have signed.

What we verify on your device before anything is sent: the AWS Nitro attestation, the approved code hash on Ethereum, the enclave's registered keys, and every signature against our own computation of the payment.

What it does not give you: the enclave sees who sends, who receives and how much. Our wallet says so before your first payment. Our cUSDC payments do not go through Oxide.

The code, the tests against a live enclave, and the open risks are public: ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254

### ES

Ledger Chat ha hecho su primer pago privado real a través de Oxide, en la red principal de Aztec.

DAI depositados desde Ethereum. Gastados en privado en Aztec. Firmados por un enclave de hardware que nuestra billetera verificó antes. Recibidos en una segunda cuenta.

Bloque 82.317: aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f

Es un piloto con cuentas nuestras y aún sin auditoría.

## B. After a real withdrawal

### EN

Ethereum → private on Aztec → Ethereum. With real money, inside Ledger Chat, through Oxide.

DAI deposited, paid privately to another account and withdrawn back to Ethereum. At each step out, two independent checks: Aztec's proof and a hardware enclave that our wallet verified first.

Payment: aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f

A pilot with our own accounts, and not audited yet.

### ES

Ethereum → privado en Aztec → Ethereum. Con dinero real, dentro de Ledger Chat, a través de Oxide.

DAI depositados, pagados en privado a otra cuenta y retirados de vuelta a Ethereum. Para salir, dos controles independientes: la prueba de Aztec y un enclave de hardware que nuestra billetera verificó antes.

Pago: aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f

Un piloto con cuentas nuestras y aún sin auditoría.
