# Verification, 24 December 2026: XMTP of our own, phase F0

Branch `claude/xmtp-f0-linea-base`. Plan: `docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md`. Nobody uses this code yet: `NEXT_PUBLIC_XMTP_SELF_HOSTED` stays off, and with it off SDK 8 is not in the bundle.

| Claim | Evidence |
|---|---|
| The inbox id is the same on both networks | `test/unit/xmtp/inbox-id.test.ts` asks the two installed engines for three accounts. Without the nonce they differ |
| SDK 8 refused the old database name and takes the new one | `Client.create` of `@xmtp/node-sdk` 8.0.0, 24 Dec 2026. Old: `StorageLocation`, "storage label must name one directory". New: goes on to connect (`ConfigurationUnavailable`, there is no server there) |
| Moving the backend to another address keeps the database | `test/unit/xmtp/v8-client.test.ts` |
| Another server is refused and the client is closed | The same file |
| `lib/xmtp/v8/dm.ts` matches the real SDK | `asV8Client`, checked by `tsc`. The first run found the mistake in `content` too |
| The list of SDK 5.2 members is complete | `node scripts/xmtp/sdk-surface.mjs --check`, 53 members |
| The agent keeps its inbox | `packages/ledgerchat-agent`: 133 tests, 132 pass and 1 is skipped (it needs the real Claude Code) |

## Not verified

- SDK 8 in a browser, against a backend. That is phase F3.
- The database name in Safari.
- The list reads names, not types: ordinary words (`send`, `sync`, `name`) are listed apart and need a look when each area moves.
- Nothing here was measured on a phone.
