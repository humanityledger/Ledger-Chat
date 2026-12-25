# Verification, 25 December 2026: one account on several devices

Branch `claude/chat-sin-terceros`. Found by running the real app, with a database, Redis and real passkeys, on the four paths that carry keys between devices since `lib/crypto/hybrid-seal.ts`.

## What was wrong

| Found | Now |
|---|---|
| Opening the chat with a passkey gave the account's address to a public Polygon server (a balance that no screen shows) and to Reown (is it a contract, for seven networks), and started the wallet library | None of the three. `lib/store/wallet-store.ts`, `lib/xmtp/client.ts`, `lib/wallet/walletWindow.ts` |
| "Active wallet connection lost" in an account that has no wallet | Not shown |
| A request cut while the page left counted as "not signed in": a phone that opened a computer's code with its own camera was signed out, and the code was lost | Only a "no" of the server signs out. `lib/auth/session-check.ts` |
| The scanner started over a code already read, asked for the camera and covered the question | It does not start |
| A phone without a session signed in and came back to an empty scanner; `/scan` asked it for a wallet, which has not opened an account since 29 November | It signs in and goes on with the same code |
| Two answers of a slow connection could both carry the phone's reply: the second use of a claim that works once said that the link had failed. An answer lost on the way back left the screen on "signing in" | One question at a time; a lost answer is checked against the session. `lib/link/hydrate.ts` |
| Adding a phone with a bad connection made another passkey at every try, and the phone did not remember which one opens the account | The one just made is used again, and remembered |
| Texts that still called the browser's copy of the messages encrypted: the dashboard in five languages, `SECURITY.md`, the evaluation dossier, Private Notes | Corrected, and `test/unit/xmtp/local-copy.test.ts` looks for them |
| `test/unit/auth/qr-link-e2e.test.ts` failed by chance about once in a hundred runs: it looked for three letters in a ciphertext | It looks for the shape of a token |

## Evidence

| Check | Result |
|---|---|
| `scripts/ui/device-keys.mjs`: computer, phone, laptop by camera, Safari's engine | 25 of 25 here, with Chromium playing Safari's part: WebKit cannot be installed in this environment |
| The same with the real WebKit, on GitHub | 25 of 25 (pull request #813, job 160016658037): Safari's engine opens what Chrome sealed, and Chrome what Safari sealed. `.github/workflows/device-keys.yml` repeats it on every pull request that touches it |
| Unit tests | See the pull request |

## Not verified

- On a real iPhone, iPad or Android phone.
- Safari with its own passkeys: WebKit has no virtual authenticator, so its passkeys are not in the test.
- The lost answer in WebKit. The first run (#812) played it there and the computer did not get in; played in Chromium it does. Whether that is WebKit or how the test plays it is not known. Without it, Safari links. If it happens to somebody, the screen says that it failed and a new code works.
- XMTP itself: the test refuses every outside server, so messages do not open in it.

## Still true

- Calls: without a signalling server of our own (`NEXT_PUBLIC_PEERJS_HOST`), the public PeerJS cloud sees the first ten characters of the address of whoever has the chat open. It is in `docs/privacy/DATA_INVENTORY.md`.
- `/connect` starts the wallet library for a visitor without an account, because an Ethereum wallet can still be connected there.
