# Legal pages: proposed changes of 29 November 2026

**Status: proposal only. Nothing in `lib/docs/pages/legal.ts` has been changed.**
Per CLAUDE.md OD-8, binding legal terms are never rewritten silently. The texts below must be
read, adjusted and approved by the provider (and, before public launch, by a lawyer, backlog
block N) before they are applied. When applied, bump `REVIEWED` in `legal.ts` in the same commit.

## Why

The legal pages were last reviewed on 11 November 2026. Since then the product changed in ways
that make several binding statements inaccurate:

| Fact today (code, 29 Nov 2026) | What the legal pages still say |
|---|---|
| New accounts: ZKPassport proof first (operator decision of 28 Nov, `lib/personhood/config.ts`), then a passkey (WebAuthn PRF) that derives the account key on the device. Wallet sign-in remains for older accounts only. | "a wallet address is your account"; "the wallet address you sign in with, or the email address you verify" |
| Private payments run on **Aztec Alpha** (mainnet, V6 Tierra; public nodes report 6.1.0) in **cUSDC** (human.tech), closed beta, cap per payment, no external audit yet (one began 25 Nov 2026). | "runs on the Aztec test network … test tokens … no monetary value"; "our wallet refuses [Alpha]"; "We will not connect the wallet to a network with real value until our contracts have been audited" |
| ZKPassport processing: keyed HMAC fingerprints of the document and of the person, verified first name + surname initial; name/surname/date of birth processed in memory only; nationality kept only on the device. | Not mentioned anywhere in the Privacy Policy. |
| Device linking QR lives 300 s (five minutes); device-add requests 15 min; invites 2 min. | "Device linking codes … Four minutes" |
| Cookies set today include `hl_person_pass`, `hl_ph_nonce`, `hl_devkey`, `hl_human_gate`, `hl_beta_pass`, `hl_locale`, `system_handshake`, `wallet-auth`, `kyc_status`. | Cookie table lists only `hl_session`, `hl_refresh`, `human_session`, `ledger_session`, `siwe-nonce`, `qr_init_session`. |
| Email is used by Resend for beta applications, newsletter and email notifications; no auth route under `app/api/auth` sends sign-in codes any more (verify before applying). | "Resend: sending sign in codes by email"; "Sign in codes" row |

## Proposed text (English, as published)

### Terms of Service

**§1, first paragraph** — replace with:

> Ledger Chat is a messenger for verified people. Each account belongs to one person, verified
> once with ZKPassport, and is opened with a passkey held on that person's own devices. It offers
> direct messages, communities, voice and video calls, public payments that you sign in a wallet
> you connect, and an experimental private payments wallet on Aztec. The
> [documentation](/docs/overview) describes each feature, including the ones that are not finished.

**§2** — add:

> You may hold only one account. You must verify with a passport or identity document that is
> genuinely yours, and you must not try to open a second account with another document.

**§3** — replace the first three bullets with:

> - Your account is opened with a passkey created on your own device after you verify with
>   ZKPassport. Accounts created before 29 November 2026 with an Ethereum wallet continue to be
>   opened with that wallet. You are responsible for keeping your passkey, your devices and, where
>   relevant, your wallet secure.
> - We never hold your passkey, your account key, your private keys or a recovery phrase, and we
>   cannot recover them. If you lose every device and your passkey, you may permanently lose access
>   to your account and to anything it controls. Because each person may hold only one account, we
>   may be unable to open a new account for you.
> - The keys of your private payments wallet are derived in your browser from a signature by your
>   account key. We never receive them.

**§5** — replace heading and paragraph with:

> **5. Private payments on Aztec Alpha**
>
> The private payments wallet runs on Aztec Alpha, the initial phase of the Aztec mainnet, which
> Aztec describes as early, unaudited software in which bugs, including critical ones, are
> expected. It is open only to members of a closed beta, in cUSDC, a dollar token issued by a third
> party (human.tech), with a cap on each payment. Each account pays its own network fees. Our
> contracts have not yet been reviewed by an independent auditor; a review began on 25 November
> 2026 and its report is not yet published. You may lose the amounts you use. Do not use more than
> you can afford to lose.

### Privacy Policy

**Short version** — replace "your wallet" with "your passkey, your account key, your wallet".

**§1 table** — add rows:

