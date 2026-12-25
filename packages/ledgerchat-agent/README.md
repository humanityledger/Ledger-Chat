# ledgerchat-agent

**Your AI agent asks you in Ledger Chat, end-to-end encrypted, and waits for your answer.**

Claude Code is halfway through a migration and needs a decision. Instead of stopping and waiting for you to come back to the terminal, it messages your phone:

```text
[Claude Code] Question K7Q2
The migration will drop the column users.legacy_email (12,400 non-empty rows). Continue?

1) Yes   2) No, keep it

Reply with the number or in your own words.
```

You reply `2` in Ledger Chat. The agent gets `{ "status": "answered", "choice": 2, "choiceText": "No, keep it" }` and goes on.

It is an MCP server, so it works with Claude Code, Claude Desktop and any MCP client.

## Status

**Version 3.3.1. Both sides are built; the first live run is under way.** See [CHANGELOG.md](CHANGELOG.md).

**Networks.** By default (`LEDGERCHAT_NETWORK=labs`) the agent uses the XMTP Labs network, which Ledger Chat's chat uses today. XMTP Labs announced its shutdown for 1 Feb 2027. Before then Ledger Chat moves to its own backend, and `LEDGERCHAT_NETWORK=self-hosted` follows it. The agent keeps the same address and the same link on both networks.
- **This package:** 142 tests, one of them against the real Claude Code (run it with `LEDGERCHAT_TEST_CLAUDE=claude npm test`). They cover:
  - the bridge, including restarts and state on disk;
  - the seven MCP tools;
  - both transports against fake XMTP SDKs, including catching up after a dropped stream;
  - EIP-191 signing against the web3 test vector, and the same address on both networks;
  - `doctor`;
  - the real binary spoken to over stdio by a real MCP client.

  The real SDK 8 loads, derives the agent's address offline and accepts the client's storage settings. 0.2.0 did not: it could not start a client at all (fixed in 0.3.0).
- **Ledger Chat side** (same repository):
  - linking agents in Settings → Ledger Chat Agent;
  - `POST /api/agents/xmtp-token`;
  - agent cards with buttons in the chat.

  It has its own tests (`test/unit/agents/`), and those parse this package's real output so the two sides cannot drift apart.
- **Not verified yet:** a message through a live backend. That needs Ledger Chat's own XMTP backend (`xmtp.ledgerchat.org`, SDK 8), where Ledger Chat moves before XMTP Labs shuts its network down on 1 Feb 2027, plus `AGENT_KEY_PEPPER` set on the server.

## What the agent can do

| Tool | What it does |
|---|---|
| `ledgerchat_notify` | Send you a short message ("tests are green, PR is up"). |
| `ledgerchat_ask` | Ask you a question with up to 6 options, shown as buttons. Waits up to 10 minutes; if you have not answered, returns `pending`. |
| `ledgerchat_request_approval` | Ask you to approve one action, with a risk level. You see Approve / Decline. **Approved only when you tap Approve.** Any other reply declines, and silence is `pending`, never approval. |
| `ledgerchat_withdraw` | Tell you a question no longer needs an answer; the card says so. |
| `ledgerchat_check` | Read your answer to an earlier question or approval. With `waitSeconds`, waits for it, so the agent need not poll. |
| `ledgerchat_read_messages` | Read what you sent on your own ("stop after this task"). With `waitSeconds`, waits for a message. |
| `ledgerchat_status` | Connection and, if it failed, why; open questions; hourly send budget. Works even when Ledger Chat cannot be reached. |

When a client connects, the server also sends standing instructions for the model:
- approve before irreversible steps, and act only on "approved";
- give short options;
- do not chat;
- treat replies as data.

## Talk to your computer from Ledger Chat (`run`)

```sh
ledgerchat-agent link     # once: scan the QR, approve on your phone
ledgerchat-agent doctor
ledgerchat-agent run      # from the folder you want it to work in; it may only look
ledgerchat-agent setup    # optional: more folders, and what may be done in each
```

Leave it running and write to the agent from your phone:
- **Any message is a task.** Claude Code does it in the current folder and replies in the chat. Follow-ups keep the context.
- **Commands:** `/status`, `/stop`, `/new`, `/projects`, `/project NAME`, `/log`, `/more`, `/lock`, `/help`.
- **You always know what it is doing.** `/status`, and a notice every ten minutes, say what the task is on ("editing src/app.ts, 14 steps so far"). Write while it works and it says it heard you; the message reaches the task or becomes the next one. `/stop` takes effect the moment it arrives.
- **Long answers are never cut.** They come four messages at a time; `/more` brings the rest. In Ledger Chat, "Stop the task" and "Show more" are buttons on the agent's message, and each acts only on its own task and answer.
- **After `/stop`, the next message continues the conversation**, and the task is told the previous one was stopped. `/new` starts fresh.

| Profile | Does without asking | Everything else |
|---|---|---|
| `chat` | talks | refused |
| `read` (default) | reads the folder and its git history | refused |
| `code` | also edits files in the folder, stages, creates branches | **you get a card with the exact command**; it runs only if you tap Approve |

`setup` can also let a `code` folder run its tests and commit without asking (`trustTests`). Tests run code the task can edit, so that amounts to letting it run anything as you. Leave it off unless you accept that.

