# Aztec Forum — Update VI (Publish TODAY Before Anything Else)

> **MANDATORY 3-STEP ACTION FOR THE OPERATOR:**
> 1. Open [thread #8702](https://forum.aztec.network/t/ledger-chat-messaging-and-private-payments-on-aztec-network/8702) and **EDIT the first post** to **delete the "Peer Review" line** naming `@zac-williamson`, `@koenmtb1`, `@spalladino`, and `@jaosef`.
> 2. Confirm this PR/branch changes are live on `ledgerchat.org` and `github.com/humanityledger/Ledger-Chat`.
> 3. Post the text below as **Update VI** (same day).

---

## Text to Post

**Update VI: two corrections, and our mainnet Oxide pilot + BN254 breakdown**

**Corrections.** The first post of this thread previously contained a "Peer Review" line listing four people from Aztec Labs. They did not review or endorse Ledger Chat. That line was wrong, I have removed it, and I apologise to them. Nobody at Aztec Labs or the Aztec Foundation has reviewed or endorsed this project.

Earlier versions of our docs also stated that an external audit had started. None has, and no auditor is engaged (`deployments/aztec-mainnet.json`: `"audit": null`). Every page and script in the repository now reflects that honestly.

**Where we are (23 December 2026)**

- **Closed cUSDC beta on Aztec Alpha (6.0.0 "Tierra"):** capped per payment (≤100 cUSDC), exits-only lever, client-side balance-delta detection for AIP-20 `cUSDC` receipts (`lib/aztec/wallet/history.ts`, mitigating `A-06` without sender/txHash until an upstream private event exists). Archived hashes in the repo are from operator accounts; independent two-person evidence (R8 Level 2) is being archived in `docs/alpha/R8_LEVEL2_RECORD.md`.
- **Mainnet Oxide pilot cycle (7 December 2026, `oxide.stage: "spike"`, off for general users):** `0.5821 DAI` deposited, `0.2 DAI` private payment (L2 block `82,317`, `0x13364826…b25f`), `0.2 DAI` withdrawn (L2 block `82,366`, `0x01084467…25ce`, Ethereum block `26,580,071`). We added client-side AWS Nitro attestation verification (CBOR/X.509/ES384/`PCR0`) and enclave signature checks *before* proving.
- **Public layer-by-layer BN254 assessment:** `https://ledgerchat.org/docs/bn254?utm_source=forum&utm_campaign=bn254`
- **Evaluator guide & open specs:**
  - Oxide browser kit: `https://github.com/humanityledger/Ledger-Chat/blob/main/docs/ecosystem/OXIDE_BROWSER_VERIFY_KIT.md`
  - G7 binding spec (`hl/aztec-binding/v2`): `https://github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/G7_BINDING_SPEC.md`
  - External review package: `https://github.com/humanityledger/Ledger-Chat/blob/main/docs/audit/EXTERNAL_REVIEW_PACKAGE.md`

**Three concrete questions for Aztec Labs / ecosystem engineers**

1. **Oxide B4:** The enclave receives each spender's *master* nullifier hiding key (`tee-enclave/src/signer.ts`), which spans other apps. Could an app-scoped key (`computeAppNullifierHidingKey(master, oxide_token)`) suffice?
2. **Oxide B3:** Which release tag, pins, and licence should independent apps integrate against? (`aztec-labs-eng/oxide` had no top-level `LICENSE` at `e270827`; we vendored MIT files from `zkmoney-public` `d3b7ea0`.)
3. **AIP-20 A-06 & auditors:** Is a private transfer event planned for `aztec-standards` AIP-20, and which auditors with `aztec-nr` experience would you recommend for `PrivateEscrow`, `PaymentStream`, and `IdentityCredential`?
