# Aztec forum post (publish with thread A)

**Title:** Ledger Chat after the BN254 warning: messages unaffected, Oxide under study, ZKPassport questions

Ledger Chat is a messenger with private payments on Aztec (ledgerchat.org). After the Ethereum
Foundation's [BN254 warning](https://blog.ethereum.org/2026/12/06/bn254-security-warning) we
re-examined our defence in depth, as the post asks, and published the result:
[ledgerchat.org/docs/bn254](https://ledgerchat.org/docs/bn254?utm_source=forum&utm_campaign=bn254). It is generated from our code, so it
cannot say more than the code does.

## Where we stand

| Layer | BN254 | Notes |
|---|---|---|
| Messages (XMTP MLS) | No | Ed25519, X25519, X-Wing |
| Private payments on Aztec | Yes | Aztec's proofs. We do not use Oxide yet. |
| Note encryption (Grumpkin) | Not mentioned by the warning | Question below |
| ZKPassport (one person, one account) | Yes | UltraHonk over BN254 |
| Ethereum L1 | Not at risk, per the EF | |

## What we changed this week

- The post-quantum inventory marks Aztec's and ZKPassport's proofs as weakened, and the public
  pages follow it.
- New ZKPassport verifications are counted per day (numbers only) with an alert on a spike, and the
  operator can pause new verifications at once; people already verified always pass.
- Our own Ethereum portal (not deployed) now also requires a second, independent check of
  withdrawals, or proofs that do not rely on BN254, before it can be offered on mainnet.
- We read Oxide's SDK and enclave code and wrote up how it would fit our Schnorr accounts and what
  the enclave sees: [OXIDE_INTEGRATION.md](https://github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/OXIDE_INTEGRATION.md).

## Questions for the community and Aztec Labs

1. Is Grumpkin, used for note encryption, concerned by the warning?
2. The Oxide enclave receives the spender's master nullifier hiding key. Does that let it recognise
   the spender's nullifiers beyond the Oxide token?
3. Is there a process for other apps to integrate Oxide (official release, licence of the TypeScript
   packages, running our own enclave)?
4. What is ZKPassport's plan for proofs that do not rely on BN254, and could an app verify an
   independent check next to the proof?

Everything we change is in the open: github.com/humanityledger/Ledger-Chat.
