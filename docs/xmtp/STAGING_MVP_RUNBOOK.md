# XMTP Self-Hosted Staging MVP Runbook (Early 2027 Continuity)

> **Scope:** Minimum viable continuity verification before XMTP Labs closes its hosted network in early 2027. **Do NOT** build a 3M-MAU Kubernetes cluster until real user volume requires it. Full plan: [`SELF_HOSTED_MIGRATION.md`](SELF_HOSTED_MIGRATION.md).

## Current Verified State (21 December 2026)

- **M1 Staging:** `xmtp.ledgerchat.org` deployed on Railway running backend `8.0.0-rc5` (deployment `d705f2ce`, backup `antes-rc5-2026-12-13`, `"backend ready to serve"`).
- **M2 Auth:** `POST /api/xmtp/token` (ES256, 10-min TTL, HMAC `sub`) + `GET /api/xmtp/jwks` implemented in code; off until secrets are configured.
- **M3 Client:** `@xmtp/browser-sdk-v8` (`8.0.0`) isolated behind `NEXT_PUBLIC_XMTP_SELF_HOSTED=true` in [`lib/xmtp/v8/load.ts`](../../lib/xmtp/v8/load.ts) (0 SDK 8 modules bundled when off).

## Known Risks Before Cutover

| ID | Risk | Constraint |
|---|---|---|
| R1 | Release candidate (`8.0.0-rc5`) | Pin by digest; stay on staging until stable release exists |
| R3 | SDK 8 browser DB is unencrypted | Disclose plainly in `docs/TRUST.md` and `DATA_INVENTORY.md` before M6 |
| R4 | No interop with other XMTP apps | Announce cutover date in advance; old conversations become read-only after import |
| R9 | SDK 8 WASM is ~42 MB (~7 MB gzip) | Lazy-load only in `/chat` after sign-in; measure cold start on mid-range mobile before M6 |

## 5-Step MVP Staging Test (Tasks A4 & A5)

1. Confirm staging secrets (`XMTP_JWKS_URL`, ES256 signing key) and verify `grpc-health-probe` + `GetConfiguration` return `org.ledgerchat.xmtp.staging`.
2. Build staging only with `NEXT_PUBLIC_XMTP_SELF_HOSTED=true` and `NEXT_PUBLIC_XMTP_BACKEND_URL=https://xmtp.ledgerchat.org`.
3. Run 2 test installations (A & B): create DM, send 20 messages, reload both tabs, verify stream delivery, verify restart recovery.
4. Verify G7 (`hl/aztec-binding/v2`) binds the new SDK 8 inbox IDs to the exact same Aztec addresses with zero cross-inbox replay.
5. Measure cold download time & peak RAM of the 42 MB WASM bundle on one real phone (`R9`). Record results here before planning M6 cutover.
