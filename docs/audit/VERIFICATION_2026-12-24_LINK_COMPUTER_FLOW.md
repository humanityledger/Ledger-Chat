# Verification, 24 December 2026: linking a computer, in one flow and with its messages

Branch `claude/vincular-ordenador-flujo`.

## What was wrong

1. **The approval waited behind Settings.** It was drawn at z 600 inside the chat; Settings covers a phone at z 1000. The person scanned the code in Settings and saw nothing until they left it.
2. **The first computer was not listened to at once.** The approver read the list of linked computers only when the chat redrew.
3. **The chats opened empty.** The history relay (23 Dec) needed a second yes on the phone, in a notice at the top. Closing it was a no.
4. **A request could be lost.** A message from a sync group this device did not list yet was marked as seen before it was accepted, and every later pull dropped it.

## What changed

- The approval is drawn on the page, over everything. The scanner stays open after linking, says one step is left, and closes when it is done.
- The approval shows "Send my earlier messages too", on, and it can be turned off before approving. The answer is kept for the installation the person signed for, that account, one day.
- Any other device that asks for the history is asked about in a sheet, not in a notice.
- A request counts as answered once the person answers. A device that gave up asks again after 24 hours.
- The texts about earlier messages (new device strip, first-sync panel, Linked devices) say what the relay does.
- `.ld-switch` keeps its shape on phones: a global 44 px minimum stretched it. The touch area stays 44 px.

## Second pass, same day: what production showed

Read from the server log of 24 December, 09:00 in Bucharest, and reproduced.

5. **The cause under the empty chats: two windows.** A computer already linked asked the phone again at 08:59 with no code scanned. Another window was open. The XMTP engine could not open the message files and, without an error, started empty and as a new device. Now nothing starts without the files (`lib/xmtp/db-lock.ts`, `docs/sync/HOW_SYNC_WORKS.md` §10).
6. **Signals shown as messages.** "This device is mine too" (`__SIGNAL_SAME_PERSON_V1__`) appeared as bubbles: the thread had its own list of what to hide. It uses the chat's one list now, and copies kept earlier are removed.
7. **The same signal sent five times**, when several things asked at once. One now.
8. **"Something went wrong" alone on an empty page (iPhone).** The log shows the page opened and the chat never started; a reload four seconds later worked. That fits a piece of the app that did not download, but the crash left no trace, so it is **not proved**. The piece is now asked for again (page and service worker), then the page reloads by itself, with a limit shared with the script in the layout (each had its own format and could not read the other's). Any other failure is drawn once more, then shown as the full error screen, and leaves a line in the log (`render_crash`).
9. **Every push notification failed** ("webpush.setVapidDetails is not a function"): `web-push` was never a dependency. Added, 3.6.7.
10. A computer that asks again replaces its own question. Internal codes (`NO_PRF`) no longer reach the person. Two requests that always failed are gone: a ringtone file that never existed, and an address book that needs an email session.

## Security

- Nothing is sent without a yes on this device. For a computer being approved, that yes is now on the approval screen and is on unless the person turns it off. Before, it was a separate question. This is a product decision for the operator to confirm.
- The choice is tied to the installation id inside the text the person signs. It does not cover another device or another account.
- No key, encryption or limit changes. `/api/chat/delivery-report` accepts three more kinds; a crash is reported without addresses, ids or anything between quotes.
- New dependency: `web-push` 3.6.7 (server only).

## Evidence

| Check | Result |
|---|---|
| `test/unit/link/link-flow.dom.test.ts` | 5 of 5, with the real components |
| `scripts/xmtp/two-windows.mjs`, the real engine in Chrome 159 | Without the lock: another device, no messages. With it: the same device, with the message |
| `test/unit/xmtp/db-lock.test.ts`, `test/unit/ui/page-boundary.dom.test.ts`, the new case of `same-person` | Pass; the cases about the client, the page and the repeated sends fail on the previous code |
| A production build of Next with only the new pieces | The chat is drawn after two failed downloads; the probe tells free from held; `web-push` loads |
| `test/unit/sync/channelAndRuntime.test.ts`, the new case | Passes; fails with the previous `lib/sync/runtime.ts` |
| Settings, scanner and approval in Chromium at 390 x 844, same script | `main`: the question is covered. This branch: on top |
| `npx vitest run test/unit` | 6,276 pass. Two files cannot load here without the real Prisma client (`route-perimeter`, `user-settings-write`): CI runs them |
| ESLint and types of the touched files; `check:copy`, `check:patterns`, `check:brand` | No errors |

## Not verified

- On a real iPhone with a real computer, or in production.
- `next build` of the whole app: CI.
- The red notice in the island that the operator saw: its text is not known, and nothing in the log matches it. Items 5 and 10 remove the failures that could cause it.
- Messages that the phone itself does not hold cannot be sent by it.
