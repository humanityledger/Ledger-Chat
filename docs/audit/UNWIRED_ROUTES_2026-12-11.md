# Backend routes without a screen, 11 December 2026

How it was measured: `app/api/**/route.ts` gives 486 routes. Routes listed in `lib/security/retiredRoutes.ts` were left out. A route counts as referenced when a quoted `/api/...` path in `components/`, `lib/`, `app/` (outside `app/api`), `hooks/`, `context/` or `middleware.ts` matches it, including dynamic segments and template prefixes. **54 routes** have no such reference.

A route built from a variable is not caught by this test, so "no reference" does not prove "unused". Each group below says what was done or what is proposed.

## 1. Wired to the interface in this change (2)

| Route | Before | Now |
|---|---|---|
| `POST /api/beta/cusdc/request` | The server stored a request for a beta place for the signed-in account (`lib/beta/cusdc-beta-request.ts`, "sent from /beta"), and the operator approved it by reserving an invitation. No screen sent the request: without a code, the only way in was the e-mail questionnaire. | `/beta`, "I don't have a code yet", when signed in: "Ask with this account", one tap (`components/beta/BetaPlaceRequest.tsx`). Once a place is reserved, the existing `reserved` path joins without a code. The e-mail form stays. |
| `GET /api/user/export` | GDPR art. 20 export of what the server holds, with no link anywhere. | Settings, chat history sheet: "What our server holds about you", with "Download my server data" (`components/chat/settings/HistoryBackupSheet.tsx`). |

Every new text is in English, Spanish, Russian, German and Chinese. Tests: `test/unit/beta/place-request-and-export.test.ts`.

## 2. Server-only by design (no screen needed) (24)

- **Webhooks:** `/api/webhooks/alchemy`, `/api/webhooks/ledger-transfers`, `/api/webhooks/moonpay`, `/api/webhooks/sumsub`, `/api/payments/webhook`.
- **Internal and cron:** `/api/internal/audit`, `/api/internal/cleanup`, `/api/internal/etherscan`, `/api/internal/moonpay/sign`, `/api/ledger/alerts/check`, `/api/notifications/ingest`.
- **Admin:** `/api/admin/clean-posts`, `/api/admin/emails`, `/api/admin/enclave-emergency-unlock`, `/api/admin/purge-forum`, `/api/alpha/fee-juice-grants`.
- **Browser and infrastructure reports:** `/api/security/csp-report`, `/api/session-logs`, `/api/metrics/users`, `/api/network/getblock-health`, `/api/scanner/status`.
- **Public API for developers:** `/api/v1/ledger`, `/api/v1/ledger/export`, `/api/v1/user/keys/update`.

## 3. Probably reached through a variable or another party: confirm before acting (17)

- `/api/portal/artifact`: the comment names `lib/aztec/wallet/client.ts` `portalArtifact`.
- `/api/chat/avatars/[id]`: URLs stored with the profile.
- `/api/chat/onion/relay`: called by peers.
- `/api/xmtp/token`: answers 503 until the operator configures the self-hosted XMTP backend.
- **Authentication:** `/api/auth/qr-session-key`, `/api/auth/refresh`, `/api/auth/siwe/session`, `/api/auth/siwe/verify`, `/api/siwe/session`. Check for duplicates of the sign-in that `components/landing/ConnectPage.tsx` uses.
- **Network and G8:** `/api/g8/blocks`, `/api/g8/challenge`, `/api/geo`, `/api/ledger-stream`, `/api/network/[...slug]`, `/api/network/ledger/watch`.
- `/api/bots/command`, `/api/forum/settings`: no reference found; confirm.

## 4. Candidates for a screen (1)

`GET /api/status/alpha`: measured counts of delivery and payment reports over 24 hours, and the Alpha node's block. It fits `/status`. Proposed, not done in this change: what `/status` claims passes the copy guard, and the operator should choose what is public.

## 5. Candidates for retirement: proposal, nothing changed (10)

To review with the operator. A route is retired by adding it to `lib/security/retiredRoutes.ts` (answers 410), never by deleting it silently.

| Route | Why |
|---|---|
| `/api/wallet/history` | Proxies `data-api.polymarket.com`; unrelated to Ledger Chat |
| `/api/wallet/tokens` | Generic ERC-20 discovery from the earlier product |
| `/api/aztec/account` | Earlier Aztec account route; its file already mentions a retirement status |
| `/api/aztec/deploy` | Earlier deploy information; the wallet deploys in the browser |
| `/api/user/search` | Duplicates `/api/chat/users/search` |
| `/api/chat/communities/posts` | Earlier community posts route |
| `/api/golden-ticket/claim` | Earlier product. **Retired 14-dic-2026** (D3, store readiness) |
| `/api/qds/earn` | Its own comment says "Retired on 23 October 2026", but it is not in `retiredRoutes.ts` |
| `/api/registry/real-users` | No reference; confirm |
| `/api/studio/github/callback` | OAuth callback: server-only if Studio is still in use; retire otherwise |

## 6. Reproduce

`python3 scripts/audit/unwired-routes.py` from the repository root.
