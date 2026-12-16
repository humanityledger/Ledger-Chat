/**
 * Design 212 (16 Dec 2026): "Last accesses", the devices of your account by when each was last
 * active. It reads the same answer as Linked devices (GET /api/auth/link?devices=1); nothing new is
 * stored or sent.
 *
 * What "last active" is, from the code: lastSeenAt in lib/auth/linkedDevices.ts, which touchDevice
 * moves (at most once a minute) when a linked computer lists your devices or asks your phone for a
 * signature (app/api/auth/link/route.ts). The device you are using is "now". There is no log of
 * places, IP addresses or earlier sign-ins, so the screen shows none.
 */

export interface AccessDevice {
  id: string;
  label: string;
  createdAt: number;
  lastSeenAt: number;
  current: boolean;
}

export interface AccessRow {
  /** 'this' for the device that holds the account (it is not in the linked list). */
  id: string;
  kind: 'holder' | 'linked';
  /** The computer's name; null for the device that holds the account (the screen names it). */
  label: string | null;
  /** The device you are using now. */
  current: boolean;
  /** Last active (ms); null when the server gave no usable time. */
  at: number | null;
}

const time = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null);

export function accessRows(data: { primary: boolean; devices: readonly AccessDevice[] } | null | undefined, now: number): AccessRow[] {
  if (!data) return [];
  const rows: AccessRow[] = [];
  if (data.primary) rows.push({ id: 'this', kind: 'holder', label: null, current: true, at: now });
  const linked = (Array.isArray(data.devices) ? data.devices : [])
    .filter((d) => d && typeof d.id === 'string' && d.id)
    .map<AccessRow>((d) => ({ id: d.id, kind: 'linked', label: String(d.label || ''), current: !!d.current, at: d.current ? now : time(d.lastSeenAt) }));
  // The device in your hand first, then the most recent; a device without a time goes last.
  linked.sort((a, b) => Number(b.current) - Number(a.current) || (b.at ?? -1) - (a.at ?? -1) || a.id.localeCompare(b.id));
  return rows.concat(linked);
}

/** "just now", "{n} min ago", "{n} h ago" or the date: the same words as Linked devices. */
export function whenLabel(ts: number, now: number): { key: 'just now' | '{n} min ago' | '{n} h ago'; n?: number } | { date: number } {
  const d = Math.max(0, now - ts);
  if (d < 90_000) return { key: 'just now' };
  if (d < 3_600_000) return { key: '{n} min ago', n: Math.round(d / 60_000) };
  if (d < 86_400_000) return { key: '{n} h ago', n: Math.round(d / 3_600_000) };
  return { date: ts };
}
