# Verification: agent bridge package (21 Dec 2026)

**Scope.** This PR adds three things:
- a new, self-contained package, `packages/ledgerchat-agent/`: an MCP server that lets an AI agent message its owner in Ledger Chat over XMTP SDK 8;
- its design document, `docs/design/AGENT_BRIDGE.md`;
- a CI workflow that runs the package's own tests.

**What it does not touch.** No file outside those three paths changes. The Ledger Chat side (agent linking, the `POST /api/agents/xmtp-token` route, the chat label) is **specified only, not implemented**. The package has no effect on the app, its build or its tests.

## Classification (`CLAUDE.md` §5)

| Statement | Class |
|---|---|
| The package's bridge, MCP tools and transport pass their tests (fake SDK, plus the real binary over stdio with the real MCP client) | (a) verified here, see below |
| The real `@xmtp/node-sdk` 8.0.0 loads and derives a stable agent address offline | (a) verified here |
| An agent can reach a Ledger Chat user on `xmtp.ledgerchat.org` | **(c) unverified**: no live backend test was possible from the build machine, and the Ledger Chat side is not built |
| Agents for all users | (d) proposal: depends on the self-hosted cutover (before 1 Feb 2027) and on the Ledger Chat side |

## Evidence

| Check | Command | Result |
|---|---|---|
| Package tests (Node 22.23, Linux) | `cd packages/ledgerchat-agent; npm ci --ignore-scripts; npm test` | 28 tests, 28 pass, 0 fail |
| Forbidden copy | `node scripts/check-forbidden-copy.mjs` | exit 0 |
| Forbidden security patterns | `node scripts/forbidden-patterns.mjs` | exit 0 |
| Root Vitest scope | `vitest.config.ts` includes only `test/**/*.test.ts` and `test/**/*.spec.ts` | package tests are not picked up by the root suite |
| Root TypeScript scope | the package contains no `.ts` files | `tsc --noEmit` is unaffected |

## Security properties covered by tests

- **Exactly one person, the owner.** Messages from any other inbox are dropped and counted. A stranger who uses a question code cannot answer it.
- **Replies are bound to questions.** A reply written before a question was asked cannot answer it; this covers late delivery after a restart. Clock skew of up to 2 minutes is tolerated.
- **Outgoing messages:** signed with the agent's name; refused, never cut, above 1,500 characters; limited by an hourly budget.
- **Owner replies** are returned to the agent marked as data, not as instructions.
- **Agent key file:** mode 600, never overwritten, refused when other users can read it.
- **Backend credential:** cached, refreshed a minute early, with a single request in flight. The agent key is never logged (it is redacted).
- **Transport:**
  - closes the client when start-up fails half-way;
  - reopens the message stream after a failure;
  - looks up the DM before creating one;
  - uses its own database folder;
  - stops promptly.
- **No money path:** the package cannot send or request funds.

## Open before the first real use

1. Implement the Ledger Chat side per `docs/design/AGENT_BRIDGE.md` (after the 22 Dec launch window, on its own branch).
2. Run a staging test: `ledgerchat-agent send-test` against `https://xmtp.ledgerchat.org` with a staging build of Ledger Chat on the self-hosted backend.
3. Publish to npm only after step 2.
