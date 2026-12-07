# Thread A on X (publish after `/docs/bn254` is live)

Each post is under 280 characters (links count as 23). Post 4 is true only once the PR that adds the
daily count and the pause (`lib/personhood/new-count.ts`) is deployed.

Facts checked against: `lib/security/bn254.ts`, `lib/security/post-quantum.ts`, `lib/docs/pages/bn254.ts`,
`app/api/personhood/verify/route.ts`, https://blog.ethereum.org/2026/12/06/bn254-security-warning.

## EN

1/
The Ethereum Foundation says the BN254 curve should now be treated as insecure, even against attackers without a quantum computer.

Here is exactly what that means for Ledger Chat, layer by layer. 🧵

2/
Your messages: not affected.

Ledger Chat messages run on XMTP's MLS: Ed25519, X25519 and X-Wing (ML-KEM-768 + X25519). BN254 is nowhere in that path, and it never was.

3/
Private payments run on Aztec, whose proofs use BN254.

Aztec Labs open-sourced Oxide: funds bridged through it need both the proof and a hardware enclave to agree. We are studying it for our wallet. Until we ship it, our pages say plainly that we don't use it.

4/
Verified accounts (one person, one account) rely on ZKPassport proofs, also over BN254.

We now count new verifications daily, can pause them in an incident, and published our questions to Aztec Labs, who own ZKPassport.

5/
Nothing in this asks you to move funds. Ledger Chat will never contact you asking for your passkey or a payment to "protect" your account.

Full breakdown, in 5 languages:
ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254

## ES

1/
La Ethereum Foundation dice que la curva BN254 debe tratarse ya como insegura, incluso frente a atacantes sin ordenador cuántico.

Esto es exactamente lo que significa para Ledger Chat, capa por capa. 🧵

2/
Tus mensajes: no les afecta.

Los mensajes de Ledger Chat van sobre MLS de XMTP: Ed25519, X25519 y X-Wing (ML-KEM-768 + X25519). BN254 no está en ese camino, y nunca lo estuvo.

3/
Los pagos privados van sobre Aztec, cuyas pruebas usan BN254.

Aztec Labs ha publicado Oxide: los fondos que pasan por él necesitan que la prueba y un enclave hardware coincidan. Lo estamos estudiando para nuestra billetera. Hasta que lo usemos, nuestras páginas dicen claramente que no lo usamos.

4/
Las cuentas verificadas (una persona, una cuenta) dependen de pruebas de ZKPassport, también sobre BN254.

Ahora contamos cada día las verificaciones nuevas, podemos pausarlas ante un incidente y hemos publicado nuestras preguntas a Aztec Labs, dueña de ZKPassport.

5/
Nada de esto te pide mover fondos. Ledger Chat nunca te escribirá pidiendo tu passkey ni un pago para "proteger" tu cuenta.

Todo el detalle, en 5 idiomas:
ledgerchat.org/docs/bn254?utm_source=x&utm_campaign=bn254
