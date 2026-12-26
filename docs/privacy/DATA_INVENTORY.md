# Data inventory: who sees what (25 November 2026, completed on 25 December 2026)

Written from the code on `main` at `ee6ed46`, not from intentions. Each line names the file that
shows it. When the code changes, this file changes in the same pull request. It is the source for
the trust centre (alignment items 46, 50 and 55) and for `lib/privacy/disclosure.ts`.

Legend: **Server** = our Next.js app, its Postgres, Redis and R2 storage on Railway.
**XMTP** = the XMTP network nodes. **Aztec** = anyone reading Aztec Alpha or the test network.

## Messages and calls

| Data | Who can read it | Evidence |
|---|---|---|
| Direct and group message text | The people in the conversation only (MLS through XMTP). XMTP nodes store ciphertext. | `lib/xmtp/client.ts` |
| The copy of the messages in the browser | Whoever can open this browser profile on an unlocked device. **It is not encrypted**: the XMTP browser SDK writes it in the clear. It never leaves the device. What the person's own devices tell each other is there too: private notes, the names given to contacts, settings. | `docs/security/XMTP_DB_KEY.md`, `scripts/xmtp/local-db-encryption.mjs` |
| Attachments and voice notes | Encrypted on the sender's device; the server stores ciphertext in R2 and never sees the key. | `app/api/chat/attachments/route.ts`, `lib/chat/remote-attachment.ts` |
| Community posts | Communities created from 24 November 2026: the members only, in an XMTP MLS group made by the creator's client; the server stores the group id and the post route answers 410. **Communities created before: the server can read them** (posts in Postgres in plain text; not migrated). | `app/api/chat/communities/route.ts` (`mlsGroupId`, `COMMUNITY_MLS_NEW`), `components/communities/CommunityReader.tsx` |
| When an account was last online | The server (Redis, **30 days**, also when the person hides it from others) and, unless hidden, their mutual contacts. | `app/api/chat/presence/route.ts`, `lib/chat/presencePolicy.ts` |
| That somebody is typing | The people in the conversation (XMTP). | `components/terminal/LedgerChatV2.tsx` |
| Contact list | **The server stores it** (who has whom as a contact), to answer presence checks. | `app/api/chat/contacts/route.ts` |
| Gifts of the first edition | **The server stores them** (tables `FreeGift` and `FreeGiftHand`): who gave each one, who has it, who had it before and since when. The note is never sent to the server. Other people see one, with who gave it, once its owner has opened it and until they take it off their profile. Deleting the account deletes the gifts it has and removes its address from the ones it gave or passed on. | `lib/gifts/free.ts`, `app/api/gifts/free/route.ts`, `lib/account/deletion.ts` |
| Username ↔ wallet address | The server (table `ChatUsername`). Lookup is exact-match only, 30 per minute. | `app/api/chat/username/lookup/route.ts` |
| The log of names (only with `NAMES_LOG_KEY` set) | The server (table `NameLogEntry`): each account a username has pointed to, from the first time somebody looked it up. A proof shows the account of the name that was asked for, how many times it changed, and hashes of other names. Deleting an account erases its address and the values that open its rows; the hashes stay. Each device remembers up to 500 names it looked up (local storage). | `lib/transparency/names.ts`, `lib/transparency/device.ts` |
| Push notifications | The push service sees that a notification was sent; with "hide content" on, it carries no text. | `lib/wallet/NotificationEngine.ts`, `lib/push/usePushNotifications.ts` |
| Stories and who opened them | **The server can read them** (not end-to-end encrypted: the key of a photo or a video is in the record). Kept 24 hours; the list of who opened each one, 48. | `app/api/chat/stories/route.ts`, `lib/chat/status-media.ts`, `lib/chat/story-views.ts`, `lib/ops/retention.ts` |
| Locations shared in a chat | The people in the conversation (XMTP). OpenStreetMap sees the place and the IP address of whoever looks at the map. The app reads the position only while the person is sharing it. | `components/chat/MessageBubble.tsx` |
| GIF searches | The server passes the words to GIPHY, without the account or the IP address. The images load from GIPHY's servers, which see the IP address of whoever looks at them. | `app/api/gifs/route.ts`, `lib/chat/expression-notes.ts` |
| Calls | The people in the call. The signalling server sees which browsers connect, from the moment the chat opens, each under a name made with the first ten characters of its account's address; the relay sees addresses and times. That server is ours only with `NEXT_PUBLIC_PEERJS_HOST` set: without it, it is the public PeerJS cloud. Without our relay, the STUN servers of Google and Cloudflare. | `lib/calls/media.ts`, `app/api/calls/ice/route.ts` |

## What a person gives us, and the agent (25 December 2026)

