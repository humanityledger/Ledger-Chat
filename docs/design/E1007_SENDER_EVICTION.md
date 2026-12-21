# E-1007: registered senders at scale

Status: proposal (class d). Measured part, from `npx tsx scripts/bench-senders.ts` on 21 December 2026 (Windows, Node 22, one run, synthetic, 2,000 unrelated localStorage keys):

| Senders | First pass | Second pass | registerSender calls |
|---|---|---|---|
| 10 | 0.36 ms | 0.20 ms | 10, then 0 |
| 100 | 0.15 ms | 0.12 ms | 100, then 0 |
| 1,000 | 1.19 ms | 0.77 ms | 1,000, then 0 |

The client-side bookkeeping is negligible, and the per-tab set makes the second pass free of PXE calls. What is not measured, because it needs a real PXE, is the cost of `registerSender` itself and the cost that each registered sender adds to note discovery on every sync: UNVERIFIED. Those are the numbers that decide whether eviction is needed.

## Eviction policy (when the PXE numbers show a need)

- A bounded LRU of registered senders per account. The recency key is the last message or payment exchanged with that sender.
- **Never evict** a sender who:
  - is the counterparty of a pending transaction;
  - appears in an Activity entry that is not settled;
  - has an active G7 pin (`hl.aztec_peer.<inbox>`).
- Evicting a sender stops discovery of new notes from that sender. It never touches notes already found. A payment card from an evicted sender re-registers them (`ensureSender`), so eviction cannot hide a payment that the chat shows.
- The cap is chosen from the measured PXE cost, not guessed here.
