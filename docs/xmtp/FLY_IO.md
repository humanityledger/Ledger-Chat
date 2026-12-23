# Our XMTP backend on fly.io (`ledgerchat-xmtp`)

Status, 23 Dec 2026: deployed by the operator from `fly.toml` and the root `config.toml` (image `ghcr.io/xmtp/backend:8.0.0-rc5`, region `fra`). **No Ledger Chat user is on it**: the chat runs on Browser SDK 5.2 against the XMTP Labs network, and the SDK 8 client (`lib/xmtp/v8/`) is not connected to the chat yet (M3 in `docs/xmtp/SELF_HOSTED_MIGRATION.md`).

## Finding of 23 Dec 2026 (fixed in this file's PR)

At 14:10 local time the root `config.toml` was changed to `[auth] enabled = false`. That makes the backend open to anyone on the Internet: anybody can create inboxes, publish messages and fill its database through the public fly.io address, and the configuration is public because the repository is.

Why authentication did not work before it was turned off:
1. **Wrong audience.** `config.toml` asked for `audiences = ["xmtp"]`, but the app signs `aud: "xmtp-backend"` (`lib/xmtp/backend-token.ts`). With authentication on, every real token would have been refused.
2. **JWKS URL probably missing on fly.** The backend reads it from `XMTP_JWKS_URL`. A variable `XMTP_JWMS_URL` (misspelt) exists on the Railway web service, which does not use it.

The PR puts authentication back on with the claims the app signs (`required_scopes = ["xmtp"]` too), and `test/unit/xmtp/self-hosted.test.ts` fails if either config turns it off or the claims drift.

## What the operator does on fly.io (in this order)

1. Check that the app publishes its key: open `https://ledgerchat.org/api/xmtp/jwks`. It must answer 200 with one EC P-256 key with a `kid`. A 404 means `XMTP_BACKEND_JWT_PRIVATE_JWK` or `XMTP_BACKEND_SUB_PEPPER` is missing on Railway.
2. Set the secret on fly (one command, it restarts the machine):
   `fly secrets set XMTP_JWKS_URL=https://ledgerchat.org/api/xmtp/jwks -a ledgerchat-xmtp`
3. Check the database secret: `fly secrets list -a ledgerchat-xmtp` must show `XMTP_DATABASE_URL`, and its URL should end in `sslmode=verify-full` (PostgreSQL 17 or later).
4. Deploy the fixed config: `fly deploy -a ledgerchat-xmtp` from the repository root after merging the PR.
5. Read the logs: `fly logs -a ledgerchat-xmtp`. Expect "backend ready to serve", and no line about JWKS, audiences or unknown configuration keys.
6. Optional, for tidiness: delete `XMTP_JWMS_URL` from the Railway web service (unused).

Until step 4 is done, the running machine keeps the open configuration. If the backend is not needed today, `fly scale count 0 -a ledgerchat-xmtp` stops it at once, and `fly scale count 1` starts it again.

## What "turning on our own XMTP" still needs

Not a switch. `NEXT_PUBLIC_XMTP_SELF_HOSTED=true` today only allows the SDK 8 module to load; nothing in the chat calls it. To move people:
- **M3:** connect the SDK 8 client to the chat (`lib/xmtp/client.ts` and every consumer: conversations, streams, groups, device sync, the post-quantum bridge), behind the flag.
- **Proof:** two installations on the backend pass send, read, restart, stream recovery, multi-tab and a 1,000-message soak.
- **M5:** attachments and push.
- **Cutover**, with a date and a notice to users. Existing conversations become read-only after the move, each contact has to sign in again on the new network, there is no interop with other XMTP apps, and the SDK 8 local database is not encrypted (risk R3). Rollback means switching the flag back; messages sent on our network meanwhile do not appear on the Labs network.

The XMTP Labs network closes in early 2027, so this work comes first in the audit prompt (`docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md`, track P).
