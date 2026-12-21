/**
 * lib/calls/finish.ts — how a call that ends is recorded (T3, prompt "100 errores nuevos",
 * 18 Dec 2026). One rule for every path that ends a call: the hang-up button, a hang-up or decline
 * over PeerJS, and one over XMTP.
 */

export type CallPhase = 'idle' | 'calling' | 'ringing' | 'connecting' | 'active' | string;
export type CallRecordStatus = 'answered' | 'missed' | 'declined';

/**
 * L12: 'connecting' comes after the answer (media is being set up), so a call hung up there was
 * answered, for 0 seconds. It used to be recorded as missed.
 */
export function wasAnswered(phase: CallPhase): boolean {
  return phase === 'active' || phase === 'connecting';
}

export function callRecordStatus(phase: CallPhase, opts: { declined?: boolean; isCaller?: boolean } = {}): CallRecordStatus {
  if (wasAnswered(phase)) return 'answered';
  return opts.declined && opts.isCaller ? 'declined' : 'missed';
}

/** A monotonic clock in ms (performance.now), or Date.now where there is none. */
export function monotonicMs(): number {
  try { if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now(); } catch { /* fall back */ }
  return Date.now();
}

/**
 * L30: a call's length from a monotonic clock. A change of the system time during the call (DST,
 * a sync with the network) used to change the length stored and shown.
 */
export function callDurationSeconds(startedMonoMs: number | null | undefined, nowMonoMs = monotonicMs()): number {
  if (startedMonoMs == null || !Number.isFinite(startedMonoMs)) return 0;
  return Math.max(0, Math.round((nowMonoMs - startedMonoMs) / 1000));
}
