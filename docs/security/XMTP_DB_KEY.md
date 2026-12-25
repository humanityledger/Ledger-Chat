# The copy of the messages in the browser is not encrypted

Corrected on 24 December 2026. From 13 November to that day this page said the opposite.

## What is true

The XMTP browser SDK keeps the messages in a SQLite database in the browser's private storage (OPFS). It writes them **in the clear**. SDK 5.2 accepts a `dbEncryptionKey` and ignores it; SDK 8 refuses one. XMTP says so in its [documentation](https://docs.xmtp.org/chat-apps/core-messaging/create-a-client) and in [libxmtp #3797](https://github.com/xmtp/libxmtp/issues/3797).

Proved with the engine this app ships, in Chrome 159, by `scripts/xmtp/local-db-encryption.mjs`:

| Asked | Answer (`@xmtp/wasm-bindings` 1.6.6) |
|---|---|
| Create a database with key A, write a message, open it with key B | Opens. Same installation, and the message is there |
| Open it with no key | The same |
| Look for the message in the raw files | Found, next to the plain header `SQLite format 3` |

The script exits with an error the day the answer changes.

## What this does not touch

Messages are end to end encrypted between devices with MLS. XMTP's servers and ours cannot read them. This page is only about the copy on the person's own device.

## What else is in it

What a person's own devices tell each other travels as messages of a private XMTP group (`lib/sync/xmtpSyncChannel.ts`), so a copy stays in the same database: private notes, the names given to contacts, settings. Private notes also have a store of their own that is encrypted (`lib/chat/private-notes.ts`); the synced copy is not. Until 25 December 2026 their screen said "Encrypted on this device".

## Who can read that copy

- Someone who can open this browser profile, or copy its files, on an unlocked device.
- Malware running as the same user.
- A script running on our own origin (XSS). A key held by the page would not stop it either: the page has to be able to open the messages.

What protects it today is the lock and the disk encryption of the device, and the browser keeping each site's storage apart from the others.

## What changed in the app

Until 24 December 2026 the app made a key for this database, guarded it (`lib/xmtp/db-key.ts`, `lib/xmtp/device-key-vault.ts`) and, for some people, asked for a signature to unlock it. The key encrypted nothing. When the browser lost it, the app refused to open the messages and told the person to clear the device. Clearing makes a new XMTP installation: it uses one of the 10 of the account and is outside every encrypted community until somebody lets it in.

Both files are gone. What earlier versions left in the browser is not read and not removed, so that going back to the previous version still opens.

## How to encrypt it for real

Planned, not built. In order of preference:

1. **In the engine.** SDK 8 is built on `sqlite-wasm-rs` 0.5.5, which can be compiled with SQLite3 Multiple Ciphers. A proof first, then a proposal to XMTP. A build of our own only if the operator decides it, with someone who follows every release.
2. **In native apps.** The Swift and Kotlin SDKs encrypt the database with a key the app gives them.

The key has to come from something the person brings (a passkey with the PRF extension, or a signature of the wallet). A key kept next to the data in the same browser protects very little, and must not be presented as more.

Encrypting the files only when the app closes is not an option: a phone can end the app without warning.

It is done when the script above no longer finds the message, with the app open and closed, in Chrome, Safari and Firefox.
