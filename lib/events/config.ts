/**
 * lib/events/config.ts — timings of the server event channel (phase 3, 2 Dec 2026), shared by the
 * route, the browser client and the tests (docs/SCALABILITY_PLAN.md §7).
 */

/** The server sends `event: ping` this often. */
export const PING_MS = 25_000;
/** A tab that heard nothing (not even a ping) for this long treats the stream as dead. */
export const STALE_AFTER_MS = 70_000;
/** The server closes a stream after about this long (±20 %); the tab reconnects at once. */
export const ROTATE_MS = 10 * 60_000;
/** The same kind twice within this window reaches a tab once. */
export const COALESCE_MS = 1_000;
/** Reconnect delays after a failed stream: 15 s, 30 s, 1 min, 2 min, then every 5 min. */
export const RECONNECT_MS = [15_000, 30_000, 60_000, 120_000, 300_000] as const;

/**
 * While the stream is live, background polls still run this rarely, as a safety net for an event
 * that did not arrive. The device-key check stays tighter: someone may be waiting with a new phone.
 */
export const LIVE_FALLBACK_MS = {
  devkey: 5 * 60_000,
  settings: 10 * 60_000,
  contacts: 10 * 60_000,
  inbox: 10 * 60_000,
  welcome: 5 * 60_000,
} as const;
