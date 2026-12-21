# Signal Message to Zac Williamson (Send ONLY After Forum Fix + Public X Thread)

> **Preconditions:**
> 1. Post #1 of forum thread `#8702` edited (false "Peer Review" line deleted).
> 2. Update VI posted on thread `#8702`.
> 3. Public X thread live (`X_LAUNCH_THREAD.md`).
> 4. Zero mention of airdrops, frustration, or `"Hello?"`.

## Message to Send (EN)

Hi Zac — quick update since you mentioned being focused on the elliptic curve / PQ work and offered to share public updates.

First, transparency: we cleaned up our old forum thread `#8702` (removed the incorrect peer review line and confirmed there is no external audit yet).

Second, we just published our open-source Oxide browser write-up after running a full mainnet pilot cycle (`0.5821 DAI` deposit → `0.2` private transfer → `0.2` L1 exit, blocks `82,317` / `82,366`). Two concrete items from the code that might be useful for the Oxide / ZKPassport teams:

1. Client-side AWS Nitro attestation (CBOR/X.509/ES384/PCR0) + enclave signature verification *before* proving — caught that indefinite-length CBOR maps break naive parsers.
2. Open question on whether Oxide needs the *master* nullifier hiding key (which spans other tokens) vs. an app-scoped key, plus a reproducible `@zkpassport/sdk` Node 22 ESM bug report.

Public breakdown: `https://ledgerchat.org/docs/bn254`
Thread: `[PASTE_X_THREAD_URL]`
Evaluator guide (Aztec Apps): `https://github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec-listing/EVALUATOR_GUIDE.md`

No rush at all — if anyone on Oxide or Apps wants to take a look (or let us know the best path for an Aztec Apps listing / ecosystem grant to open-source the verifier kit & fund an `aztec-nr` audit), I'd really appreciate it. Hope the PQ work goes well.
