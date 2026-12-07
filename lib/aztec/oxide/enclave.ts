/**
 * lib/aztec/oxide/enclave.ts — choosing an Oxide enclave, and checking its answer (prompt F2.2).
 *
 * connectEnclave runs, in order, and stops at the first doubt (nothing is sealed before it passes):
 *   1. ask the fleet for the enclave's attestation and keys;
 *   2. our own check of the Nitro document (lib/aztec/oxide/nitro.ts): AWS root, chain, signature,
 *      PCR0 = the release we pin, user_data = commitment to the keys it gave us;
 *   3. TeeRegistry.PCR0_HASH() on Ethereum = keccak256 of that same PCR0;
 *   4. TeeRegistry holds exactly these keys for this enclave's address (what Oxide's own client checks).
 *
 * enclaveSign seals a payment to the pinned key and accepts the answer only when every signature in it
 * verifies, under the pinned secp256k1 key, over what *we* computed for *our* operation
 * (lib/aztec/oxide/operation.ts). An answer about another operation, by another key, with a signature
 * missing, or not sealed at all, is refused.
 */
import { base64ToBytes, equalBytes, hexToBytes, utf8 } from './bytes';
import { encPublicKey, keysFromHex, pcr0Hash, teeAddress, userDataCommitment, type EnclaveKeys } from './enclave-keys';
import { NitroError, verifyNitroAttestation } from './nitro';
import { OperationError, answerMatches, parseSignAnswer, type OperationCommitments, type Poseidon2, type SignAnswer } from './operation';
import { sealRequest } from './transport';
import type { OxidePins } from './pins';

export type EnclaveFailure = 'down' | 'answer' | 'attestation' | 'pcr0-onchain' | 'not-registered' | 'keys-mismatch' | 'refused' | 'signature';

/** What a person reads when the second check fails. Nothing is ever sent after one of these. */
export const ENCLAVE_MESSAGES: Record<EnclaveFailure, string> = {
  down: 'The Oxide enclave did not answer. Nothing was sent.',
  answer: 'The Oxide enclave sent an answer we could not read. Nothing was sent.',
  attestation: 'The Oxide enclave could not prove which code it runs. Nothing was sent.',
  'pcr0-onchain': "The Oxide enclave does not match the code approved on Ethereum. Nothing was sent.",
  'not-registered': 'The Oxide enclave is not registered on Ethereum. Nothing was sent.',
  'keys-mismatch': 'The Oxide enclave keys do not match its registration on Ethereum. Nothing was sent.',
  refused: 'The Oxide enclave refused this payment. Nothing was sent.',
  signature: "The Oxide enclave's signature does not match this payment. Nothing was sent.",
};

export class EnclaveError extends Error {
  constructor(readonly reason: EnclaveFailure, readonly detail?: string) {
    super(ENCLAVE_MESSAGES[reason]);
    this.name = 'EnclaveError';
  }
}

/** The fleet's getAttestation answer, as Oxide's enclave returns it. */
export interface AttestationAnswer {
  attestation: string;
  userData: { publicKeyX: string; publicKeyY: string; encPubKeyX: string; encPubKeyY: string };
}

export interface Fleet {
  getAttestation(): Promise<AttestationAnswer>;
  /** Sends a request sealed to the enclave `tee` and returns its sealed answer. */
  call(tee: `0x${string}`, wire: Uint8Array): Promise<Uint8Array>;
}

/** Reads on Ethereum (lib/aztec/oxide/chain.ts implements them with viem). */
export interface ChainReads {
  pcr0Hash(teeRegistry: `0x${string}`): Promise<string>;
  /** TeeRegistry.$teeKeys(tee): four bytes32, all zero when not registered. */
  registeredKeys(teeRegistry: `0x${string}`, tee: `0x${string}`): Promise<[string, string, string, string]>;
  /** TeeRegistry.$registrationMessages(tee).index: where Aztec holds the message that registered it. */
  registrationIndex(teeRegistry: `0x${string}`, tee: `0x${string}`): Promise<bigint>;
}

export interface PinnedEnclave {
  tee: `0x${string}`;
  keys: EnclaveKeys;
  encKey: Uint8Array;
  attestedAt: Date;
  moduleId: string;
  /** Goes into the transaction: a recipient's wallet drops notes whose signer it cannot find there. */
  registrationLeafIndex: bigint;
}

export interface ConnectOptions {
  pins: Pick<OxidePins, 'releasePcr0' | 'teeRegistry'>;
  fleet: Fleet;
  chain: ChainReads;
  timeoutMs?: number;
  now?: Date;
  /** Tests only: a root other than AWS Nitro Root G1. */
  trustedRootSha256?: string;
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new Error('timeout')), ms); })]);
  } finally {
    if (t) clearTimeout(t);
  }
}

const isZero = (h: string) => /^0x0{64}$/i.test(h);

