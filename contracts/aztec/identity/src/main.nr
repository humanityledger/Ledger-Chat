// contracts/aztec/identity/src/main.nr
// Humanity Ledger Protocol — IdentityCredential (Aztec v6.0.0 Native Contract)
//
// ══════════════════════════════════════════════════════════════════════════════
// SECURITY PROPERTIES
// ══════════════════════════════════════════════════════════════════════════════
//
// Invariants enforced at the circuit level:
//   [SEC-I1] SCOPE-ISOLATED UNLINKABILITY — Claims are siloed by `scope_id`.
//            A nullifier or SingleUseClaim in Scope A carries zero cryptographic
//            correlation with Scope B. An adversary observing all claims cannot
//            link actions by the same physical human across different dApps/actions.
//
//   [SEC-I2] DOUBLE-SPEND / DOUBLE-ACTION IMMUNITY — SingleUseClaim per
//            (scope_id, user) ensures that within a given scope, a credential
//            can only be claimed or acted upon once. The Aztec kernel enforces
//            the nullifier collision check deterministically.
//
//   [SEC-I3] FULL DEPTH-32 MERKLE MEMBERSHIP — The credential membership
//            witness is proven against the committed Merkle root over 32 layers
//            (supporting 2^32 = 4,294,967,296 human identity commitments).
//            Leaves are leaf = poseidon2([identity_commitment, jurisdiction, expiry, salt]).
//
//   [SEC-I4] ZERO-KNOWLEDGE JURISDICTION & SANCTIONS ATTESTATION —
//            Sanctioned jurisdiction codes (e.g., ISO-3166-1 numeric 408 for KP,
//            364 for IR, etc.) are verified on-circuit to NOT match the credential's
//            jurisdiction, proving regulatory compliance without revealing the
//            user's actual jurisdiction or identity.
//
//   [SEC-I5] TEMPORAL FRESHNESS — Verifies that `expiry >= anchor_ts`,
//            preventing expired KYC/credentials from being reused.
//
//   [SEC-I6] ISSUER AUTHENTICATION — Only the issuer can update the identity
//            root or the sanction list.
//   [SEC-I7] EXPIRY BOUND (5 Nov 2026) — a claim's transaction expires no
//            later than the credential, so it cannot land after expiry.
//   [SEC-I8] ROOT GRACE PERIOD (5 Nov 2026) — a replaced root stays valid for
//            one hour (the longest a claim can take to land), so a root update
//            does not invalidate claims already in flight; the issuer can end
//            it at once with revoke_previous_root.
//   [SEC-I9] ISSUER ROTATION (5 Nov 2026) — two steps, propose_issuer by the
//            current issuer and accept_issuer by the proposed address.
//   [SEC-I10] COMPOSABLE CLAIM (6 Dec 2026, security review H-1) — the member is
//            an argument, authorised by an authentication witness when the caller
//            is not the member (an application contract), and the scope is
//            derived from the caller: an application proves "one verified human,
//            once, in my scope" inside its own private function, and no
//            application can spend another application's scope.
//   [SEC-I11] TWO GRACE SLOTS (6 Dec 2026, review L-2) — the two roots replaced
//            last keep their own grace periods; a third update inside both is
//            refused unless the issuer revokes them first, so an update never
//            drops a root that claims may still be using without saying so.
// ══════════════════════════════════════════════════════════════════════════════

use aztec::macros::aztec;

mod test;

