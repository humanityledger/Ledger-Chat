# Fortification checklist: withdrawn

Withdrawn on 26 December 2026. Its text is in the history of the repository; do not use it as a source.

It listed 300 hardening measures and marked all 300 as "ENFORCED". That was not true. On the day it was withdrawn, 207 of them named no file at all, and 29 named a file that does not exist. Some described things this project does not have: keys that change every 100 messages, memory locking, split recovery keys, a paid bug bounty platform, an immutable log store.

What is in place is written where it can be checked:

| Question | Where |
|---|---|
| Which keys and formats there are, with their algorithms and where they are kept | `lib/security/crypto-formats.ts`. `test/unit/security/crypto-formats.test.ts` fails if a key is used outside it |
| What resists a quantum computer and what does not | `lib/security/post-quantum.ts` |
| What our server sees | `lib/privacy/server-sees.ts` |
| What is known to be missing | `docs/security/RESIDUAL_RISKS_2026-12-04.md` |
| Where to start a review | `docs/audit/START_HERE.md` |

There has been no external audit.
