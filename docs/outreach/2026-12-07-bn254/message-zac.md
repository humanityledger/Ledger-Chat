# Direct message to Zac (Aztec) — draft for the operator

Short, concrete, asks for help, announces nothing. Send from the operator's own account.

## EN

Hi Zac, thanks again for the support. After the EF's BN254 warning we published an honest breakdown
of what it means for Ledger Chat (messages never relied on BN254; payments and ZKPassport proofs do):
ledgerchat.org/docs/bn254?utm_source=aztec&utm_campaign=bn254

We want to be among the first apps after zk.money to adopt Oxide, and to document the integration in
the open so other teams can follow. We already read the SDK and the enclave code
(github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/OXIDE_INTEGRATION.md). Three things would
unblock us:

1. The official Oxide release and pins to integrate against, and the licence of the TypeScript packages.
2. Whether the master nullifier hiding key sent to the enclave exposes anything beyond the token it signs for.
3. ZKPassport's plan for its proofs over BN254 (we rely on them for one person, one account).

Our full list is here: github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md (§8).
Would someone on the Oxide team review our integration before we switch it on?

## ES (para el operador, no para enviar)

Hola Zac, gracias de nuevo por el apoyo. Tras el aviso de la EF sobre BN254 hemos publicado un análisis
honesto de lo que significa para Ledger Chat (los mensajes nunca dependieron de BN254; los pagos y las
pruebas de ZKPassport sí). Queremos estar entre las primeras apps en adoptar Oxide después de zk.money y
documentar la integración en abierto para otros equipos. Ya hemos leído el SDK y el código del enclave.
Nos desbloquearían tres cosas: la versión y los pins oficiales de Oxide y la licencia de los paquetes
TypeScript; si la clave maestra de ocultación de nulificadores que recibe el enclave expone algo más
allá del token que firma; y el plan de ZKPassport para sus pruebas sobre BN254. ¿Podría alguien del
equipo de Oxide revisar nuestra integración antes de activarla?
