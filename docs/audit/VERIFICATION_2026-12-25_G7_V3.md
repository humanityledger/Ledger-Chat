# G7 v3, from a draft to the payment path (25 December 2026)

Branch `claude/g7-v3-conectado`, over `28c760ed`. Off in production: nothing changes until the site is built with `NEXT_PUBLIC_G7_IVSK_POP`.

## What was found first
- **v3 was not connected to anything.** `answerIvskChallenge` was in the wallet and nothing called it. Every payment until today, also the one between two people that the operator reports, went out with G7 v2.
- **It could not have worked.** `ivpkFromPublicKeys` read `masterIncomingViewingPublicKey`; Aztec 6 calls it `ivpkM`. With real keys it failed every time. The tests made their keys with our own arithmetic and did not see it.
- **Half of the contacts would have been refused by their clock.** The challenge was given ten minutes, which is also the most the other side accepts: one second of delay in their clock was enough.

The last two are fixed here. The first is what this branch does.

## What it does
- A device that has checked a contact's address asks the contact's device, hidden in their encrypted chat, to show that it can read what is sent there. The other one answers by itself while its private wallet is open.
- `ask`: they check each other and no payment waits. `on`: private payments, agreements and invoices wait for it. The decision is in `verifiedPeerBinding`, so no screen can forget it.
- Nobody can use the question to learn whose an address is: it has to carry the announcement signed for whoever asks.

## Evidence
| Check | Result |
|---|---|
| `test/unit/payments/viewing-talk.test.ts` | 25 pass: two devices with the real arithmetic |
| `test/unit/aztec/ivsk-sdk.test.ts` | 3 pass: accounts, addresses, keys and Schnorr signatures made with Aztec 6.0.0. An account built with somebody else's public keys passes v2 and is refused by v3 |
| Each check removed, one by one | 23 changes, and at least one test fails with each |
| Off gives the same result as before, word for word | Tested |

The run between two browsers on the test network (`r8-two-browser.yml`) is now built with `on`: it expects the payment to be refused before the answer and to go out after it. Its result is in the pull request.

## Not verified
- Two people on Aztec Alpha with v3. Nobody has done it: it was not in the site.
- A review from outside the team.
- Phones: how long the answer takes on an old one.
