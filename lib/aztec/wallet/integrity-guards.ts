/**
 * lib/aztec/wallet/integrity-guards.ts: two fail-closed checks made right before value moves
 * (4 Dec 2026).
 *
 * 1. Same network as when the wallet opened. The wallet checks the node's identity (L1 chain id,
 *    rollup version) once when it opens (client.ts, identifyNode). A node can be swapped behind the
 *    same URL, a relay can fail over, Aztec can move to a new rollup: a proof made for another
 *    network would at best fail and at worst move value where it was not meant to. So every
 *    transaction reads the node identity again and stops, before any proof, if it changed.
 * 2. Fetched contract descriptions match their pin. An artifact that the app fetches at run time
 *    (the PortalToken description) is hashed on the device and refused unless its SHA-256 equals
 *    the one committed in lib/aztec/artifact-pins.ts. Bundled artifacts are part of the signed
 *    build; a fetched one is not, so it is checked here.
 *
 * Pure where possible, so the tests exercise the same code.
 */
import { AZTEC_ARTIFACT_PINS } from '../artifact-pins';
import { networkTagOf } from '../peer-binding';

export const NETWORK_CHANGED_MESSAGE =
  'The Aztec node now answers for a different network than when your private wallet opened. Nothing was proved or sent. Close the wallet and open it again.';

/** Null when the node is still the network the wallet opened on; otherwise the reason to stop. */
export function networkChangeProblem(openedTag: string | undefined, info: { l1ChainId: number | bigint | string; rollupVersion?: number | bigint | string } | null | undefined): string | null {
  if (!openedTag) return 'Open your private wallet first.';
  if (!info || info.l1ChainId === undefined || info.l1ChainId === null) return NETWORK_CHANGED_MESSAGE;
  return networkTagOf(info) === openedTag ? null : NETWORK_CHANGED_MESSAGE;
}

/** Lower-case hex SHA-256 of the exact bytes received. */
export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const d = await globalThis.crypto.subtle.digest('SHA-256', view as unknown as ArrayBuffer);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Parses a fetched artifact only if its bytes hash to the committed pin of `contract`.
 * No pin, or another hash: refused. Never falls back to the unpinned bytes.
 */
export async function pinnedArtifactJson(contract: string, bytes: ArrayBuffer | Uint8Array): Promise<unknown> {
  const pin = AZTEC_ARTIFACT_PINS.find((p) => p.contract === contract);
  if (!pin) throw new Error(`No pinned artifact for ${contract}. Nothing was proved or sent.`);
  const got = await sha256Hex(bytes);
  if (got !== pin.sha256) throw new Error(`The ${contract} contract description does not match this build (sha256 ${got.slice(0, 12)}…, expected ${pin.sha256.slice(0, 12)}…). Nothing was proved or sent.`);
  return JSON.parse(new TextDecoder().decode(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)));
}
