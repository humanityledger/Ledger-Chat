/**
 * lib/transparency/device.ts (browser): what this device remembers of the log of names, and the check every
 * answer about a username goes through before a chat opens.
 *
 * NEXT_PUBLIC_NAMES_LOG_KEY (the public half) is part of the app's own code. Empty: nothing is checked, as
 * before. With it, an answer without a valid proof opens nothing: fail closed.
 */
import { checkName, type Checked, type Known } from './check';
import { validHead, type Head } from './format';

export const KEY = () => (process.env.NEXT_PUBLIC_NAMES_LOG_KEY || '').trim();
export const namesAreChecked = (): boolean => KEY() !== '';
/** Names remembered: the ones used last. Forgetting one only means starting again from what the log says today. */
const MAX_NAMES = 500;

interface Memory { seen: Head | null; names: Record<string, Known> }
/** Under the key of the log: another key is another log, with nothing seen yet. */
const place = () => `hl.names.v1.${KEY().slice(0, 16)}`;
function read(): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(place()) || 'null');
    if (m && typeof m === 'object' && m.names && typeof m.names === 'object') return { seen: validHead(m.seen, KEY()) ? m.seen : null, names: m.names };
  } catch { /* no storage, or not ours: nothing seen */ }
  return { seen: null, names: {} };
}
function write(username: string, r: Extract<Checked, { ok: true }>): void {
  // Read again: two answers may arrive in any order, and the longer log is the one to remember.
  const m = read();
  const names = Object.entries(m.names).filter(([n]) => n !== username).slice(-(MAX_NAMES - 1));
  const before = m.names[username];
  const known = before && r.known && before.version > r.known.version ? before : r.known;
  if (known) names.push([username, known]);
  try { localStorage.setItem(place(), JSON.stringify({ seen: m.seen && m.seen.size > r.head.size ? m.seen : r.head, names: Object.fromEntries(names) })); } catch { /* full: nothing remembered this time */ }
}

/** The newest state of the log that this device has seen, as the server signed it. */
export const headSeen = (): Head | null => read().seen;
/** A longer log, shown to continue the one seen here (gossip.ts). From now on the server has to continue it too. */
export function rememberHead(h: Head): void {
  const m = read();
  if (m.seen && m.seen.size >= h.size) return;
  try { localStorage.setItem(place(), JSON.stringify({ ...m, seen: h })); } catch { /* full */ }
}

export interface Ask { from: number | null; since: number | null; confirm(answer: { address: string | null; proof?: unknown }, me?: string | null): Promise<Extract<Checked, { ok: true }>> }

export class NameNotProved extends Error {
  constructor(readonly why: string) {
    super('This username could not be checked, so nothing was opened. Try again in a while.');
    this.name = 'NameNotProved';
  }
}

/** What to ask the server for one name, and how to read what it says. null while names are not checked. */
export function askAbout(username: string): Ask | null {
  if (!namesAreChecked()) return null;
  const { seen, names } = read();
  const known = Object.prototype.hasOwnProperty.call(names, username) ? names[username] : null;
  return {
    from: seen?.size ?? null,
    since: known?.version ?? null,
    async confirm(answer, me = null) {
      const r = await checkName(answer.proof, { username, publicKey: KEY(), now: Date.now(), seen, known, me: me?.toLowerCase() ?? null });
      if (!r.ok) throw new NameNotProved(r.why);
      // The address on the screen and the address in the log are the same one, or nothing opens.
      if (r.address !== (answer.address?.toLowerCase() ?? null)) throw new NameNotProved('address');
      write(username, r);
      return r;
    },
  };
}
