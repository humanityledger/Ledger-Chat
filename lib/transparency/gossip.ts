/**
 * lib/transparency/gossip.ts (browser): two people compare what the server showed them about the log of names,
 * inside their own encrypted chat, where the server cannot see it or change it.
 *
 * A server could keep one history of the names for one person and another for everybody else. Each of them would
 * check perfectly alone. So now and then a chat carries, hidden, the last signed state (head) its device saw. The other
 * device holds it against its own: the shorter log has to be the start of the longer one. If it is not, there are
 * two states with the server's own signature that cannot both be true: that is the evidence, and it is kept.
 */
import { runGroupSerial } from '@/lib/xmtp/groups';
import { headSeen, KEY, namesAreChecked, rememberHead } from './device';
import { validHead, type Head } from './format';
import { verifyConsistency } from './log';

/** Every client hides and skips what starts with __SIGNAL_, also the versions from before this one. */
export const HEAD_SIGNAL = '__SIGNAL_NAMES_HEAD_V1__';
/** To one person once a week, and to four people a day: enough for a lie to travel, and hardly any message. */
export const AGAIN_MS = 7 * 86_400_000;
export const A_DAY = 4;
/** A state that the server never lets us compare is said too: silence would be the way to hide the other history. */
export const TRIES = 5;
export const PATIENCE_MS = 3 * 86_400_000;
const MAX_WAITING = 20;

export type Finding = { kind: 'two-histories' | 'no-answer'; from: string; mine: Head; theirs: Head; at: number };
interface Waiting { from: string; head: Head; since: number; tries: number }
interface Kept { told: Record<string, number>; waiting: Waiting[]; findings: Finding[] }
const place = () => `hl.names.talk.v1.${KEY().slice(0, 16)}`;
function read(): Kept {
  try { const k = JSON.parse(localStorage.getItem(place()) || 'null'); if (k && typeof k === 'object') return { told: k.told ?? {}, waiting: k.waiting ?? [], findings: k.findings ?? [] }; } catch { /* nothing kept */ }
  return { told: {}, waiting: [], findings: [] };
}
const write = (k: Kept): void => { try { localStorage.setItem(place(), JSON.stringify(k)); } catch { /* full */ } };

export const packHead = (h: Head): string => HEAD_SIGNAL + JSON.stringify([h.size, h.root, h.signedAt, h.sig]);
/** Only what our server signed. Anything else, from anybody, is nothing. */
export function unpackHead(content: unknown): Head | null {
  if (typeof content !== 'string' || !content.startsWith(HEAD_SIGNAL) || content.length > 400) return null;
  try {
    const [size, root, signedAt, sig] = JSON.parse(content.slice(HEAD_SIGNAL.length));
    const h = { size, root, signedAt, sig };
    return validHead(h, KEY()) ? h : null;
  } catch { return null; }
}

/** The proof for two sizes, or null when the server did not give one. */
export type AskProof = (from: number, to: number) => Promise<unknown | null>;
const askServer: AskProof = async (from, to) => {
  const r = await fetch(`/api/transparency/consistency?from=${from}&to=${to}`, { cache: 'no-store' });
  return r.ok ? (await r.json()).proof ?? null : null;
};

/** One log, or two? 'later' when nobody can say yet. */
export async function compareHeads(a: Head, b: Head, ask: AskProof = askServer): Promise<'one' | 'two' | 'later'> {
  const [short, long] = a.size <= b.size ? [a, b] : [b, a];
  if (short.size === long.size) return short.root === long.root ? 'one' : 'two';
  const proof = await ask(short.size, long.size).catch(() => null);
  if (proof === null) return 'later';
  // A true pair always has a proof. One that does not hold may still be a fault on the way, so it is asked again.
  return verifyConsistency(short.size, short.root, long.size, long.root, proof) ? 'one' : 'later';
}

