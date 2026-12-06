// contracts/aztec/streams/src/main.nr
// Humanity Ledger Protocol — PaymentStream (Aztec v6.0.0 Native Contract)
//
// ══════════════════════════════════════════════════════════════════════════════
// DESIGN: Continuous Payment Stream with Anchor-Block Accrual
// ══════════════════════════════════════════════════════════════════════════════
//
// A stream locks `total` tokens and releases them at `rate` tokens-per-second
// starting at `start` (unix timestamp). The recipient calls withdraw() to pull
// accrued tokens at any time. Each withdrawal pops the old StreamNote and
// emits a new one with updated `withdrawn` — preserving stream continuity.
//
// Accrual, measured at the anchor block (all arithmetic in u128, SEC-S11):
//   accrued   = total                      if elapsed > total / rate
//             = elapsed * rate             otherwise
//   claimable = accrued - withdrawn
//
// ══════════════════════════════════════════════════════════════════════════════
// SECURITY PROPERTIES
// ══════════════════════════════════════════════════════════════════════════════
//
//   [SEC-S1] NULLIFIER PER WITHDRAWAL STATE — Each StreamNote emission
//            produces a unique nullifier bound to the note hash via PrivateSet.
//            After pop_notes(), the old note is nullified; the new note gets a
//            fresh hash. An adversary cannot replay a prior withdrawal.
//
//   [SEC-S2] NHK-DERIVED NULLIFIER — The Aztec kernel derives the nullifier
//            using request_nhk_app() + domain separation. An adversary cannot
//            compute the nullifier without the recipient's spending key.
//
//   [SEC-S3] ANCHOR TIMESTAMP LOWER BOUND — Read from get_anchor_block_header().
//            The sequencer guarantees the actual inclusion timestamp is at least
//            the anchor timestamp. Accrual is conservative: recipient cannot
//            claim unaccrued tokens.
//
//   [SEC-S4] U128 ARITHMETIC — superseded by SEC-S11: the first version
//            multiplied before capping and could overflow.
//
//   [SEC-S5] NO CANCEL (3 Nov 2026, superseded by SEC-S12) — the first
//            version's cancel()
//            popped notes from the sender's set, where no stream note exists,
//            so it could never succeed. A sender cancel needs its own note and
//            a nullifier shared with withdrawals; open design question (R-09).
//
//   [SEC-S10] ONE STREAM PER CALL — withdraw selects the note by `salt` (the
//            stream id) with limit 1. The first version popped up to 16 notes
//            and used the first, destroying the recipient's other streams.
//
//   [SEC-S6] TOKEN CUSTODY — Tokens pulled and transferred via private token calls.
//
//   [SEC-S7] START TIME GUARD — create_stream asserts start <= anchor_ts.
//
//   [SEC-S8] RATE & TOTAL POSITIVE — Both asserted > 0 at stream creation.
//
//   [SEC-S9] EXPIRATION BOUNDING — set_expiration_timestamp bounds inclusion window.
//
//   [SEC-S11] OVERFLOW-FREE ACCRUAL (4 Nov 2026) — accrual is capped before
//            multiplying, so a large rate can no longer overflow u128 and lock
//            a stream. create_stream also refuses a stream to oneself.
//
//   [SEC-S12] SENDER CANCEL (5 Nov 2026) — every stream state has an index and
//            a state nullifier H(salt, sender, recipient, index) emitted by
//            both withdraw and cancel, so a state is either withdrawn from or
//            cancelled, never both. Withdrawals deliver a copy of the next
//            state to the sender, who cancels from the latest copy. Accrual is
//            measured at the anchor block and a cancel must land within
//            600 s of it, so an old anchor withholds at most 600 * rate from
//            the recipient. Closes the SEC-S5 gap above.
//
//   [SEC-S13] STREAM VIEW (5 Nov 2026) — stream_view, a utility function run
//            in the caller's PXE and never proven, returns the live state of
//            a stream for either party: the state whose nullifier has not
//            been emitted. The sender's older copies stay in its PXE (they
//            cannot be nullified without the recipient) and the view skips
//            them, so a client never shows a stale state.
//
//   [SEC-S14] ONE STREAM PER (salt, sender) (10 Nov 2026) — create_stream
//            publishes a creation nullifier H(salt, sender). A second stream
//            under the same salt would share the index-0 state nullifier and
//            be locked forever once the first moves. UNCOMPILED in the
//            session that wrote it: requires `aztec compile` and the TXE
//            tests in CI; it changes the class ID.
//
//   Fee (authorized baseline, 16 November 2026): each withdrawal, and the
//   accrued part of a cancel, pays the fee in the stream token. min fee is 0.
//   The sender's unaccrued remainder pays no fee. create_stream does not
//   quote `total` against TX_CAP. A large stream is created and withdrawn in
//   slices. Each slice is quoted on its own amount and pays its own fee.
//   A slice over the cap is refused. That is the baseline, not a bypass.
//   TREASURY is the Aztec account designated on 17 November 2026 (created on
//   Aztec Alpha, L2 block 33001). It is not the 4-of-7 multisig. Deploying
//   this class on Alpha stays refused in the client and the scripts: there is
//   no external audit. No owner, no pause, no oracle, no daily cap, no
//   buyback, no burn.
// ══════════════════════════════════════════════════════════════════════════════