#[aztec]
pub contract IdentityCredential {
    // ─── Imports ─────────────────────────────────────────────────────────────
    use aztec::{
        macros::{
            functions::{authorize_once, external, initializer, only_self, view},
            storage::storage,
        },
        protocol::{
            address::AztecAddress,
            hash::poseidon2_hash_with_separator,
            traits::ToField,
        },
        state_vars::{Map, Owned, PublicMutable, SingleUseClaim},
    };

    // ─── Constants (u32 separators for poseidon2) ────────────────────────────
    global DOM_SEP__IDENTITY_COMMITMENT: u32 = 120938471;
    global DOM_SEP__IDENTITY_LEAF: u32       = 238471092;
    global DOM_SEP__MERKLE_NODE: u32         = 349582103;
    // SEC-I10: scope = H([calling contract or account, application scope]).
    global DOM_SEP__IDENTITY_SCOPE: u32      = 120938473;
    global MAX_TX_LIFETIME: u64 = 3600;
    // A replaced root is accepted for as long as a claim may take to land.
    global ROOT_GRACE_PERIOD: u64 = MAX_TX_LIFETIME;

    // Sanctioned jurisdictions (ISO-3166-1 numeric standards)
    global SANCTION_KP_DPRK: u32 = 408; // Democratic People's Republic of Korea
    global SANCTION_IR_IRAN: u32 = 364; // Islamic Republic of Iran
    global SANCTION_SY_SYRIA: u32 = 760; // Syrian Arab Republic
    global SANCTION_CU_CUBA: u32 = 192; // Republic of Cuba

    // G2: governance-updatable sanction list, committed by `sanction_root`.
    // The four constants above stay as a floor (option C of
    // docs/zk/SANCTION_NON_MEMBERSHIP.md); the committed list adds to them
    // without redeploying. The list is zero-padded to SANCTION_SLOTS entries.
    global SANCTION_SLOTS: u32 = 16;
    global DOM_SEP__SANCTION_LIST: u32 = 461728390;

    // ─── Storage ─────────────────────────────────────────────────────────────
    #[storage]
    struct Storage<Context> {
        /// Map: scope_id -> user -> SingleUseClaim
        /// Enforces [SEC-I1] & [SEC-I2]: exactly one claim per user per scope.
        claims: Map<Field, Owned<SingleUseClaim<Context>, Context>, Context>,

        /// Publicly committed identity Merkle tree root.
        current_root: PublicMutable<Field, Context>,
        sanction_root: PublicMutable<Field, Context>,

        /// Root replaced by the last update, still accepted until
        /// `previous_root_valid_until` so that claims proven just before an
        /// update can land (SEC-I8).
        previous_root: PublicMutable<Field, Context>,
        previous_root_valid_until: PublicMutable<u64, Context>,
        /// Root replaced by the update before that, with its own deadline
        /// (SEC-I11).
        older_root: PublicMutable<Field, Context>,
        older_root_valid_until: PublicMutable<u64, Context>,

        /// Identity authority. Rotated in two steps (SEC-I9): the issuer
        /// proposes, the proposed address accepts.
        issuer: PublicMutable<AztecAddress, Context>,
        pending_issuer: PublicMutable<AztecAddress, Context>,
    }

    // ─── Constructor ─────────────────────────────────────────────────────────
    #[initializer]
    #[external("public")]
    fn constructor(initial_root: Field, initial_sanction_root: Field, issuer_address: AztecAddress) {
        // Review R-2. A zero issuer could never update anything. A zero sanction root matches no
        // list (the hash of a list is never 0) and would refuse every claim. initial_root may be
        // 0: no claim is possible until the issuer publishes a root (assert_valid_root).
        assert(issuer_address != AztecAddress::zero(), "IdentityCredential: zero issuer");
        assert(initial_sanction_root != 0, "IdentityCredential: empty sanction root rejected");
        self.storage.current_root.write(initial_root);
        self.storage.sanction_root.write(initial_sanction_root);
        self.storage.issuer.write(issuer_address);
    }

    // ─── Public Functions ────────────────────────────────────────────────────

    /// Update the current identity Merkle root. Only callable by the issuer.
    #[external("public")]
    fn update_root(new_root: Field) {
        let caller = self.msg_sender();
        let issuer = self.storage.issuer.read();
        assert(caller == issuer, "IdentityCredential: only issuer can update root");
        assert(new_root != 0, "IdentityCredential: empty root rejected");
        let now = self.context.timestamp();
        let previous = self.storage.previous_root.read();
        let previous_until = self.storage.previous_root_valid_until.read();
        let previous_live = (previous != 0) & (now <= previous_until);
        let older_live = (self.storage.older_root.read() != 0) & (now <= self.storage.older_root_valid_until.read());
        // SEC-I11: never drop a root still in its grace period without the issuer saying so.
        assert(!(previous_live & older_live), "IdentityCredential: two roots still in their grace period; wait or revoke_previous_root");
        if previous_live {
            self.storage.older_root.write(previous);
            self.storage.older_root_valid_until.write(previous_until);
        } else {
            self.storage.older_root.write(0);
            self.storage.older_root_valid_until.write(0);
        }
        // SEC-I8: the replaced root stays valid for ROOT_GRACE_PERIOD, the
        // longest a claim proven against it can take to land.
        self.storage.previous_root.write(self.storage.current_root.read());
        self.storage.previous_root_valid_until.write(now + ROOT_GRACE_PERIOD);
        self.storage.current_root.write(new_root);
    }

    /// Ends the grace period of every replaced root now, for a root that must
    /// stop being accepted at once (for example, a tree published by mistake).
    #[external("public")]
    fn revoke_previous_root() {
        assert(self.msg_sender() == self.storage.issuer.read(), "IdentityCredential: only issuer can revoke");
        self.storage.previous_root.write(0);
        self.storage.previous_root_valid_until.write(0);
        self.storage.older_root.write(0);
        self.storage.older_root_valid_until.write(0);
    }

    /// SEC-I9: first step of an issuer rotation. Only the current issuer.
    #[external("public")]
    fn propose_issuer(new_issuer: AztecAddress) {
        assert(self.msg_sender() == self.storage.issuer.read(), "IdentityCredential: only issuer can propose");
        self.storage.pending_issuer.write(new_issuer);
    }

    /// SEC-I9: second step. Only the proposed address, so a typo in the
    /// proposal cannot hand the contract to an address nobody controls.
    #[external("public")]
    fn accept_issuer() {
        let pending = self.storage.pending_issuer.read();
        assert(pending != AztecAddress::zero(), "IdentityCredential: no pending issuer");
        assert(self.msg_sender() == pending, "IdentityCredential: only the pending issuer can accept");
        self.storage.issuer.write(pending);
        self.storage.pending_issuer.write(AztecAddress::zero());
    }

    /// Replace the committed sanction list root. Only callable by the issuer.
    ///
    /// Takes effect at once, on purpose: a country added to the list must stop claims now, so
    /// there is no grace period, and a claim proven against the old list fails on landing
    /// (review L-1). Publish the list behind a root before writing the root: members need it
    /// to prove. 0 is refused: no list hashes to 0, so it would refuse every claim.
    #[external("public")]
    fn update_sanction_root(new_root: Field) {
        let caller = self.msg_sender();
        assert(caller == self.storage.issuer.read(), "IdentityCredential: only issuer can update sanctions");
        assert(new_root != 0, "IdentityCredential: empty sanction root rejected");
        self.storage.sanction_root.write(new_root);
    }

    /// Checks the sanction list a private proof used is the current one.
    /// Only this contract may call it (enqueued from verify_and_claim).
    #[external("public")]
    #[only_self]
    fn assert_valid_sanction_root(expected_root: Field) {
        assert(self.storage.sanction_root.read() == expected_root, "IdentityCredential: sanction list outdated");
    }

    /// Public assertion to bind private proofs against canonical contract root state.
    /// Only this contract may call it (enqueued from verify_and_claim).
    #[external("public")]
    #[only_self]
    fn assert_valid_root(expected_root: Field) {
        let active_root = self.storage.current_root.read();
        assert(active_root != 0, "IdentityCredential: identity root not set");
        let now = self.context.timestamp();
        let previous = self.storage.previous_root.read();
        let in_grace = (previous != 0)
            & (expected_root == previous)
            & (now <= self.storage.previous_root_valid_until.read());
        let older = self.storage.older_root.read();
        let in_older_grace = (older != 0)
            & (expected_root == older)
            & (now <= self.storage.older_root_valid_until.read());
        assert((active_root == expected_root) | in_grace | in_older_grace, "IdentityCredential: root mismatch or expired");
    }

    // ─── External Private Functions ───────────────────────────────────────────

    /// Zero-Knowledge Credential Verification and Scope Consumption.
    ///
    /// Called by the member's own account (authwit_nonce = 0), or by an application contract
    /// from inside one of its private functions with the member's authentication witness for
    /// exactly these arguments (SEC-I10). The call reverts unless `member` holds a valid,
    /// unexpired, unsanctioned leaf and has not claimed in this scope yet, so an application
    /// that makes this call knows, in the same transaction, that one verified human acted once
    /// in its scope. Nothing about who the member is leaves the proof.
    ///
    /// # Private Witness Arguments:
    /// * `member`           — The member's Aztec account; the leaf commits to H(member, secret).
    /// * `secret`           — The member's identity trapdoor secret.
    /// * `jurisdiction`     — Jurisdiction code in the leaf (1000 = screened by the issuer).
    /// * `expiry`           — Credential expiry unix timestamp.
    /// * `salt`             — Entropy salt committed into the credential leaf.
    /// * `leaf_index`       — 32-bit leaf index in the Merkle tree.
    /// * `siblings`         — 32 sibling node hashes along the Merkle authentication path.
    /// * `authwit_nonce`    — 0 when the member calls; the witness nonce otherwise.
    ///
    /// # Public Inputs (enqueued checks):
    /// * `merkle_root`      — The root against which membership is proven.
    /// * the sanction list root.
    ///
    /// # Security Guarantees:
    /// • [SEC-I1] Zero linkage between scopes (SingleUseClaim is partitioned by scope).
    /// • [SEC-I2] Duplicate claim within this scope fails at kernel level.
    /// • [SEC-I3] Depth-32 Merkle root verified inside private SNARK.
    /// • [SEC-I4] Proof that jurisdiction is not on the sanction list (KP, IR, SY, CU and the committed list).
    /// • [SEC-I5] Proof that credential has not expired relative to anchor block.
    /// • [SEC-I10] The scope is H(msg_sender, app_scope): bound to the calling application.
    #[authorize_once("member", "authwit_nonce")]
    #[external("private")]
    fn verify_and_claim(
        member: AztecAddress,
        app_scope: Field,
        merkle_root: Field,
        secret: Field,
        jurisdiction: u32,
        expiry: u64,
        salt: Field,
        leaf_index: u32,
        siblings: [Field; 32],
        sanction_list: [Field; SANCTION_SLOTS],
        authwit_nonce: Field,
    ) {
        // SEC-I10: the application that asks is part of the scope, so one application cannot
        // consume (or pre-empt) another's.
        let scope = poseidon2_hash_with_separator(
            [self.msg_sender().to_field(), app_scope],
            DOM_SEP__IDENTITY_SCOPE,
        );

        // 1. [SEC-I5] Temporal verification: check against anchor block timestamp
        let anchor_ts = self.context.get_anchor_block_header().timestamp() as u64;
        assert(expiry >= anchor_ts, "IdentityCredential: credential expired");
        // [SEC-I7] The claim must also land before the credential expires: the
        // anchor block is in the past, so without this a claim proven just
        // before expiry could be included after it.
        let latest = anchor_ts + MAX_TX_LIFETIME;
        self.context.set_expiration_timestamp(if expiry < latest { expiry } else { latest });

        // 2. [SEC-I4] Sanctions verification: the jurisdiction is not on the fixed floor or the committed list
        assert(jurisdiction != SANCTION_KP_DPRK, "IdentityCredential: OFAC/FATF sanctioned jurisdiction [KP]");
        assert(jurisdiction != SANCTION_IR_IRAN, "IdentityCredential: OFAC/FATF sanctioned jurisdiction [IR]");
        assert(jurisdiction != SANCTION_SY_SYRIA, "IdentityCredential: OFAC/FATF sanctioned jurisdiction [SY]");
        assert(jurisdiction != SANCTION_CU_CUBA, "IdentityCredential: OFAC/FATF sanctioned jurisdiction [CU]");
        assert(jurisdiction > 0, "IdentityCredential: invalid null jurisdiction");

        // Committed, updatable sanction list (G2): not a member of it either.
        for i in 0..SANCTION_SLOTS {
            assert(sanction_list[i] != jurisdiction as Field, "IdentityCredential: sanctioned jurisdiction");
        }
        let sanction_root = poseidon2_hash_with_separator(sanction_list, DOM_SEP__SANCTION_LIST);

        // 3. Compute identity commitment: H(member, secret)
        let identity_commitment = poseidon2_hash_with_separator(
            [member.to_field(), secret],
            DOM_SEP__IDENTITY_COMMITMENT,
        );

        // 4. Compute leaf: H(commitment, jurisdiction, expiry, salt)
        let leaf = poseidon2_hash_with_separator(
            [
                identity_commitment,
                jurisdiction as Field,
                expiry as Field,
                salt,
            ],
            DOM_SEP__IDENTITY_LEAF,
        );

        // 5. [SEC-I3] Depth-32 binary Merkle root calculation
        let mut current = leaf;
        let mut idx = leaf_index;

        for i in 0..32 {
            let is_right = (idx & 1) == 1;
            idx = idx >> 1;

            let (left, right) = if is_right {
                (siblings[i], current)
            } else {
                (current, siblings[i])
            };

            current = poseidon2_hash_with_separator([left, right], DOM_SEP__MERKLE_NODE);
        }

        assert(current == merkle_root, "IdentityCredential: invalid Merkle membership proof");

        // 6. Enqueue public assertion that the proven root matches active contract state
        self.enqueue_self.assert_valid_root(merkle_root);
        self.enqueue_self.assert_valid_sanction_root(sanction_root);

        // 7. [SEC-I1] & [SEC-I2] Consume SingleUseClaim for this member in this scope. The
        // nullifier is derived from the member's nullifier hiding key: it cannot be linked to the
        // member, nor across scopes.
        self.storage.claims.at(scope).at(member).claim();
    }

    /// The scope an application gets for `app_scope` (SEC-I10), so that a client can show it.
    #[external("utility")]
    unconstrained fn scope_of(application: AztecAddress, app_scope: Field) -> Field {
        poseidon2_hash_with_separator([application.to_field(), app_scope], DOM_SEP__IDENTITY_SCOPE)
    }

    // ─── Utility & Views ─────────────────────────────────────────────────────

    #[external("public")]
    #[view]
    fn get_current_root() -> pub Field {
        self.storage.current_root.read()
    }

    #[external("public")]
    #[view]
    fn get_issuer() -> pub AztecAddress {
        self.storage.issuer.read()
    }

    #[external("public")]
    #[view]
    fn get_pending_issuer() -> pub AztecAddress {
        self.storage.pending_issuer.read()
    }
}
