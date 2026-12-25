# Verification, 25 December 2026: the site and the Android app before the closed test of Google Play

Eight pull requests, one per subject, each from `main` 2de0c40. All eight together were tested as one tree.

## What was found and where it is changed

| Found | Evidence | Pull request |
|---|---|---|
| A device with its clock wrong cannot sign in | Production, 24-12 18:54 to 18:56 UTC: nine `POST /api/siwe/verify` in a row, all 401; the size of the answer matches only the message about the clock | #821 |
| The check with the moving light refuses people who follow it | Production, 18 to 25-12: 36 of 56 tries refused | #822 |
| The title and the description of the chat page, which is the page of the Android app, speak of a wallet and of payments | `app/layout.tsx` | #823 |
| 17 texts in English inside the other four languages with `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on`, as in production | The coverage tests looked at the site with that switch off only | #824 |
| The header of the home page breaks in two lines or overflows | Chromium, 12 widths in 5 languages | #825 |
| The agent has two names | `git grep` | #826 |
| The notices of the server for the operator reach nobody and the log does not say so | Production, 24-12 12:00 to 25-12 10:29 UTC: 233 tries, one every five minutes, the pace of a notice that no channel takes | #827 |
| The Terms say that verifying is compulsory; the app and the privacy policy say that it is optional | `lib/docs/pages/legal.ts` (OD-8: a proposal until the operator merges it) | #828 |

## Found, and only the operator can change it

**What is merged is not published by itself.** At 10:47 UTC `/api/health` of ledgerchat.org answers `69b7fda` (#819), and `main` is `2de0c40`: #818 and #820, merged at 09:57 and 10:00, have no deployment in Railway. The source of the services `humanity-ledger` and `ledger-relay` is still `humanityledger/Ledger-Chat`, the name of the organization before today. What to do: `docs/runbooks/rollback.md`, «La web no sigue a `main`». None of the eight pull requests reaches the site before that.

## Evidence of the eight together

| Check | Result |
|---|---|
| `npx vitest run` without the last one to be written (#827) | 7,286 pass, 1 fails and 8 files do not load. On `main`, in the same computer, the same nine: it has no Prisma client. GitHub does have it |
| The suites that #827 touches, with the eight together | 128 pass |
| `tsc --noEmit` | The same 337 lines as `main` without the Prisma client; none new |
| `eslint` on the changed files | 0 errors |
| `check:patterns`, `check:copy`, `check:brand`, `check:traceability` | Pass |
| `npm audit --omit=dev` | 0 |
| Merged in the recommended order and in the opposite one | No conflict, and the same tree |

## Looked at and left as it is

- `LaunchUrls.java`: another app can only open https pages of our own site in ours, always with the edition without money.
- The list of pages of that edition (`lib/edition/pages.ts`): what is not on it leads to the chat or to help.
- Reporting and blocking: messages, accounts, communities, stories and the answers of the agent can be reported from the app.
- `/account/delete`, `/child-safety` and `/.well-known/assetlinks.json` open from the United States, and so does `/chat?source=twa`; `/wallet` is refused there.

## Not verified

- A real Android phone: signing in, the check with the light, notifications, and that the bar of the browser does not show.
- That the fingerprint with which Google Play signs is one of the three that `assetlinks.json` publishes. Only Play Console shows it.
- The translations of #824: no native speaker has read them.
- The text of #828: no lawyer has read it.
- Why the notices of the server are not taken: it will be in the log after #827 is deployed.
