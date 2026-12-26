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

/**
 * How long to wait before going back to the signalling server after losing it for the `losses`-th time
 * in a row (1-based), 26 Dec 2026.
 *
 * It was 1.5 s for everyone, for ever. When the server restarts it leaves everyone at the same instant, so
 * everyone came back in the same second, each with two more requests to our site; and with the server down,
 * or the phone without a network, each app tried again every 2 s until it was closed. Now the returns are
 * spread out and get rarer. Nobody waits for this to call or to answer: both ask for a connection at once
 * (peerSoon in LedgerChatV2), and a call rings by its message whether or not this socket is open.
 *
 * `ownNetwork`: this device has just changed network, so the loss is its own and nobody shares it.
 */
export const SIGNALLING_RETRY_MS = [8_000, 15_000, 30_000, 60_000] as const;
export function signallingRetryMs(o: { losses: number; ownNetwork?: boolean }, random: () => number = Math.random): number {
  const n = Math.max(1, Math.floor(o.losses) || 1);
  if (o.ownNetwork && n <= 3) return Math.round(300 + random() * 700);
  const middle = SIGNALLING_RETRY_MS[Math.min(n, SIGNALLING_RETRY_MS.length) - 1];
  return Math.round(middle * (0.1 + random() * 1.8)); // from a tenth of it to almost twice
}

/**
 * PeerJS tells the server "still here" every 5 s by default. For 100,000 people that is 20,000 messages a
 * second that say nothing, and on a phone it keeps the radio awake. The server drops a silent socket after
 * a minute; this is less than half of it.
 */
export const SIGNALLING_PING_MS = 25_000;

/** Runs `then` after `ms`, or as soon as a device without a network has one again. Returns how to stop it. */
export function afterWait(ms: number, then: () => void, env: { onLine: boolean; on: (f: () => void) => () => void; random?: () => number } = browserNetwork()): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let off: (() => void) | null = null;
  const stop = () => { if (timer) clearTimeout(timer); timer = null; off?.(); off = null; };
  const run = () => { stop(); then(); };
  if (env.onLine) { timer = setTimeout(run, ms); return stop; }
  // Without a network there is nothing to try. "online" is a hint some systems never send, so a minute is the most.
  timer = setTimeout(run, 60_000);
  off = env.on(() => { if (timer) clearTimeout(timer); timer = setTimeout(run, 300 + (env.random ?? Math.random)() * 700); });
  return stop;
}
function browserNetwork() {
  return {
    onLine: typeof navigator === 'undefined' || navigator.onLine !== false,
    on: (f: () => void) => { window.addEventListener('online', f); return () => window.removeEventListener('online', f); },
  };
}