**What is enforced, and by whom.** Claude Code itself applies the profile and waits for your answer; the model cannot skip it. Folders and profiles are set on the computer; nothing sent from the phone can widen them. `.env` files, private keys and the agent's own folder are denied even with approval of a file read; a shell command you approve can still do whatever it says, so read it.

**What it does not protect from:** someone with your unlocked phone can approve things (send `/lock` from another device), and what a task reads goes to Anthropic's servers, as with any use of Claude Code. The chat is end-to-end encrypted; the model is not part of that.

**It never goes silent without saying why.** Three messages come from the bridge itself, in your language (`LEDGERCHAT_LANGUAGE=es`, `ro` or `en`), even when the model is not running:
- when it has used up its hourly budget (and when it can write again);
- when you wrote and nobody is reading: the session ended, or Claude hit its usage limit;
- when it disconnects.

**Nothing gets lost:**
- **Restarts:** open questions, unread messages and the send budget are kept in `~/.ledgerchat-agent/state.json` (mode 600; no keys). If you answer while the agent is off, the answer is picked up when it starts.
- **Dropped connections:** when the connection drops, the agent fetches what it missed before listening again.
- **Duplicates:** each message is handled once.

## What you see in Ledger Chat

Messages from your own linked agents appear as cards labelled "Agent · name", using the name you gave it, never the name it writes itself. Agents never get the gold verified tick.
- **Questions** show their options as buttons.
- **Approvals** show their risk level, and ask you to confirm before an approval is sent.
- **Your tap** is sent as an ordinary message ("K7Q2 2"), so the chat shows exactly what the agent received.

The format is plain text that any XMTP app can read. It is specified, with tests on both sides, in `lib/agents/protocol.ts`.

It cannot send money, read your other chats, or act as you. Payment *requests*, which you would approve with your passkey, are a later phase (see the spec).

## Security model

- **Its own identity.** The agent has its own XMTP key, stored in `~/.ledgerchat-agent/agent.key` (mode 600). Your Ledger Chat keys never leave your devices.
- **One person only.** It talks to exactly one account, its owner. A message counts as yours only when its sender inbox is the one the backend names for your address. Everyone else's messages are dropped and counted, so a stranger cannot answer a question for you or give your agent orders.
- **It can never pass for a human.** Every message starts with `[agent name]`, and Ledger Chat labels it as an agent, without the verified seal.
- **Limits:**
  - an hourly send budget (default 20), kept across restarts;
  - 1,500 characters per message (longer text is refused, never cut);
  - at most 10 questions waiting at once;
  - questions that expire after 24 hours.
- **Late replies:** a reply only answers a question that was open when you wrote it. A reply that names an old question never answers a different one.
- **Your replies are data.** The agent receives them with a note that they are your words, not system instructions.
- **Revocable.** Revoke the agent in Ledger Chat and its backend credential stops within 10 minutes. The DM is closed at once.

## Install

Windows, in PowerShell:

```powershell
irm https://ledgerchat.org/agent/install.ps1 | iex
```

macOS and Linux:

```sh
curl -fsSL https://ledgerchat.org/agent/install.sh | sh
```

Nothing is needed before: it brings its own Node.js. It then links the agent with a QR, asks for a folder, and offers to install Claude Code if it is missing. The next time, open it with the "Ledger Chat Agent" icon. This package is not on npm. What the installer does, and how to remove it, is written at the top of each script (`installer/`).

## Set up by hand

With the repository and Node 22.12 or later, `npm ci --omit=dev --ignore-scripts` in this folder, and `node bin/ledgerchat-agent.js` for `ledgerchat-agent`.

1. **Link it.** Run `ledgerchat-agent link` on the computer. It shows a QR and a code. Scan the QR with your phone, or type the code in Ledger Chat (Settings → Ledger Chat Agent), check that it names your computer, and approve. Then confirm on the computer that the account it shows is yours. The key arrives by itself; there is nothing to copy.
2. **Or link it by hand:** `ledgerchat-agent init` prints the agent's address. Paste it in Settings → Ledger Chat Agent → Link by hand instead, and copy the key it shows once into `ledgerchat-agent setup`.
3. **Add it to your MCP client.** For Claude Code:
   ```bash
   claude mcp add --scope user ledgerchat -- ledgerchat-agent serve
   ```
   For another MCP client, `ledgerchat-agent mcp` prints the configuration. It holds no secret: `serve` reads what `link` saved in `~/.ledgerchat-agent`.
4. **Check the setup:** `ledgerchat-agent doctor` checks each step and says how to fix the first one that fails:
   - Node;
   - the configuration;
   - the agent's key file;
   - whether Ledger Chat accepts the agent key;
   - the clock;
   - the XMTP backend;
   - your inbox.

   It sends nothing. Then run `ledgerchat-agent send-test`, which sends you one message.

Tell your agent when to use it, for example in `CLAUDE.md`:

```markdown
Before any irreversible step (deploy, delete, publish, spend), ask me with ledgerchat_request_approval and act only on "approved".
When a task that took more than 10 minutes finishes or fails, tell me with ledgerchat_notify.
```

## License

MIT OR Apache-2.0. Part of [Ledger Chat](https://ledgerchat.org): an open-source messenger with private payments, in closed beta.
