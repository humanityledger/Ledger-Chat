# Versions and releases

`package.json` holds the version. The tag, the changelog and the notes of a release carry the same number, and a test fails when they differ.

Ledger Chat is below 1.0 on purpose. It is a beta, no external firm has audited it, and formats can still change.

## Before 0.126.0

- Until 25 December 2026 a workflow tagged the merges by itself. Those 390 tags, up to `v0.125.2`, are marks and not releases. They stay where they are.
- `package.json` said 1.0.0 all that time. The changelog has an entry 1.0.0, from 20 October 2026, that was never tagged.

## Cut a release

1. In a pull request, set the new version with `npm version <x.y.z> --no-git-tag-version`, move what is under `[Unreleased]` in [`CHANGELOG.md`](../CHANGELOG.md) to a heading `## [x.y.z] - <date>`, and write `docs/releases/vx.y.z.md`.
2. After the merge, tag that commit: `git tag vx.y.z <commit> && git push origin vx.y.z`.
3. [`release.yml`](../.github/workflows/release.yml) prepares a draft with the files below. Read it, then publish it on GitHub.

A release records the source at one commit. It does not deploy anything: ledgerchat.org runs what is on `main`.

## What a release carries

| File | What it is |
|---|---|
| `ledger-chat-source.tar.gz` | The repository at the tag |
| `aztec-*.json` | The compiled Aztec contracts, checked against [`lib/aztec/artifact-pins.ts`](../lib/aztec/artifact-pins.ts) |
| `package-lock.json`, `sbom.cdx.json` | Every dependency with its exact version |
| `SHA256SUMS` | The hash of each file |
| `ledger-chat.intoto.jsonl` | SLSA level 3 provenance, signed through Sigstore |

## Check a release

```bash
sha256sum --check SHA256SUMS
slsa-verifier verify-artifact ledger-chat-source.tar.gz \
  --provenance-path ledger-chat.intoto.jsonl \
  --source-uri github.com/humanityledger/Ledger-Chat \
  --source-tag vx.y.z
```

[`slsa-verifier`](https://github.com/slsa-framework/slsa-verifier) proves that this repository's workflow made the file from that tag. It says nothing about whether the code is correct.

To compare the site with its source, follow [`docs/ops/reproducible-builds.md`](ops/reproducible-builds.md).
