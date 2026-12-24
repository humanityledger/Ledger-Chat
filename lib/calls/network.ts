/**
 * lib/calls/network.ts: noticing that a call lost its way, sooner (24 Dec 2026).
 *
 * The recovery waited for ICE to say "disconnected" and 2.5 s more. Measured in Chromium, that word came
 * 7.1 s after the other side was gone: near ten seconds of silence each time a phone went from Wi-Fi to
 * mobile data. A call is never quiet on the wire: 50 packets of voice a second, muted or not, and a check
 * of the path every 2.5 s. So silence there says it first.
 */

/** Nothing at all arrives for this long: the path is lost. Longer than the pause between two checks. */
export const STALL_MS = 3_000;
/** The same just after the device changed network, when a loss is what one expects. */
export const STALL_AFTER_CHANGE_MS = 1_200;
export const CHANGE_WINDOW_MS = 10_000;
/** An attempt nobody answered by now: the signalling socket looks open and is not (L-09). */
export const UNANSWERED_MS = 3_000;

interface StatsLike { forEach(cb: (r: any) => void): void }

/** A number that grows with anything that arrives on the connection: media, or an answer to a path check. */
export function arrivals(stats: StatsLike | null | undefined): number {
  let n = 0;
  stats?.forEach((r) => {
    if (r?.type === 'candidate-pair') n += (r.bytesReceived || 0) + (r.responsesReceived || 0) + (r.requestsReceived || 0);
  });
  return n;
}

/** How long the path has been silent. A page that was frozen starts to count again: it could not hear. */
export function createSilenceMeter(maxGapMs = 2_500) {
  let count = -1; let heardAt = 0; let readAt = 0;
  return {
    read(now: number, arrived: number): number {
      if (count < 0 || arrived !== count || now - readAt > maxGapMs) heardAt = now;
      count = arrived; readAt = now;
      return now - heardAt;
    },
  };
}

export function stallLimit(now: number, networkChangedAt: number): number {
  return networkChangedAt && now - networkChangedAt < CHANGE_WINDOW_MS ? STALL_AFTER_CHANGE_MS : STALL_MS;
}

/** Calls `then` once the connection has a path (or at once if it has one). Returns the way to stop waiting. */
export function whenUp(pc: Pick<RTCPeerConnection, 'iceConnectionState' | 'connectionState' | 'addEventListener' | 'removeEventListener'> | null | undefined, then: () => void): () => void {
  const up = () => !pc || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed' || pc.connectionState === 'connected';
  if (up()) { then(); return () => {}; }
  const stop = () => {
    pc!.removeEventListener('iceconnectionstatechange', look);
    pc!.removeEventListener('connectionstatechange', look);
  };
  const look = () => { if (up()) { stop(); then(); } };
  pc!.addEventListener('iceconnectionstatechange', look);
  pc!.addEventListener('connectionstatechange', look);
  return stop;
}

/** Tells when the device changes network: it is back online, or it goes from Wi-Fi to mobile data. */
export function onNetworkChange(cb: () => void, w: any = typeof window === 'undefined' ? null : window): () => void {
  if (!w) return () => {};
  const c = w.navigator?.connection;
  let type = c?.type;
  const changed = () => { if (c.type !== type) { type = c.type; if (type !== 'none') cb(); } };
  w.addEventListener('online', cb);
  c?.addEventListener?.('change', changed);
  return () => { w.removeEventListener('online', cb); c?.removeEventListener?.('change', changed); };
}

/** The name of one page at the signalling server. The same name and token come back to the same id. */
export function signallingToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
/** Someone else holds our id (another tab, or this one before a reload): when to ask for it again. */
export const RECLAIM_ID_MS = [90_000, 600_000];
