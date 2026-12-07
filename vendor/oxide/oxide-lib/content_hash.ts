// Vendored from aztec-labs-eng/zkmoney-public d3b7ea0: vendor/oxide/yarn-project/oxide-lib/src/content_hash.ts. Do not edit: scripts/aztec/vendor-oxide.mjs.
// The user payload hash that clients use. The rest of this module is in `@oxide/oxide-lib-tee/content_hash.js`, which this module re-exports.
// The enclave does not use this code, so a change here does not change the enclave PCR0.
import { sha256ToField } from '@aztec-labs/foundation/crypto/sha256';
import type { Fr } from '@aztec-labs/foundation/curves/bn254';

export * from '../oxide-lib-tee/content_hash';

export function getUserPayloadHash(userPayload: Buffer): Fr {
  return sha256ToField([userPayload]);
}
