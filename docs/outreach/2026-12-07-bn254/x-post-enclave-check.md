# One post: the enclave check is written, in the open, switched off

**Publish only after the pull request of `claude/oxide-spike` is merged**, so the link works. It says what
exists (code and tests) and that it is off. It does not say that payments go through Oxide, because none
do.

Facts checked against: `lib/aztec/oxide/`, `test/unit/aztec/oxide/` (a real AWS Nitro attestation from an
Oxide enclave and the digest pinned by Oxide's own tests), `docs/aztec/OXIDE_INTEGRATION.md` §4 and §5.

## EN

First piece of our Oxide work, in the open: code that checks an enclave's AWS attestation, its registration on Ethereum and its signature on each note, before a payment is proved.

Switched off. No funds go through it yet.

github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/OXIDE_INTEGRATION.md

## ES

Primera pieza de nuestro trabajo con Oxide, en abierto: código que comprueba la atestación de AWS de un enclave, su registro en Ethereum y su firma sobre cada nota, antes de probar un pago.

Está apagado. Ningún fondo pasa todavía por él.

github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/OXIDE_INTEGRATION.md
