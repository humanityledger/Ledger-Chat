# Our XMTP backend on fly.io (`ledgerchat-xmtp`)

Status at 23 Dec 2026, about 14:55 EET (from the operator's fly.io report):

| | |
|---|---|
| App | `ledgerchat-xmtp`, https://ledgerchat-xmtp.fly.dev, region `fra` |
| Image | `ghcr.io/xmtp/backend:8.0.0-rc5` (tag, not yet a digest) |
| Machines | 2 × shared-1x-cpu, 256 MB; `min_machines_running = 1`, `auto_stop_machines = "off"` |
| Database | Fly Managed Postgres `ledgerchat-xmtp-db`, PostgreSQL 17, plan Developer, FRA, direct connection (`direct.*.flympg.net`) |
| Secrets | `XMTP_DATABASE_URL`, `XMTP_JWKS_URL` (both set) |
| Deploys | **Continuous from GitHub `main`**: every merge to main redeploys this app with the root `fly.toml` and `config.toml` |
| Logs | "backend ready to serve", health check passing on 5050; warning `sslmode Prefer does not verify the server certificate` |

**No Ledger Chat user is on it.** The chat runs on Browser SDK 5.2 against the XMTP Labs network, and the SDK 8 client (`lib/xmtp/v8/`) is not connected to the chat yet (M3 in `docs/xmtp/SELF_HOSTED_MIGRATION.md`).

**JWKS checked on 23 Dec 2026, 12:58 UTC:** `https://ledgerchat.org/api/xmtp/jwks` answers 200 with one EC P-256 key, `kid` `hl-1797514774874`, `alg` ES256, public half only (no `d`). The path is public and exempt from the country block (`middleware.ts`, `lib/security/geoPolicy.ts`).

## Finding of 23 Dec 2026 (fixed in this file's PR)

At 14:10 local time the root `config.toml` was changed to `[auth] enabled = false`. That makes the backend open to anyone on the Internet: anybody can create inboxes, publish messages and fill its database through the public fly.io address, and the configuration is public because the repository is.

Why authentication did not work before it was turned off:
1. **Wrong audience.** `config.toml` asked for `audiences = ["xmtp"]`, but the app signs `aud: "xmtp-backend"` (`lib/xmtp/backend-token.ts`). With authentication on, every real token would have been refused.
2. **The JWKS was reported as not answering** at the time. It answers now (checked above). If the backend still cannot fetch it from fly.io, see "What happens when this PR is merged". A variable `XMTP_JWMS_URL` (misspelt) also exists on the Railway web service, which does not use it.

The PR puts authentication back on with the claims the app signs (`required_scopes = ["xmtp"]` too), and `test/unit/xmtp/self-hosted.test.ts` fails if either config turns it off or the claims drift.

## What happens when this PR is merged

fly.io deploys from `main` by itself, so merging this PR redeploys `ledgerchat-xmtp` with authentication on. Nothing else is needed for the switch: `XMTP_JWKS_URL` is already set and the JWKS answers.

Then read the logs (`fly logs -a ledgerchat-xmtp`):
- **"backend ready to serve"**: done. Only clients with a token from `/api/xmtp/token` get in.
- **An error fetching or parsing the JWKS**: the backend cannot reach `ledgerchat.org` the way a browser does. The likely cause is Cloudflare challenging a server request from a data-centre address. Two ways out:
  1. Cloudflare rule: skip bot checks for the path `/api/xmtp/jwks` only.
  2. Point the secret at the Railway address of the web service, which skips Cloudflare: `fly secrets set XMTP_JWKS_URL=https://<railway domain of humanity-ledger>/api/xmtp/jwks -a ledgerchat-xmtp`.

  Neither weakens anything: the JWKS holds only the public key.
- **"unknown configuration key"**: the rc5 image refuses a key. Remove that key from `config.toml` (everything here ran on Railway staging with rc5) and merge again.

If the machines fail their checks, nobody is affected (no users yet). `fly scale count 0 -a ledgerchat-xmtp` stops the app while it is looked at.

## Recommended next, for the operator

1. **Database TLS:** add `sslmode=require` to `XMTP_DATABASE_URL`, or `verify-full` with Fly's CA if they publish it, so the connection is encrypted and the warning goes. One `fly secrets set`; it restarts the machines.
2. **Deploys only when the backend changes:** today every merge to main (many a day) restarts this app. Turn off the GitHub auto-deploy and deploy from a workflow limited to `fly.toml` and `config.toml` (`paths:`) with a `FLY_API_TOKEN` secret, or deploy by hand.
3. **Pin the image by digest** (`ghcr.io/xmtp/backend@sha256:…`) so a re-pushed tag cannot change what runs.
4. **Two machines on one database:** keep one machine until XMTP documents that this backend version runs more than one instance against the same database (not verified here). 256 MB is enough with no users; watch memory once tests start.
5. **Health check:** TCP only proves the port is open. Prefer a gRPC health check once fly supports it for this image.

## What "turning on our own XMTP" still needs

Not a switch. `NEXT_PUBLIC_XMTP_SELF_HOSTED=true` today only allows the SDK 8 module to load; nothing in the chat calls it. To move people:
- **M3:** connect the SDK 8 client to the chat (`lib/xmtp/client.ts` and every consumer: conversations, streams, groups, device sync, the post-quantum bridge), behind the flag.
- **Proof:** two installations on the backend pass send, read, restart, stream recovery, multi-tab and a 1,000-message soak.
- **M5:** attachments and push.
- **Cutover**, with a date and a notice to users. Existing conversations become read-only after the move, each contact has to sign in again on the new network, there is no interop with other XMTP apps, and the SDK 8 local database is not encrypted (risk R3). Rollback means switching the flag back; messages sent on our network meanwhile do not appear on the Labs network.

The XMTP Labs network closes in early 2027, so this work comes first in the audit prompt (`docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md`, track P).
