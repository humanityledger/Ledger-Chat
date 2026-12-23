# Backup passkeys on a second domain

Written on 9 December 2026. Built and off by default. To be confirmed by the operator before it is switched on.

## The problem

A passkey works only on the domain it was created for. Every key of a passkey account comes from its passkey (`lib/g8/passkeyAccount.ts`). If `ledgerchat.org` stopped working for any reason (an expired registration, a registrar failure, a transfer), a person whose only passkeys belong to it could not open their account anywhere, and their private balance would stay where nobody can reach it.

Accounts that sign in with an Ethereum wallet do not have this problem: the wallet gives the same signature on any site.

## What it does

| Step | Where | What happens |
|---|---|---|
| 1 | Settings → Linked devices, on `ledgerchat.org` | The current passkey gives the account root |
| 2 | Same page | A second passkey is created for the other domain (WebAuthn related origins) |
| 3 | Same page | The new passkey is asked once. The root is wrapped under it, opened again and compared with the account's address. Only then is the ciphertext saved, and read back |
| 4 | The other domain, when it is open | The backup passkey opens the same root: same address, same chat identity, same private balance |

It reuses the format of a passkey added on another device (`lib/g8/deviceKey.ts`) and its server copy (`/api/auth/device-key/record`). There is no new cryptography, no database change and no change to any existing passkey.

## Switches

| Variable | Kind | Effect |
|---|---|---|
| `NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN` | Build | The second domain. Empty: the feature does not exist |
| `BACKUP_SITE` | Server | `on` opens the app on that domain. Anything else: it answers `/.well-known/webauthn`, 404 to every API call, and sends pages to `ledgerchat.org` |

## Threats considered

| Threat | Answer |
|---|---|
| Another site asks for a backup passkey | The browser allows only the two exact origins in `/.well-known/webauthn` |
| Someone takes over the second domain | They could ask people for their backup passkeys there, and the ciphertext is public to whoever knows the credential id. **The second domain must be protected as well as the first** |
| The server is taken over | It holds ciphertext only. It could delete records, which disables backup passkeys, not the first ones |
| The page closes half way | Nothing is saved before step 3. A backup passkey left unfinished in the keychain opens no account of value: it would open a new, empty one |
| The Host header is false | It only narrows what is served |

## What does not move

- **Messages and wallet state kept only in the browser.** Browser storage belongs to one domain. The encrypted backup in Settings is the way to carry history across. What XMTP and Aztec give back on a new domain has not been tested end to end.
- **New ZKPassport verifications.** The identifier of a person depends on the domain in the proof, so `PERSONHOOD_DOMAIN` must stay `ledgerchat.org`. People already verified keep their seal. Whether the ZKPassport app accepts a proof for a domain that no longer answers is not known.
- **Browsers without related origins.** The card says so and does nothing. Firefox had not adopted it when this was written.
- **Computers linked to a phone.** They hold no key and are linked again.

## Before switching it on

1. Buy a domain that is not similar to any other name, at a different registrar from the first one. Turn on automatic renewal, transfer lock and two-factor sign-in.
2. Add it to the Railway service as a custom domain and wait for its certificate.
3. Set `NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN` and deploy. Check that `https://<domain>/.well-known/webauthn` answers with the two origins.
4. With a test account and no funds: create the backup passkey on an iPhone (Safari), an Android phone (Chrome) and a computer.
5. Set `BACKUP_SITE=on` for the test. Sign in on the second domain with each device and compare the Ethereum address and the Aztec address with the first domain. Then remove it.
6. Repeat step 5 with the smallest possible amount on Aztec Alpha.
7. Only then tell people about it.

**Never change the domain after the first person has used it.** Their backup passkey works only there.

## In an emergency

1. Set `BACKUP_SITE=on`. Set `NEXT_PUBLIC_APP_URL` only if `ledgerchat.org` is gone for good, and rebuild.
2. Allow the new origin in the services that check it: file storage (R2), the XMTP backend, TURN and signalling, WalletConnect and Oxide.
3. Check sign-in, opening a chat, a call and the private balance.
4. Say it on X and GitHub with the same text on both. Never by private message.

## Evidence

On 9 December 2026, in Chromium 158 with a virtual authenticator and a local HTTPS server answering for both domains: the modules of this repository created an account on `ledgerchat.org`, added a backup passkey from there, and opened the same address on the second domain. A third site was refused, and so was `ledgerchat.org` when the list was not published. The address function and zod were replaced by stand-ins, and no real phone was used.
