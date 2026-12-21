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

**Early: version 0.1.0.**
- **Tested:** the bridge, the MCP tools and the transport, with a fake XMTP SDK, plus the real binary over stdio with a real MCP client (28 tests). The real SDK 8 loads and derives the agent's address offline.
- **Not yet tested:** against a live backend.
- **Requirements:**
  - Ledger Chat's own XMTP backend (`xmtp.ledgerchat.org`, SDK 8). Ledger Chat moves to it before XMTP Labs shuts its network down on 1 Feb 2027.
  - The Ledger Chat side (linking an agent, the agent credential route, the agent label). It is specified in [docs/LEDGERCHAT_SIDE.md](docs/LEDGERCHAT_SIDE.md) and not merged yet.

## What the agent can do

| Tool | What it does |
|---|---|
| `ledgerchat_notify` | Send you a short message ("tests are green, PR is up"). |
| `ledgerchat_ask` | Ask you a question (with up to 6 numbered options) and wait up to 10 minutes. If you do not answer in time it returns `pending`, and the agent carries on. |
| `ledgerchat_check` | Read your answer to an earlier question. |
| `ledgerchat_read_messages` | Read what you sent on your own ("stop after this task"). |
| `ledgerchat_status` | Connection, open questions, hourly send budget. |

It cannot send money, read your other chats, or act as you. Payment *requests*, which you would approve with your passkey, are a later phase (see the spec).

## Security model

- **Its own identity.** The agent has its own XMTP key, stored in `~/.ledgerchat-agent/agent.key` (mode 600). Your Ledger Chat keys never leave your devices.
- **One person only.** It talks to exactly one account, its owner. A message counts as yours only when its sender inbox is the one the backend names for your address. Everyone else's messages are dropped and counted, so a stranger cannot answer a question for you or give your agent orders.
- **It can never pass for a human.** Every message starts with `[agent name]`, and Ledger Chat labels it as an agent, without the verified seal.
- **Limits:** an hourly send budget (default 20), 1,500 characters per message (longer text is refused, never cut), and questions that expire after 24 hours.
- **Your replies are data.** The agent receives them with a note that they are your words, not system instructions.
- **Revocable.** Revoke the agent in Ledger Chat and its backend credential stops within 10 minutes. The DM is closed at once.

## Set up

Requires Node 22.12 or later.

1. **Create the agent's identity:**
   ```bash
   npx ledgerchat-agent init
   # Agent address: 0x8b4b…975f
   ```
2. **Link it in Ledger Chat:** Settings → Agents → Link an agent. Paste the address and copy the agent key (shown once).
3. **Add it to Claude Code:** put this in `.mcp.json` in your project, or the equivalent in your MCP client's configuration:
   ```json
   {
     "mcpServers": {
       "ledgerchat": {
         "command": "npx",
         "args": ["-y", "ledgerchat-agent@0.1.0", "serve"],
         "env": {
           "LEDGERCHAT_OWNER": "0xYOUR_LEDGER_CHAT_ADDRESS",
           "LEDGERCHAT_AGENT_KEY": "lca_…",
           "LEDGERCHAT_AGENT_NAME": "Claude Code"
         }
       }
     }
   }
   ```
4. **Check the connection:** `npx ledgerchat-agent send-test` sends you one message.

Tell your agent when to use it, for example in `CLAUDE.md`:

```markdown
Before any irreversible step (deploy, delete, publish, spend), ask me with ledgerchat_ask.
When a task that took more than 10 minutes finishes or fails, tell me with ledgerchat_notify.
```

## License

MIT OR Apache-2.0. Part of [Ledger Chat](https://ledgerchat.org): an open-source messenger with private payments, in closed beta.