let busy: Promise<unknown> = Promise.resolve();
/** Holds what is waiting against what this device saw. Gives what was found now, for the screen to say. */
export function review(now = Date.now(), ask: AskProof = askServer): Promise<Finding[]> {
  const run = busy.catch(() => undefined).then(async () => {
    const found: Finding[] = [];
    const rest: Waiting[] = [];
    const start = read();
    for (const w of start.waiting) {
      const mine = headSeen();
      // Nothing seen here yet: what a contact saw is where this device starts, and the server has to continue it.
      const said = mine ? await compareHeads(mine, w.head, ask) : 'one';
      if (said === 'one') { rememberHead(w.head); continue; }
      const tries = w.tries + 1;
      if (said === 'two') found.push({ kind: 'two-histories', from: w.from, mine: mine!, theirs: w.head, at: now });
      else if (tries >= TRIES && now - w.since >= PATIENCE_MS) found.push({ kind: 'no-answer', from: w.from, mine: mine!, theirs: w.head, at: now });
      else rest.push({ ...w, tries });
    }
    const k = read();
    // What arrived while this was asking stays for the next time.
    const seen = new Set(start.waiting.map((w) => w.head.sig));
    write({ ...k, waiting: [...rest, ...k.waiting.filter((w) => !seen.has(w.head.sig))].slice(-MAX_WAITING), findings: [...k.findings, ...found].slice(-10) });
    return found;
  });
  busy = run;
  return run;
}

/** A hidden message arrived. `from`: the inbox that wrote it. */
export function hearHead(from: string, content: unknown, now = Date.now()): boolean {
  if (!namesAreChecked()) return false;
  const head = unpackHead(content);
  if (!head) return false;
  const k = read();
  // One for each person, the newest: nobody can fill the list for the others.
  const others = k.waiting.filter((w) => w.from !== from);
  const same = k.waiting.find((w) => w.from === from);
  if (same && same.head.size >= head.size) return false;
  // The first one keeps its date: a server that answers nobody cannot start the wait again with each new state.
  write({ ...k, waiting: [...others, { from, head, since: same?.since ?? now, tries: same?.tries ?? 0 }].slice(-MAX_WAITING) });
  return true;
}

/**
 * A chat was opened. What they said while this was closed is heard, and, if I have written to them and it is time,
 * they are told what this device saw. Gives whether something was sent.
 */
export async function chatOpened(client: any, inbox: string, now = Date.now()): Promise<boolean> {
  const them = inbox.toLowerCase();
  const me = String(client?.inboxId ?? '').toLowerCase();
  if (!namesAreChecked() || !them || !me || them === me) return false;
  const dm = (await client?.conversations?.getDmByInboxId?.(them).catch(() => null)) ?? null;
  if (!dm?.id) return false;
  const last: any[] = (await dm.messages?.({ limit: 60n, direction: 1 }).catch(() => [])) ?? []; // 1: the newest. Without it, XMTP gives the oldest
  const by = (who: string) => last.filter((m) => String(m?.senderInboxId ?? '').toLowerCase() === who && typeof m?.content === 'string').map((m) => m.content as string);
  for (const text of by(them)) hearHead(them, text, now);

  const head = headSeen();
  const { told } = read();
  if (!head || (told[them] ?? 0) + AGAIN_MS > now || Object.values(told).filter((t) => now - t < 86_400_000).length >= A_DAY) return false;
  if (!by(me).some((text) => !text.startsWith('__'))) return false;
  // Marked before it is sent: a chat opened twice at once tells it once. A send that fails waits for next week.
  write({ ...read(), told: Object.fromEntries(Object.entries({ ...told, [them]: now }).filter(([, t]) => now - t < AGAIN_MS)) });
  await runGroupSerial(String(dm.id), () => Promise.resolve(dm.send(packHead(head))));
  return true;
}

/** What anybody can check with the public key of the log: two signed states that cannot both be true. */
export const evidenceText = (f: Finding): string => JSON.stringify({ about: 'Ledger Chat, log of names: two signed states of one log', publicKey: KEY(), found: new Date(f.at).toISOString(), kind: f.kind, one: f.mine, other: f.theirs }, null, 1);
