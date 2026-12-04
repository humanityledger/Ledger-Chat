# One person, one account (G8 Level 2, ZKPassport)

Status: 28 November 2026. Operator decision: every Ledger Chat account passes ZKPassport before it
can use the app. This replaces the document-free Level 2 of `docs/protocol/G8_ZKPSP_SPEC.md` §4.1.

## What the person does

1. Installs the ZKPassport app (zkpassport.id) and adds a passport or ID card. The app reads the chip.
2. Creates or opens a Ledger Chat account at `/connect`: a passkey (Face ID, fingerprint, Windows
   Hello; `NEXT_PUBLIC_PASSKEY_ACCOUNTS=1`) or an existing wallet. The passkey path needs no wallet.
3. Stays on `/connect` (`?verify=1`; the old `/verify` redirects there), scans the QR, which carries
   ZKPassport's mark, or taps "Open ZKPassport" on a phone, and confirms with a live face match. The
   page then shows the verified identity card and an "Enter Ledger Chat" button.

`/connect` is the only sign-in page: a passkey account (create or sign in), or the phone link. Wallet
sign-in is no longer offered; `/connect?wallet=1` still opens it for accounts made before ZKPassport,
so nobody loses access to their chats or balances.

## Sign-in with ZKPassport (29 November 2026)

