# Verification, 24 December 2026: opening an encrypted community

Branch `claude/communities-never-stuck`. Files: `components/communities/CommunityReader.tsx`, `lib/communities/mls.ts`, `lib/xmtp/groups.ts`.

## What was wrong

Opening a channel waited for a sync (up to 25 s) and then for the address of every author, one after another and without a limit. One answer that never came hid posts that were already on the device. When the community's details did not load, "Loading the posts…" stayed with nothing to tap.

## What changed

- The posts this device already holds show first, without the network.
- Addresses are asked for at the same time. A post waits 1.5 s for its author's name, then shows without it and takes it when it arrives.
- After 30 s without posts the screen says so and offers "Try again", which also asks for the details and drops a read that hangs.

## Security

- Found while reviewing this branch, before it was pushed: with the posts showing earlier, a relayed copy could show for a moment the author's address **stated by the member who sent it on**. That address also decides whose pins count. Now it is used only when the lookup of the real one ended without an address, as before this change.
- Known and not changed: MLS proves who sent a history capsule, not who wrote the messages inside it (`lib/communities/mls-history-backfill.ts`, "Integrity"). A member can invent posts from before a newcomer joined. The screen marks them as shared by another member.
- No route, permission, key or encryption setting changes.

## Evidence

| Check | Result |
|---|---|
| `test/unit/communities/reader-never-stuck.dom.test.ts` | 7 of 7. Opening: 4 of 5 failed on `main`. Author: both failed on the first version of this branch |
| Whole suite (`npx vitest run`) | 6,490 pass, 8 fail in 10 files |
| Those 10 files on unmodified `main` (c599d8a), same machine | The same failures |
| ESLint and types of the touched files; `check:copy`, `check:patterns`, `check:brand` | No errors |

The Prisma client could not be generated on that machine (its download is blocked), so CI has to run those 10 files.

## Not verified

- On a real phone, or in production.
- `next build` and the UI screenshots: CI.
- A device outside the group still needs a device inside it to be open. This change does not touch that, and neither does moving to our own XMTP backend.