use aztec::macros::aztec;

global BPS: u128 = 10000;

/// Outcome of the section 1 formula. `reason` 0 = ok, 1 = share (or fee above the amount), 2 = tx cap.
pub struct FeeOutcome {
    pub ok: bool,
    pub fee: u128,
    pub net: u128,
    pub reason: u32,
}

/// u128-safe fee. Does not form amount × fee_bps. Share is compared without a wide product.
pub fn quote_protocol_fee(
    amount: u128,
    fee_bps: u128,
    min_fee: u128,
    max_fee_share_bps: u128,
    tx_cap: u128,
) -> FeeOutcome {
    if (fee_bps > BPS) | (max_fee_share_bps > BPS) {
        FeeOutcome { ok: false, fee: 0, net: 0, reason: 1 }
    } else {
        let q = amount / BPS;
        let r = amount % BPS;
        let proportional = q * fee_bps + (r * fee_bps + BPS - 1) / BPS;
        let fee = if proportional > min_fee { proportional } else { min_fee };
        if fee > amount {
            FeeOutcome { ok: false, fee: 0, net: 0, reason: 1 }
        } else {
            let q_share = q * max_fee_share_bps;
            let share_ok = if fee <= q_share {
                true
            } else {
                let t = fee - q_share;
                if t > max_fee_share_bps { false } else { t * BPS <= r * max_fee_share_bps }
            };
            if !share_ok {
                FeeOutcome { ok: false, fee: 0, net: 0, reason: 1 }
            } else if fee > tx_cap {
                FeeOutcome { ok: false, fee: 0, net: 0, reason: 2 }
            } else {
                FeeOutcome { ok: true, fee, net: amount - fee, reason: 0 }
            }
        }
    }
}

/// The fee on what a cancel pays the recipient (internal audit IA-01, 18 November 2026).
/// The cancel amount is not chosen by anyone, so the fee must never make a cancel fail:
/// a dust amount whose fee would exceed the share pays no fee, and an amount whose fee
/// would exceed the tx cap pays the cap (which is then below the amount). A withdrawal is
/// unchanged: the recipient chooses its amount, and the formula still refuses it.
pub fn cancel_fee(amount: u128, fee_bps: u128, min_fee: u128, max_fee_share_bps: u128, tx_cap: u128) -> u128 {
    let quoted = quote_protocol_fee(amount, fee_bps, min_fee, max_fee_share_bps, tx_cap);
    if quoted.ok {
        quoted.fee
    } else if quoted.reason == 2 {
        tx_cap
    } else {
        0
    }
}

mod test;

