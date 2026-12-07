// Vendored from aztec-labs-eng/zkmoney-public d3b7ea0: vendor/oxide/yarn-project/oxide-client/src/types.ts. Do not edit: scripts/aztec/vendor-oxide.mjs.
import type { EthAddress } from '@aztec-labs/foundation/eth-address';

import type { SecpPublicKey, SignTokenOperationOutput, TeeSigner, TokenOperation } from '../oxide-lib/types';


/** A client-side handle to an enclave registered on a `TeeRegistry`. */
export interface RegisteredTeeSigner extends TeeSigner {
  readonly teeRegistry: EthAddress;
  signTokenOperation(operation: TokenOperation): Promise<RegisteredSignTokenOperationOutput>;
}

/**
 * The output plus the key and leaf index of the enclave that signed it. These can differ from the signer's current
 * ones, because a `FleetSigner` can switch enclaves at any time.
 */
export type RegisteredSignTokenOperationOutput = SignTokenOperationOutput & {
  publicKey: SecpPublicKey;
  registrationLeafIndex: bigint;
};
