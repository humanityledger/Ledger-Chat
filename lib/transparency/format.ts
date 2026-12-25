/**
 * lib/transparency/format.ts: what the log of names holds, byte by byte. Shared by the server and the browser.
 *
 *   index       where a name lives in the map: scrypt of the name. Names are found by exact spelling only, so
 *               the index must not give a cheap way to list them. It makes guessing slow, not impossible.
 *   holder      a commitment to the account a name points to, or to nobody. It opens with 32 random bytes.
 *   value       version n of a name = H(value n-1, n, holder n). A name's own history is a chain: whoever knows
 *               one version can check every change since then, and no change can be left out.
 *   epoch       one entry of the log: the root of the whole map after one change.
 *   head        size and root of the log, signed by the server's transparency key (Ed25519).
 */
import { ed25519 } from '@noble/curves/ed25519';
import { scryptAsync } from '@noble/hashes/scrypt';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';

export const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;
/** A name before its first version. */
export const NO_VALUE = '0'.repeat(64);

const digest = (...lines: string[]): string => bytesToHex(sha256(utf8ToBytes(lines.join('\n'))));

export const INDEX_SALT = 'ledger-chat names index v1';
export const INDEX_COST = { N: 2 ** 14, r: 8, p: 1 } as const;
export async function nameIndex(username: string): Promise<string> {
  return bytesToHex(await scryptAsync(utf8ToBytes(username), utf8ToBytes(INDEX_SALT), { ...INDEX_COST, dkLen: 32 }));
}

export function holderCommitment(address: string | null, opening: string): string {
  if ((address !== null && !ADDRESS.test(address)) || !HEX64.test(opening)) throw new TypeError('Not a holder.');
  return digest('ledger-chat names holder v1', address ?? 'nobody', opening);
}

export const nextValue = (previous: string, version: number, holder: string): string => digest('ledger-chat names value v1', previous, String(version), holder);

export interface Epoch { seq: number; mapRoot: string; at: number }
export const epochLeaf = (e: Epoch): Uint8Array => utf8ToBytes(['ledger-chat names epoch v1', e.seq, e.mapRoot, e.at].join('\n'));

export interface Head { size: number; root: string; signedAt: number; sig: string }
const headText = (h: Omit<Head, 'sig'>): Uint8Array => utf8ToBytes(['ledger-chat names head v1', h.size, h.root, h.signedAt].join('\n'));

export function signHead(h: Omit<Head, 'sig'>, secretKey: string): Head {
  return { ...h, sig: bytesToHex(ed25519.sign(headText(h), hexToBytes(secretKey))) };
}
export const publicKeyOf = (secretKey: string): string => bytesToHex(ed25519.getPublicKey(hexToBytes(secretKey)));

export function validHead(h: unknown, publicKey: string): h is Head {
  const x = h as Head | null;
  if (!x || !Number.isSafeInteger(x.size) || x.size < 1 || !HEX64.test(x.root) || !Number.isSafeInteger(x.signedAt) || !HEX128.test(x.sig) || !HEX64.test(publicKey)) return false;
  // zip215 off: one signature, one meaning, whichever library checks it.
  try { return ed25519.verify(hexToBytes(x.sig), headText(x), hexToBytes(publicKey), { zip215: false }); } catch { return false; }
}
