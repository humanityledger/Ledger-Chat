# Ledger Chat: incidents of security and of the network

> **Corrected on 24 December 2026.** Earlier versions relied on things that do not exist: sessions in Clerk, a canary module, a deployed registry of verification keys, an admin multisig and a dead man's switch. Those steps are gone. For an outage, a bad deploy or a slow app, start at `docs/runbooks/oncall.md` (in Spanish); this file covers a stolen device, a break-in on the server and trouble in Aztec.

One person operates Ledger Chat. There is no on-call rota and no promised response time.

---

## Incident Class 1: Someone loses a device

**What is at stake**: whoever unlocks the phone reads the chats on it and, with the passkey, can move the money of that account. The server cannot lock it from afar.

| Step | Who | What |
|---|---|---|
| 1 | The person | Lock or erase the device with Apple's Find My or Google's Find Hub. It is the only step that protects the wallet and the messages stored on it |
| 2 | The person | A computer linked by QR: unlink it from the phone, in Settings, Linked devices |
| 3 | The person | If the account opens on another device of theirs and the passkey may be known to someone, move the money to a new account from there |
| 4 | Operator | The person can ask for the account to be closed. Nothing on the server recovers a passkey |

Do not promise that messages or money are safe: it depends on the lock of the device.

---

## Incident Class 2: A circuit or a contract is wrong

The standalone circuits were retired on 25 November 2026, and no registry of verification keys is deployed. What remains is the Aztec contracts pinned in `deployments/aztec-mainnet.json`: they have no admin and no pause. The answer is the one of Class 5, step 2: stop new value and keep the exits open.

---

## Incident Class 3: Someone got into the server or a provider

**What is at stake**: accounts, contacts, communities, push subscriptions and settings. Messages are end to end encrypted and Aztec keys are not on the server. But whoever controls the server controls the code people load, so treat it as serious from the first minute.

| Step | What | Where |
|---|---|---|
| 1 | Write down the time you learned of it. The 72 hours of the GDPR start there | `docs/legal/breach.md` |
| 2 | Close the door: change the password and the second factor of Railway, GitHub, Cloudflare and the domain, and end their other sessions | Each provider |
| 3 | Is the code being served ours? Compare the build of `/api/health` with the last commit of `main`. If in doubt, `MAINTENANCE_MODE=on` | Railway |
| 4 | Save the logs before restarting anything: a new deploy hides the old ones | Railway |
| 5 | Change the secrets. `JWT_SECRET` signs everybody out, which is what you want; the others do not | `docs/runbooks/secrets.md` |
| 6 | Take a copy of the database as it is, then compare it with an earlier copy | `docs/runbooks/backup.md` |
| 7 | Say what happened, with the texts of `docs/runbooks/oncall.md`. Never write "your messages were not affected" before checking it | |
| 8 | Post-mortem | `docs/postmortems/template.md` |

---

## Incident Class 4: Sequencer Censorship (P6 — Aztec Sequencer Censorship)

> Note (2026-11-11): this class was written for the single testnet RPC. On Aztec Alpha V6 block production is decentralised (no single sequencer); the same signals then point to the node this app is configured with, and the first response is to check that node, not to assume network-level censorship. The "escape hatch" in step 6 has not been verified against V6 and must not be relied on.

**Threat**: The Aztec sequencer refuses to include a user's transaction (targeted censorship or network fault).

### Detection Signals
- User transaction not included after >60 seconds
- `/status` shows the Aztec node stopped or late

### Response Steps

| Step | Action | Owner | Time Target |
|---|---|---|---|
| 1 | Client shows "Resubmit" button after 60s timeout (per `docs/SEQUENCER_RESILIENCE.md`) | Client | T+60s |
| 2 | User clicks Resubmit — client retries with same witness/proof (idempotent, same nullifier) | Client | T+65s |
| 3 | If retry fails: client switches to alternative RPC endpoint (fallback list in `SEQUENCER_RESILIENCE.md`) | Client | T+120s |
| 4 | If all RPC endpoints unavailable: user retains client-side witness; no state loss | Client | T+180s |
| 5 | If censorship is targeted/persistent: escalate to Aztec Labs via GitHub issue | Protocol Lead | T+1h |
| 6 | Explore L1 direct submission path (Aztec "escape hatch" mechanism) | Engineer | T+4h |
| 7 | Write down what happened | Operator | T+24h |

### Invariants Preserved
- **P6 (Censorship Resistance)**: Private witnesses are retained client-side. No user state loss due to sequencer censorship.
- **Nullifier Uniqueness**: Resubmitting the same transaction is safe — nullifier prevents double-spend.

