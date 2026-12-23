# Our XMTP backend on fly.io (`ledgerchat-xmtp`)

Status at 23 Dec 2026, about 14:55 EET (from the operator's fly.io report):

| | |
|---|---|
| App | `ledgerchat-xmtp`, https://ledgerchat-xmtp.fly.dev, region `fra` |
| Image | `ghcr.io/xmtp/backend:8.0.0-rc5` (tag, not yet a digest) |
| Machines | 2 × shared-1x-cpu, 256 MB; `min_machines_running = 1`, `auto_stop_machines = "off"` |
| Database | Fly Managed Postgres `ledgerchat-xmtp-db`, PostgreSQL 17, plan Developer, FRA, direct connection (`direct.*.flympg.net`) |
| Secrets | `XMTP_DATABASE_URL`, `XMTP_JWKS_URL` (both set). `XMTP_AUTH_PUBLIC_KEY`: to set, see below |
| Deploys | **Continuous from GitHub `main`**: every merge to main redeploys this app with the root `fly.toml` and `config.toml` |
| Logs | "backend ready to serve", health check passing on 5050; warning `sslmode Prefer does not verify the server certificate` |

**No Ledger Chat user is on it.** The chat runs on Browser SDK 5.2 against the XMTP Labs network, and the SDK 8 client (`lib/xmtp/v8/`) is not connected to the chat yet (M3 in `docs/xmtp/SELF_HOSTED_MIGRATION.md`).

**JWKS checked on 23 Dec 2026, 12:58 UTC:** `https://ledgerchat.org/api/xmtp/jwks` answers 200 with one EC P-256 key, `kid` `hl-1797514774874`, `alg` ES256, public half only (no `d`). The path is public and exempt from the country block (`middleware.ts`, `lib/security/geoPolicy.ts`).

## Authentication: why it was turned off twice, and the fix

On 23 Dec 2026 the root `config.toml` was changed to `[auth] enabled = false` at 14:10, back on at 14:19 (#678), and off again at 14:49. With it off, anyone on the Internet can create inboxes, publish and fill the database through the public address.

What made authentication fail:
1. **Wrong audience**, fixed in #678: the file asked for `xmtp`, the app signs `xmtp-backend` (`lib/xmtp/backend-token.ts`).
2. **The backend had to download the key.** Read in XMTP's source at 8.0.0-rc5 (`apps/backend/src/auth/jwks.rs`): with `jwks_url` it tries three times at startup and exits, it follows no redirect, and it shuts down once the JWKS has not answered for an hour. A Cloudflare challenge or an outage of the web app is enough. Which of these happened on the day is not verified: it is in `fly logs`.

The fix removes the download. `config.toml` now carries the key's `kid`, and the key itself comes from the secret `XMTP_AUTH_PUBLIC_KEY`. It is a public key: nothing is lost if someone reads it. The file was checked with XMTP's own validator at rc5: valid with the secret, and refused at startup without it. A missing key closes the backend, it never opens it.

### Steps for the operator, in this order

1. Set the secret **before** merging. From the repository folder, on the branch of the PR.

   PowerShell:
   ```powershell
   $pem = (node scripts/xmtp/jwks-to-pem.mjs) -join "`n"
   fly secrets set "XMTP_AUTH_PUBLIC_KEY=$pem" -a ledgerchat-xmtp
   ```
   macOS or Linux:
   ```sh
   fly secrets set XMTP_AUTH_PUBLIC_KEY="$(node scripts/xmtp/jwks-to-pem.mjs)" -a ledgerchat-xmtp
   ```
   The script stops if the published key is not the one `config.toml` accepts.
2. Merge the PR. fly.io deploys `main` by itself.
3. Read `fly logs -a ledgerchat-xmtp`. Expect "backend ready to serve".
4. Check that it is closed: a call without a token must be refused with `UNAUTHENTICATED`.

If the new machine does not start, fly.io may keep an old one running with the open configuration. In that case stop the app (`fly scale count 0 -a ledgerchat-xmtp`) and read the logs. **Do not turn authentication off**: nobody uses this backend yet, so stopping it costs nothing.

To rotate the key: add a second `[[auth.keys]]` with the new `kid` and its own secret, deploy, change `XMTP_BACKEND_JWT_PRIVATE_JWK` on Railway, and remove the old entry a day later.

## Recommended next, for the operator

1. **Database TLS:** add `sslmode=require` to `XMTP_DATABASE_URL`, or `verify-full` with Fly's CA if they publish it, so the connection is encrypted and the warning goes. One `fly secrets set`; it restarts the machines.
2. **Deploys only when the backend changes:** today every merge to main (many a day) restarts this app. Turn off the GitHub auto-deploy and deploy from a workflow limited to `fly.toml` and `config.toml` (`paths:`) with a `FLY_API_TOKEN` secret, or deploy by hand.
3. **Move to the stable release and pin it.** 8.0.0 came out on 1 Dec 2026 and its backend code is identical to rc5. Pin it by digest (`ghcr.io/xmtp/backend@sha256:…`) so a re-pushed tag cannot change what runs. The digest is not verified here: the registry was not reachable.
4. **Two machines on one database is supported:** XMTP's own Kubernetes guide runs two to four. Each one uses up to 21 connections with `max_connections = 20`, so two need 42: check the limit of the Developer plan. XMTP's fly guide uses 512 MB per machine. We run 256 MB, so `[rate_limits] max_memory_mib` is 32 instead of the default 100; watch memory once tests start.
5. **Health check:** fly has no gRPC check type, so TCP stays. From outside: `grpc-health-probe -addr=ledgerchat-xmtp.fly.dev:443 -tls`.
6. **Block direct pushes to `main`.** Both times authentication was turned off by a commit straight to `main`. The test that forbids it never had a say, because fly.io deploys without waiting for the checks.

## What "turning on our own XMTP" still needs

Not a switch. `NEXT_PUBLIC_XMTP_SELF_HOSTED=true` today only allows the SDK 8 module to load; nothing in the chat calls it. To move people:
- **M3:** connect the SDK 8 client to the chat (`lib/xmtp/client.ts` and every consumer: conversations, streams, groups, device sync, the post-quantum bridge), behind the flag.
- **Proof:** two installations on the backend pass send, read, restart, stream recovery, multi-tab and a 1,000-message soak.
- **M5:** attachments and push.
- **Cutover**, with a date and a notice to users. Existing conversations become read-only after the move, each contact has to sign in again on the new network, there is no interop with other XMTP apps, and the SDK 8 local database is not encrypted (risk R3). Rollback means switching the flag back; messages sent on our network meanwhile do not appear on the Labs network.

The XMTP Labs network closes in early 2027, so this work comes first in the audit prompt (`docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md`, track P).
