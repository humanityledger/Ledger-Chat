# oxide-browser-verify

Verify an Oxide enclave from a browser before trusting it with an operation: the AWS Nitro attestation, its certificate chain to the pinned root, the release PCR0, and the enclave's secp256k1 signature over what was asked. Status: a documentation kit (class d). The code lives in Ledger Chat and runs there in the two-account operator pilot (`oxide.stage: "spike"`); it is not published as a package.

## Where the code is

| Module | What it does |
|---|---|
| `lib/aztec/oxide/cbor.ts` | Minimal CBOR decoder for COSE_Sign1 |
| `lib/aztec/oxide/x509.ts` | DER certificate parsing; P-256 and P-384 ECDSA; validity at a given time |
| `lib/aztec/oxide/nitro.ts` | `verifyNitroAttestation`: COSE_Sign1 ES384, chain to the AWS Nitro root, PCR0, `user_data`, freshness |
| `lib/aztec/oxide/operation.ts` | `signedDigest`, `enclaveSignatureValid`, `answerMatches`: the enclave's signature over the operation commitments |
| `lib/aztec/oxide/pipeline.ts` | `createOxidePipeline`: the full send; uses the vendored Oxide client (see NOTICE), so it is referenced here, not part of the kit |

## Typed API

```ts
// lib/aztec/oxide/nitro.ts
interface NitroCheck {
  trustedRootSha256?: string;      // hex SHA-256 of the root DER; defaults to AWS Nitro Root G1
  expectedPcr0: Uint8Array;        // required: the release PCR0 you pin
  expectedUserData?: Uint8Array;   // when given, user_data must equal it (bind your challenge here)
  maxAgeMs?: number;               // when given, the document must be at most this old
  now?: Date;
}
interface NitroDocument {
  moduleId: string; timestamp: Date; pcrs: Map<number, Uint8Array>;
  userData: Uint8Array | null; publicKey: Uint8Array | null; nonce: Uint8Array | null; leaf: Certificate;
}
function verifyNitroAttestation(cose: Uint8Array, check: NitroCheck): NitroDocument; // throws NitroError

// lib/aztec/oxide/operation.ts
function signedDigest(kind: 'note' | 'withdrawal', c: OperationCommitments, commitment: bigint, hash: Poseidon2): Promise<Uint8Array>;
function enclaveSignatureValid(keys: Pick<EnclaveKeys, 'pubKeyX' | 'pubKeyY'>, digest: Uint8Array, signature: Uint8Array): boolean;
function answerMatches(keys: EnclaveKeys, c: OperationCommitments, a: SignAnswer, hash: Poseidon2): Promise<boolean>;
```

The names `verifyEnclaveSignatures` and `buildOxideTransferPlan` do not exist; the functions above are what the code exports.

## Test vectors

`test/unit/aztec/oxide/`: `cbor.test.ts`, `nitro.test.ts`, `operation.test.ts`, `enclave.test.ts`, `hpke.test.ts`, `fleet.test.ts`, `pipeline.test.ts`, `send.test.ts`, `deposit.test.ts`, `withdraw.test.ts`, `token.test.ts`, `wallet.test.ts`, `spike-gates.test.ts`, `texts.test.ts`.

## Limits

No external audit. The deep pass of 21 December 2026 (`docs/audit/OPUS_DEEP_PASS_2026-12-21.md`, findings OX-*) is an internal, read-only review. BN254 context: `/docs/bn254`. Read NOTICE for B3 and B4 before relying on Oxide.
