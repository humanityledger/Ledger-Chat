# Multi-Channel Technical Launch Kit (X, LinkedIn, Show HN) — 100% English

> **Preconditions before posting anything:**
> 1. Post #1 of Aztec Forum thread `#8702` edited (false "Peer Review" line removed).
> 2. Update VI (`FORUM_UPDATE.md`) posted on thread `#8702`.
> 3. GitHub social preview uploaded (`assets/launch/social-preview.png`) and changes merged/deployed on `ledgerchat.org`.
>
> **Timing (avoid Dec 24–26 holiday dead zone):**
> - **Wave 1 (Primary X Boom):** Tuesday **22 Dec 2026, 14:00 UTC**. Attach native **25s demo video** (or `assets/launch/architecture.png`) to Tweet 1; **NO external URL in Tweet 1**.
> - **Wave 1b (G7 + LinkedIn + Grant Proposal):** Wednesday **23 Dec 2026, 14:00 UTC**.
> - **Wave 2 (Year-End Recap + Show HN):** Monday **28 Dec** or Tuesday **29 Dec 2026, 14:00 UTC**.
>
> **Hard safety rules:** No private keys, no DOB/documents, no invite codes, no personal balances, no `AZTEC` price/airdrop talk, no implied endorsement from Aztec Labs, EF, XMTP Labs, human.tech, or Ledger SAS.

---

## 1. Wave 1 — Primary X Thread (Tue 22 Dec, 14:00 UTC)

Every tweet below is checked to be ≤ 280 characters (URLs count as 23 chars on X).

**1/6**
Right after @aztecnetwork Labs open-sourced Oxide (2-of-2 proof + AWS Nitro enclave bridge), we wired it into a live browser wallet on Aztec 6.0 "Tierra" and ran a full mainnet pilot cycle: deposit → private pay → L1 exit.

What we found in the open: 🧵

**2/6**
Mainnet cycle (7 Dec 2026, 2 operator accounts, pilot flag off for others):
• 0.5821 DAI into OxidePortal
• 0.2 DAI private pay — L2 block 82,317
• 0.2 DAI L1 exit — L2 block 82,366 / ETH block 26,580,071

On chain: note hashes, nullifiers, fee. No sender, recipient, or amount.

**3/6**
Two checks added in-browser *before* proving:
1. Full AWS Nitro attestation check (root cert, X.509, ES384, PCR0 vs TeeRegistry) — real docs use indefinite-length CBOR maps.
2. Enclave signature check *before* UltraHonk proving, so invalid notes are never sent.

**4/6**
Two honest findings shared upstream:
• Oxide's enclave sees sender/recipient/amount inside HPKE AND gets the *master* nullifier hiding key (spans other tokens, cannot spend). Could a token-scoped key suffice?
• AIP-20 `cUSDC` emits no private transfer event yet (UX gap).

**5/6**
We also documented a reproducible `@zkpassport/sdk` Node 22 ESM loading bug (with a CJS `createRequire` workaround) and published our layer-by-layer BN254 status: messages never used BN254; Aztec & ZKPassport proofs do.

https://ledgerchat.org/docs/bn254

**6/6**
No external audit yet (`audit: null`). No airdrop chasing. Just open-source MIT/Apache-2.0 engineering on Aztec Tierra.

Evaluator guide, Oxide browser kit & G7 address-binding spec:
https://github.com/humanityledger/Ledger-Chat

Stars, issues & tough security reviews welcome.

---

## 2. Wave 1b — Standalone X Post: G7 Address Binding (Wed 23 Dec, 14:00 UTC)

**G7**
E2E encrypted chat still has a payment trap: a relay can swap the payee address.

Our open G7 spec (`hl/aztec-binding/v2`) pins an Aztec address to an XMTP inbox + network via Schnorr over Grumpkin, re-checked before every send.

Spec:
https://github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/G7_BINDING_SPEC.md

---

## 3. Wave 2 — Year-End X Post: Post-BN254 Reality Check (Mon 28 / Tue 29 Dec, 14:00 UTC)

**W2**
Year-end honesty check on Aztec 6.0 "Tierra" post-BN254:
• Oxide browser kit verified on mainnet (82,317 / 82,366)
• AIP-20 A-06 RFC + balance-delta UX
• Self-hosted XMTP staging on rc5
• Unverified wallet exits stay open past Dec 31

https://ledgerchat.org/docs/bn254

