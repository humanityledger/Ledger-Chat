/**
 * lib/aztec/oxide/fleet.ts — the HTTP side of talking to Oxide's enclaves.
 *
 * Wire format, read from Oxide's `oxide-client/src/enclave_transport.ts`, `oxide-lib/src/codec.ts` and
 * `framing.ts` (zkmoney-public d3b7ea0): one POST whose body and answer are each [4-byte big-endian
 * length][JSON]. `getAttestation` goes in the clear, since its answer is public and is checked before
 * anything is sealed. Everything else is `{"method":"encrypted","payload":base64}`, and the answer
 * `{"ok":true,"ciphertext":base64}`. The header `x-oxide-tee` names the enclave the request was sealed
 * to; without it the router picks one.
 *
 * Nothing here is trusted. The host controls every byte outside the sealed part, so an unsealed
 * "answer" or "error" to a sealed request only means that the enclave did not answer.
 */
import { base64ToBytes, bytesToBase64, concatBytes, utf8 } from './bytes';
import type { AttestationAnswer, Fleet } from './enclave';

export const TEE_HEADER = 'x-oxide-tee';
/** Oxide's own limit for one message. */
export const MAX_MESSAGE_BYTES = 9 * 1024 * 1024;
/** Oxide's own defaults: signing a large payment takes the enclave tens of seconds. */
export const ATTESTATION_TIMEOUT_MS = 30_000;
export const OPERATION_TIMEOUT_MS = 180_000;

export function frame(json: string): Uint8Array {
  const body = utf8(json);
  if (body.length > MAX_MESSAGE_BYTES) throw new Error('The request is larger than an enclave accepts.');
  const n = body.length;
  return concatBytes(Uint8Array.of((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff), body);
}

/** The JSON of exactly one frame; a short, long or oversized body is refused. */
export function unframe(b: Uint8Array): unknown {
  if (b.length < 4) throw new Error('The answer has no complete frame.');
  const n = new DataView(b.buffer, b.byteOffset, 4).getUint32(0);
  if (n > MAX_MESSAGE_BYTES) throw new Error('The answer is larger than allowed.');
  if (b.length !== 4 + n) throw new Error('The answer is not exactly one frame.');
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(4)));
}

export interface FleetOptions {
  fetch?: typeof fetch;
  attestationMs?: number;
  operationMs?: number;
}

export function httpFleet(url: string, o: FleetOptions = {}): Fleet {
  if (!url.startsWith('https://')) throw new Error('The enclave address must use https.');
  const post = async (json: string, timeoutMs: number, tee?: string): Promise<Record<string, unknown>> => {
    const res = await (o.fetch ?? fetch)(url, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream', ...(tee ? { [TEE_HEADER]: tee } : {}) },
      body: frame(json) as BodyInit,
      // No cookies, no page address, no following a redirect to another host.
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`The enclave address answered HTTP ${res.status}.`);
    const env = unframe(new Uint8Array(await res.arrayBuffer()));
    if (!env || typeof env !== 'object' || Array.isArray(env)) throw new Error('The answer is not an object.');
    return env as Record<string, unknown>;
  };
  return {
    async getAttestation() {
      const env = await post('{"method":"getAttestation"}', o.attestationMs ?? ATTESTATION_TIMEOUT_MS);
      if (env.ok !== true || !env.result || typeof env.result !== 'object') throw new Error('The enclave gave no attestation.');
      return env.result as AttestationAnswer;
    },
    async call(tee, wire) {
      const env = await post(JSON.stringify({ method: 'encrypted', payload: bytesToBase64(wire) }), o.operationMs ?? OPERATION_TIMEOUT_MS, tee);
      if (env.ok !== true || typeof env.ciphertext !== 'string') throw new Error('The host answered instead of the enclave.');
      return base64ToBytes(env.ciphertext);
    },
  };
}
