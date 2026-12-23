# E-110: usernames of unverified accounts after R6

Status: proposal (class d), PENDING THE OPERATOR. Written from reading `scripts/release-unverified-usernames.mjs`; the script was not run.

## What the script does

It finds every `ChatUsername` row and every legacy `User.chatName` whose wallet has no `PersonhoodBinding`, prints counts and a sample, and with `--apply` deletes those usernames in one transaction. It cannot be undone. Nothing else changes: no messages, balances or keys.

## The problem

The script dates from 29 November 2026, when ZKPassport became required. Since 8 December the R6 window lets an account that signed in with an Ethereum wallet use the app without ZKPassport until `2026-12-31T23:59:59Z` (`lib/access/ethereum-wallet.ts`).

- **Run before the cutoff:** it takes the username of people who are allowed to be in the app.
- **Run at the cutoff without notice:** a contact who writes to `@name` the next week may reach a different person, once someone verified takes the freed name.

## Proposal

1. **Do not run it before the cutoff.** Add a guard to the script that refuses `--apply` while `ethereumAccessOpen()` is true. Also refuse during a grace period after the cutoff; 30 days is proposed, so until 30 January 2027.
2. **Grace period.** During the grace period the username stays reserved to the unverified account. It is shown greyed out, with "not verified", and cannot be claimed. If the person verifies with ZKPassport during the grace period, they keep it.
3. **Warn contacts.** When a username changes owner, every conversation that addressed the old owner by that username shows a notice: "@name now belongs to a different account". Payment surfaces show the same notice. It is never shown silently.
4. **G7 pin precedence.** A payment goes to the Aztec address pinned for the XMTP inbox (G7). The pin never follows a username. A freed username that now resolves to a new inbox has no pin, so the first payment to it must pass the G7 check again. The old contact's pin stays bound to the old inbox. A test should assert that resolving a reassigned username never reuses the previous owner's pin.
5. **Order of operations at the end of the grace period.** First a dry run with counts reviewed by the operator. Then contact notices are queued. Then `--apply`.

## Tests the change must ship with

- `--apply` refused while the window is open, and during the grace period.
- Reservation: an unverified account's username cannot be claimed during the grace period.
- Pin isolation: a reassigned username resolves to a new inbox with no G7 pin.