export async function connectEnclave(o: ConnectOptions): Promise<PinnedEnclave> {
  const ms = o.timeoutMs ?? 30_000;
  let answer: AttestationAnswer;
  try {
    answer = await withTimeout(o.fleet.getAttestation(), ms);
  } catch (e) {
    throw new EnclaveError('down', (e as Error)?.message);
  }
  let keys: EnclaveKeys;
  let doc: Uint8Array;
  try {
    keys = keysFromHex(answer.userData);
    doc = base64ToBytes(answer.attestation);
  } catch (e) {
    throw new EnclaveError('answer', (e as Error)?.message);
  }
  const releasePcr0 = hexToBytes(o.pins.releasePcr0);
  let checked;
  try {
    checked = verifyNitroAttestation(doc, {
      expectedPcr0: releasePcr0,
      expectedUserData: userDataCommitment(keys),
      now: o.now,
      trustedRootSha256: o.trustedRootSha256,
    });
  } catch (e) {
    throw new EnclaveError('attestation', e instanceof NitroError ? `${e.reason}: ${e.message}` : (e as Error)?.message);
  }
  let onchainPcr0: string;
  let reg: [string, string, string, string];
  let registrationLeafIndex: bigint;
  const tee = teeAddress(keys);
  try {
    [onchainPcr0, reg, registrationLeafIndex] = await withTimeout(
      Promise.all([o.chain.pcr0Hash(o.pins.teeRegistry), o.chain.registeredKeys(o.pins.teeRegistry, tee), o.chain.registrationIndex(o.pins.teeRegistry, tee)]),
      ms,
    );
  } catch (e) {
    throw new EnclaveError('down', `Ethereum read failed: ${(e as Error)?.message}`);
  }
  if (onchainPcr0.toLowerCase() !== pcr0Hash(releasePcr0)) throw new EnclaveError('pcr0-onchain');
  if (reg.every(isZero)) throw new EnclaveError('not-registered');
  const want = [keys.pubKeyX, keys.pubKeyY, keys.encPubKeyX, keys.encPubKeyY];
  if (!reg.every((h, i) => /^0x[0-9a-fA-F]{64}$/.test(h) && equalBytes(hexToBytes(h), want[i]))) throw new EnclaveError('keys-mismatch');
  return { tee, keys, encKey: encPublicKey(keys), attestedAt: checked.timestamp, moduleId: checked.moduleId, registrationLeafIndex };
}

/**
 * The fleet answers with one of its enclaves. One that is down, or so new that Ethereum does not have it yet, is no reason to
 * stop: another is asked for, and each must pass the whole check on its own. The last reason is the one the person reads.
 */
export async function connectAnyEnclave(o: ConnectOptions, tries = 3, budgetMs = 45_000): Promise<PinnedEnclave> {
  const from = Date.now();
  for (let i = 1; ; i++) {
    try {
      return await connectEnclave(o);
    } catch (e) {
      if (i >= tries || Date.now() - from > budgetMs) throw e;
    }
  }
}

export interface SignRequest {
  /** Oxide's TokenOperation as JSON text, built by the wallet from its simulation. */
  operationJson: string;
  /** The same operation as we computed it: what the enclave must have signed. */
  commitments: OperationCommitments;
  hash: Poseidon2;
}

/** The request the enclave reads once opened. It names the portal, token and registry it is for. */
export function signRequestJson(req: Pick<SignRequest, 'operationJson' | 'commitments'>): string {
  const op = JSON.parse(req.operationJson);
  if (!op || typeof op !== 'object' || Array.isArray(op)) throw new OperationError('The operation is not an object.');
  const { l1Portal, l2Token, teeRegistry } = req.commitments;
  return `{"method":"signTokenOperation","params":${req.operationJson},"link":${JSON.stringify({ l1Portal, l2Token, teeRegistry })}}`;
}

/** One request sealed to the enclave we checked, and its own verdict. What it answers is for the caller to check. */
export async function enclaveCall(enclave: PinnedEnclave, fleet: Fleet, requestJson: string, timeoutMs = 180_000): Promise<unknown> {
  const sealed = await sealRequest(enclave.encKey, utf8(requestJson));
  let sealedAnswer: Uint8Array;
  try {
    sealedAnswer = await withTimeout(fleet.call(enclave.tee, sealed.wire), timeoutMs);
  } catch (e) {
    throw new EnclaveError('down', (e as Error)?.message);
  }
  let env: { ok?: unknown; result?: unknown; error?: unknown };
  try {
    env = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await sealed.openResponse(sealedAnswer)));
  } catch (e) {
    throw new EnclaveError('answer', (e as Error)?.message);
  }
  // Sealed, so this really is the enclave's verdict and not the host's.
  if (env?.ok === false) throw new EnclaveError('refused', typeof env.error === 'string' ? env.error.slice(0, 500) : undefined);
  if (env?.ok !== true) throw new EnclaveError('answer', 'The answer says neither yes nor no.');
  return env.result;
}

export async function enclaveSign(enclave: PinnedEnclave, fleet: Fleet, req: SignRequest, timeoutMs?: number): Promise<SignAnswer> {
  const result = await enclaveCall(enclave, fleet, signRequestJson(req), timeoutMs);
  let answer: SignAnswer;
  try {
    answer = parseSignAnswer(result);
  } catch (e) {
    throw new EnclaveError('answer', (e as Error)?.message);
  }
  if (!(await answerMatches(enclave.keys, req.commitments, answer, req.hash))) throw new EnclaveError('signature');
  return answer;
}
