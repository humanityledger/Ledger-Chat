# BN254 warning: outreach drafts (7 December 2026)

> **Drafts. Nothing here is published by an agent.** The operator publishes each piece himself, from the
> Ledger Chat accounts, after the conditions in its file are met (prompt rules BN-H1, BN-H2).
> Every statement is generated from, or checked against, the code: `lib/security/bn254.ts`,
> `lib/security/post-quantum.ts`, `/docs/bn254`. If the code changes, the drafts change first.

| File | Piece | Publish when |
|---|---|---|
| `x-thread.md` | Thread A on X (EN, ES) | The PR with `/docs/bn254` is merged and the page loads on ledgerchat.org |
| `x-quote-vitalik.md` | One quote-post of Vitalik's post, as context | Same as thread A; optional, the operator's call |
| `reply-joe-andrews.md` | Reply to Aztec Labs' Oxide announcement | Only after a first transfer signed by a live enclave (`oxide.stage` = `spike`) |
| `x-post-oxide-integrated.md` | **The post of the day**: Oxide integrated and tested with a live enclave, switched off | Now; its conditions are met (see the file) |
| `x-post-enclave-check.md` | One post: our check of an Oxide enclave is open source, switched off | Superseded by the integration of 7 December; do not publish both |
| `aztec-forum-post.md` | Post on the Aztec forum | With thread A |
| `message-zac.md` | Direct message to Zac (Aztec) | Today; it asks for help, it announces nothing |
| `../../beta/BN254_DECISION_2026-12.md` | Notice to cUSDC beta members | After the operator picks an option |
| `thread-after-oxide.md` | Thread B, when funds go through Oxide | Only when `oxide.stage` is `live` with a first operation (F3) |

## Rules that apply to every piece

- Nobody endorses, backs or recommends Ledger Chat: not Vitalik, not the Ethereum Foundation, not
  Aztec Labs. Their posts are context with a link, never an endorsement.
- Never say that funds go through Oxide before `deployments/aztec-mainnet.json` → `oxide` is live.
- No token prices, no "moon", no numbers we did not measure.
- Messages "never relied on BN254" is true and may be said plainly. "Ledger Chat is unaffected" is
  false: payments and ZKPassport proofs rely on it.
- `scripts/check-forbidden-copy.mjs` scans these files too.

## Measuring

Every link carries `?utm_source=<x|forum|aztec>&utm_campaign=bn254`. Our server counts, per UTC day, a
number per campaign, source and kind of page (`lib/stats/campaign.ts`, `lib/stats/campaign-count.ts`,
through `POST /api/stats/visit`). Nothing is stored in the browser and nothing personal is written:
no id, IP, user agent or referrer, and only values on a closed list are counted. Documentation pages
report a campaign arrival without counting on the live map.

What to read for 7 days after posting (a goal to measure, not a promise):

- `/api/status/alpha` → `campaigns.bn254`: arrivals in the last 7 days by source (`x`, `forum`,
  `aztec`) and by kind of page (`docs`, `landing`, `connect`, `chat`).
- `/api/status/alpha` → `personhood.newToday` and `mean14`: new verified people per day (the
  `personhood_spike` alert would also catch a forged-proof wave).
- X analytics: impressions and link clicks per post.

Going from `/docs/bn254` to `/connect` is not followed person by person: the campaign is not carried
from page to page, because that would need storage in the browser. Compare the daily totals instead.
