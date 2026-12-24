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

## Security

- Nothing is sent without a yes on this device. For a computer being approved, that yes is now on the approval screen and is on unless the person turns it off. Before, it was a separate question. This is a product decision for the operator to confirm.
- The choice is tied to the installation id inside the text the person signs. It does not cover another device or another account.
- No route, key, encryption or limit changes.

## Evidence

| Check | Result |
|---|---|
| `test/unit/link/link-flow.dom.test.ts` | 5 of 5, with the real components |
| `test/unit/sync/channelAndRuntime.test.ts`, the new case | Passes; fails with the previous `lib/sync/runtime.ts` |
| Settings, scanner and approval in Chromium at 390 x 844, same script | `main`: the question is covered. This branch: on top |
| `npx vitest run test/unit` | 6,179 pass (on main ab58df1); 8 tests in 8 files fail |
| Those 8 files on unmodified `main`, same machine | The same 8 files and 8 tests fail (the Prisma client cannot be generated there) |
| ESLint and types of the touched files; `check:copy`, `check:patterns`, `check:brand` | No errors |

## Not verified

- On a real iPhone with a real computer, or in production.
- `next build`: CI.
- Messages that the phone itself does not hold cannot be sent by it.
