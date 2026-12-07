/**
 * lib/aztec/oxide/enclave-keys.ts — how an Oxide enclave's keys are named and committed, as Oxide's
 * contracts define them (`TEERegistrationLib.sol`: `teeAddress`, `_userDataDigest`, PCR0 hash).
 */
import { sha256 } from '@noble/hashes/sha2';
import { keccak_256 } from '@noble/hashes/sha3';
import { bytesToHex, concatBytes, hexToBytes, utf8 } from './bytes';

export interface EnclaveKeys {
  /** secp256k1 signing key, X and Y, 32 bytes each. */
  pubKeyX: Uint8Array;
  pubKeyY: Uint8Array;
  /** P-256 key requests are sealed to (HPKE), X and Y, 32 bytes each. */
  encPubKeyX: Uint8Array;
  encPubKeyY: Uint8Array;
}

/** `bytes12("oxide-tee/v1")` in TEERegistrationLib. */
export const USER_DATA_DOMAIN = utf8('oxide-tee/v1');

export function keysFromHex(k: { publicKeyX: string; publicKeyY: string; encPubKeyX: string; encPubKeyY: string }): EnclaveKeys {
  const b = (h: string) => {
    const x = hexToBytes(h);
    if (x.length !== 32) throw new Error('Enclave key coordinate is not 32 bytes.');
    return x;
  };
  return { pubKeyX: b(k.publicKeyX), pubKeyY: b(k.publicKeyY), encPubKeyX: b(k.encPubKeyX), encPubKeyY: b(k.encPubKeyY) };
}

/** SHA-256(domain ‖ pubX ‖ pubY ‖ encX ‖ encY): what the enclave puts in user_data. */
export function userDataCommitment(k: EnclaveKeys): Uint8Array {
  return sha256(concatBytes(USER_DATA_DOMAIN, k.pubKeyX, k.pubKeyY, k.encPubKeyX, k.encPubKeyY));
}

/** The enclave's Ethereum-style address: last 20 bytes of keccak256(pubX ‖ pubY). */
export function teeAddress(k: Pick<EnclaveKeys, 'pubKeyX' | 'pubKeyY'>): `0x${string}` {
  return `0x${bytesToHex(keccak_256(concatBytes(k.pubKeyX, k.pubKeyY)).subarray(12))}`;
}

/** keccak256 of PCR0, the value `TeeRegistry.PCR0_HASH()` holds. */
export function pcr0Hash(pcr0: Uint8Array): `0x${string}` {
  return `0x${bytesToHex(keccak_256(pcr0))}`;
}

/** The uncompressed P-256 point requests are sealed to. */
export function encPublicKey(k: EnclaveKeys): Uint8Array {
  return concatBytes(Uint8Array.of(4), k.encPubKeyX, k.encPubKeyY);
}
