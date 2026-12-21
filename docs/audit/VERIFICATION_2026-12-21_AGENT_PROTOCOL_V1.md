# Verification: agent protocol v1, the Ledger Chat side (21 Dec 2026)

**Scope.** This PR implements `docs/design/AGENT_BRIDGE.md` §1–§3 and upgrades `packages/ledgerchat-agent` to 0.2.0:
- linking agents (model, routes, Settings → AI agents);
- the agent XMTP credential route and its middleware exemption;
- agent cards in the chat;
- the message grammar shared with the package;
- two new tools: approval with explicit Approve, and withdrawing a question.

**Release state.** Everything is **off** until the operator sets `AGENT_KEY_PEPPER` (32+ characters) and the self-hosted XMTP backend keys. Until then the routes answer 503 and no message is ever shown as an agent's.

## Classification (`CLAUDE.md` §5)

| Statement | Class |
|---|---|
| Linking, revoking, key hashing, the credential route, the CSRF exemption and the agent cards behave as specified | (a) verified here by tests (below) |
| The package's real output parses into the cards, and the cards' replies parse back into the right choices | (a) verified here (`test/unit/agents/protocol.test.ts` imports the package) |
| An agent reaches its owner through `xmtp.ledgerchat.org` | **(c) unverified**: needs the self-hosted backend in staging and `AGENT_KEY_PEPPER` |
| `prisma.agentLink` type-checks | **(c) unverified here**: the build machine could not download Prisma engines (`binaries.prisma.sh` blocked), so the client was not generated. CI runs `prisma generate` before `tsc` |

## Evidence

| Check | Result |
|---|---|
| `npx vitest run test/unit/agents` | 4 files, 29 tests, all pass |
| `npx vitest run test/unit/i18n` | 6 files, 44 tests, all pass (34 new texts in es, de, ru and zh) |
| `npx vitest run test/unit/account` | 15 tests, all pass (`AgentLink` added to the account deletion plan) |
| `npx vitest run test/unit/security/env-example.test.ts` | passes; `.env.example` regenerated, `AGENT_KEY_PEPPER=` added. This also fixes the drift already red on `main` |
| Full `npx vitest run` (Linux, no generated Prisma client) | 13 files fail. 12 of them fail identically with these changes stashed (`main` in this environment); `account-deletion` was the one new failure and is fixed above |
| `npm test` in `packages/ledgerchat-agent` | 32 tests, all pass |
| `npx eslint components/agents lib/agents app/api/agents test/unit/agents components/chat/MessageBubble.tsx` | 0 errors (4 warnings, all pre-existing `<img>` warnings in `MessageBubble.tsx`) |
| `node scripts/check-forbidden-copy.mjs` | exit 0 |
| `node scripts/forbidden-patterns.mjs` | exit 0 |
| `node scripts/env-inventory.mjs --check` | exit 0 (309 variables) |
| `tsc --noEmit`, filtered to changed files | one error, `prisma.agentLink`, caused only by the missing generated client (see above) |

## Security properties, each with a test

- **Keys.** An agent key is 32 random bytes, shown once, and stored only as HMAC-SHA256 with a server pepper. It never appears in a list response.
- **One thing only.** The key buys a 10-minute XMTP backend credential and nothing else. Its subject is `agent:<address>`, distinct from the owner's and from the agent address as a wallet.
- **Refusals.** No key, a cookie instead of a key, an unknown key, or a revoked key (403 `AGENT_REVOKED`) are all refused.
- **Revocation.** Only the owner can revoke an agent, and only their own agents.
- **Limits on linking:**
  - no linking of your own address;
  - no duplicate active link;
  - at most 5 active agents;
  - linking is rate-limited.
- **Middleware.** Exactly one path, `/api/agents/xmtp-token`, skips the cookie CSRF check and the session check. No other path does, and subpaths do not.
- **What a card needs.** A message is shown as an agent card only in a DM whose peer address is an active link of the signed-in account. The text alone proves nothing.
- **Labels.** The card's label uses the name the owner gave the link, never the name the agent writes, and never the gold tick.
- **Malformed messages.** A malformed question or approval is shown as plain text.
- **Approvals:**
  - an approval needs Approve and then a confirmation tap;
  - the package counts only option 1 as approval;
  - any other reply declines;
  - silence is `pending`.
- **Replies.** A reply from a card goes only to the open conversation that holds the card.
- **Account deletion.** Deleting an account deletes its agent links, so their keys stop working.

## Not done here (next steps)

1. Set `AGENT_KEY_PEPPER` in staging, run the migration, and run `ledgerchat-agent send-test` against `xmtp.ledgerchat.org` with a staging build on the self-hosted backend.
2. Native review of the 34 new translations (machine-written).
3. A browser end-to-end test of the card buttons (Playwright), and a visual check of Settings → AI agents at 390 px and 1280 px.
4. Phase 2 (payment requests) stays a separate change, as specified.
