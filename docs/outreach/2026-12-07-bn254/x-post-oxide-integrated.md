# The post: Oxide is integrated and tested with a live enclave

**Publish when** ledgerchat.org/docs/bn254 says "tested with a live enclave and switched off" (checked on
7 December 2026). **Do not publish it together with** `x-post-enclave-check.md`.

It does not say that payments go through Oxide, because none do. Nobody at Aztec Labs has reviewed it, so no
one is tagged.

| Statement | Evidence |
|---|---|
| Built into the private wallet, switched off | #455; `NEXT_PUBLIC_OXIDE` empty, `oxide.stage` is `evaluating` |
| A live enclave signed, the browser proved, the node found it valid | [Run 47823975671](https://github.com/humanityledger/Ledger-Chat/actions/runs/47823975671), job "Oxide in Chromium" (fee check skipped) |
| Zero amount, not sent | Same run: "nothing was sent to Aztec" |
| What the enclave sees | `docs/aztec/OXIDE_INTEGRATION.md` §2 |

## EN

Oxide is now built into Ledger Chat's private wallet.

Today a live Oxide enclave signed our test transaction, a browser proved it, and an Aztec mainnet node found it valid.

Zero amount, not sent, still switched off. Next: the first real payment.

ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254

### Replies to it, in order

Why: the Ethereum Foundation's BN254 warning is about the proofs private payments rely on. With Oxide, a proof is not enough: a hardware enclave must also sign before funds can leave the bridge. Two independent checks.

What the enclave sees: who sends, who receives and how much. Our wallet says so before your first payment. The dollars are DAI. No outside audit of our integration yet.

Check it yourself. The code is public, and so is the test run, live enclave included:
github.com/humanityledger/Ledger-Chat/actions/runs/47823975671

## ES

Oxide ya está integrado en la billetera privada de Ledger Chat.

Hoy un enclave real firmó nuestra transacción de test, un navegador generó la prueba y un nodo de Aztec mainnet la dio por válida.

Importe cero, sin enviar, aún apagado. Siguiente: el primer pago real.

ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254

### Respuestas, en orden

Por qué: el aviso de la Ethereum Foundation sobre BN254 trata de las pruebas en las que se apoyan los pagos privados. Con Oxide una prueba no basta: un enclave de hardware también debe firmar antes de que salgan fondos del puente. Dos controles independientes.

Qué ve el enclave: quién envía, quién recibe y cuánto. La billetera lo dice antes de tu primer pago. Los dólares son DAI. Nuestra integración aún no tiene auditoría externa.

Compruébalo. El código es público, y la ejecución de la prueba también, con el enclave real:
github.com/humanityledger/Ledger-Chat/actions/runs/47823975671