| Data | Why | Kept for |
|---|---|---|
| ZKPassport proof, including your first name, surname and date of birth | To check that the document is genuine, that the face matched, and that this person has no other account. Processed in server memory only. | Discarded once the proof is checked. |
| Two keyed fingerprints (HMAC under a server secret) of your document and of you | To refuse a second account for the same document or the same person. They cannot be linked to a document or a name without the server secret. | Until you ask us to delete your account. (Decide: should deletion also release the fingerprints, allowing re-registration?) |
| Verified first name and surname initial | Shown with the gold tick to people you talk to. | Until you ask us to delete your account. |
| Wrapped account key backups (ciphertext opened only by your passkey) | So a device you added can open your account again. | Until you remove the passkey or delete your account. |

Change "Device linking codes … Four minutes" to "Five minutes for a phone-to-computer code,
two minutes for an invite, fifteen minutes for a request to add a device; in server memory".
Remove or rewrite the email/sign-in-code rows once email sign-in is confirmed retired.

**§1 "What we do not receive"** — replace "Your wallet's private key or recovery phrase" with
"Your passkey, your account key, or your wallet's private key", and "the Aztec test network" with
"the Aztec network".

**Legal basis note to add (needs lawyer review):** ZKPassport involves a facial comparison made on
the user's phone. Biometric data is not sent to us, but a lawyer should confirm whether article 9
GDPR is engaged and whether explicit consent (art. 9.2.a) must be recorded.

**§3 providers** — add "ZKPassport (Obsidion, part of Aztec Labs) — the app on your phone and its
open-source verifier; proofs are verified on our server"; change "Aztec test network nodes" to
"Aztec network nodes"; update the Resend and Cloudflare rows.

**§7 rights** — "from the email address linked to your account, or include a message signed with
the wallet linked to your account" → "from Ledger Chat, or include your account address and a
message signed by your account".

### Cookie Policy

Add rows (durations from code; verify `hl_locale`, `system_handshake`, `wallet-auth`, `kyc_status`
before publishing):

| Name | Purpose | Duration |
|---|---|---|
| `hl_ph_nonce` | Ties a ZKPassport request to the browser that asked for it. Scripts cannot read it. | Ten minutes |
| `hl_person_pass` | Signed note that this account passed ZKPassport. Scripts cannot read it. | Twelve hours |
| `hl_devkey` | Identifies a device waiting for another device to approve it. Scripts cannot read it. | Fifteen minutes |
| `hl_human_gate` | Receipt of the anti-bot check on sign-in. | Five minutes |
| `hl_beta_pass` | Signed note that the account is a member of the private payments beta. | Twelve hours |
| `hl_locale` | Remembers your language. | (verify) |

Rewrite the browser-storage paragraph: the private balance is recovered "by opening the same
account (your passkey, or for older accounts your wallet)", not only "the same wallet".

### Risk disclosure (`/docs/disclaimer`)

Replace "Private payments run on a test network" with:

> **Private payments run on Aztec Alpha**
>
> The private payments wallet uses Aztec Alpha, the Aztec mainnet in its initial phase, now on
> version 6 (Tierra). Aztec itself describes Alpha as early software where bugs, including critical
> ones, are expected. Payments are in cUSDC, a token issued by a third party, for members of a
> closed beta, with a cap on each payment. Our contracts have not yet been reviewed by an
> independent auditor; a review began on 25 November 2026.

Replace "Your keys" with:

> If you lose every device and your passkey, or if someone else gains control of your passkey or
> of an unlocked device, you can lose your account and your funds. Anyone who controls your account
> can also open your private payments wallet, because its keys are derived from your account key.
> We cannot help recover either. For accounts created with a wallet, the same applies to the
> wallet's recovery phrase.

Remove "testnet" from the page keywords and add "alpha", "mainnet", "cusdc".

### Contact / scam warning (legal notice)

"one that asks people for their recovery phrase" → "one that asks people for their recovery phrase,
a pairing code or to approve a passkey prompt".

## Open decisions for the provider

1. Does account deletion release the ZKPassport fingerprints (allowing a new account), or keep
   them to enforce one account per person? The answer changes the retention column above.
2. Article 9 GDPR position for the on-phone face match (lawyer).
3. Confirm email sign-in is retired, so the Resend/sign-in-code rows can go.
