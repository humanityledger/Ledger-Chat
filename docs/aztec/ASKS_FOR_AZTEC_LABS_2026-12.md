# Asks for Aztec Labs, December 2026 (DRAFT for the operator)

> **Status: draft, not sent.** The operator reviews and sends it. Nothing in this file is a public statement.
> Aztec Labs has not reviewed, endorsed or partnered with this project (`docs/audit/START_HERE.md`,
> `CLAUDE.md` §1). Every answer is archived with its date in `docs/AZTEC_DECISIONS.md` (OPEN → RESOLVED)
> and changes code only through a PR with a test.

We ask only what the code leaves us genuinely unsure about. Each item names the code and what we do today.

## 1. Open questions (Q1–Q10 of `docs/AZTEC_DECISIONS.md`, 11–13 of `docs/EVALUATION_DOSSIER.md` §15)

| # | Question | Code | What we do today |
|---|---|---|---|
| Q1 | Is one settlement nullifier shared by `claim` (anchor ≤ deadline) and `refund` (anchor > deadline) the idiomatic way to make the two endings exclusive? | `contracts/aztec/escrow/src/main.nr` (`DOM_SEP__ESCROW_SETTLED`) | As described; TXE tests incl. `claimed_escrow_cannot_also_be_refunded` |
| Q2 | Is a keyed deployment (public keys from a secret both parties share) the pattern you recommend for a contract that holds a private balance? | `lib/aztec/keyed-deploy.ts`, `lib/aztec/agreement-invite.ts` | One instance per agreement; address and class recomputed before accepting |
| Q3 | Is depending on the standard Token interface preferred, and how do we avoid a duplicated `aztec` crate when doing so? Is AIP-20 the target interface? | `contracts/aztec/escrow/src/`, `contracts/aztec/streams/src/` | Raw `transfer_in_private((Field),(Field),u128,Field)` selector |
| Q4 | Stream cancel shares a per-state nullifier with withdraw. Is that your pattern, or a delayed public mutable for the cancel time? | `contracts/aztec/streams/src/main.nr` (`DOM_SEP__STREAM_STATE`) | Shared state nullifier |
| Q5 | Is there a better way to bound a time-dependent value in a private function than expiring the cancel 600 s after its anchor block? | `contracts/aztec/streams/src/main.nr` (`CANCEL_MAX_TX_LIFETIME`) | 600 s expiry |
| Q6 | Is padding `gasUsed` from `simulate({ includeMetadata: true })` the approach you recommend, and what padding is safe for private functions and teardown? | `lib/aztec/fee-juice.ts` (`gasLimitsFromSimulation`) | 25 % plus a fixed margin |
| Q7 | What is the recommended path to pay fees privately on Alpha today (a shared private FPC), and is there a reference for apps? | `lib/aztec/private-fees.ts`, `docs/PRIVATE_FEES.md` | Own Fee Juice, disclosed before every payment; shared PrivateFPC behind a flag that is off |
| Q8 | How do you expect consumer apps to onboard users with no AZTEC: a sponsor contract per app, or something at the protocol level? | `docs/MAINNET_READINESS.md` (R4), `app/fees/page.tsx` | Bridge from L1, or a contact pays through a fee link; Ledger Chat sponsors no fee |
| Q9 | Is there a supported way to prove control of an address's privacy keys without revealing them? | `lib/aztec/peer-binding.ts`, `docs/aztec/G7_V3_IVSK_POSSESSION.md` | Signing-key proof (G7) plus first-use pin; v3 draft off |
| Q10 | Is note discovery guaranteed in 6.0.0 for a recipient who was offline, without extra tagging, and for how long? | `lib/aztec/wallet/client.ts` | Standard PXE sync only |
| 11 | Will there be a canonical list of token classes (with artifacts) that wallets can trust on Alpha? | `lib/aztec/token-check.ts`, `lib/aztec/token-dialect.ts` | Two dialects (reference Token for the test token, AIP-20 for cUSDC), classes pinned |
| 12 | How should a wallet discover notes from a sender it has not registered: the `HandshakeRegistry` of `@aztec-labs/standard-contracts` 6.0.0, or something else? | `lib/aztec/wallet/client.ts` (`registerChatPeers`, `addSender`) | Chat contacts verified by G7 are registered as senders |
| 13 | The aztec-standards Token emits no private event on a private-to-private transfer. How should a wallet show received amounts and senders? | `lib/aztec/wallet/client.ts` (`loadActivity`), `lib/aztec/wallet/history.ts`, `lib/payments/paid-requests.ts` | Client-side balance-delta detection (`trackNoteReceipts` in `history.ts`, mitigated without sender/txHash); requests in cUSDC still stay "announced" until upstream emits an event or a probable-match UX is confirmed. |

## 2. Technical review we would value

**`IdentityCredential` (`contracts/aztec/identity/src/main.nr`)**, changed by our security review of 6 December 2026 (`docs/audit/SECURITY_REVIEW_2026-12-06.md`):

- `verify_and_claim(member, app_scope, …, authwit_nonce)` with `#[authorize_once("member", "authwit_nonce")]` (H-1).
- The claim scope is `H(msg_sender, app_scope)` with `DOM_SEP__IDENTITY_SCOPE`, so one application cannot consume or pre-empt another's (SEC-I10).
- Two grace slots for replaced roots (SEC-I11), an empty sanction root refused (L-1), constructor checks (R-2).

Two concrete questions:

