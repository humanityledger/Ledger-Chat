/**
 * lib/aztec/oxide/nitro.ts — our own check of an AWS Nitro Enclaves attestation document.
 *
 * Oxide's client does not check the attestation itself: it trusts that the on-chain `TeeRegistry`
 * registered the enclave's keys, which it did only after checking an attestation at most one hour
 * old whose PCR0 hashes to its immutable `PCR0_HASH` (Oxide `TEERegistrationLib.sol`). We keep that
 * check (lib/aztec/oxide/enclave.ts) and add this one in front of it, so a compromised registry or
 * RPC alone cannot point us at another enclave:
 *
 *   1. the document is a COSE_Sign1 signed with ES384 by the leaf certificate;
 *   2. the chain runs from the AWS Nitro root we pin (SHA-256 of its DER), never the one the
 *      document carries, through CA certificates, each signed by the one before;
 *   3. every certificate was valid when the document was made (its timestamp). The fleet serves the
 *      attestation the enclave made when it started, and Nitro leaf certificates live for hours, so
 *      checking against today's date would refuse every genuine enclave (an integrator reported
 *      exactly that). Whether the enclave is still trusted today is the registry's answer;
 *   4. PCR0 equals the release we pin, and user_data equals the commitment to the keys we are about
 *      to use (lib/aztec/oxide/enclave-keys.ts).
 *
 * Fails closed: any doubt throws NitroError and nothing is sealed or sent.
 */
import { sha256 } from '@noble/hashes/sha2';
import { decodeCbor, encodeCbor, type Cbor } from './cbor';
import { bytesToBigInt, bytesToHex, equalBytes } from './bytes';
import { parseCertificate, signedBy, validAt, verifyEcdsa, type Certificate } from './x509';

/** SHA-256 of the DER of AWS_NitroEnclaves_Root-G1 (CN=aws.nitro-enclaves). */
export const AWS_NITRO_ROOT_G1_SHA256 = '641a0321a3e244efe456463195d606317ed7cdcc3c1756e09893f3c68f79bb5b';

export type NitroFailure = 'malformed' | 'algorithm' | 'root' | 'chain' | 'expired' | 'future' | 'stale' | 'signature' | 'pcr0' | 'user-data';

export class NitroError extends Error {
  constructor(readonly reason: NitroFailure, message: string) {
    super(message);
    this.name = 'NitroError';
  }
}

export interface NitroDocument {
  moduleId: string;
  timestamp: Date;
  pcrs: Map<number, Uint8Array>;
  userData: Uint8Array | null;
  publicKey: Uint8Array | null;
  nonce: Uint8Array | null;
  leaf: Certificate;
}

export interface NitroCheck {
  /** Hex SHA-256 of the trusted root's DER. Defaults to AWS Nitro Root G1; tests pass their own. */
  trustedRootSha256?: string;
  /** Required: the release PCR0 we pin. */
  expectedPcr0: Uint8Array;
  /** When given, user_data must equal it. */
  expectedUserData?: Uint8Array;
  /** When given, the document must be at most this old. */
  maxAgeMs?: number;
  now?: Date;
}

const COSE_ALG_ES384 = -35;
const SKEW_MS = 5 * 60_000;

function bstr(v: Cbor | undefined, what: string): Uint8Array {
  if (!(v instanceof Uint8Array)) throw new NitroError('malformed', `Attestation field ${what} is not a byte string.`);
  return v;
}

function optBstr(v: Cbor | undefined, what: string): Uint8Array | null {
  return v === undefined || v === null ? null : bstr(v, what);
}

