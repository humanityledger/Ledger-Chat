# Chat first, document later

Written on 9 December 2026. Built and off by default. It changes the operator decision of 28 November 2026 (every account passes ZKPassport before it can use the app), so switching it on is Stefan's decision.

## Why

Between 1 and 8 December 2026, counting distinct network addresses in the Railway request log, 13 started the ZKPassport step, 4 finished it and 8 used the chat. The numbers are small and include the operator's own devices, but the step where most people leave is the document. A temporary exception lets any signed-in account use the app until 31 December. This is what can follow it.

## What changes with `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on`

| | Off (today, after 31 December) | On |
|---|---|---|
| Open an account | ZKPassport, then a passkey | A passkey |
| Chat, calls, communities, settings, a username | After ZKPassport | Yes |
| Add a phone or a computer | After ZKPassport | Yes |
| Join a payments beta, send cUSDC | After ZKPassport and an invitation | The same |
| Take money out | After ZKPassport | Yes |
| The verified seal | After ZKPassport | The same |
| Human presence check at sign-in | Optional | Always, on the server |
| Country rules, beta list, caps | | Do not change |

The payment rule is applied in `/api/beta/cusdc/status`, which the wallet asks before every cUSDC payment, and not only in the interface.

## The cost

A document stops one person from opening many accounts. The human presence check stops simple scripts, not a patient person. Before opening it to everyone, watch new accounts per day and reports, and keep message requests on for people who are not contacts.

## Before switching it on

1. Read these texts again. They say or suggest that every account is verified, and would be false:
   - `lib/landing/chapters.ts`: `IDENTITY` and `CLOSING`.
   - `lib/docs/pages/company.ts`, `getting-started.ts`, `protocol.ts` and `zkpassport.ts`.
   - `README.md` and `docs/PERSONHOOD.md`.
   - The binding texts in `lib/docs/pages/legal.ts`, with counsel (OD-8).
2. Set `NEXT_PUBLIC_HUMAN_GATE=1`. Without it the switch does nothing.
3. Try it on an iPhone, an Android phone, Chrome, Safari and Firefox: a new account, signing out and in, adding a second device.
4. Try to join the beta and to send cUSDC with an account that has not verified. Both must refuse.

To go back, remove the variable and deploy. Accounts opened without a document are then asked for it the next time they enter, and nothing is deleted.