1. **Private authwit across accounts.** In TXE, an application *account* sending the transaction cannot use the member's private authwit: the member's account contract fails with "Failed to get a note" reading its signing key. The working flow is the member's own transaction calling an application contract, which calls `verify_and_claim` (`contracts/aztec/test_identity_app`). Is that the intended model for "an app proves one human for a member", and is there anything else we should rely on?
2. **Root history.** Is a fixed number of grace slots the pattern you recommend for a root an issuer updates, or is there a better primitive?

**The portal's use of the Inbox and Outbox** (`contracts/portal/HLPortal.sol`, `contracts/aztec/portal_token/src/main.nr`): the L2→L1 message `withdraw(address,uint256,address,bool)` (selector `12eeff7e`), the consumption on L1, and the deposit messages. Not deployed anywhere; wave 2 waits for the external review.

## 3. Phase B: a per-person nullifier from ZKPassport

We would like to verify ZKPassport's outer proof (recursive UltraHonk) inside a private Aztec function and insert the credential leaf with a nullifier over ZKPassport's scoped unique identifier. That would remove the issuer's secret and close the L-6 limitation (one person, two members). Before writing code we will publish a design note with gates, mobile proving time and root maintenance. We ask for guidance on:

1. Verifying a recursive UltraHonk proof from another circuit inside a private function on 6.0.x: cost, and whether a verification key can be pinned in contract storage.
2. Binding ZKPassport's identifier (scoped to a domain) to an Aztec scope without making it linkable across applications.
3. Keeping ZKPassport's certificate-registry roots current on Aztec: who publishes them, and how often.

## 4. Private fees

The recommended path for apps to pay fees privately on Alpha (Q7, Q8 above). Our code stops a payment rather than silently making the account the public fee payer when private fees are on and cannot be used (A-9, `feeFallbackDecision` in `lib/aztec/private-fees.ts`).

## 5. Next network upgrade

The date, the breaking changes, and whether there will be a migration period for notes and balances. We prepare with `docs/AZTEC_UPGRADE_MIGRATION.md` and a `claude/aztec-v7` branch once release notes exist. The client fails closed on a `rollupVersion` change.

## 6. Auditors and programmes

We have no external audit and no auditor engaged. We ask for an introduction to auditors with aztec-nr experience, and whether there is a grant or review programme for ecosystem apps. The scope, artifacts, tests and known issues are ready in `docs/audit/EXTERNAL_REVIEW_PACKAGE.md`.

## 7. A joint testnet run of the credential

A run of `IdentityCredential` on testnet (B-2): issuance, snapshot, `update_root` signed by the issuer, and `verify_and_claim` from the account and from an application with an authwit. Timings would be measured on an iPhone and a mid-range Android, with transaction hashes recorded in `docs/AZTEC_HUMAN_CREDENTIAL.md`. It would be a public-good demonstration that any Aztec app could reuse (B-5).

## 8. BN254 (added 7 December 2026)

The Ethereum Foundation advised on 6 December 2026 that BN254 be treated as insecure, including against classical attackers ([post](https://blog.ethereum.org/2026/12/06/bn254-security-warning)). Two of our layers rely on it: Aztec's proofs (the private wallet) and ZKPassport's proofs (one verified account per person, `lib/personhood/verify.ts`). What we tell people is generated from `lib/security/bn254.ts` and published at `/docs/bn254`. Our questions:

| # | Question | Code | What we do today |
|---|---|---|---|
| B1 | What is ZKPassport's plan for its UltraHonk proofs over BN254, and on what timeline? | `lib/personhood/verify.ts`, `lib/personhood/config.ts` | Verify every proof on our server with `@zkpassport/sdk`; the inventory marks the layer as weakened. |
| B2 | Will ZKPassport offer an independent check an app can verify next to the proof (a device or enclave attestation)? | `app/api/personhood/verify/route.ts` | None beyond the proof, the face match and the single-use nonce. |
| B3 | Which repository, commit and pins are the official Oxide release (TeeRegistry, approved PCR0, fleet endpoint, portal and token per asset)? And under which licence may an app ship it? We vendor a part of `aztec-labs-eng/zkmoney-public` `d3b7ea0` (MIT, with its NOTICE); the Oxide repository has no LICENSE file. | `docs/aztec/OXIDE_INTEGRATION.md` §4, `vendor/oxide/` | Integrated behind `NEXT_PUBLIC_OXIDE=pilot` (off for everyone else); `oxide.stage` is `spike` and `pins.verifiedOnChain` is `true` in `deployments/aztec-mainnet.json`, after a full mainnet pilot cycle on 7 Dec 2026 (blocks 82,317 / 82,366). |
| B4 | The enclave receives each spender's master nullifier hiding key (`tee-enclave/src/signer.ts`). Reading the code, its holder could derive the key of any app and recognise the spender's nullifiers in other tokens. Is that right, and could a key for the Oxide token alone be enough? | `docs/aztec/OXIDE_INTEGRATION.md` §2 | We tell people so before their first payment, with who sends, who receives and how much. |
| B5 | Can another app register tokens with Oxide or run its own enclave fleet, and is there a process for it? What are the per-note limits? | — | — |
| B6 | Is Grumpkin, which our note encryption uses, affected by the BN254 warning? | `lib/security/post-quantum.ts` (`aztec-notes`) | Marked "not mentioned by the warning". |
| B7 | Is there guidance for people holding assets on Aztec that do not go through Oxide? | `/docs/bn254` §6 | We link to Aztec's guidance once published, and ask no one to move funds. |
| B8 | Would you review our Oxide integration before we switch it on? | `lib/aztec/oxide/`, `docs/aztec/OXIDE_INTEGRATION.md` | — |
