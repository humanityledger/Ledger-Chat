/**
 * lib/chat/muted-list.ts: the muted chats and until when (design 053, 15 Dec 2026).
 *
 * Reads what lib/chat/mute.ts writes: `muted:<peer>` = true and, for a mute with an end,
 * `muteuntil:<peer>` = the end in ms. A mute whose end has passed is not listed (the chat list
 * sweeps it, `expiredMutes`). Pure: no storage, no React.
 */
import { muteExpired } from './mute';

export interface MutedRow { peer: string; until: number | null }

/** Muted peers with their end; "always" first, then the one that ends soonest. */
export function mutedRows(peers: Iterable<string>, untilOf: (peer: string) => unknown, now = Date.now()): MutedRow[] {
  const out: MutedRow[] = [];
  const seen = new Set<string>();
  for (const raw of peers) {
    const peer = String(raw || '').toLowerCase();
    if (!peer || seen.has(peer)) continue;
    seen.add(peer);
    const u = untilOf(peer);
    if (muteExpired(u, now)) continue;
    out.push({ peer, until: typeof u === 'number' && Number.isFinite(u) ? u : null });
  }
  return out.sort((a, b) => (a.until ?? -1) - (b.until ?? -1) || a.peer.localeCompare(b.peer));
}

export type MuteUntilLabel =
  | { key: 'Always' }
  | { key: 'Until {time}'; params: { time: string } }
  | { key: 'Until tomorrow, {time}'; params: { time: string } }
  | { key: 'Until {date}'; params: { date: string } };

const dayStart = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** How long a chat stays muted, as an English key for t(): today shows the time, tomorrow says so, later the day. */
export function muteUntilLabel(until: number | null, now = Date.now(), locale?: string): MuteUntilLabel {
  if (until === null) return { key: 'Always' };
  const time = new Date(until).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((dayStart(until) - dayStart(now)) / 86_400_000);
  if (days <= 0) return { key: 'Until {time}', params: { time } };
  if (days === 1) return { key: 'Until tomorrow, {time}', params: { time } };
  return { key: 'Until {date}', params: { date: new Date(until).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) } };
}
