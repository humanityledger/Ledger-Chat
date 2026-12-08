# Aztec human credential: one verified human, provable on Aztec

Status: 6 December 2026. Phase A in code end to end on the app side, not deployed. Phases B and C are design.
The findings of the security review of the same day (docs/audit/SECURITY_REVIEW_2026-12-06.md) are
fixed in the source; the contract changes wait for the "Aztec contracts" workflow to compile and test
them (deployments/aztec-pending-recompile.json).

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
3. The server keeps one `HumanCredential` row per account: commitment, issuer salt, expiry (90 days,
   renewed from 14 days before it while the screening is current), jurisdiction 1000 ("screened").
   Leaf index = id − 1.
   The contract rejects jurisdiction 0, so a leaf with 0 could never be claimed (bug fixed on
   6 Dec 2026). At verification the server checks the disclosed nationality once against the same floor
   the contract enforces (PRK, IRN, SYR, CUB) and keeps only a `PersonhoodScreening` row: the document
   key, the time of the last passing scan and the version of the list it was checked against
   (`SCREENING_LIST_VERSION`), never the nationality. No current screening → `NOT_SCREENED` (403); the
   person scans again. The contract's own updatable list compares ISO codes and never matches 1000, so
   our list is applied here instead: when it changes, the version goes up, and every account screened
   against an older list leaves the next published tree until it scans again (review M-1).
4. The operator runs `npx tsx scripts/credential-root.ts --snapshot`: it builds the tree from every
   credential that is not revoked, not expired and currently screened, stores it, and prints the root.
   The issuer publishes that root with `update_root`, then the operator records it with
   `--published <root> --tx <hash>`. Members get their paths from the stored tree, never from a tree
   rebuilt per request, and the path says whether its root is published (review L-4, R-1).
5. An application proves "one verified human, once, in my scope" inside its own private function: it
   calls `verify_and_claim(member, app_scope, …)` with the member's authentication witness, and the
   scope is `H(application, app_scope)`, so no application can spend another's scope (SEC-I10, review
   H-1). The member's own account can also call it directly (authwit nonce 0).

Trust in Phase A: we still decide who gets a leaf. What becomes trustless is the use: membership,
expiry and one action per scope are proven on the device and enforced by Aztec.

Built on 6 Dec 2026:
- client step: `lib/aztec/credential-client.ts` derives `secret = H([wallet salt, signing key],
  DOM_SEP__IDENTITY_SECRET)` and `member` = the Aztec address, sends only the commitment, then fetches
  its path and checks it against its own leaf before trusting the root (`PATH_MISMATCH` otherwise);
- path endpoint: `GET /api/personhood/credential/path` (caller only, rate limited) returns leaf index,
  32 siblings, root, salt, expiry, jurisdiction and `published`, from the stored tree; 409
  `NOT_IN_TREE_YET` until the next tree includes the leaf;
- a person whose Aztec account changed (new commitment) moves the credential after a fresh ZKPassport
  scan, within 15 minutes of it, but only while the credential was never in a published tree
  (review L-6). Claims are nullified per member, so after a publication a new member could claim
  the same scopes again (SEC-I2): the move is then refused with `COMMITMENT_LOCKED` (409). A
  per-person nullifier is Phase B;
- the operator can revoke a credential: `--revoke <wallet>`;
- Settings → Identity shows the "Aztec credential" card once the person is verified.

Still to do for Phase A to run on the network:
- a scheduled root publication with the issuer key held outside the web server (manual today, by rule);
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

## BN254 (7 December 2026)

The credential is issued from a ZKPassport verification, and both the ZKPassport proof and Aztec's
own proofs are made over BN254, which the Ethereum Foundation advised on 6 December 2026 to treat as
insecure, including against classical attackers
([post](https://blog.ethereum.org/2026/12/06/bn254-security-warning)). The credential therefore
inherits the security of the ZKPassport proof behind it: "one verified human" is only as strong as
that proof. Until ZKPassport offers proofs that do not rely on BN254, any public description of the
credential links to `/docs/bn254`, and the re-verification designed in `docs/PERSONHOOD.md`
(§BN254) applies to it too: a re-verified binding re-issues its credential.

## What must be true before we present it

- External audit report published (not started; no auditor is engaged).
- Phase A run end to end on the test network, with numbers: proving time on an iPhone and a mid-range
  Android, transaction fee, root publication cost.
- Privacy policy describing ZKPassport processing (done 4 Dec 2026 in `lib/docs/pages/legal.ts`,
  pending lawyer review).
- The two-browser payment test on Alpha (R8).
- A public answer on BN254 for ZKPassport proofs (`docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md` §8, B1–B2).

## Operator

- Migrations: `20261204120000_human_credential`, `20261206120000_personhood_screening`,
  `20261206180000_credential_review` (applied on deploy).
- Dry run: `npx tsx scripts/credential-root.ts`. Store a tree: `--snapshot`. After the issuer's
  `update_root` lands: `--published <root> --tx <hash>`. Revoke: `--revoke <wallet>`.
- At most two root updates per hour: the contract keeps the two replaced roots valid for an hour each
  and refuses a third update inside both, unless `revoke_previous_root` is called first (SEC-I11).
- `update_sanction_root` takes effect at once and refuses 0; publish the list before its root.
- Publishing a root is a transaction by the issuer: never automatic, never from the web server.
- When `SANCTIONED_NATIONALITIES` changes, raise `SCREENING_LIST_VERSION` in the same commit.
