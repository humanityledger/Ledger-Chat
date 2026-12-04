# Draft forum post (Applications category) — publish only when the checklist is green

**Title:** One verified human as a private Aztec primitive: ZKPassport → IdentityCredential, from a live messenger

**Checklist before posting**
- [ ] Phase A running end to end on the test network (docs/AZTEC_HUMAN_CREDENTIAL.md)
- [ ] Measured: proving time of `verify_and_claim` on iPhone and Android, fee per claim, root publication cost
- [ ] External audit report published, or the post says plainly that it is not
- [ ] Repository public with the contract, tests and the issuer tree

**Body**

Ledger Chat (ledgerchat.org) is a messenger where every account passes ZKPassport once and opens with a passkey. Today our uniqueness check is a server-side HMAC fingerprint, which nobody else can reuse and everyone must trust.

We are moving it to Aztec. `IdentityCredential` (Noir, aztec-nr v6.0.0) keeps a depth-32 tree of credentials; a member proves membership, expiry and a sanctions check in a private function, and a scoped nullifier allows one action per scope without linking scopes. Phase A: our server issues leaves to people who passed ZKPassport; the device keeps the secret. Phase B, where we want the community's input: verifying the ZKPassport proof inside the contract so no issuer is needed.

Numbers: [fill in from the checklist].
What does not work yet: [fill in honestly].
Questions for the Aztec and ZKPassport teams: recursive verification cost in a private function; binding ZKPassport's scoped identifier to an Aztec scope; keeping state certificate roots current on chain.
