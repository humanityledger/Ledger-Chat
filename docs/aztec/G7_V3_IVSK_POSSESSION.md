# G7 v3 draft: proof of possession of the incoming viewing key

**State (4 December 2026): code, off, not wired to payments, not reviewed outside the team.**
Flag `NEXT_PUBLIC_G7_IVSK_POP=on`. Implementation `lib/aztec/ivsk-challenge.ts` (+ `lib/aztec/ivsk-sdk.ts` for Aztec's own key derivations); tests `test/unit/aztec/ivsk-challenge.test.ts`.

## Gap it closes

G7 v2 (`G7_BINDING_SPEC.md`) proves that the peer holds the **signing key** of an address and that the address commits to the announced public keys. It does not prove that the peer holds the **incoming viewing secret key** (`ivsk_m`) behind `ivpk_m`. A dishonest peer could therefore announce an address built from someone else's public keys. Nobody honest could read money sent there.

## Protocol (scheme `hl/ivsk-pop/v1`)

| Step | Party | Action |
|---|---|---|
| 1 | Verifier | `e ← [1, n−1]`, `E = e·G`. Send `{E, nonce (32 B), context, expiresAt ≤ now + 10 min}` inside the E2E conversation. |
| 2 | Prover | Refuse unless all of these hold: `context` equals `address \| signerInbox \| dm:recipientInbox \| net:<network>`; the challenge is not expired; `E` is on Grumpkin. Then `S = ivsk·E`. Answer `r = SHA-256("hl/ivsk-pop/v1 \| context \| E \| nonce \| S")`. |
| 3 | Verifier | `S' = e·ivpk_m`, with `ivpk_m` read from the `publicKeys` that v2 already bound to the address. Accept iff `r` equals the hash with `S'` (constant-time compare) and the challenge has not expired. |

## Properties

- **Soundness:** answering requires `ivsk·E` for a fresh `E`, which is CDH on Grumpkin.
- **No decryption oracle:** the prover returns a hash under its own domain, never `S`. Aztec derives note keys from `S` under other domains, so a challenge whose `E` is a real note's ephemeral key yields nothing usable.
- **No replay:**
  - `context` binds the address, both inboxes and the network;
  - `nonce` and `E` bind the session;
  - expiry is at most 10 minutes.
- **Point validation:** Grumpkin has prime order (cofactor 1), so "on the curve" is the full check. The identity cannot be encoded.

## Limits

- JS BigInt scalar multiplication is not constant-time. The scalar never leaves the device, and the exposure is local timing only.
- The check is interactive: both people must be online once.
- It proves possession of `ivsk_m`. Like v2, it proves nothing about the nullifier key.
- It is not active on Aztec Alpha until it has been reviewed (`"audit": null`).

## Activation conditions

1. External review of this file and of `lib/aztec/ivsk-challenge.ts`.
2. A two-person run (R8) of v2 + v3.
3. A decision by the operator.