---

## Incident Class 5: Aztec Protocol Fault or Governed Upgrade

**Threat**: a flaw in the Aztec proving system, protocol circuits or rollup contracts (as in Alpha V5, disclosed 2026-08-07 and fixed by Alpha V6 "Tierra"), or a network upgrade that replaces the canonical rollup.

**What Aztec can and cannot do**: there is no central operator and no pause. Rollup contracts are immutable; a fix ships as a new network version adopted through governance, after an execution delay. Disclosures appear on https://aztec.network/network/status and the Aztec blog. During the V5 incident the guidance was to treat funds and contract state on the affected version as exposed and to migrate. Nothing in Ledger Chat can make a flawed rollup safe; the application can only stop adding value and help people take value out.

### Detection Signals

- A new entry on the Aztec network status page or blog (checked daily by the on-call; no automated feed exists yet).
- `assertNodeForValue` / `assertNetworkAllowed` start refusing: the node reports a rollup address or version other than the pinned one.
- Workflow "Aztec testnet deployments" (daily) fails: recorded class IDs or instances no longer match the node.
- A spike of `humanError` "The Aztec node did not accept the transaction" reports from users. There is no client telemetry by design; reports arrive through support.

### Response Steps

| Step | Action | Owner | Target Time |
|---|---|---|---|
| 1 | Confirm against the primary source (status page, disclosure post). Record version affected and Aztec's guidance. | Protocol Lead | T+1h |
| 2 | Stop new value: set `AZTEC_VALUE_MODE=exits-only` on the server (Railway variable, no code change). Open tabs obey it at their next action: every new payment, shield and agreement asks `/api/aztec/value-mode` right before it moves money. Claim, refund, cancel, withdraw, accepting a received invitation and unshielding to your own address keep working. Use `NEXT_PUBLIC_AZTEC_ALPHA_ENABLED=false` only to switch the wallet off entirely (this also removes exits). | Engineer | T+30min |
| 2b | If the cause is a bug in our own value-path code: deploy the fix, then set `AZTEC_MIN_CLIENT_BUILD=current` on the server (build floor, 9 Dec 2026). Every tab still running an older build is exits-only at its next action and tells the person to reload; claims, refunds, cancels and withdrawals keep working without a reload. `GET /api/aztec/value-mode` shows `build` and `minBuild`. Clear the variable once the floor is no longer needed. A value the server cannot read pauses new value for everyone, so copy it exactly. | Engineer | T+30min after the fix is live |
| 3 | Publish the in-app notice (template 5.3) and the same text on /docs/status. | Protocol Lead | T+2h |
| 4 | Keep exits open: claim, refund, cancel and withdraw on existing agreements must stay reachable for the affected network. Do not remove its node URL or class IDs from the build until open agreements are settled or past their deadlines. | Engineer | T+4h |
| 5 | If the fix is a new rollup: follow docs/AZTEC_UPGRADE_MIGRATION.md. | Engineer | per upgrade timeline |
| 6 | Re-enable value only after the checks in docs/MAINNET_READINESS.md pass on the new version. | Two reviewers | n/a |

### What this application cannot do

- Pause or reverse transactions, freeze contracts, or move anyone's funds. The contracts have no admin and no pause by design.
- Tell whether a past transaction exploited a protocol flaw.
- Force clients to stop: a determined user with a cached bundle can still submit transactions. The flag removes the interface, not the capability.

### Open gaps (not implemented)

- Exits-only mode stops the interface, not the capability: a modified client can still call the contracts directly. Fee Juice bridging stays open, since exits need fees.
- No automated watch on the Aztec status page.
- Rehearsed only in local (24 December 2026): the switch to exits-only. See `docs/runbooks/gameday.md`.

---

## 5. Communication Templates

### 5.3 Aztec Network Notice (in-app banner and /docs/status)

> Aztec has reported an issue affecting the network version Ledger Chat uses for private payments. New private payments and agreements are switched off. Your messages are not affected. If you have an open escrow or stream, you can still claim, refund or withdraw it from the agreement card. We cannot pause or recover funds on your behalf. Source: [link to the Aztec notice].

---

## 6. After an incident

1. A page in `docs/postmortems/`, from `docs/postmortems/template.md`.
2. A test that fails without the fix.
3. If it reveals a new risk, a line in `docs/AUDIT_DOSSIER.md`.
4. If it was in Aztec: the Aztec Discord and an issue in their repository. Reports from outside arrive as `SECURITY.md` says.
