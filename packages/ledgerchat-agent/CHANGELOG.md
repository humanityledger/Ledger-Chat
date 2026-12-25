# Changelog

## 3.3.1 (2026-12-25)

Changed
- Its name is Ledger Chat Agent, in the terminal, in the installer and on the icon. The installer takes away the icon with the old name. The command, the folders and the settings are the same.

## 3.3.0 (2026-12-24)

It installs with one line from ledgerchat.org, with no npm and no Node.js, and opens with an icon.

Added
- **An installer for Windows, macOS and Linux** (`installer/`). For one user, without administrator rights, with its own copy of Node.js. Node.js and the agent are checked against SHA-256 values in the script, each library against the lock file. Only the native libraries of that system are kept.
- **`start`**, which the icon opens. The first time it links the agent, asks for a folder and checks Claude Code; after that it asks nothing and listens. If Claude Code is missing it shows Anthropic's own install command and runs it only after a yes. If the agent was revoked in Ledger Chat, it links it again. It says when there is a newer version.
- `check-install`: whether the native library of the network in use loads on this computer.

Changed
- Closing the window stops the agent in order, and it says goodbye in the chat.
- A folder dropped on the terminal is understood, in `setup` too.
- `mcp` prints the full path of the command when it was installed this way.
- Ledger Chat calls the section "Ledger Agent" instead of "AI agents".

Known limit
- XMTP SDK 8 has no library for Macs with an Intel processor. They work on the XMTP Labs network, and will stop when Ledger Chat moves to its own.

Fixed
- On Ledger Chat's own network the agent keeps the inbox it has on the XMTP Labs network. SDK 8 derives another one by default.

## 3.2.0 (2026-12-23)

`run` feels alive: it says what it is doing, answers when you write while it works, and stops the moment you say so. Nothing in what may be done changed.

Added
- **Real progress.** Tasks run with Claude Code's `stream-json` output, read line by line as it comes. `/status` and the ten-minute notice say what the task is doing, in your language: "Still working (12 min): editing src/app.ts, 14 steps so far". Checked against the real Claude Code (2.1.357).
- **It answers when you write during a task**, once per task: "Got it. I will take it into account in the current task, or do it right after." The message is still there for the task to read, or becomes the next task.
- **`/more`.** A long answer comes four messages at a time; the fourth says how many are left. Nothing is cut. What is left waits for `/more` until the next answer replaces it, also across a restart (`run.json`), and a part that could not be sent is sent again by `/more`.
- **Buttons in Ledger Chat.** "On it" and "Still working" end with `→ /stop T7Q2`, a long answer with `→ /more T7Q2`; Ledger Chat shows them as "Stop the task" and "Show more". The tap sends that command as an ordinary message. The id names the task (and the answer it gave): a button on an old card never stops a newer task or pages through a newer answer ("That task had already finished, so nothing was stopped."). A `/stop` typed by hand still stops whatever is running. Other apps show the line, which says what to send.
- `/status` names the questions waiting for your answer.

Changed
- **No polling.** While a task runs the daemon sleeps until you write, the task ends or the next notice is due. `/stop` used to wait up to 2 seconds; it now takes effect when it arrives, including a `/stop` or `/lock` sent while "On it" is still on its way: that task never starts.
- **A stopped or timed-out task keeps its conversation**, so the next message continues it, and that next task is told the previous one was stopped and not to carry on with it unless the message asks. `/new` starts fresh, even when sent while a task is still being stopped.
- **More than 200 missed messages.** After an outage, both networks are caught up page by page, up to 2,000 messages, instead of reading only the first 200.
- The runner keeps only the tail of Claude Code's output instead of up to 2 MB of it, and a single huge line (a big file read) is skipped without losing the result.

Fixed
- While `run` is listening, `/stop` and the other commands are never handed to the running task as one of your messages, and a task waiting for your messages does not stop waiting because a command arrived.
- The cut-off note of long answers ("the rest is in the terminal") was always in English.
- The notice for messages sent during a task existed in three languages but was never sent.

## 3.1.0 (2026-12-22)

Added
- **`ledgerchat-agent link`**: link the agent by scanning a QR, or typing an 8-character code, and approving on your phone. Nothing is copied by hand. The request is signed by the agent's own key; the answer is sealed for this computer; the code works once and for 10 minutes. Before saving, it shows which account approved and asks if it is yours, so someone who saw the code cannot take over the agent. It needs a Ledger Chat server with `/api/agents/pair/*`; on an older one it says so, and `setup` still works.
- **`ledgerchat-agent mcp`**: how to add it to Claude Code or any other MCP client, with no secret in the configuration.

## 3.0.1 (2026-12-22)

Fixed
- `setup`: the questions disappeared when the terminal redrew the line (for example, on resizing the window), so it looked stuck while it was waiting for the agent key.

## 3.0.0 (2026-12-22)

The agent goes from "asks because the model was told to" to "cannot act unless you say so". The number jumps from 0.6 to 3.0 by the owner's decision; there was no 1.x or 2.x, and nothing has been published to npm.

Added
- **Permissions on your phone, enforced by Claude Code.** In the `code` profile, whenever a task wants something the profile does not allow, Claude Code stops and you get a card with the exact command. Approve runs that one command, unchanged. Anything else, or no answer in 10 minutes, does not run. A request that does not fit on one card, or that holds invisible or text-reordering characters, is refused instead of being shown in part.
- **`ledgerchat-agent setup`** asks for everything once (en, es, ro) and saves it in `~/.ledgerchat-agent/config.json`. No more environment variables in every new window. The environment still wins over the file.
- **Several folders**, each with its own profile and its own conversation: `/projects`, `/project NAME`. The conversations survive a restart.
- **A kill switch.** `/lock` from the phone stops everything; only `ledgerchat-agent unlock`, typed on the computer, undoes it.
- **An activity log** on the computer: tasks, what you allowed or refused, and how each ended. `ledgerchat-agent log`, or `/log` from the phone.
- A sign of life every 10 minutes in long tasks. `doctor` checks that Claude Code is installed.

Fixed (security). Each was reproduced in 0.6.0 with the real Claude Code 2.1.355, unless noted
- **`read` could read any file on the computer**, not only the working folder. File rules are now limited to the folder. `.env` files, private keys and the agent's own folder are denied in every profile.
- **`read` could change things**: `git diff --output=FILE` wrote files and `git branch -D` deleted branches.
- **Tasks inherited `LEDGERCHAT_AGENT_KEY`** in their environment (seen in the code).
- **`code` could run anything unasked**, by editing a test and running it (seen in the code). Tests, linters and commits now ask, unless you set `trustTests` for that folder.
- Settings files (yours or the project's) can no longer add permissions or hooks to a task. The project's `CLAUDE.md` is still given to it.

Fixed
- `/stop` sent while a question was open answered the question instead of stopping the task.
- Two processes with the same identity lost messages; the second one now refuses to start.
- A task no longer fails when Claude Code has forgotten the conversation it was continuing.

Changed (breaking)
- `code`: tests, linters and commits ask first; things that used to be refused are now asked.
- Tasks ignore your Claude Code settings files (model, hooks, permissions).
- `run`, `serve` and `send-test` cannot run at the same time with the same identity.

Unchanged: the message grammar and the agent's address. An agent linked with 0.x keeps working.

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
