// contracts/aztec/solvency_vault/src/main.nr
// Ledger Chat — SolvencyVault (Aztec v6.0.0 contract)
//
// Status: experimental, class (d), our proposal (docs/ADR/006, option 4). TXE tests in src/test.nr. Never
// deployed. No external audit: it does not go to Aztec Alpha (docs/ADR/005, docs/ADR/007).
//
// What it is for: showing one person that I have at least X, and that I will still have it on a given day,
// without showing how much I have, my notes or my history.
//
//   lock     my tokens move into this contract until a day I choose. A note says so, and only I can read it.
//   attest   for one person and one question: «at least `threshold`, until `guaranteed_until`». The kernel
//            proves that my note is unspent and covers both. The answer is a note that only that person can
//            read. My note is consumed and made again, so answering twice does not look like the same vault.
//   release  after the day, everything comes back to me.
//
// Why a lock: a balance that can be spent a second later says nothing about tomorrow, and proving that notes of
// another contract are unspent needs keys that contract does not give (ADR 006). Locked tokens need neither:
// what an answer says stays true until its day, however late it is read.
//
// What an answer does not say:
//   - that the money is reserved for whoever asked. The same vault can answer many people;
//   - that it is not borrowed;
//   - how much there is: only that it is at least the threshold.
// Whoever checks an answer must know the class and the token of the vault by itself, from its address, and must
// compare `holder` with the Aztec address bound to its contact (G7).
//
// Custody: as PrivateEscrow, this contract holds private token balances, so it is deployed with its own keys,
// one instance for each person, who keeps the secret. The keys only read: spending goes through `release`.
// No owner, no pause, no fee, no oracle, no public function that changes anything.

use aztec::macros::aztec;

mod test;

