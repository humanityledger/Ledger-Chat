# Aztec forum: Update VI (draft)

> **Draft. Stefan publishes it** in the [Ledger Chat thread](https://forum.aztec.network/t/ledger-chat-messaging-and-private-payments-on-aztec-network/8702), after the pull request that corrects the audit claim is live on ledgerchat.org.
> On the same day, edit the first post and delete its "Peer Review" line.

## Text

**Update VI: two corrections, and where we are**

**Corrections.** The first post of this thread has a "Peer Review" line with the names of four people from Aztec Labs. They did not review Ledger Chat. The line was wrong, I have removed it, and I apologise to them. Nobody at Aztec Labs or the Aztec Foundation has reviewed or endorsed this project.

Our website and repository also said that an external audit was under way. None is, and no auditor is engaged. Both now say so.

**Where we are**

- Private payments in cUSDC run in a closed beta on Alpha, with a cap per payment. Every recorded payment so far is between accounts I operate.
- On 7 December we completed a full cycle through Oxide on mainnet with two of our own accounts: 0.58 DAI deposited, 0.2 paid privately, 0.2 withdrawn. It is a pilot and is off for everyone else. cUSDC payments do not go through Oxide.
- What depends on BN254 and what does not: https://ledgerchat.org/docs/bn254?utm_source=forum&utm_campaign=bn254

**Questions**

1. The Oxide enclave receives each spender's master nullifier hiding key. Could a key limited to the Oxide token be enough?
2. Which Oxide release and pins should an app integrate against, and under which licence?
3. Which auditors with aztec-nr experience would you suggest for an escrow and a payment stream contract? The scope, artifacts, tests and known issues are in https://github.com/humanityledger/Ledger-Chat/blob/main/docs/audit/EXTERNAL_REVIEW_PACKAGE.md

## Evidence

| Statement | Source |
|---|---|
| No audit, no auditor | `deployments/aztec-mainnet.json` (`audit: null`); Stefan, 8 December 2026 |
| Closed beta, cap | `deployments/aztec-mainnet.json` (`cusdcBeta`), `docs/beta/CUSDC_BETA.md` |
| Oxide cycle and amounts | `docs/aztec/OXIDE_INTEGRATION.md` §5; `oxide.firstOperation` |
| Enclave and the hiding key | `docs/aztec/OXIDE_INTEGRATION.md` §2 |