#[aztec]
pub contract PaymentStream {
    use aztec::{
        macros::{
            functions::{external, initializer, view},
            notes::note,
            storage::storage,
        },
        messages::delivery::MessageDelivery,
        note::{
            note_getter_options::{NoteGetterOptions, SortOrder}, note_interface::NoteProperties,
            note_viewer_options::NoteViewerOptions,
        },
        oracle::nullifiers::check_nullifier_exists,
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

    global TRANSFER_IN_PRIVATE_SELECTOR: FunctionSelector =
        FunctionSelector::from_signature("transfer_in_private((Field),(Field),u128,Field)");
    // Closed alpha, wave 1 (operator decisions OD-2 and OD-7, Stefan Antonio Cirisanu,
    // 18 November 2026, docs/alpha/OPERATOR_DECISIONS.md). Bytecode, not public storage.
    // No protocol fee: FEE_BPS is 0 (STREAM_MIN_FEE already was), so withdrawals and cancels pay
    // fee 0 and nothing goes to TREASURY. The D-1..D-5 baseline (FEE_BPS 50, share 10 %,
    // TX_CAP 5,000,000) stays the technical base for after the alpha.
    global FEE_BPS: u128 = 0;
    global STREAM_MIN_FEE: u128 = 0;
    global MAX_FEE_SHARE_BPS: u128 = 1000;
    global TX_CAP: u128 = 5000000;
    // Largest stream total, in base units of the token: 100 HLC (6 decimals). Immutable in the class.
    global MAX_AMOUNT: u128 = 100000000;
    // Designated treasury, 17 November 2026. Not the 4-of-7 multisig. Bytecode, not storage.
    global TREASURY: AztecAddress = AztecAddress { inner: 0x177395a38df8c95a572d3e7591240312b2fddbaf14d294d9e1443f3b0d55faed };

    // Separator of the per-state nullifier shared by withdraw and cancel
    // (SEC-S12). Distinct from every separator in contracts/aztec.
    global DOM_SEP__STREAM_STATE: u32 = 718293051;
    // Separator of the creation nullifier (SEC-S14). Distinct from every separator in contracts/aztec.
    global DOM_SEP__STREAM_CREATE: u32 = 718293052;
    // A cancel measures accrual at its anchor block, which the sender's PXE
    // picks. Bounding how long after its anchor a cancel can land bounds what
    // an old anchor can withhold from the recipient: at most
    // CANCEL_MAX_TX_LIFETIME * rate (SEC-S12).
    global CANCEL_MAX_TX_LIFETIME: u64 = 600;

    // ─── StreamNote Definition ───────────────────────────────────────────────
    #[derive(Deserialize, Eq, Packable, Serialize)]
    #[note]
    pub struct StreamNote {
        pub sender: AztecAddress,
        pub recipient: AztecAddress,
        pub total: u128,
        pub rate: u128,
        pub start: u64,
        pub withdrawn: u128,
        pub salt: Field,
        /// State index: 0 at creation, +1 on every withdrawal.
        pub index: u32,
    }

    /// What stream_view returns. `live` is true when `note` is the current
    /// state (its state nullifier has not been emitted); `available` is what
    /// the recipient could withdraw at the latest block the PXE knows. `note`
    /// is all zeros when `found` is false.
    #[derive(Deserialize, Serialize)]
    pub struct StreamView {
        pub found: bool,
        pub live: bool,
        pub available: u128,
        pub note: StreamNote,
    }

    // ─── Storage ─────────────────────────────────────────────────────────────
    #[storage]
    struct Storage<Context> {
        stream_notes: Owned<PrivateSet<StreamNote, Context>, Context>,
        /// The sender's copy of each stream state, so the sender can cancel.
        sender_copies: Owned<PrivateSet<StreamNote, Context>, Context>,
        token: PublicImmutable<AztecAddress, Context>,
    }

    // ─── Constructor ─────────────────────────────────────────────────────────
    #[initializer]
    #[external("public")]
    fn constructor(token_address: AztecAddress) {
        self.storage.token.initialize(token_address);
    }

    // ─── External Private Functions ───────────────────────────────────────────

    /// Create a new payment stream locking `total` tokens at `rate` tokens/sec.
    #[external("private")]
    fn create_stream(
        recipient: AztecAddress,
        total: u128,
        rate: u128,
        start: u64,
        salt: Field,
        authwit_nonce: Field,
    ) {
        let sender = self.msg_sender();
        let anchor_ts = self.context.get_anchor_block_header().timestamp() as u64;

        assert(sender != recipient, "PaymentStream: self-stream forbidden");
        assert(total > 0, "PaymentStream: zero total");
        assert(total <= MAX_AMOUNT, "PaymentStream: above the alpha maximum");
        assert(rate > 0, "PaymentStream: zero rate");
        assert(start <= anchor_ts, "PaymentStream: start in future");

        // SEC-S14: one stream per (salt, sender); a second is rejected as an existing
        // nullifier and the whole transaction, token pull included, does not apply.
        self.context.push_nullifier_unsafe(
            poseidon2_hash_with_separator([salt, sender.to_field()], DOM_SEP__STREAM_CREATE),
        );

        // Pull tokens into payment stream contract via private call
        let token_addr = self.storage.token.read();
        let _ = self.context.call_private_function(
            token_addr,
            TRANSFER_IN_PRIVATE_SELECTOR,
            [sender.to_field(), self.context.this_address().to_field(), total as Field, authwit_nonce],
        );

        let note = StreamNote {
            sender,
            recipient,
            total,
            rate,
            start,
            withdrawn: 0,
            salt,
            index: 0,
        };

        self.storage.stream_notes.at(recipient).insert(note)
            .deliver(MessageDelivery::onchain_constrained());
        // The sender's own copy, delivered by the sender who proves this transaction: unconstrained
        // encryption is enough and saves the proving cost (docs/circuits/GATES.md). Still onchain.
        self.storage.sender_copies.at(sender).insert(note)
            .deliver(MessageDelivery::onchain_unconstrained());
    }

    /// Withdraw accrued tokens from the recipient's active stream.
    ///
    /// The note is selected by salt and sender (security review M-3, 6 December 2026): the
    /// creation nullifier is per sender, so a second account could open a decoy stream under the
    /// same salt; selecting by salt alone could keep popping the decoy.
    #[external("private")]
    fn withdraw(salt: Field, sender: AztecAddress, amount: u128) {
        let recipient = self.msg_sender();
        let anchor_ts = self.context.get_anchor_block_header().timestamp() as u64;

        // Bound transaction lifetime to prevent replay in distant blocks
        self.context.set_expiration_timestamp(anchor_ts + 1800);

        let notes = self.storage.stream_notes.at(recipient).pop_notes(
            NoteGetterOptions::new()
                .select(StreamNote::properties().salt, Comparator.EQ, salt)
                .select(StreamNote::properties().sender, Comparator.EQ, sender)
                .set_limit(1),
        );
        assert(notes.len() > 0, "PaymentStream: no active stream note found");

        let note = notes.get_unchecked(0);
        // The note getter already constrains the selection; the assert states the rule where it is read.
        assert(note.sender == sender, "PaymentStream: not this sender's stream");

        // SEC-S12: one state nullifier per stream state, also emitted by
        // cancel. After a cancel at this state, this withdrawal cannot land.
        self.context.push_nullifier_unsafe(
            poseidon2_hash_with_separator(
                [note.salt, note.sender.to_field(), recipient.to_field(), note.index as Field],
                DOM_SEP__STREAM_STATE,
            ),
        );

        // Conservative accrual, capped at the total without overflow: once
        // elapsed > total / rate the stream is fully accrued, and below that
        // bound elapsed * rate <= total. Multiplying first could overflow u128
        // for a large rate and make every later withdrawal fail, locking the
        // stream's funds (SEC-S11).
        let elapsed = (anchor_ts - note.start) as u128;
        let total_claimable = if elapsed > note.total / note.rate {
            note.total
        } else {
            elapsed * note.rate
        };
        let claimable = total_claimable - note.withdrawn;

        assert(amount > 0, "PaymentStream: zero withdrawal");
        assert(amount <= claimable, "PaymentStream: insufficient accrued balance");

        let new_withdrawn = note.withdrawn + amount;

        // If stream is not yet completely drained, emit the next state to the
        // recipient, and a copy to the sender so that the sender can cancel it.
        if new_withdrawn < note.total {
            let updated_note = StreamNote {
                sender: note.sender,
                recipient,
                total: note.total,
                rate: note.rate,
                start: note.start,
                withdrawn: new_withdrawn,
                salt: note.salt,
                index: note.index + 1,
            };
            // The recipient is the caller here: its next state is a note to itself (unconstrained is
            // enough). The sender's copy is delivered by someone else, so it stays constrained: the
            // sender needs it to cancel (SEC-S13).
            self.storage.stream_notes.at(recipient).insert(updated_note)
                .deliver(MessageDelivery::onchain_unconstrained());
            self.storage.sender_copies.at(note.sender).insert(updated_note)
                .deliver(MessageDelivery::onchain_constrained());
        }

        // Fee on this withdrawal only. Checked after the accrual assert. Nonce 0.
        let token_addr = self.storage.token.read();
        let quoted = crate::quote_protocol_fee(amount, FEE_BPS, STREAM_MIN_FEE, MAX_FEE_SHARE_BPS, TX_CAP);
        if !quoted.ok {
            assert(quoted.reason != 2, "PaymentStream: fee exceeds tx cap");
            assert(false, "PaymentStream: fee exceeds share");
        }
        if quoted.net > 0 {
            let _ = self.context.call_private_function(
                token_addr,
                TRANSFER_IN_PRIVATE_SELECTOR,
                [self.context.this_address().to_field(), recipient.to_field(), quoted.net as Field, 0],
            );
        }
        if quoted.fee > 0 {
            let _ = self.context.call_private_function(
                token_addr,
                TRANSFER_IN_PRIVATE_SELECTOR,
                [self.context.this_address().to_field(), TREASURY.to_field(), quoted.fee as Field, 0],
            );
        }
    }

    // ─── Utility ─────────────────────────────────────────────────────────────

    #[external("public")]
    #[view]
    fn get_token() -> pub AztecAddress {
        self.storage.token.read()
    }

    /// Cancel a stream: the recipient is paid what has accrued and not yet
    /// been withdrawn, and the sender gets the rest back.
    ///
    /// The sender uses its copy of the latest stream state. Cancel and
    /// withdraw emit the same state nullifier (SEC-S12), so for any state only
    /// one of them can land: a withdrawal after a cancel fails, and a cancel
    /// from an outdated copy fails because that state's withdrawal already
    /// emitted the nullifier. Selecting the highest index is a hint to the
    /// PXE, not a constraint; soundness rests on the nullifier.
    #[external("private")]
    fn cancel(salt: Field) {
        let sender = self.msg_sender();
        let anchor_ts = self.context.get_anchor_block_header().timestamp() as u64;
        self.context.set_expiration_timestamp(anchor_ts + CANCEL_MAX_TX_LIFETIME);

        let copies = self.storage.sender_copies.at(sender).pop_notes(
            NoteGetterOptions::new()
                .select(StreamNote::properties().salt, Comparator.EQ, salt)
                .sort(StreamNote::properties().index, SortOrder.DESC)
                .set_limit(1),
        );
        assert(copies.len() > 0, "PaymentStream: stream not found");
        let note = copies.get_unchecked(0);
        assert(note.sender == sender, "PaymentStream: only the sender can cancel");

        self.context.push_nullifier_unsafe(
            poseidon2_hash_with_separator(
                [note.salt, sender.to_field(), note.recipient.to_field(), note.index as Field],
                DOM_SEP__STREAM_STATE,
            ),
        );

        // Accrued at the anchor block, with the same overflow-free cap as withdraw.
        let elapsed = (anchor_ts - note.start) as u128;
        let accrued = if elapsed > note.total / note.rate {
            note.total
        } else {
            elapsed * note.rate
        };
        let to_recipient = accrued - note.withdrawn;
        let to_sender = note.total - accrued;

        let token_addr = self.storage.token.read();
        // Fee only on the accrued part. The sender's remainder is not charged. A cancel never
        // fails because of the fee (IA-01): before, the recipient could block the sender's
        // cancel by not withdrawing once the accrued part's fee exceeded TX_CAP, and dust
        // (fee above the 10% share) made the cancel revert too.
        if to_recipient > 0 {
            let fee = crate::cancel_fee(to_recipient, FEE_BPS, STREAM_MIN_FEE, MAX_FEE_SHARE_BPS, TX_CAP);
            let net = to_recipient - fee;
            if net > 0 {
                let _ = self.context.call_private_function(
                    token_addr,
                    TRANSFER_IN_PRIVATE_SELECTOR,
                    [self.context.this_address().to_field(), note.recipient.to_field(), net as Field, 0],
                );
            }
            if fee > 0 {
                let _ = self.context.call_private_function(
                    token_addr,
                    TRANSFER_IN_PRIVATE_SELECTOR,
                    [self.context.this_address().to_field(), TREASURY.to_field(), fee as Field, 0],
                );
            }
        }
        if to_sender > 0 {
            let _ = self.context.call_private_function(
                token_addr,
                TRANSFER_IN_PRIVATE_SELECTOR,
                [self.context.this_address().to_field(), sender.to_field(), to_sender as Field, 0],
            );
        }
    }

    /// The live state of stream `salt` as `owner`'s PXE holds it: the
    /// recipient's stream note, or else the newest of the sender's copies whose
    /// state nullifier has not been emitted (SEC-S13). After a cancel or a
    /// full withdrawal no state is live and the newest copy is returned with
    /// `live == false`. Never proven: it informs the client and authorises
    /// nothing. The nullifier checks tell the node which nullifiers this
    /// client is interested in, as any note sync does.
    /// `sender` is the sender named in the invitation (M-3).
    #[external("utility")]
    unconstrained fn stream_view(owner: AztecAddress, salt: Field, sender: AztecAddress) -> StreamView {
        let own = self.storage.stream_notes.at(owner).view_notes(
            NoteViewerOptions::new()
                .select(StreamNote::properties().salt, Comparator.EQ, salt)
                .select(StreamNote::properties().sender, Comparator.EQ, sender)
                .set_limit(1),
        );
        let notes = if own.len() > 0 {
            own
        } else {
            self.storage.sender_copies.at(owner).view_notes(
                NoteViewerOptions::new()
                    .select(StreamNote::properties().salt, Comparator.EQ, salt)
                    .select(StreamNote::properties().sender, Comparator.EQ, sender)
                    .sort(StreamNote::properties().index, SortOrder.DESC),
            )
        };
        let mut view = StreamView {
            found: false,
            live: false,
            available: 0,
            note: StreamNote {
                sender: AztecAddress::zero(),
                recipient: AztecAddress::zero(),
                total: 0,
                rate: 0,
                start: 0,
                withdrawn: 0,
                salt: 0,
                index: 0,
            },
        };
        for i in 0..notes.len() {
            if !view.live {
                let note = notes.get_unchecked(i);
                let spent = check_nullifier_exists(
                    poseidon2_hash_with_separator(
                        [note.salt, note.sender.to_field(), note.recipient.to_field(), note.index as Field],
                        DOM_SEP__STREAM_STATE,
                    ),
                );
                if !view.found | !spent {
                    let now = self.context.timestamp();
                    let elapsed = if now > note.start { (now - note.start) as u128 } else { 0 };
                    let accrued = if elapsed > note.total / note.rate {
                        note.total
                    } else {
                        elapsed * note.rate
                    };
                    view = StreamView {
                        found: true,
                        live: !spent,
                        available: if spent { 0 } else { accrued - note.withdrawn },
                        note,
                    };
                }
            }
        }
        view
    }
}
