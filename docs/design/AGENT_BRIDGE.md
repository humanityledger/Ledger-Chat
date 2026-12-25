# Agents in Ledger Chat (specification and status)

**Status (21 Dec 2026).**
- **Implemented:** §1–§3 and the message grammar below.

  | Part | Where |
  |---|---|
  | Model | `prisma/schema.prisma` `AgentLink`, migration `20261221200000_agent_links` |
  | Rules | `lib/agents/{keys,service,store,protocol,linked-agents}.ts` |
  | Routes | `app/api/agents/**` |
  | Middleware exemption | `isCookielessAgentPath` |
  | UI | Settings → Ledger Chat Agent; agent cards in `MessageBubble` |
  | Tests | `test/unit/agents/` |

- **Off until the operator sets `AGENT_KEY_PEPPER`** (32+ characters) and the self-hosted XMTP backend keys.
- **Not yet verified against a live backend.** See `docs/audit/VERIFICATION_2026-12-21_AGENT_PROTOCOL_V1.md`.

`ledgerchat-agent` runs on the user's computer with **its own** XMTP identity. It needs three things from Ledger Chat, and all three are small:
1. a way for the owner to link that identity to their account;
2. a credential route for the self-hosted XMTP backend;
3. a label in the chat so an agent never looks like a person.

**Constraints:** Ledger Chat's `CLAUDE.md` applies in full.
- `requireWallet` and `getClientIP` are the only extractors for sessions and IP addresses.
- No change to keys, passkeys, contracts or legal copy.
- Strict TDD.
- Nothing ships before the self-hosted XMTP cutover (agents talk SDK 8 to `xmtp.ledgerchat.org`, and the Labs network does not interoperate with it).

## 1. Linking an agent (owner, signed in)

**Model:** `AgentLink`.

| Field | Content |
|---|---|
| `id` | identifier |
| `ownerWallet` | lowercase |
| `agentAddress` | lowercase; unique per owner |
| `name` | at most 40 characters; letters, digits, space and `._-` |
| `keyHash` | HMAC-SHA256(server pepper, agent key) |
| `createdAt`, `lastUsedAt`, `revokedAt` | timestamps |

At most 5 active links per owner.

**Routes:**

| Route | What it does |
|---|---|
| `POST /api/agents` | Body `{ address, name }`, behind `requireWallet`. Returns `{ id, agentKey }` once. `agentKey = "lca_" + base64url(32 random bytes)`. Only the hash is stored. Rate limit: 10 per hour per wallet. |
| `GET /api/agents` | The owner's links, without hashes. |
| `DELETE /api/agents/:id` | Sets `revokedAt`. Takes effect on the next credential request, so within at most 10 minutes. The app also denies the DM's consent at once. |

## 2. Credential route (agent, no cookie)

`POST /api/agents/xmtp-token`

- **Authentication:**
  - `Authorization: Bearer lca_…` only; cookies are ignored.
  - The key's HMAC is looked up and compared in constant time.
  - Refused (401) when unknown, and (403, `AGENT_REVOKED`) when revoked.
- **Response:** `issueBackendCredential("agent:" + agentAddress, keys)` from `lib/xmtp/backend-token.ts`. The backend sees a pseudonymous subject that is distinct from the owner's.
  - Body: `{ headerValue, expiresAt }`, with header `Cache-Control: no-store`.
  - 503 `NOT_CONFIGURED` when the self-hosted backend is not configured.
- **Rate limit:** 30 per 10 minutes per agent, plus a per-IP limit through `getClientIP`.
- **Middleware:** exempt this exact path from the CSRF check that assumes cookies, because no cookie is accepted on it. No other path changes.
- **Grants nothing else:** the agent key grants no session, wallet, payment or personhood access. A test asserts that it is refused on every other `/api` route.

## 3. Chat behaviour

- **Label:** a DM whose peer address is an active `AgentLink` of the signed-in owner shows the label "Agent · {name}". It **never** shows the verified gold tick. That tick comes only from a ZKPassport binding, and agents have none.
- **Consent:** DMs from the owner's own linked agents are allowed automatically. Any other agent-like address is an ordinary unknown contact and goes to requests.
- **Rendering:** messages render as plain text, with no auto-executed links. The message starts with `[{name}]`, which the agent adds itself.
- **Settings → Ledger Chat Agent:** link (paste address, name), list (address, name, last used), revoke. The key is shown once with a copy button and the text "Ledger Chat will not show this again."

## 4. Tests (Ledger Chat repo)

- Key generation, format and hashing; the plain key is never stored or logged.
- Per-owner limit; revoke; credential refused after revoke.
- Credential subject differs from the owner's, and is stable per agent.
- The middleware exemption covers only this path; the agent key is refused on other routes.
- The label appears only for the owner's active links, and the gold tick never appears for an agent.
- i18n keys added for es, de, ru and zh.

## 5. Linking by code (22 Dec 2026)

