/**
 * lib/sync/telemetry-codes.ts — the only things a browser may report about multi-device sync
 * (2 Dec 2026). Each report is one code: an event and a time bucket. No account, address, inbox,
 * installation, conversation or message id, and no exact timing, so a report cannot be tied to a
 * person or a chat. The server counts codes per hour (lib/ops/counters.ts, group "sync") and the
 * status page derives p50/p95 from the buckets.
 */

/**
 * Upper bounds of the time buckets, in milliseconds. The last bucket is open.
 * 2 Dec 2026: lt8s added, the closure plan's target for "every chat on a new device"
 * (docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md §4); lt10s now means 8–10 s.
 */
export const SYNC_BUCKETS = [
  ['lt2s', 2_000],
  ['lt8s', 8_000],
  ['lt10s', 10_000],
  ['lt30s', 30_000],
  ['lt120s', 120_000],
  ['ge120s', Infinity],
] as const;

export type SyncBucket = (typeof SYNC_BUCKETS)[number][0];

/**
 * boot   — a new device finished opening DMs with the people on its contact list;
 * full   — time from sign-in until every conversation holds every device of the person;
 * history — a native XMTP history request (SDK with sendSyncRequest only, behind a flag).
 * join   — 2 Dec 2026: a device that opened an encrypted community channel it was not in yet, from
 *          the first "not added yet" until it could read and send (components/communities/CommunityReader.tsx).
 */
export const SYNC_TIMED_EVENTS = ['boot', 'full', 'join'] as const;
/**
 * Plain codes (no time). 2 Dec 2026 additions:
 *   history_pulled / history_none — a new device processed a history archive / none was available yet;
 *   sdk_native        — this client's SDK has native history sync (rollout of PR-1);
 *   installations_revoked — the inbox was at XMTP's installation limit and old ones were revoked;
 *   events_live / events_fallback — the server event channel (SSE) is connected / fell back to polling.
 *   join_stuck — a device has waited 2 minutes for a community channel (nobody who can add it is open);
 *   devices_announced — a device told the person's other devices that it connected (once per installation);
 *   devices_heard — an open device heard that another device of the person connected (compare with
 *                   devices_announced: a low ratio means the other devices are rarely open);
 *   join_outside — every device that answered a waiting device is not in that channel either;
 *   join_recreated — an owner or admin recreated such a channel from the access card;
 *   join_ask_failed — a waiting device's request (welcome-queue) was not taken: rate limit, server
 *                     error or no network. Reported at most once per wait.
 * 23 Dec 2026, history relay between the person's own devices (lib/sync/history-relay.ts):
 *   devhist_requested — a device asked its other devices for the history;
 *   devhist_answered  — an open device sent its history to another device of the person;
 *   devhist_restored  — a device saved messages it did not have from such an answer;
 *   devhist_complete  — a device received every chunk of an answer (its history is in).
 */
export const SYNC_PLAIN_CODES = [
  'cover_missing', 'cover_signal', 'history_sent', 'history_unsupported', 'history_failed',
  'history_pulled', 'history_none', 'sdk_native', 'installations_revoked', 'events_live', 'events_fallback',
  'join_stuck', 'devices_announced', 'devices_heard', 'join_ask_failed', 'join_outside', 'join_recreated',
  'devhist_requested', 'devhist_answered', 'devhist_restored', 'devhist_complete',
] as const;

export const SYNC_CODES: readonly string[] = [
  ...SYNC_TIMED_EVENTS.flatMap((e) => SYNC_BUCKETS.map(([b]) => `${e}_${b}`)),
  ...SYNC_PLAIN_CODES,
];

export function syncBucket(ms: number): SyncBucket {
  const v = Number.isFinite(ms) && ms >= 0 ? ms : Infinity;
  for (const [name, max] of SYNC_BUCKETS) if (v < max) return name;
  return 'ge120s';
}

export function isSyncCode(code: unknown): code is string {
  return typeof code === 'string' && SYNC_CODES.includes(code);
}

/**
 * The bucket that holds the p-th percentile (0..1) of one timed event, from hourly counts, or null
 * when nothing was reported. Buckets, not milliseconds: "p95 under 30 s" is what the plan promises.
 */
export function bucketPercentile(counts: Record<string, number>, event: (typeof SYNC_TIMED_EVENTS)[number], p: number): SyncBucket | null {
  const per = SYNC_BUCKETS.map(([b]) => [b, Math.max(0, Number(counts[`${event}_${b}`]) || 0)] as const);
  const total = per.reduce((s, [, n]) => s + n, 0);
  if (!total) return null;
  const want = Math.min(1, Math.max(0, p)) * total;
  let run = 0;
  for (const [b, n] of per) {
    run += n;
    if (run >= want && n > 0) return b;
  }
  return per[per.length - 1][0];
}