#[aztec]
pub contract SolvencyVault {
    use aztec::{
        macros::{functions::{external, initializer, view}, notes::note, storage::storage},
        messages::delivery::MessageDelivery,
        note::{
            note_getter_options::NoteGetterOptions, note_interface::NoteProperties,
            note_viewer_options::NoteViewerOptions,
        },
        protocol::{
            abis::function_selector::FunctionSelector,
            address::AztecAddress,
            hash::poseidon2_hash_with_separator,
            traits::{Deserialize, Packable, Serialize, ToField},
        },
        state_vars::{Owned, PrivateSet, PublicImmutable},
        utils::comparison::Comparator,
    };
    use std::cmp::Eq;

    // Of its own: no other separator of ours or of the protocol has this number (test/unit/security/domain-separation.test.ts).
    global DOM_SEP__VAULT_LOCK: u32 = 718293061;
    // Upper bound for a transaction's inclusion window; Aztec allows at most 24 h.
    global MAX_TX_LIFETIME: u64 = 3600;
    // Longest lock: 31 days. A wrong date cannot take the money away for years.
    global MAX_LOCK: u64 = 2678400;
    // Largest vault, in base units of the token: 100 with 6 decimals, the cap of the alpha. Immutable in the class.
    global MAX_AMOUNT: u128 = 100000000;
    global TRANSFER_IN_PRIVATE_SELECTOR: FunctionSelector =
        FunctionSelector::from_signature("transfer_in_private((Field),(Field),u128,Field)");

    /// Mine. Nobody else ever receives it.
    #[derive(Deserialize, Eq, Packable, Serialize)]
    #[note]
    pub struct VaultNote {
        pub vault_id: Field,
        pub amount: u128,
        pub until: u64,
    }

    /// An answer, for the person who asked. The amount of the vault is not here.
    #[derive(Deserialize, Eq, Packable, Serialize)]
    #[note]
    pub struct AnswerNote {
        pub ctx_hash: Field,
        pub holder: AztecAddress,
        pub threshold: u128,
        pub guaranteed_until: u64,
    }

    /// What vault_view returns. All zeros when `found` is false.
    #[derive(Deserialize, Serialize)]
    pub struct VaultView {
        pub found: bool,
        pub amount: u128,
        pub until: u64,
    }

    /// What answer_view returns. All zeros when `found` is false.
    #[derive(Deserialize, Serialize)]
    pub struct AnswerView {
        pub found: bool,
        pub threshold: u128,
        pub guaranteed_until: u64,
    }

    #[storage]
    struct Storage<Context> {
        vaults: Owned<PrivateSet<VaultNote, Context>, Context>,
        answers: Owned<PrivateSet<AnswerNote, Context>, Context>,
        token: PublicImmutable<AztecAddress, Context>,
    }

    #[initializer]
    #[external("public")]
    fn constructor(token_address: AztecAddress) {
        self.storage.token.initialize(token_address);
    }

    /// Locks `amount` of my tokens until `until`. `vault_id` must be a fresh random value.
    #[external("private")]
    fn lock(vault_id: Field, amount: u128, until: u64, authwit_nonce: Field) {
        let owner = self.msg_sender();
        let anchor_ts = self.context.get_anchor_block_header().timestamp() as u64;
        assert(vault_id != 0, "SolvencyVault: zero vault id");
        assert(amount > 0, "SolvencyVault: zero amount");
        assert(amount <= MAX_AMOUNT, "SolvencyVault: above the maximum");
        assert(until > anchor_ts, "SolvencyVault: the day is in the past");
        assert(until <= anchor_ts + MAX_LOCK, "SolvencyVault: locked for too long");
        self.context.set_expiration_timestamp(anchor_ts + MAX_TX_LIFETIME);

        // One vault for each (id, owner), so an id always names one note. Hash of a random id: unlinkable.
        self.context.push_nullifier_unsafe(
            poseidon2_hash_with_separator([vault_id, owner.to_field()], DOM_SEP__VAULT_LOCK),
        );

        let token = self.storage.token.read();
        let _ = self.context.call_private_function(
            token,
            TRANSFER_IN_PRIVATE_SELECTOR,
            [owner.to_field(), self.context.this_address().to_field(), amount as Field, authwit_nonce],
        );
        // To myself: I am the one proving, so constrained encryption would only cost (docs/circuits/GATES.md).
        self.storage.vaults.at(owner).insert(VaultNote { vault_id, amount, until }).deliver(
            MessageDelivery::onchain_unconstrained(),
        );
    }

    /// Tells `verifier`, and nobody else, that this vault holds at least `threshold` until `guaranteed_until`.
    /// Both may be less than the truth, which is not shown. `ctx_hash` ties the answer to one question: the
    /// conversation, who asks, who answers and a nonce (lib/attest/messages.ts).
    #[external("private")]
    fn attest(vault_id: Field, verifier: AztecAddress, threshold: u128, guaranteed_until: u64, ctx_hash: Field) {
        let owner = self.msg_sender();
        let anchor_ts = self.context.get_anchor_block_header().timestamp() as u64;
        assert(ctx_hash != 0, "SolvencyVault: zero context");
        assert(threshold > 0, "SolvencyVault: zero threshold");
        assert(guaranteed_until > anchor_ts, "SolvencyVault: the day is in the past");

        let notes = self.storage.vaults.at(owner).pop_notes(
            NoteGetterOptions::new()
                .select(VaultNote::properties().vault_id, Comparator.EQ, vault_id)
                .set_limit(1),
        );
        assert(notes.len() == 1, "SolvencyVault: vault not found");
        let vault = notes.get(0);
        assert(threshold <= vault.amount, "SolvencyVault: the vault holds less");
        assert(guaranteed_until <= vault.until, "SolvencyVault: the vault opens before");

        // An answer about a day that has passed says nothing: it lands before that day or not at all.
        let latest = anchor_ts + MAX_TX_LIFETIME;
        self.context.set_expiration_timestamp(if guaranteed_until < latest { guaranteed_until } else { latest });

        // The same vault again. Nothing about it changed, and its new note does not look like the one before.
        self.storage.vaults.at(owner).insert(vault).deliver(MessageDelivery::onchain_unconstrained());
        // Constrained: who asked cannot trust the one who answers to send a note that can be read.
        self
            .storage
            .answers
            .at(verifier)
            .insert(AnswerNote { ctx_hash, holder: owner, threshold, guaranteed_until })
            .deliver(MessageDelivery::onchain_constrained());
    }

    /// Everything back to me, after the day.
    #[external("private")]
    fn release(vault_id: Field) {
        let owner = self.msg_sender();
        let anchor_ts = self.context.get_anchor_block_header().timestamp() as u64;
        let notes = self.storage.vaults.at(owner).pop_notes(
            NoteGetterOptions::new()
                .select(VaultNote::properties().vault_id, Comparator.EQ, vault_id)
                .set_limit(1),
        );
        assert(notes.len() == 1, "SolvencyVault: vault not found");
        let vault = notes.get(0);
        // The anchor block is in the past, so now > until as well.
        assert(anchor_ts > vault.until, "SolvencyVault: still locked");

        let token = self.storage.token.read();
        // Authwit nonce 0: this contract spends its own notes.
        let _ = self.context.call_private_function(
            token,
            TRANSFER_IN_PRIVATE_SELECTOR,
            [self.context.this_address().to_field(), owner.to_field(), vault.amount as Field, 0],
        );
    }

    #[external("public")]
    #[view]
    fn get_token() -> pub AztecAddress {
        self.storage.token.read()
    }

    /// My vault, as my own PXE holds it. Runs on the device and is never proven.
    #[external("utility")]
    unconstrained fn vault_view(owner: AztecAddress, vault_id: Field) -> VaultView {
        let notes = self.storage.vaults.at(owner).view_notes(
            NoteViewerOptions::new()
                .select(VaultNote::properties().vault_id, Comparator.EQ, vault_id)
                .set_limit(1),
        );
        if notes.len() == 0 {
            VaultView { found: false, amount: 0, until: 0 }
        } else {
            let vault = notes.get(0);
            VaultView { found: true, amount: vault.amount, until: vault.until }
        }
    }

    /// The answer to my question `ctx_hash` from `holder`, as my own PXE holds it. A note is only there if the
    /// network accepted the transaction that made it, so reading it is the check. `holder` is part of the
    /// search: an answer from anybody else to the same question is not this answer.
    #[external("utility")]
    unconstrained fn answer_view(verifier: AztecAddress, holder: AztecAddress, ctx_hash: Field) -> AnswerView {
        let notes = self.storage.answers.at(verifier).view_notes(
            NoteViewerOptions::new()
                .select(AnswerNote::properties().ctx_hash, Comparator.EQ, ctx_hash)
                .select(AnswerNote::properties().holder, Comparator.EQ, holder)
                .set_limit(1),
        );
        if notes.len() == 0 {
            AnswerView { found: false, threshold: 0, guaranteed_until: 0 }
        } else {
            let answer = notes.get(0);
            AnswerView { found: true, threshold: answer.threshold, guaranteed_until: answer.guaranteed_until }
        }
    }
}
