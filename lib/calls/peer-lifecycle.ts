/**
 * lib/calls/peer-lifecycle.ts — when the PeerJS connection is built again (L04, L05, L06, L07 of the
 * 18 Dec 2026 prompt). Pure, so each rule is tested.
 */

export type IcePolicy = 'all' | 'relay';

/** "Hide my IP address in calls" on: only relay candidates are offered. */
export function wantedIcePolicy(masking: unknown): IcePolicy {
  return masking === true ? 'relay' : 'all';
}

/**
 * L04: the PeerJS connection must be built again when the policy it was built with is not the one
 * the setting asks for, as soon as no call is running. The previous rule compared the setting with
 * its own last value and forgot a change made during a call: the IP kept leaking after it.
 */
export function peerNeedsRebuild(o: { want: IcePolicy; built: IcePolicy | null; callState: string; hasPeer: boolean }): boolean {
  return o.hasPeer && o.callState === 'idle' && o.built !== null && o.built !== o.want;
}

/**
 * L06: a PeerJS error that rebuilds the connection only outside a call. Destroying the peer during a
 * call closes the call's media connections; `unavailable-id` (a reconnect while the server still holds
 * the old session) used to do exactly that.
 */
export function reinitOnError(errType: unknown, callState: string): boolean {
  const rebuilds = errType === 'unavailable-id' || errType === 'network' || errType === 'server-error' || errType === 'socket-error' || errType === 'socket-closed';
  return rebuilds && callState === 'idle';
}

/** L07: how long to wait before trying to load PeerJS again after the n-th failure (1-based). */
export const PEER_INIT_RETRY_MS = [1_000, 5_000, 30_000] as const;
export function peerInitRetryDelay(failures: number): number {
  const i = Math.min(Math.max(1, Math.floor(failures)), PEER_INIT_RETRY_MS.length) - 1;
  return PEER_INIT_RETRY_MS[i];
}

/**
 * L05: a peer destroyed on purpose (a rebuild, a policy change, leaving the page) is marked first, so
 * its own 'close' event does not schedule a second rebuild on top of the one already under way.
 */
const INTENTIONAL = Symbol.for('hl.peer.intentional-destroy');
export function destroyPeerOnPurpose(peer: { destroy?: () => void } | null | undefined): void {
  if (!peer) return;
  try { (peer as any)[INTENTIONAL] = true; } catch { /* frozen object: the close handler rebuilds once more */ }
  try { peer.destroy?.(); } catch { /* already gone */ }
}
export function destroyedOnPurpose(peer: unknown): boolean {
  return !!peer && (peer as any)[INTENTIONAL] === true;
}
