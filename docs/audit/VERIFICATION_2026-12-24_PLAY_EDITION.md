# The edition of the Android app 1.0: messages, calls and communities, no wallet (24 Dec 2026)

Branch `claude/play-f3-edicion-sin-dinero`. Classes: (a) in production on Tierra, (b) announced, (c) not verified, (d) our proposal. Everything here is (d) until the operator merges it.

## What it does

The Android app opens the web with `?source=twa`. That tab gets the `messaging` edition (`lib/edition/play.ts`): no wallet, no payments and no words about them. The web, on a computer or in Chrome on the same phone, does not change. A newer app that asks for more (`twa-full`) gets the same edition until this code is changed: money can only arrive with a new version, declared to Google Play and reviewed. It is an edition, not a security control: it only takes away.

## Evidence

| What | How | Result |
|---|---|---|
| Every text about money that the app's pages load is replaced or has a written reason to stay | `npx vitest run test/unit/edition` | 17 tests pass; they walk more than 400 files |
| The real screens, drawn in Chrome 412 × 915 as the app opens them (sign-in, Settings, bubbles with old payment messages, contact, folders, stickers, onboarding, help) | the components bundled alone, Spanish | 0 mentions of payments or of our wallet. What is left: "Ledger SAS … wallets físicas" (the notice that we are not that company), "la persona igualmente se verifica", "un plan de pago de Claude" |
| Settings, every section and every button inside | same, 59 screens opened | the same three sentences |
| The same screens as the web | same | wallet, payments, tokens and Aztec are all there, as before |
| `/wallet`, `/beta` and `/` in the app | same | they lead to `/chat` |
| All the unit tests | `npx vitest run test/unit` | the only failures here need the generated database client, which this machine cannot download; CI has it |
| Types, lint, forbidden patterns, copy and brand | `tsc`, `eslint`, `check:patterns`, `check:copy`, `check:brand` | no errors |

## Not verified

- The whole app running at once on a phone. The development server needs more memory than this machine has, so the screens were opened one by one, with the network and the messaging engine replaced by stand-ins.
- A real Android phone: passkey, notifications, calls, and that no browser bar shows.
- What a person at Google Play decides.
