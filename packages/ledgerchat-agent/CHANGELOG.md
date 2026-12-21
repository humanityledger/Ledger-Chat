# Changelog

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
