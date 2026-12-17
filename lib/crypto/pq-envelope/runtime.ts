/**
 * lib/crypto/pq-envelope/runtime.ts: the X-Wing instance the app uses (ML-KEM-768 from
 * lib/crypto/ml-kem + X25519). The only module outside tests allowed to import ML-KEM, by the
 * internal release `pq-envelope` (deployments/aztec-mainnet.json → internalRelease, ADR 007);
 * test/unit/crypto/ml-kem-768.test.ts enforces that list.
 */
import { encapsulateInternal, keygenInternal, mlKem768 } from '../ml-kem/ml-kem-768';
import { createXWing, type XWing } from './xwing';

let instance: XWing | null = null;

export function getXWing(): XWing {
  if (!instance) instance = createXWing({ keygenInternal, encapsulateInternal, decapsulate: mlKem768.decapsulate });
  return instance;
}
