/**
 * lib/aztec/oxide/transport.ts — how a request reaches an Oxide enclave and how its answer comes back.
 *
 * Wire format, read from Oxide's `oxide-lib-tee/src/encryption.ts` (zkmoney-public, MIT) and
 * implemented here on lib/aztec/oxide/hpke.ts:
 *   request  = enc (65 bytes) ‖ HPKE-seal(info = "", aad, plaintext), sealed to the enclave's P-256 key;
 *   aad      = "oxide-tee/v1/req", or "oxide-tee/v1/req-domain" ‖ portal domain when one is disclosed;
 *   response = AES-128-GCM(key = HPKE-export("oxide-tee/v1/response", 16), nonce = 12 zero bytes,
 *              aad = "oxide-tee/v1/resp").
 * The response key exists only in this request's context, so only the enclave that opened the request
 * can answer it, and an answer cannot be replayed onto another request.
 */
import { concatBytes, hexToBytes, utf8 } from './bytes';
import { aesGcmOpen, exportSecret, sealWith, setupBaseS } from './hpke';

const REQ_AAD = utf8('oxide-tee/v1/req');
const REQ_AAD_DOMAIN = utf8('oxide-tee/v1/req-domain');
const RESP_EXPORT = utf8('oxide-tee/v1/response');
const RESP_AAD = utf8('oxide-tee/v1/resp');
const RESP_NONCE = new Uint8Array(12);

/** The portal an operation is for, as the enclave binds it. */
export interface PortalDomain {
  l1Portal: string;
  l2Token: string;
  teeRegistry: string;
  l1ChainId: bigint;
  rollupVersion: bigint;
}

const u64 = (v: bigint) => {
  if (v < 0n || v >= 1n << 64n) throw new Error('Value does not fit in 64 bits.');
  const out = new Uint8Array(8);
  for (let i = 7, x = v; i >= 0; i--, x >>= 8n) out[i] = Number(x & 0xffn);
  return out;
};

const fixed = (hex: string, len: number, what: string) => {
  const b = hexToBytes(hex);
  if (b.length !== len) throw new Error(`${what} must be ${len} bytes.`);
  return b;
};

/** l1Portal (20) ‖ l2Token (32) ‖ teeRegistry (20) ‖ l1ChainId (8) ‖ rollupVersion (8), big-endian. */
export function domainBytes(d: PortalDomain): Uint8Array {
  return concatBytes(fixed(d.l1Portal, 20, 'l1Portal'), fixed(d.l2Token, 32, 'l2Token'), fixed(d.teeRegistry, 20, 'teeRegistry'), u64(d.l1ChainId), u64(d.rollupVersion));
}

export interface SealedRequest {
  wire: Uint8Array;
  openResponse: (ciphertext: Uint8Array) => Promise<Uint8Array>;
}

export async function sealRequest(enclaveEncKey: Uint8Array, plaintext: Uint8Array, domain?: PortalDomain): Promise<SealedRequest> {
  const ctx = setupBaseS(enclaveEncKey);
  const aad = domain ? concatBytes(REQ_AAD_DOMAIN, domainBytes(domain)) : REQ_AAD;
  const ct = await sealWith(ctx, aad, plaintext);
  const responseKey = exportSecret(ctx, RESP_EXPORT, 16);
  return {
    wire: concatBytes(ctx.enc, ct),
    openResponse: (c) => aesGcmOpen(responseKey, RESP_NONCE, RESP_AAD, c),
  };
}

/** For tests and an enclave double: the request's aad, and the response key from a recipient context. */
export const TRANSPORT_LABELS = { REQ_AAD, REQ_AAD_DOMAIN, RESP_EXPORT, RESP_AAD, RESP_NONCE } as const;