Pasting an address one way and a key the other was where people stopped. `ledgerchat-agent link` shows a QR and an 8-character code; the owner opens `/agent#CODE` (the QR) or types the code in Settings → Ledger Chat Agent, sees which agent on which computer is asking and what it can do, and approves. The key reaches the computer by itself. Linking by hand (§1) stays.

| Route | Who | What |
|---|---|---|
| `POST /api/agents/pair/start` | Computer, no session | Signed by the agent's key over address, name, computer and a one-time P-256 key. Returns `{ id, secret, code }`. Creates only a 10-minute request in Redis. |
| `POST /api/agents/pair/lookup` | Phone, session | Who is asking. |
| `POST /api/agents/pair/approve` | Phone, session and CSRF check | Links under the rules of §1, or refuses. The code is spent. |
| `POST /api/agents/pair/poll` | Computer, `id` and `secret` | `pending`, `denied`, or the agent key sealed for the one-time key. Once. |

What an attacker gets:
- **A code someone overheard:** nothing without a session. With their own session they could approve first, and the computer would obey *their* account. So the computer shows the approving account and saves nothing until the person there confirms it is theirs (or matches `--owner`, or the account saved before).
- **A code sent to a victim ("scan this"):** if approved, the attacker's agent can write to the victim as a linked agent and read what they answer it. It gets no session, chat, wallet or payment. The approval screen names the computer and says to approve only a command you just ran.
- **Redis contents:** hashes, public keys and ciphertext.

Not done: a fresh Face ID check at approval. The session is what §1 asks for too.

## 6. On the computer without npm (24 Dec 2026)

The app told people to run a command from a package that was never published. Now the site serves the agent itself.

| Address | What |
|---|---|
| `/agent/computer` | The page to open on the computer. Public. Settings → Ledger Chat Agent shows the same card, and the agent on the phone links to it |
| `/agent/install.ps1`, `/agent/install.sh` | The installers, from `packages/ledgerchat-agent/installer/` |
| `/agent/ledgerchat-agent.tar` | The agent and its lock file |
| `/agent/version.json` | What `ledgerchat-agent start` compares itself with |

- **Written in the build** by `scripts/agent-installer.mjs` (Dockerfile). A change in the package reaches people with the next deploy; nobody publishes anything.
- **What is checked:** the agent and Node.js against SHA-256 values in the script; each library against the lock file, from `registry.npmjs.org`, with no install scripts.
- **What that does not cover:** the script comes from our server. Who controls the server controls the script, as with the rest of the app. It is not signed with a Windows or Apple certificate.
- **Where it goes:** `%LOCALAPPDATA%\LedgerChatAgent`, or `~/.local/share/ledgerchat-agent`. One user, no administrator. The agent's key and settings stay in `~/.ledgerchat-agent`, also after an update.
- **The page of the agent on the phone** (`/agent/chat`) keeps its policy: it links to this in a new tab and asks our server nothing.
- **To move to another Node.js:** `installer/node.json`. CI compares it with the list nodejs.org publishes and runs the three installers whole.

## Message grammar, version 1 (`lib/agents/protocol.ts`)

Plain XMTP text, readable in any client, which Ledger Chat turns into cards:

| Message | Text |
|---|---|
| Notice | `[Name] text` · urgent: `[Name] Urgent: text` |
| Question | `[Name] Question K7Q2` + newline + question + blank line + `1) A   2) B` + blank line + hint |
| Approval | `[Name] Approval K7Q2` + newline + action + blank line + `Risk: high` + blank line + `1) Approve   2) Decline` + blank line + `Reply 1 to approve. Anything else declines.` |
| Withdrawal | `[Name] Question K7Q2 withdrawn.` |
| Reply (the person) | `K7Q2 2`, or their own words |

Codes use `A–Z` without `I` and `O`, and `2–9`.

Rules:
- Anything that does not follow the grammar exactly is shown as ordinary text.
- A card is shown only when the DM's peer address is an active link of the signed-in account.
- The label uses the link's name, never the name in the text.
- An approval counts only on option 1. Any other reply declines, and silence is never approval.
- `test/unit/agents/protocol.test.ts` parses the real package output.

## Phase 2: payment requests (later, separate change)

- The agent can **request** money, never send it. A new tool, `ledgerchat_request_payment(amount, asset, reason)`, sends Ledger Chat's existing payment-request message.
- The app renders it with the existing request card, labelled "Requested by your agent {name}".
- The owner pays through the normal flow: passkey, beta caps, exits-only mode, G7, ZKPassport rules. **No new money path.**
- The agent learns only "paid" or "declined", through an automatic reply that the owner's app sends into the agent DM.
- There is a per-agent ceiling per request and per day, set by the owner. Default 0 (off).

## Phase 3: private payments by agents (research)

- The idea: agents paying for services privately on Aztec, in the style of x402.
- Prerequisites: Aztec Beta, an external audit, and a legal opinion on MiCA/AMLR and US money-transmission rules.
- Not before those exist.