export function verifyNitroAttestation(cose: Uint8Array, check: NitroCheck): NitroDocument {
  const now = check.now ?? new Date();
  let outer: Cbor;
  try {
    outer = decodeCbor(cose);
  } catch (e) {
    throw new NitroError('malformed', `Attestation is not valid CBOR: ${(e as Error).message}`);
  }
  if (!Array.isArray(outer) || outer.length !== 4) throw new NitroError('malformed', 'Attestation is not a COSE_Sign1.');
  const [protectedRaw, , payloadRaw, sigRaw] = outer;
  const protectedBytes = bstr(protectedRaw, 'protected');
  const payloadBytes = bstr(payloadRaw, 'payload');
  const signature = bstr(sigRaw, 'signature');

  let header: Cbor;
  let payload: Cbor;
  try {
    header = decodeCbor(protectedBytes);
    payload = decodeCbor(payloadBytes);
  } catch (e) {
    throw new NitroError('malformed', `Attestation parts are not valid CBOR: ${(e as Error).message}`);
  }
  if (!(header instanceof Map) || header.get(1) !== COSE_ALG_ES384) throw new NitroError('algorithm', 'Attestation is not signed with ES384.');
  if (!(payload instanceof Map)) throw new NitroError('malformed', 'Attestation payload is not a map.');

  const moduleId = payload.get('module_id');
  const digest = payload.get('digest');
  const ts = payload.get('timestamp');
  const pcrsRaw = payload.get('pcrs');
  const cabundleRaw = payload.get('cabundle');
  if (typeof moduleId !== 'string' || !moduleId) throw new NitroError('malformed', 'Attestation has no module_id.');
  if (digest !== 'SHA384') throw new NitroError('algorithm', 'Attestation PCR digest is not SHA384.');
  if (typeof ts !== 'number' || !Number.isSafeInteger(ts) || ts <= 0) throw new NitroError('malformed', 'Attestation has no valid timestamp.');
  if (!(pcrsRaw instanceof Map) || pcrsRaw.size === 0) throw new NitroError('malformed', 'Attestation has no PCRs.');
  if (!Array.isArray(cabundleRaw) || cabundleRaw.length === 0) throw new NitroError('malformed', 'Attestation has no CA bundle.');

  const pcrs = new Map<number, Uint8Array>();
  for (const [k, v] of pcrsRaw) {
    if (typeof k !== 'number' || !Number.isInteger(k) || k < 0 || k > 31) throw new NitroError('malformed', 'Attestation PCR index out of range.');
    const b = bstr(v, `pcrs[${k}]`);
    if (b.length !== 48) throw new NitroError('malformed', 'Attestation PCR is not 48 bytes.');
    pcrs.set(k, b);
  }

  // 2. The chain, from the root we pin.
  const bundle = cabundleRaw.map((c, i) => bstr(c, `cabundle[${i}]`));
  if (bytesToHex(sha256(bundle[0])) !== (check.trustedRootSha256 ?? AWS_NITRO_ROOT_G1_SHA256).toLowerCase()) {
    throw new NitroError('root', 'Attestation does not chain to the pinned AWS Nitro root.');
  }
  let certs: Certificate[];
  let leaf: Certificate;
  try {
    certs = bundle.map(parseCertificate);
    leaf = parseCertificate(bstr(payload.get('certificate'), 'certificate'));
  } catch (e) {
    if (e instanceof NitroError) throw e;
    throw new NitroError('malformed', `Attestation certificate is malformed: ${(e as Error).message}`);
  }
  if (!signedBy(certs[0], certs[0])) throw new NitroError('chain', 'Pinned root is not self-signed.');
  for (let i = 0; i < certs.length; i++) {
    if (!certs[i].isCa) throw new NitroError('chain', 'A certificate in the CA bundle is not a CA.');
    if (i > 0 && !signedBy(certs[i], certs[i - 1])) throw new NitroError('chain', 'Broken certificate chain.');
  }
  if (!signedBy(leaf, certs[certs.length - 1])) throw new NitroError('chain', 'Leaf certificate is not signed by the chain.');
  if (leaf.curve !== 'P-384') throw new NitroError('algorithm', 'Leaf key is not P-384.');

  // 1. The signature (before reading any date the payload claims) over COSE Sig_structure.
  if (signature.length !== 96) throw new NitroError('signature', 'ES384 signature is not 96 bytes.');
  const toBeSigned = encodeCbor(['Signature1', protectedBytes, new Uint8Array(0), payloadBytes]);
  const sig = { r: bytesToBigInt(signature.subarray(0, 48)), s: bytesToBigInt(signature.subarray(48)) };
  if (!verifyEcdsa('P-384', leaf.publicKey, toBeSigned, sig, 'SHA-384')) {
    throw new NitroError('signature', 'Attestation signature does not verify.');
  }

  // 3. Dates: valid when the document was made; not from the future; optionally recent.
  const timestamp = new Date(ts);
  if (timestamp.getTime() > now.getTime() + SKEW_MS) throw new NitroError('future', 'Attestation is dated in the future.');
  for (const c of [...certs, leaf]) {
    if (!validAt(c, timestamp)) throw new NitroError('expired', 'A certificate was not valid when the attestation was made.');
  }
  if (check.maxAgeMs !== undefined && now.getTime() - timestamp.getTime() > check.maxAgeMs) {
    throw new NitroError('stale', 'Attestation is older than allowed.');
  }

  // 4. What it attests.
  const pcr0 = pcrs.get(0);
  if (!pcr0 || !equalBytes(pcr0, check.expectedPcr0)) throw new NitroError('pcr0', 'Enclave PCR0 is not the pinned release.');
  const userData = optBstr(payload.get('user_data'), 'user_data');
  if (check.expectedUserData && (!userData || !equalBytes(userData, check.expectedUserData))) {
    throw new NitroError('user-data', 'Attestation does not commit to these enclave keys.');
  }
  return {
    moduleId,
    timestamp,
    pcrs,
    userData,
    publicKey: optBstr(payload.get('public_key'), 'public_key'),
    nonce: optBstr(payload.get('nonce'), 'nonce'),
    leaf,
  };
}