`/connect` shows one way in: **Sign in with ZKPassport**. Signed out, the request is bound only to its
nonce and tied to the browser by the HttpOnly cookie `hl_ph_nonce`; `/api/personhood/verify` checks the
proof and keeps the two fingerprints on the request for ten minutes (`pending: true`, and `returning`
when the person already has an account). The person then confirms with one Face ID or fingerprint touch
(the passkey that holds the account's keys: created for a new person, unlocked for a returning one), and
`/api/personhood/claim` binds the fingerprints to that account under the same UNIQUE constraints. A
returning person who opens a different passkey is refused (409). Signed in without verification
(`/connect?verify=1`), the proof is bound to the session wallet and bound at once, as before.

## Any device, any of your documents (4 December 2026)

**Which document you sign in with.** A person may add a passport and an ID card to ZKPassport, and each gives its own identifier.
- The first document verified is bound to the account.
- A further document of the same person (same name and birth date) is linked to that same account the first time they sign in to it with that document (`PersonhoodDocument`, migration `20261204130000_personhood_documents`, additive).
- From then on, either document names the account at sign-in.
- No account can ever take a document or a person that is already bound.

**What opens the account on another device.** ZKPassport proves who you are; your passkey opens your keys. Ledger Chat never holds a key that could open the account by itself. On a new device, use one of these:
- the same passkey, synced by iCloud Keychain, Google Password Manager or 1Password;
- the passkey on your phone: choose "Use a phone or tablet" and scan the code;
- **Add this device**, confirmed from a device that is already signed in.

**No loops.**
- A saved ZKPassport request resumes only when the app sends you back to the page. When the app fails ("We couldn't verify this phone", which is ZKPassport's own check of the phone), the page does not wait for ever: after a while it shows "No answer from the ZKPassport app yet", with Start again and what usually fixes the app.
- A passkey that opens a different account is signed out at once. The verified request is not used up, so the right passkey, or adding this device, needs no second scan.
- Coming back in a different browser from the one that started is said in words.

Tests:
- `test/unit/personhood/multi-document.test.ts`;
- `test/unit/personhood/signin-no-loops.test.ts`.

## After verifying

- **Welcome.** The first time the account opens the chat on a device, a welcome shows its verified
  identity card (`components/personhood/IdentityWelcome.tsx`), once per account and device.
- **Identity card.** Name, date of birth and nationality disclosed by the proof are kept encrypted
  (AES-GCM, non-extractable key in IndexedDB `hl_identity_v1_<wallet>`) on the device where the
  person verified, never sent anywhere (`lib/personhood/identity-local.ts`). Settings shows the card
  at the top and under **Verified identity**; another device shows only the verification date. The
  card says it is not an identity document. The person can remove it from the device.
- **Private wallet.** Nothing about the keys changes: the binding is to the account address. A
  passkey account opens its private wallet with its passkey (`signTypedDataWithPasskey`), in the
  chat and in `/dashboard`, with no browser wallet; wallet accounts open it as before.
- **One sign-in for everything.** The chat, Settings and `/dashboard` share the same session and
  the same `hl_person_pass`; nothing asks the person to verify twice.

## What happens

| Step | Where | What is checked |
| --- | --- | --- |
| Request | `POST /api/personhood/challenge` | Signed session; a single-use nonce (10 minutes), stored in `PersonhoodChallenge` |
| Proof | ZKPassport app, on the phone | Chip signature of the issuing state, strict face match with liveness, disclosed name, birth date and nationality, bound to the wallet and the nonce |
| Verification | `POST /api/personhood/verify` | Nonce burnt first (one attempt); query rebuilt on the server (`applyPersonhoodQuery`); `verify()` with the fixed domain and scope `ledgerchat-person-v1`; non-salted identifier (mock only in local dev); face match passed; bound wallet and nonce match |
| Uniqueness | `PersonhoodBinding` | `docKey` = HMAC(identifier), `personKey` = HMAC(sorted name tokens, birth date). `wallet`, `docKey` and `personKey` are each UNIQUE: the database refuses a second account |
| Access | `middleware.ts` | Signed `hl_person_pass` cookie (HS256, `JWT_SECRET`, 12 h) for the same wallet as the session, on every app page and protected API |

Open without the pass: `/verify`, `/connect`, `/api/personhood/*`, sign-in and sign-out routes,
`/api/user/nuke` (deleting one's account). A signed-in request anywhere else gets a redirect to
`/verify` (pages) or `403 PERSONHOOD_REQUIRED` (APIs).

## What Ledger Chat stores

Two 64-hex fingerprints per account, the wallet, and since 29 Nov 2026 the verified display name
shown to everyone with the gold tick: the first given name and the initial of the surname
(`PersonhoodBinding.displayName`, e.g. "Stefan C.", set by the server from the proof and never
editable; `/api/user/profile` forces it as the profile name). Never the full surname, birth date,
document number, photo or nationality: on the server those exist only in the memory of the verify
request (the person's own device keeps its encrypted identity card, see above). Accounts verified
before the name was kept get it with one more scan (`/connect?verify=1&name=1`).

Gold tick: `GET /api/personhood/names?a=…` (signed in) answers which addresses are verified and
their names; `components/personhood/GoldTick.tsx` draws it next to the name in the chat list, the
chat header and Settings. Usernames (`/api/chat/username` PUT) require a verified account;
`scripts/release-unverified-usernames.mjs` frees those held by unverified accounts (dry run unless
`--apply`). Without
`PERSONHOOD_ID_SECRET` the fingerprints cannot be tested against guesses. Nothing is written on-chain.

## Switches

| Variable | Meaning |
| --- | --- |
| `PERSONHOOD_ID_SECRET` | Required, 32+ random characters. Without it no one can verify (fail closed). Never rotate in place |
| `PERSONHOOD_REQUIRED` | Default on. `off` is the emergency switch (for example, ZKPassport unavailable) |
| `PERSONHOOD_DOMAIN` | Default `ledgerchat.org`. The one domain every proof is scoped to |
| `PERSONHOOD_DEV_MODE` | `on` accepts mock proofs outside production only |

## Limits, stated plainly

- **Two documents with different names** (double nationality with different spellings) can still
  give two accounts. Same names and birth date are caught by `personKey`.
- **Two different people with the same full name and birth date** collide: the second is refused
  and needs a manual path (not built yet).
- **Moving an account to a new wallet** is not built yet: the person signs in with the account that
  holds the binding. Passkeys sync through the platform's keychain.
- **ZKPassport is an external service**: its SDK (`@zkpassport/sdk`, pinned) and its certificate
  registry are run by its team. The verification falls back to their verifier API when the local
  verifier cannot decide.
- **A passport needs an NFC chip**, and the phone NFC.
- **XMTP is a public network**: the gate controls Ledger Chat's app and APIs; it cannot stop
  software that talks to the XMTP network directly with its own keys.
- **The privacy notice** must describe this processing before the gate is switched on in
  production; the legal documents are changed only after legal review (OD-8).

## Install

`@zkpassport/sdk` is pinned in `package.json`. Run `npm install` once so `package-lock.json`
records it, apply the migration `20261128220000_personhood`, and set `PERSONHOOD_ID_SECRET`.
