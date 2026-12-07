// Vendored from aztec-labs-eng/zkmoney-public d3b7ea0: vendor/oxide/yarn-project/oxide-lib-tee/src/recipient_commitment.ts. Do not edit: scripts/aztec/vendor-oxide.mjs.
// TS mirror of `oxide_lib/src/recipient_commitment.nr`.
import { DomainSeparator } from '@aztec-labs/constants';
import { poseidon2HashWithSeparator } from '@aztec-labs/foundation/crypto/poseidon';
import type { Fr } from '@aztec-labs/foundation/curves/bn254';
import type { AztecAddress } from '@aztec-labs/stdlib/aztec-address';

/** The deposit message's secretHash slot: blinds the recipient behind `sharedSecretSalt`, a high-entropy salt known
 *  to the depositing application and the recipient. */
export function computeRecipientCommitment(sharedSecretSalt: Fr, recipient: AztecAddress): Promise<Fr> {
  return poseidon2HashWithSeparator([sharedSecretSalt, recipient.toField()], DomainSeparator.SECRET_HASH);
}
