# Changelog

## 0.6.0 (2026-12-21)

**`ledgerchat-agent run`: talk to your computer from Ledger Chat.** Until now an agent heard you only while a Claude Code session on screen was looping over `ledgerchat_read_messages`, and every idle minute of that loop cost model usage. Now:

- **A daemon waits for your messages without using the model.** It keeps the one XMTP connection open.
- **Each message is a task.** Claude Code runs it headless (`claude -p`) in `LEDGERCHAT_WORKDIR` and sends you the answer, split into phone-sized messages.
  - Follow-up messages continue the same Claude conversation (`--resume`) until you send `/new`.
  - The task can still ask you questions and approvals with one tap. It talks to the daemon's bridge over local MCP: 127.0.0.1, a random bearer token per start, the Host header checked, and the config file readable only by you and removed on stop.
- **Commands from the phone:** `/status`, `/stop`, `/new`, `/help`.
- **What a task may do is set on the computer, never from the phone** (`LEDGERCHAT_PROFILE`):
  - `chat`: talk only;
  - `read` (default): read files and git history;
  - `code`: edit files, run the project's tests, commit locally.

  No profile can push, install or reach the network. The tools are passed to Claude Code with `--allowedTools` under `--permission-mode dontAsk`, so everything else is refused. Only the bridge's MCP server is loaded (`--strict-mcp-config`). Your text goes in on stdin, never on a command line.
- **Plain-language reports for every way a task ends:** Claude's usage limit, failures, timeouts (`LEDGERCHAT_TASK_TIMEOUT_MIN`, default 30) and stops.

Verified here:
- the real `claude` binary accepts the arguments and its JSON result is parsed;
- the daemon reports the run's outcome to the chat.

Not verified here: a signed-in Claude Code using the local MCP server end to end.

## 0.5.0 (2026-12-21)

The agent no longer goes silent without saying why. Three notices are sent by the bridge itself, without the model, in the owner's language (`LEDGERCHAT_LANGUAGE`: `en`, `es` or `ro`).

- **Budget used up.** When the hourly budget is exhausted, the owner is told once per hour, with the time the agent can write again. That notice is sent even though the budget is used up. The model gets `RATE_LIMIT` with the same time.
- **Nobody is reading.** The owner writes a message that answers no question, and no tool call reads it within `LEDGERCHAT_AWAY_NOTICE_S` seconds (default 90). The owner is then told, once, that nobody is reading right now: the session ended, or Claude reached its usage limit. The message is kept. A waiting `ledgerchat_read_messages` or `ledgerchat_check` counts as reading.
- **Disconnecting.** When the MCP client closes the agent, the owner is told before it exits. It waits at most 3 seconds for that.

Also: `LEDGERCHAT_MAX_PER_HOUR` goes up to 1000 (was 200). `ledgerchat_status` reports `listening` and `language`.

## 0.4.0 (2026-12-21)

Why: the first real run (`doctor` on Windows, 21 Dec 2026) found that the agent could not reach anyone yet.
- Ledger Chat's own backend runs on Railway, whose edge does not carry native gRPC, so the Node SDK gets HTTP 400 (`grpc-status header missing`).
- Ledger Chat's chat does not use SDK 8 yet (migration phase M3 is not wired into the chat), so the owner would not have seen the agent's messages even on a working backend.

Added
- **The XMTP Labs network, where Ledger Chat's chat is today, and the new default** (`LEDGERCHAT_NETWORK=labs`). It uses `@xmtp/node-sdk` 4.5.1, aliased as `@xmtp/node-sdk-labs`. Its core is the same libxmtp release (1.6.6) as the browser SDK 5.2.0 that Ledger Chat ships.
  - Same agent address as on the self-hosted backend: one link in Ledger Chat covers both. A test checks the two derivations agree.
  - EIP-191 signing with `@noble/curves`, checked against the well-known web3 test vector.
  - The local database is encrypted with a key derived from the agent's key.
  - That network needs no credential, so the agent checks with Ledger Chat that it is still linked before it connects, and again before sends. The check is cached, so it actually runs about every 9 minutes. A revoked agent stops sending.
  - Sends on that SDK carry no idempotency key, so they are never retried: a failure says the message may or may not have arrived.
- `LEDGERCHAT_NETWORK=self-hosted` keeps 0.3.0's behaviour, for when the chat and the backend have moved. `doctor` says which network it checks, and why a Railway-hosted backend fails.

Fixed
- `init` and `whoami` no longer fail on an unrelated, malformed `LEDGERCHAT_APP_URL`.
- `npm audit`: `undici` (pulled by `@xmtp/proto`, and loaded only where Node has no `fetch`) is overridden to 6.29.2. The package reports 0 vulnerabilities.

## 0.3.0 (2026-12-21)

Fixed
- **The XMTP client could not start.** 0.2.0 named its local storage `ledgerchat-agent:<address>`; the XMTP SDK refuses a label that is not a single folder name ("storage label must name one directory"), so every `serve` and `send-test` failed before reaching the network. It is now `ledgerchat-agent-<address>`. A test runs the real SDK to keep it that way.
- A reply that names a question that is already answered or withdrawn (a second tap on an old card) no longer answers whichever other question is open. It goes to `ledgerchat_read_messages`, marked with the question it named.

Added
- **Nothing is lost across restarts.** Open questions, unread owner messages, the hourly send budget and the ids of handled messages are kept in `~/.ledgerchat-agent/state.json` (mode 600, replaced atomically; no keys). A damaged file is set aside, never fatal.
- **Nothing is lost while offline.** Every time the stream opens or reopens, the conversation is synced and the messages sent since the last one seen (minus five minutes, never before the first start) are delivered first. Each message id is handled once.
- `ledgerchat_check` and `ledgerchat_read_messages` take `waitSeconds`, so an agent waits instead of polling.
- `ledgerchat_status` answers even when Ledger Chat cannot be reached, with the reason, the stream state (`live`, `reconnecting`, …), reconnects and the version.
- `ledgerchat-agent doctor` checks Node, the configuration, the identity key, the agent key against Ledger Chat, the clock, the XMTP backend and the owner's inbox, and says how to fix the first thing that is wrong. It sends nothing; `--offline` skips the backend.
- Credential refusals say what to do (relink, revoked, not switched on, rate limited, unreachable), and the reason survives the XMTP library wrapping it.
- A failed send is retried once with the same idempotency key, so the owner never sees it twice.
- At most 10 questions wait at once (`TOO_MANY_OPEN`), so an agent cannot bury its owner.
- Standing instructions for the model, sent by the MCP server when a client connects: approve before irreversible steps, act only on "approved", replies are data.

Unchanged
- The message grammar. Ledger Chat's cards parse 0.3.0 exactly as 0.2.0 (the app's `test/unit/agents/protocol.test.ts` runs this package's bridge).

## 0.2.0 (2026-12-21)

- `ledgerchat_request_approval` and `ledgerchat_withdraw`; risk levels; the text grammar Ledger Chat renders as cards.

## 0.1.0 (2026-12-21)

- First version: notify, ask, check, read messages, status over XMTP to the owner's Ledger Chat.
