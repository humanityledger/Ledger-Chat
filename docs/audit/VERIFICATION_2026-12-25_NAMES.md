# Verification, 25 December 2026: the log of names

Branch `claude/transparencia-nombres`. Page: `docs/security/NAME_TRANSPARENCY.md`.

## Evidence

| Check | Result |
|---|---|
| Merkle log against the reference roots of RFC 6962, and against a plain recursive definition for every size up to 130, with every inclusion and consistency proof | Equal. A changed entry, place, past or proof never passes |
| A lying server: another address, another map, an old entry, another key, a second log, a step left out or invented | Refused, each with its test |
| Each of the 13 checks of `lib/transparency/check.ts` removed in turn | A test fails every time. The first run let 6 pass; those tests were written then |
| The two real routes and the real browser code, over an in-memory Prisma | 9 of 9. With the keys empty: same answers as before, no row, nothing stored |
| Real Postgres 16, the migration applied twice, three instances, 400 searches while names change hands | One log without gaps, the same root in the three. A run by hand with the SQL written out, because Prisma's engine cannot be downloaded in this environment |
| Whole unit suite | The 8 files that fail on `main` in this environment (no Prisma client) fail here too; nothing else does |
| ESLint, `check:patterns`, `check:copy`, `check:brand`, `.env.example` | No errors |
| Types of the new files | No errors. The whole project is checked in CI |

## Two contacts compare (branch `claude/nombres-dos-historiales`)

| Check | Result |
|---|---|
| Two phones and an honest server, one of them away | Nothing is said, and the one that had seen less learns the rest |
| Two histories of the same length | Found without asking the server, with two signed states as evidence |
| Two histories of different length; a server that answers with a wrong proof, none, or something else | Said after three days and five tries. The other history never replaces the one seen here |
| A server that is down for a day | Accuses nobody |
| A contact who sends states that the server did not sign, or forty of them | Ignored; one place in the list for each person |
| How much it sends | One message a week to each person, four people a day, never to somebody the person has not written to |

## Not verified

- With Prisma's own client against a database: it cannot be generated here.
- On a phone, in Safari or in production.
- By anybody from outside.
