# One name, and no retired token (25 December 2026)

Branch `claude/marca-ledger-chat`, over `61173eb6`. Asked for by the operator.

## The name
- The former name is gone from the site, the app, the emails, the wallet prompts, the licence files, the workflows and the five languages. The trading name in `lib/constants/legalEntity.ts` is Ledger Chat.
- X is `@ledgerchatapp` in the footer, the metadata and `/docs/about`. The LinkedIn link is gone: it led to the page of the former name.
- One logo: `HLLogo` draws Ledger Chat's and no other. Ten unused images of the former brand are deleted.
- The documentation, the scripts and the tests say Ledger Chat too.
- The credit reads "Ledger Chat. Built on Aztec Network."

## Pictures
A text search does not see inside a picture, so 170 of them were read with Tesseract: every raster image of the product, the press kit and the documentation, and one in twelve frames of the folding phone. The eight videos and animations were read too, in 79 sampled frames: nothing.
- Fifteen showed the token, the former name or a personal name. Thirteen are deleted, with nine other sizes of the November drawings that nothing linked.
- `ledger-chat-updates.png` and `updates-2880.webp` are on `/docs/brand`. Their credit is now the real component (`ChatCredit`), rendered and placed on the same capture. Taking it again with `scripts/ui/press-shots.mjs` needs a harness build.

## The retired test token
- Its name is in no text, screen, document, workflow, test or contract source. `test/unit/brand/one-name.test.ts` fails if it comes back. One line keeps it, on purpose: the reserved usernames, so that nobody can register it.
- Deleted: the wallet tools that deployed, issued and first sent it, `lib/aztec/token-issuer.ts`, its redeploy runbook, rehearsal script and workflow, and `docs/TOKENOMICS.md`.
- `deployments/aztec-mainnet.json`: both instances are in `retiredTokens`, with their address, transaction and block, and without name or symbol. The transactions of the first payments stay: they are the evidence behind `/record`.
- The wallet leaves a token out by its **address** (`isRetiredToken`) and no longer by its symbol, so a variable that still names it under any label cannot list it. `scripts/aztec/check-alpha-config.mjs` reports such a variable and does not stop the build.
- Six dated reports say at the top that they were edited, and that nothing but the names changed.
- Contract sources: comments only. The "Aztec contracts" workflow recompiled five artifacts with Aztec 6.0.0 (run 51698295531, commit `9022ffc5b`). Against the previous ones, the bytecode of all 53 functions is the same and so is every class ID; only the embedded source and the debug information differ. Their SHA-256 is renewed in `lib/aztec/artifact-pins.ts`, `deployments/aztec-testnet.json` and the three documents that quote it.

## Protected surfaces
`test/unit/design/protected-surfaces.json` is rewritten for five wallet files, on the operator's request to remove the token. What a person sees in the wallet does not change: the tools were for the operator, and the "test token" note only showed next to that token. The ID card, its QR code and the logo files are not touched.

## For the operator and counsel (OD-8)
- `lib/docs/pages/legal.ts` changes the trading name and the contact address, nothing else. The provider is still named, as LSSI-CE art. 10 and GDPR art. 13 require.
- "Not affiliated with Aztec Labs / the Aztec Foundation" stays. Ownership by Aztec is not stated: no document in the repository supports it.
- `help@ledgerchat.org` now receives legal, privacy, suspension and security mail. The operator confirmed on 25 December 2026, after the merge, that mail arrives there.

## Not changed, on purpose
- The key derivation (`lib/aztec/keys/derive.ts`, `lib/aztec/wallet/keys.ts`, `passkey.ts`, `lib/portal/receivers.ts`, `lib/core/SecureVault.ts`) and the names of local databases: the former name is part of them. Changing it would leave people without their account or their data. `/docs/zero-knowledge` keeps the one sentence that says what is signed.
- `archive/`, applied migrations, `vendor/`, the Solidity sources and the dated record in `TRADEMARKS.md` keep the former name of the project.
- The default inbox of the beta requests (`lib/beta/beta-application.ts`): it is where they arrive today.
- The world map in the QR code and the ID card: protected surfaces, and it carries no name.
- The GitHub address, which carries the name of the account.

## Evidence
- `vitest run`: every failure left is either the Prisma engine, which could not be downloaded in this environment, or `test/unit/xmtp/own-installations.test.ts`, which already fails on `main`.
- `tsc --noEmit`: the same errors as `main` (337, from the missing Prisma client), none new. `check:copy`, `check:patterns`, `check:brand` and `page-strings --check` pass.
- The build check, in strict mode, with the retired address still in the variables: 0 errors, 1 warning.
- `/protocol`, the footer and the chat credit rendered in Chrome with the report built from the record (node figures simulated).
- Not verified: a production build, a phone, the read-only preflight on the node, and that `x.com/ledgerchatapp` is the operator's account.
