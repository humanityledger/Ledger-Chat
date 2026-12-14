/**
 * lib/chat/mute.ts: how long a chat stays muted (designs 116 and 053, 14 Dec 2026).
 *
 * A muted chat keeps `muted:<peer>` = true in the device store (lib/sync/deviceState.ts), as
 * before, so every reader that checks `ledger_muted_<peer>` still works. A mute with an end also
 * keeps `muteuntil:<peer>` = the end in ms; when that time passes, the chat sweeps it (unmutes).
 * "Always" keeps no end, which is how every mute made before this behaves.
 *
 * Pure: no storage, no React.
 */

export type MuteChoice = '8h' | '1w' | 'always';

export const MUTE_CHOICES: ReadonlyArray<{ value: MuteChoice; label: string }> = [
  { value: '8h', label: '8 hours' },
  { value: '1w', label: '1 week' },
  { value: 'always', label: 'Always' },
];

const HOUR = 3_600_000;

/** When a mute of this choice ends, or null for always. */
export function muteEnd(choice: MuteChoice, now = Date.now()): number | null {
  if (choice === '8h') return now + 8 * HOUR;
  if (choice === '1w') return now + 7 * 24 * HOUR;
  return null;
}

/** A stored end that has passed: the mute is over. Anything that is not a number means "always". */
export function muteExpired(until: unknown, now = Date.now()): boolean {
  return typeof until === 'number' && Number.isFinite(until) && until <= now;
}

/** Peers whose mute has ended, from muted peers and their stored ends. */
export function expiredMutes(muted: Iterable<string>, untilOf: (peer: string) => unknown, now = Date.now()): string[] {
  const out: string[] = [];
  for (const p of muted) if (muteExpired(untilOf(p), now)) out.push(p);
  return out;
}
