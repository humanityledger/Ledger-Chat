# Verification, 24 December 2026: the copy of the messages in the browser

Branch `claude/xmtp-f05-copia-local`. Page: `docs/security/XMTP_DB_KEY.md`.

## What was wrong

1. **We said something false.** The landing, the security page, a signature request, Settings and several documents said that the copy of the messages kept in the browser is encrypted. It is not: the XMTP browser SDK ignores the key.
2. **That useless key locked people out.** When the browser lost it, or a signature differed, Ledger Chat refused to open the messages and told the person to clear the device. Clearing uses one more of the 10 installations and leaves the device outside its encrypted communities.

## What changed

- The key, its two modules and the signature that unlocked it are gone. `Client.create` no longer gets `dbEncryptionKey`.
- Every text that said "encrypted" about that copy now says it is not, in the five languages, with a correction in the public changelog.
- `check:copy` fails if the claim comes back.

## Evidence

| Check | Result |
|---|---|
| `scripts/xmtp/local-db-encryption.mjs`, Chrome 159, `@xmtp/wasm-bindings` 1.6.6, run twice | Another key and no key open the same installation. The message is readable in the raw files |
| `test/unit/xmtp/local-copy.test.ts` | 6 of 6; all 6 failed before. Four of them open with what earlier versions left in the browser |
| Whole suite | The files that fail are the ones that fail on `main` in this environment, where the Prisma client cannot be generated |
| `check:copy` with the old landing text put back | Fails, as it should |
| ESLint, `check:patterns`, `check:brand`, types of the touched files | No errors |

## Going back

What earlier versions stored in the browser is neither read nor removed. The previous version opens as before.

## Not verified

- On a real phone or in production.
- The proof ran in Chrome only. Safari and Firefox run the same engine.
- `next build` and the UI screenshots: CI.
- `docs/readme/entry-screen.jpg` shows the old unlock signature. No page links it any more.
