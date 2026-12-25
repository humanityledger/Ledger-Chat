# G7 v3: proof that a contact can read what is sent to their address

**State (25 December 2026): connected to the chat and to payments, off, not reviewed outside the team.**

| `NEXT_PUBLIC_G7_IVSK_POP` | What happens |
|---|---|
| unset, or anything else | Nothing. No question, no answer, and `verifiedPeerBinding` gives the same result as before. This is production. |
| `ask` | The devices check each other. No payment waits for it. The payment form says when it was shown. |
| `on` | The same, and value waits for it: private payments, private agreements and invoices. |

It is fixed when the site is built. Code: `lib/aztec/ivsk-challenge.ts` (the arithmetic), `lib/aztec/ivsk-sdk.ts` (Aztec's own key derivations), `lib/payments/viewing-talk.ts` (the conversation), `lib/aztec/peer-binding.ts` (`verifiedPeerBinding`, the one place that decides). Tests: `test/unit/aztec/ivsk-challenge.test.ts`, `test/unit/aztec/ivsk-sdk.test.ts` (accounts made with Aztec's own library), `test/unit/payments/viewing-talk.test.ts`.

## Gap it closes

G7 v2 (`G7_BINDING_SPEC.md`) proves that the peer holds the **signing key** of an address and that the address commits to the announced public keys. It does not prove that the peer holds the **incoming viewing secret key** (`ivsk_m`) behind `ivpk_m`. A dishonest peer could therefore announce an address built from someone else's public keys. Nobody honest could read money sent there.

## Protocol (scheme `hl/ivsk-pop/v1`)

| Step | Party | Action |
|---|---|---|
| 1 | Verifier | `e ← [1, n−1]`, `E = e·G`. Send `{E, nonce (32 B), context, expiresAt = now + 5 min}` inside the E2E conversation, with the signed v2 announcement that the prover once made for the verifier. |
| 2 | Prover | Refuse unless all of these hold: the announcement is the prover's own, made for whoever asks and for this network; `context` equals `address \| signerInbox \| dm:recipientInbox \| net:<network>`; the challenge is not expired and has at most 10 minutes left; `E` is on Grumpkin. Then `S = ivsk·E`. Answer `r = SHA-256("hl/ivsk-pop/v1 \| context \| E \| nonce \| S")`. |
| 3 | Verifier | `S' = e·ivpk_m`, with `ivpk_m` read from the `publicKeys` that v2 already bound to the address. Accept iff `r` equals the hash with `S'` (constant-time compare) and the challenge has not expired. |

Until 25 December the challenge was given the whole 10 minutes, which is also the most the prover accepts. A prover whose clock was one second behind refused it. It is now given 5, so two clocks up to five minutes apart understand each other.

## In the chat

- Both messages start with `__SIGNAL_`, which every version of the client hides.
- Nobody taps anything. A device asks after it has checked an address that was shared in the chat (once a day at most, or at once when it has just been shared) and while a payment form waits for it.
- The prover's private wallet has to be open. If it is closed, the question is kept in memory and answered when it opens, if it is still in time.
- If the other device does not answer, the payment form says so and offers to ask for the address again. Sharing it opens the wallet, and that is when the question is answered.

## Properties

- **Soundness:** answering requires `ivsk·E` for a fresh `E`, which is CDH on Grumpkin.
- **No decryption oracle:** the prover returns a hash under its own domain, never `S`. Aztec derives note keys from `S` under other domains, so a challenge whose `E` is a real note's ephemeral key yields nothing usable.
- **Nobody can ask whose an address is.** The question has to carry the announcement signed by the prover for that person. Someone who only knows an address gets silence.
- **No replay:** `context` binds the address, both inboxes and the network; `nonce` and `E` bind the session; a question is spent by the first answer, right or wrong.
- **Point validation:** Grumpkin has prime order (cofactor 1), so "on the curve" is the full check. The identity cannot be encoded.
- **It adds, it never replaces:** the v2 proof is checked again each time value moves.

## Limits

- **The result is kept in the browser of the device that asked** (`localStorage`). The proof convinces only that device and cannot be checked again later. Whoever can write in that storage can write the result too. They could also change the page.
- Each device asks for itself: a phone and a computer of the same person each get their own answer.
- Both devices have to be in the chat within the same five minutes, once.
- An answer tells a contact that the wallet is open at that moment.
- JS BigInt scalar multiplication is not constant-time. The scalar never leaves the device, and the exposure is local timing only. A contact can ask five times a minute at most.
- It proves possession of `ivsk_m`. Like v2, it proves nothing about the nullifier key.
- A contact who fails the check is not reported to the person who pays. With `on`, the payment simply stays closed.

## Activation conditions

1. External review of this file and of the code named above.
2. The run between two browsers on the test network (`.github/workflows/r8-two-browser.yml`), which is built with `on`.
3. `ask` in production for some time, so that people who already talk have answered before anything waits for it.
4. A two-person run (R8) of v2 + v3 on Aztec Alpha.
5. A decision by the operator.
