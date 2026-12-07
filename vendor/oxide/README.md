# Oxide client, vendored

The part of Oxide's official TypeScript client that a transfer and a withdrawal need, by Aztec Labs, copied from
[zkmoney-public](https://github.com/aztec-labs-eng/zkmoney-public) with `scripts/aztec/vendor-oxide.mjs`.
`VENDORED.json` records the commit, the upstream path and SHA-256 of every file, and what was changed.
**Do not edit these files.** Change the script, run it again and review the difference.

Licence: `LICENSE` and `NOTICE` are the ones of zkmoney-public (MIT, copyright Aztec Labs; files with an
SPDX header keep that licence, and none of these has one). The NOTICE lists `vendor/oxide` next to
third-party material, so we have asked Aztec Labs to confirm it (question B3,
`docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md`).

What we do not take from here: the enclave client, the sealing and the attestation, which are our own
(`lib/aztec/oxide/`), and everything that talks to Ethereum: deposits, the last step of a withdrawal, and refunds.
