# Aztec human credential: one verified human, provable on Aztec

Status: 4 December 2026. Phase A in code, not deployed. Phases B and C are design.

## Why

Ledger Chat already enforces one person, one account with ZKPassport (docs/PERSONHOOD.md), but the
rule lives on our server: two HMAC fingerprints under a secret only we hold. No other application can
use it, and everyone has to trust us. Aztec is the natural place to make it a public good: ZKPassport is
built on Noir and is now part of Aztec Labs, and Aztec already used it for Sybil resistance on its
testnet and in its token sale.

The goal: any Aztec contract can ask, privately, "is the caller one verified human who has not acted
in this scope yet?", with the Aztec kernel enforcing the nullifier, without learning who the human is
and without linking them across scopes.

## What already exists in this repository

| Piece | Where | State |
|---|---|---|
| Contract with a depth-32 credential tree, scoped nullifiers, sanctions check, expiry, root grace period, issuer rotation | `contracts/aztec/identity` (IdentityCredential) | Written and compiled (artifact in `target/`), tests in `src/test.nr`. Not deployed on Alpha. No external audit. |
| Issuer-side tree with the contract's hashes | `lib/aztec/credential-tree.ts` | Written; had no caller until Phase A |
| Device secret for the human | `sHuman` in `lib/g8/passkeyAccount.ts` (from the passkey PRF) | Derived, unused |
| ZKPassport verification and uniqueness | `lib/personhood/*` | In production |

## Phase A — issuer bridge (in code, 4 Dec 2026)

1. The person passes ZKPassport as today (PersonhoodBinding).
2. The device computes `commitment = H([member, secret], DOM_SEP__IDENTITY_COMMITMENT)` and sends only
   the commitment to `POST /api/personhood/credential`. The secret never leaves the device.
3. The server keeps one `HumanCredential` row per account: commitment, issuer salt, expiry (one year),
   jurisdiction 0 (not disclosed: the server keeps no nationality). Leaf index = id − 1.
4. The operator runs `npx tsx scripts/credential-root.ts`, which builds the tree with the contract's
   hashes and prints the root, then publishes it with `update_root` from the issuer account.
5. The member proves membership with `verify_and_claim` in a private function of any app.

Trust in Phase A: we still decide who gets a leaf. What becomes trustless is the use: membership,
expiry and one action per scope are proven on the device and enforced by Aztec.

Still to build for Phase A to run end to end:
- the client step that derives `member`/`secret` from the account and calls the endpoint;
- a path endpoint (or a published tree) so a member can fetch its 32 siblings;
- a scheduled root publication with the issuer key held outside the web server;
- deployment of IdentityCredential on Alpha after audit (same rule as every contract: `audit: null` today).

## Phase B — no issuer secret

Replace the issuer's decision with the ZKPassport proof itself: a contract function verifies the
ZKPassport outer proof (UltraHonk, recursive verification in Noir) and inserts the leaf, with a
nullifier over ZKPassport's scoped unique identifier, so a second document registration fails in the
kernel. The server fingerprints become unnecessary.

Open questions to measure before writing code: gate count and proving time of recursive verification
inside an Aztec private function on a phone; whether the unique identifier can be bound to Aztec's
domain/scope; how certificate-registry roots of issuing states are kept current on chain.

## Phase C — Aztec account opened with the passkey

An account contract that verifies the WebAuthn assertion (secp256r1 over authenticatorData and the
hash of clientDataJSON) so the signing key never leaves the authenticator (docs/ACCOUNT_MODEL.md §4).
Combined with Phases A–B: an Aztec account opened with Face ID that belongs to one verified human.

## What must be true before we present it

- External audit report published (began 25 November 2026).
- Phase A run end to end on the test network, with numbers: proving time on an iPhone and a mid-range
  Android, transaction fee, root publication cost.
- Privacy policy describing ZKPassport processing (done 4 Dec 2026 in `lib/docs/pages/legal.ts`,
  pending lawyer review).
- The two-browser payment test on Alpha (R8).

## Operator

- Apply `prisma/migrations/20261204120000_human_credential`.
- Dry run: `npx tsx scripts/credential-root.ts`.
- Publishing a root is a transaction by the issuer: never automatic, never from the web server.
