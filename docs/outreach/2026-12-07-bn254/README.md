# BN254 warning: outreach drafts (7 December 2026)

> **Drafts. Nothing here is published by an agent.** Stefan publishes each piece himself, from the
> Ledger Chat accounts, after the conditions in its file are met (prompt rules BN-H1, BN-H2).
> Every statement is generated from, or checked against, the code: `lib/security/bn254.ts`,
> `lib/security/post-quantum.ts`, `/docs/bn254`. If the code changes, the drafts change first.

| File | Piece | Publish when |
|---|---|---|
| `x-thread.md` | Thread A on X (EN, ES) | The PR with `/docs/bn254` is merged and the page loads on ledgerchat.org |
| `x-quote-vitalik.md` | One quote-post of Vitalik's post, as context | Same as thread A; optional, Stefan's call |
| `reply-joe-andrews.md` | Reply to Aztec Labs' Oxide announcement | Only after a first transfer signed by a live enclave (`oxide.stage` = `spike`) |
| `aztec-forum-post.md` | Post on the Aztec forum | With thread A |
| `message-zac.md` | Direct message to Zac (Aztec) | Today; it asks for help, it announces nothing |
| `../../beta/BN254_DECISION_2026-12.md` | Notice to cUSDC beta members | After Stefan picks an option |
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

Our server keeps no campaign data and the visit beacon does not run on `/docs` pages, so we do not add
UTM tracking on our side (deliberate: the visit counter stores a day, a time zone and a number, and
nothing else, `app/api/stats/visit/route.ts`). What to read instead, for 7 days after posting:

- X analytics: impressions and link clicks per post.
- Railway HTTP logs of `humanity-ledger`: requests to `/docs/bn254` and `/connect` per day.
- `/api/status/alpha` → `personhood.newToday` and `mean14`: new verified people per day (and the
  `personhood_spike` alert, which would also catch a forged-proof wave).