*(Append R8 Level 2 video/link ONLY if `docs/alpha/R8_LEVEL2_RECORD.md` is completed with archived hashes and written consent of both independent participants.)*

---

## 4. LinkedIn Post (Wed 23 Dec, 14:30 UTC — Links in First Comment!)

On 6 December, the Ethereum Foundation advised treating BN254 as insecure even against classical attackers — and Aztec Labs open-sourced Oxide (a 2-of-2 check combining Aztec ZK proofs with AWS Nitro enclaves).

Within 24 hours we integrated Oxide behind a pilot flag inside Ledger Chat's in-browser wallet (Aztec 6.0 "Tierra") and executed a complete mainnet pilot cycle with two operator accounts:
• 0.5821 DAI deposited into OxidePortal
• 0.2 DAI private transfer (L2 block 82,317)
• 0.2 DAI withdrawal back to Ethereum (L2 block 82,366 / ETH block 26,580,071)

Three practical lessons we are publishing openly under MIT OR Apache-2.0 for other engineers:
1. Verify the full AWS Nitro attestation (including indefinite-length CBOR maps and ES384 chain against `TeeRegistry.PCR0_HASH()`) and enclave signatures *before* generating the UltraHonk proof.
2. Be transparent about TEE privacy boundaries: inside HPKE, Oxide's enclave sees sender, recipient, amount, and the spender's *master* nullifier hiding key (we opened an upstream question on token-scoped keys).
3. Client-side privacy UX still hits real gaps: AIP-20 tokens (`cUSDC`) emit no private transfer event yet, and `@zkpassport/sdk` ESM breaks under Node 22 when externalized in Next.js 15 (workaround documented).

What we are NOT claiming: there is no external audit yet (`audit: null`), no institutional endorsement, and no public launch beyond a capped closed beta. If you work on Noir, Aztec, TEEs, or applied cryptography, brutal code review is the most valuable thing you can share.

Links (code, evaluator guide, BN254 breakdown, and open specs) are in the first comment.

---

## 5. Show HN Submission (Mon 28 / Tue 29 Dec, 14:00 UTC)

- **Title (≤80 chars):**
  `Show HN: Ledger Chat – MLS chat with browser-proved Aztec payments & Nitro check`
- **URL:** `https://github.com/humanityledger/Ledger-Chat`
- **First comment (author note — plain, humble, technical):**
  Hi HN — I'm the operator, solo builder behind Ledger Chat (MIT OR Apache-2.0). It pairs XMTP's implementation of MLS (RFC 9420) for encrypted messaging with an in-browser Aztec 6.0 ("Tierra") private wallet where UltraHonk proofs run locally in WebAssembly.

  Two things that may be interesting to systems/crypto folks here:
  1. G7 (`docs/aztec/G7_BINDING_SPEC.md`): binds a peer's Aztec address to their authenticated XMTP inbox and network version with a Schnorr signature over Grumpkin so a relay cannot swap payment destinations.
  2. Oxide browser verification (`docs/ecosystem/OXIDE_BROWSER_VERIFY_KIT.md`): after the EF BN254 warning on 6 Dec 2026 and Aztec Labs open-sourcing Oxide (2-of-2 proof + AWS Nitro enclave), we completed a mainnet pilot cycle (blocks 82,317 / 82,366) adding client-side CBOR/X.509/ES384/PCR0 attestation checks and pre-prove enclave signature verification.

  Explicit limits upfront: no external audit yet (`audit: null`), private payments are in a capped closed beta (operator hashes archived; independent two-person evidence tracked in `docs/alpha/R8_LEVEL2_RECORD.md`), BN254 affects Aztec and ZKPassport proofs (not messages; breakdown at `https://ledgerchat.org/docs/bn254`), and XMTP Labs is closing its hosted network in early 2027 (self-hosted staging on `8.0.0-rc5`).

  Happy to answer anything on client-side proving, Nitro CBOR edge cases, or the `master nullifier hiding key` privacy tradeoff.

---

## 6. First-3-Hours Reply Playbook

1. Reply to every genuine technical question within **15 minutes**, linking exact `file:line` or Aztecscan tx hashes.
2. If someone flags a bug or flaw: thank them, open a GitHub issue immediately, link it in your reply, and patch it openly.
3. Convert recurring questions into `good first issue` tickets so stars turn into contributors.
4. Ignore trolling, price talk, and airdrop demands completely.