| Data | Who can read it | Evidence |
|---|---|---|
| People you blocked | The server, to refuse what they send. | `lib/chat/blockFirewall.ts` |
| Settings | The server, so that the devices of one person share them. | `app/api/chat/settings/route.ts` |
| Support tickets | The operator. Not end-to-end encrypted. | `app/api/support/tickets/route.ts` |
| Reports | The operator: what is reported, its account or community, the reason, and the text or details only when the person adds them. | `app/api/moderation/report/route.ts`, `lib/moderation/report-reasons.ts` |
| Devices that get notifications | The server keeps the address that the browser's push service gives to each one. | `lib/push/devices.ts` |
| Delivery problems | The server writes the kind of problem and the browser family to its log, without the account or the message, and counts them by hour. | `app/api/chat/delivery-report/route.ts`, `app/api/chat/sync-report/route.ts` |
| That a setting was changed | The server writes a row for each change (table `AuditLog`): the account, which setting and not its value, the time, **and the IP address**. It has no end date. Deleting the account erases the account and the address from it. | `app/api/user/settings/route.ts`, `lib/account/deletion.ts` |
| Visits | The server adds one to a number per day and time zone each time the chat loads. No account, no IP address, no identifier. | `app/api/stats/visit/route.ts`, `lib/stats/useVisitBeacon.ts` |
| Questions and answers of Ledger Chat Agent | Anthropic, with the person's own key, straight from the browser. The page cannot talk to our server; a reported answer goes to Support only when the person sends it. | `lib/assistant/config.ts`, `lib/assistant/report.ts` |

What each account deletion does with every table is in `lib/account/deletion.ts`; how long each thing lasts, in `lib/ops/retention.ts`.

## Verification and stickers (24 November 2026)

| Data | Who can read it | Evidence |
|---|---|---|
| Contacts you marked as verified, and the safety number at that moment | This device only (local storage). Nothing is sent. | `lib/chat/verified-contacts.ts` |
| Stickers sent | The people in the conversation (XMTP). The image files are served from our site, so our server sees that your browser loaded a pack, not to whom it was sent. | `lib/chat/stickers.ts`, `public/stickers/` |
| Closed beta request (the three-step form) | The operator, by email. | `components/beta/BetaRequestForm.tsx` |

## Account and sign-in

| Data | Who can read it | Evidence |
|---|---|---|
| Ethereum wallet address | The server (SIWE session). | `components/landing/ConnectPage.tsx` |
| That somebody is here with a wallet | Reown, which makes the wallet library: it is contacted when the library starts, with the site and never the page. It starts where a wallet is connected. On the sign-in page, and for an account that opens with a passkey, it starts only if the person asks to connect a wallet or has one connected; in the Android app it does not start. **Until 25 December 2026 it started in every chat, and until 26 December for everybody who opened the sign-in page.** | `lib/wallet/walletWindow.ts`, `components/zk/PrivateWalletPanel.tsx`, `config/appkit.tsx` |
| Whether an account is a contract | Reown's server, or a public one when it does not answer: the address, asked for seven networks, once per browser, for an account of an Ethereum wallet. XMTP needs to know. Not asked for a passkey account. **Until 25 December 2026 it was, and a public Polygon server was also asked for the balance of every account when its chat opened, for a number that no screen shows.** | `lib/xmtp/wallet-kind.ts`, `lib/xmtp/client.ts`, `lib/store/wallet-store.ts` |
| Aztec keys | This device only, in stores encrypted with a key derived from the wallet signature. | `lib/aztec/wallet/client.ts` |
| Passkey record | This device and an encrypted backup on the server; the server cannot open it without the passkey. | `lib/aztec/wallet/passkey.ts` |
| Closed beta membership, invite codes | The server (codes stored as HMAC with a pepper). | `lib/beta/*`, `app/api/alpha/redeem/route.ts` |

## Payments (Aztec)

| Data | Who can see it | Evidence |
|---|---|---|
| Amount and recipient of a private transfer | Nobody outside the conversation. | `lib/privacy/disclosure.ts` |
| That an account sent a transaction, and its fee | **Anyone, on Alpha.** The account pays its own Fee Juice and is the public fee payer, so its transactions can be linked. On the test network, the sponsored fee contract pays. | `lib/aztec/fees.ts`, `lib/landing/content.ts` (`FEE_PRIVACY`) |
| Shield and unshield | Anyone: the amount and the account. | `components/zk/wallet/WalletSheets.tsx` |
| The payment message in the chat (transaction hash, request) | The people in the conversation (XMTP). | `lib/payments/payment-message.ts` |

## Known gaps, stated plainly

1. Posts in communities created before 24 November 2026 are readable by the server (alignment item 73). New communities are MLS groups.
2. The contact graph is stored on the server (alignment items 13 and 51).
3. On Alpha the fee payer is public (alignment items 60 and R4; `docs/aztec/FPC_EVALUATION.md`).
4. Closed (alignment item 42): the safety glyphs are a SHA-256 digest of both XMTP inboxes and every
   installation on them (`lib/chat/safety-glyphs.ts`), so a device added to either inbox changes them.
