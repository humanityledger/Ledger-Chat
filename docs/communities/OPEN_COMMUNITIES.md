# Open communities: public ones without end-to-end encryption

**Decision:** 22 December 2026, the operator ("deja las comunidades sin estar cifradas"), for **public** communities only.
**Code:** `lib/communities/open.ts` (the rules), `lib/communities/open-posts.ts` (reading and writing), `app/api/chat/communities/[id]/posts/route.ts`, `components/communities/CommunityReader.tsx`.
**State:** real in tests with a mocked database and in a browser with a mocked API. Not yet tried with two people on two phones.

## Why

In an MLS group only a device that is already inside can add another one. A person who joined a community waited until somebody with it open let them in, sometimes for hours, looking at "Checking encrypted access". New members also could not read what was said before.

A community that anyone may join is not a secret: whoever wants to read it joins and reads it. Encrypting it cost every new member a wait and protected little. So public communities are kept on our server, and we say so.

## What each kind does

| | Private | Public (created from 22 Dec 2026) | Encrypted public (24 Nov to 22 Dec 2026) | Older |
|---|---|---|---|---|
| Posts | XMTP MLS group | Our server | XMTP MLS group | Our server |
| Our server can read them | No | **Yes** | No | Yes |
| Who reads | Members | Anyone signed in | Members | Members, or anyone if public |
| Who writes | Members | Members | Members | Nobody, read-only |
| Enter | When a member's device adds you | At once | When a member's device adds you | — |
| Earlier posts | Those a member's device sends you | All of them | Those a member's device sends you | All of them |

Existing communities do not change. Nothing encrypted was opened.

## Rules

- It is chosen when the community is created and never changes. An open community cannot be made private: its posts could already be read. An encrypted one cannot be opened: people wrote there believing only members could read.
- The app never shows a lock, or the word "encrypted", for an open community, except to say that it is not.
- The server applies the community's own settings (who writes, media, polls, links, slow mode). In an encrypted community only the app can.
- Posting never makes anyone a member. Approval, invites, bans and the join lock work as before.
- The author, the owner, an admin or a moderator can delete a post, and its reactions go with it.
- A suspended account cannot write, and a frozen community accepts nothing until it is reviewed.
- Reactions and votes are rows with `control = true`; other app signals and payment messages are refused.
- A retry of the same post (`clientId`) is one post.

## Switch (operator only, server environment)

`OPEN_COMMUNITIES=off` stops **new** open communities. Those that exist keep working.

## Verify

```bash
npx vitest run test/unit/communities/open-communities.test.ts test/unit/communities/open-reader.dom.test.ts
```

## Limits

- Live updates carry no content: the open screen asks again when told, and every few seconds while it is visible.
- At most 100 posts per page and 2,000 reactions or votes per page.
- Files in a post are encrypted on the device, but the key travels in the post, so whoever can read the post can open the file, our server included.
- What our server stores can be asked for by an authority and is covered by the privacy policy, which already says community posts are stored.
