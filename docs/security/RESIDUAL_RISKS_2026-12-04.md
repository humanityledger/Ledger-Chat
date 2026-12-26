# Residual risk register, 4 December 2026

This register replaces the RISK table in `docs/AUDIT_DOSSIER.md`, which is kept as it was written on 31 October 2026.

Every state below rests on evidence that can be re-run. **CLOSED** means the risk no longer applies to code that ships, not that it was audited: `"audit"` stays `null` (`deployments/aztec-mainnet.json`) until an external audit is done and its report published; none has started.

| ID | Risk | State | Evidence or plan |
|---|---|---|---|
| RISK-01 | Proving fails on weak devices | **MITIGATED** | The wallet stops before any proof when the fee cannot be paid, and marks the entry failed (`lib/aztec/wallet/client.ts` runLocked). Not measured on low-end phones |
| RISK-02 | Sequencer censorship | **ACCEPTED** | Aztec property: a sequencer can delay a transaction but cannot forge one. Resubmission is described in `docs/SEQUENCER_RESILIENCE.md` |
| RISK-03 | MLS metadata (timing, size, membership) visible to the transport | **ACCEPTED** | Outside the threat model. No traffic-analysis protection is claimed |
| RISK-04 | Client bugs in the PXE path, the wallet or the binding | **OPEN** | Tests reduce this risk; they do not close it. Fail-closed gates are guarded by `test/unit/security/value-path-fail-closed.test.ts` and `test/unit/aztec/integrity-guards.test.ts`. It closes only with an external review |
| RISK-05 | Supply-chain compromise | **OPEN, reduced on 4 Dec** | Done: GitHub Actions pinned by commit SHA; the required CI job runs `npm ci --ignore-scripts`; the lockfile only contains registry packages with sha512 integrity; SLSA provenance covers the real release subjects (`test/unit/security/supply-chain-pins.test.ts`). Still open: high-severity `npm audit` findings (prisma, effect, next); the Docker base image is not pinned by digest |
| RISK-06 | VK / artifact substitution | **CLOSED for what ships** | aztec-nr artifacts are pinned by SHA-256 (`lib/aztec/artifact-pins.ts`, `--check` in CI). The artifact fetched at run time is checked against its pin before use. The standalone circuits are retired |
| RISK-07 | Hardhat blocked in a local sandbox | **CLOSED** | Contract tests run in CI (required check "Contract Tests (Hardhat)") |
| RISK-08 | Node or network swapped during a session | **CLOSED on 4 Dec** | Each transaction re-reads the node identity before proving (`lib/aztec/wallet/integrity-guards.ts`) |
| G7-POSSESSION | A peer announces an address built from someone else's viewing keys | **OPEN, fix written and off** | `docs/aztec/G7_V3_IVSK_POSSESSION.md`: connected to payments on 25 Dec 2026, off. Activation needs review, R8 and the operator |
| G7-R8 | Binding not yet run between two people | **OPEN** | Needs two people with `docs/alpha/R8_SESSION.md`. Nothing external blocks it |
| PASSKEY-DEVICE | PRF passkey path not yet tried on a real authenticator | **OPEN** | Needs one real device (iOS, Android or a FIDO2 key with PRF) |
| FEE-PAYER | Each account is the public fee payer on Alpha | **ACCEPTED, stated** | Disclosed before every payment (`lib/privacy/disclosure.ts`). Private FPC exists in code and is off |
| STALE-TAB | A tab left open on an older build keeps starting new payments with code that a later fix replaced | **CLOSED on 9 Dec** | Build floor: `AZTEC_MIN_CLIENT_BUILD` on the server (`lib/aztec/value-mode.ts`, `GET /api/aztec/value-mode` → `minBuild`). An older tab is exits-only until it reloads; its exits keep working. A value the server cannot read pauses new value (`test/unit/aztec/value-mode.test.ts`, `value-mode-route.test.ts`) |
| PRIVATE-FEE-FALLBACK | With private fees switched on, a failed private-fee setup fell back to a public fee payer, with only a console warning | **CLOSED in code on 6 Dec (A-9); flag still off** | The payment stops with `PrivateFeeUnavailableError` before any proof and pays publicly only when that one call carries the person's confirmation (`lib/aztec/private-fees.ts`, `PublicFeeConsent`; `test/unit/aztec/private-fee-fallback.test.ts`, `public-fee-consent.test.ts`). Switching the flag on still needs the run in `docs/PRIVATE_FEES.md` §3 |
| LEGACY-PLAINTEXT | Posts of communities created before 24 Nov 2026 stay readable by our server | **OPEN, operator decision** | Exporting and deleting them is irreversible, so it is the operator's decision (the operator) |
| XMTP-LABS-CLOSING | The XMTP Labs network closes in early 2027 | **OPEN, plan** | `docs/xmtp/SELF_HOSTED_MIGRATION.md`, M0–M7 |
| PQ-HNDL-NOTES | Aztec note encryption is ECDH over Grumpkin, so it can be harvested now and decrypted later | **DEPENDS ON AZTEC** | Addresses travel only inside E2E conversations. Aztec plans its post-quantum migration (`lib/security/post-quantum.ts`) |
| PQ-OWN-KEM | Our own ML-KEM-768, with no review from outside | **IN USE since 24 Dec, never alone** | Adding a device and linking a computer agree their key with X-Wing and P-256 together, so P-256, X25519 and ML-KEM must all fail. Passes the vectors of NIST ACVP and OpenSSL, and agrees with a third implementation on new keys in every run (`test/unit/crypto/second-opinion.test.ts`). Decision: `docs/ADR/010-una-sola-ml-kem.md` |
