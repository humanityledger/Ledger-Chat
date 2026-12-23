# E-703: normalising the root signature of Ethereum-wallet accounts

Status: proposal (class d), PENDING THE OPERATOR. No code in this document is written; `lib/aztec/wallet/keys.ts` and `lib/aztec/wallet/passkey.ts` are frozen (PROTOCOLO_MAESTRO §11.1).

## What the code does today

`deriveAccountKeys(signatureHex, …)` (`lib/aztec/wallet/keys.ts:114`) runs HKDF-SHA256 over the raw signature bytes: `r || s || v`, 65 bytes, exactly as the wallet returned them. Nothing normalises them. The same holds for the store key, the Fee Juice claim secrets and the Oxide deposit salts, which come from the same bytes.

`test/unit/aztec/e703-derivation-characterization.test.ts` pins this with synthetic signatures:

- the same `r` with a low `s` and with the high `s' = n - s`, each with `v` in {27, 28, 0, 1}, gives **eight different accounts**;
- the store key changes with `v` alone;
- anything shorter than 64 bytes is refused, so a 64-byte EIP-2098 compact signature is accepted and gives yet another account.

## Who is affected

Only accounts whose root is an EIP-712 signature by an Ethereum wallet: those opened before 29 November 2026 and those that use the R6 window until 31 December 2026. Passkey accounts derive from a WebAuthn PRF output (`passkey.ts`), which this document does not analyse.

The account stays the same as long as the person keeps signing with software that encodes the signature the same way. Standard wallets sign deterministically (RFC 6979) with a low `s` and `v` in {27, 28}. The risk appears when the same Ethereum key signs through different software, for example:

- a hardware signer or library that returns `v` in {0, 1};
- a wallet that returns a compact 64-byte signature;
- a smart-contract wallet, whose signature is not an ECDSA signature at all.

In that case the person opens an empty account at a different address. Their funds are not lost, but they are invisible from that session. The worst outcome is that the person believes the funds are gone, or sends new funds to the wrong account.

## Design: dual derivation that fails closed

1. **Canonical form.** Parse the signature. When it is a 65-byte ECDSA signature, map `s` to the low form (flipping `v`'s parity), and `v` to {27, 28}. Compact 64-byte signatures are expanded the same way. A signature that is not ECDSA is refused with an explanation.
2. **Both accounts.** Derive the legacy account from the raw bytes and the canonical account from the canonical bytes. If the bytes are equal, there is one account, which covers the large majority of people.
3. **Lookup, never a silent switch.** If the bytes differ, ask the node whether each address has a deployed account contract.
   - Only one is deployed: open that one.
   - Neither is deployed: create the canonical one.
   - Both are deployed: stop and show both, with their balances, and let the person choose. Never choose for them.
4. **Never show "empty" while the other account holds funds.** Before the wallet shows a zero balance on one derivation, it checks whether the other derivation's account exists. If it does, the wallet shows a state such as "Your funds are under your other signing key". It does not show an empty wallet.
5. **Voluntary rotation.** Offer to move the balance from the legacy account to the canonical one. This is a normal private transfer: the person approves it, pays the fee, and sees the amount and the destination. Afterwards a local record marks the legacy account as retired, so step 3 does not ask again.
6. **Rollback.** Everything sits behind one build flag, off by default. Turning it off restores legacy-only derivation. The lookup writes nothing on chain, so rolling back loses nothing. A rotation the person already made stays made: both accounts remain theirs.

## Tests the change must ship with

- The characterisation test above stays green for the legacy path, byte for byte.
- Canonicalisation vectors: low-s and high-s, `v` in {0, 1, 27, 28}, and compact signatures, all mapping to one canonical form.
- Lookup cases with a fake node (only legacy deployed, only canonical, both, neither), asserting that no path switches accounts without the person choosing.
- The "funds under your other key" state is shown instead of a zero balance.

## Open questions for the operator

- Should the canonical account become the default for new Ethereum-wallet accounts? After 31 December 2026 those accounts are exits-only (R6), so there may be none.
- Is exits-only plus dual lookup enough, so that rotation is never offered?
