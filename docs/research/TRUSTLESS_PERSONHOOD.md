# Research: one verified human on Aztec, with no trusted issuer

Status: 6 December 2026. Research design. Nothing here is built or deployed. Each step below says what
would prove or disprove it.

## The question

Today Ledger Chat enforces one person, one account with ZKPassport, but the rule lives on our server:
two keyed fingerprints under a secret only we hold (`lib/personhood/keys.ts`). The Aztec human
credential (`docs/AZTEC_HUMAN_CREDENTIAL.md`, Phase A) moves the check to Aztec, but Ledger Chat still
issues the credential: our server verifies the passport proof and adds a leaf to the tree. Everyone has
to trust that we only add real, unique people.

Can the issuer go away? An Aztec private function would verify the ZKPassport proof itself and the
protocol would enforce uniqueness, so no one, including us, could mint a credential without a passport.

## Why it looks possible

- Aztec private functions can verify an UltraHonk proof: Aztec documents this as "Verify Noir Proofs in
  Aztec Contracts" (`verify_honk_proof` inside a private function; the outer proof of the private call
  then covers the verification). https://docs.aztec.network/developers/docs/tutorials/contract_tutorials/recursive_verification
- ZKPassport's circuits are written in Noir and proven with Barretenberg, Aztec's own prover.
- ZKPassport already gives a scoped unique identifier (`uniqueIdentifier`, bound to domain and scope),
  which is exactly a nullifier: push it, and the Aztec kernel rejects a second registration.

## Design

```
register_human(outer_proof, vk_hash, public_inputs)      // private
  verify_honk_proof(vk, outer_proof, public_inputs, vk_hash)
  assert vk_hash in the pinned set of ZKPassport outer circuits
  assert public_inputs.certificate_registry_root is a known root  // passport issuer registry
  assert public_inputs.scope == hash("ledgerchat-person-v1"), domain == "ledgerchat.org"
  assert public_inputs.facematch == strict  (if the circuit proves it)
  push_nullifier(public_inputs.unique_identifier)          // one human, once, enforced by the kernel
  mint a CredentialNote to the caller                      // then scoped tags as in IdentityCredential
```

What changes compared with today: the server sees nothing, stores nothing and cannot add or remove a
person. Any Aztec app can ask "one human, not yet seen in this scope?" through the same scoped tags.

## Open questions, in the order they would kill the idea

1. **The outer proof's transcript.** We receive several sub-proofs today (`proofs` in
   `/api/personhood/verify`). The SDK can aggregate them into one outer proof for Ethereum (mode
   `compressed-evm`, circuit `outer_evm`), but that proof uses a Keccak transcript for Solidity. A private
   function needs a Poseidon2 (recursion-friendly) outer proof. Does ZKPassport produce one, or can it?
   This is the first thing to ask the ZKPassport team (now part of Aztec Labs).
2. **Cost on the phone.** One `verify_honk_proof` adds a recursive verifier to the private call. Measure
   it with `scripts/aztec/circuit-gates.mjs` on a TXE contract; if the proof takes too long on a
   mid-range phone, registration could be a one-off at sign-up, which is acceptable.
3. **The issuer registry root.** The proof is only as good as the list of passport-signing certificates
   it is checked against. Where does that root live on Aztec, who updates it, and how often?
4. **Circuit upgrades.** ZKPassport updates its circuits; the contract needs a governed set of accepted
   outer verification keys and a way to retire old ones.
5. **Face match.** Today the strict face match is checked on the phone and reported in the query result.
   Whether it is part of what the outer proof attests decides whether the contract can require it.

## Proof of concept (one to two weeks)

1. Get one ZKPassport outer proof with a Poseidon2 transcript (mock passport, dev mode) and its VK.
2. A TXE test contract with `register_human` verifying it, and a second registration with the same
   identifier rejected by the kernel.
3. Gate count of `register_human` with `circuit-gates.mjs`, and proving time in a browser.
4. Decision: go to a Phase B of the human credential, or stop with a written reason.

If step 1 is impossible today, the result is still useful: a precise request to ZKPassport and Aztec for
the one piece missing to make personhood trustless on Aztec.
