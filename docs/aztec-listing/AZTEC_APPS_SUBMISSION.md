# Aztec Apps Directory — "Submit a Project" Payload

> Copy-paste into **"Submit a Project"** on `https://aztec.network` after fixing forum thread `#8702` and (ideally) attaching archived R8 Level 2 hashes in `docs/alpha/R8_LEVEL2_RECORD.md`.

- **Project Name:** Ledger Chat
- **Category:** Wallets & Payments / Identity / Messaging
- **Website:** `https://ledgerchat.org`
- **Repository:** `https://github.com/humanityledger/Ledger-Chat`
- **Licence:** `MIT OR Apache-2.0`
- **Network:** Aztec Alpha (`6.0.0` "Tierra", Ethereum L1 chain `1`, rollup version `2070860440`)
- **One-liner (≤140 chars):**
  `Encrypted messaging (XMTP/MLS) with in-browser Aztec 6.0 private payments, ZKPassport anti-Sybil binding, and an Oxide pilot verified on mainnet.`
- **Description (1 paragraph):**
  Ledger Chat combines end-to-end encrypted messaging (XMTP v3, MLS RFC 9420) with in-browser Aztec 6.0.0 ("Tierra") private payments via `EmbeddedWallet`. Before a private payment in chat, clients verify a Schnorr-over-Grumpkin G7 proof (`hl/aztec-binding/v2`) binding the peer's Aztec address to their XMTP inbox and network so relays cannot swap addresses. Accounts support ZKPassport one-person-one-account binding and WebAuthn PRF passkeys. On 7 December 2026 we completed a full mainnet Oxide pilot cycle (`0.5821 DAI` deposited, `0.2 DAI` private transfer in L2 block `82,317`, `0.2 DAI` withdrawn in L2 block `82,366` / Ethereum block `26,580,071`) with client-side AWS Nitro attestation and enclave signature checks prior to proving. The codebase is open source with no external audit yet (`audit: null`) and explicit BN254 disclosures at `https://ledgerchat.org/docs/bn254`.
- **Verifiable Links:**
  - Evaluator guide: `https://github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec-listing/EVALUATOR_GUIDE.md`
  - BN254 & Oxide breakdown: `https://ledgerchat.org/docs/bn254`
  - Oxide browser kit: `https://github.com/humanityledger/Ledger-Chat/blob/main/docs/ecosystem/OXIDE_BROWSER_VERIFY_KIT.md`
  - G7 binding spec: `https://github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/G7_BINDING_SPEC.md`
  - R8 Level 2 status: `[INSERT_LINK_OR_HASHES_FROM_docs/alpha/R8_LEVEL2_RECORD.md]`
- **Contact:** Stefan Antonio Cirisanu (`humanityledger@icloud.com`)
- **Reviewer access note:** Closed cUSDC beta (up to 100 members, capped at ≤100 cUSDC). Dedicated reviewer codes provided upon request via email/Signal.
