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

## Message grammar, version 1 (`lib/agents/protocol.ts`)

Plain XMTP text, readable in any client, which Ledger Chat turns into cards:

| Message | Text |
|---|---|
| Notice | `[Name] text` · urgent: `[Name] Urgent: text` |
| Question | `[Name] Question K7Q2` + newline + question + blank line + `1) A   2) B` + blank line + hint |
| Approval | `[Name] Approval K7Q2` + newline + action + blank line + `Risk: high` + blank line + `1) Approve   2) Decline` + blank line + `Reply 1 to approve. Anything else declines.` |
| Withdrawal | `[Name] Question K7Q2 withdrawn.` |
| Notice with one action (3.2) | `[Name] text` + blank line + `→ /stop T7Q2` or `→ /more T7Q2`: the card shows a button (Stop the task, Show more) that sends that command. The id names the task or answer; the agent ignores an id that is not the current one |
| Reply (the person) | `K7Q2 2`, or their own words |

Codes use `A–Z` without `I` and `O`, and `2–9`.

Rules:
- Anything that does not follow the grammar exactly is shown as ordinary text.
- A card is shown only when the DM's peer address is an active link of the signed-in account.
- The label uses the link's name, never the name in the text.
- An approval counts only on option 1. Any other reply declines, and silence is never approval.
- Only `/stop` and `/more`, and only as the last block, become a button (`AGENT_ACTIONS`); anything else after `→ ` stays text. Other XMTP apps show the line itself, which still says what to send.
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
