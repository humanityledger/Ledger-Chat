/**
 * Is it still the same person? (23 Dec 2026, docs/design/SAME_PERSON.md)
 *
 * Each device is an XMTP installation with its own Ed25519 key, and its id IS the public key. A chat already notices
 * when the other person's devices change (lib/chat/device-change.ts) and asked to compare 60 digits, which almost nobody
 * does. Here the new device has to be vouched for, and this device checks the signature by itself:
 *
 *   device    one of the devices you already knew says "this one is mine too" (after Face ID, where the account has a passkey)
 *   contacts  two people you know, of those you have known for a week or more, checked it is them; it counts after a wait
 *   passport  the same passport as before, proved with ZKPassport for that device and checked on YOUR phone (passport.ts)
 *   document  our server saw the same document as before, for that device (the only one that asks you to trust us)
 *   me        you checked it yourself
 *
 * And one of the devices you knew can say "that one is not mine", which wins over everything except your own check.
 *
 * Pure: no storage, no network, no SDK. Everything the network says comes in as an argument.
 */
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';

/** Every client hides and skips what starts with __SIGNAL_ (isSystemSignal in LedgerChatV2), also the ones from before today. */
export const SIGNAL = '__SIGNAL_SAME_PERSON_V1__';
export const CONTACTS_NEEDED = 2;
/** What contacts say waits this long, so that whoever still has an old device can object. */
export const WAIT_MS = 12 * 3_600_000;
/** Somebody met this week does not vouch for anybody. */
export const KNOWN_FOR_MS = 7 * 86_400_000;
const MAX_STATEMENTS = 12;
const MAX_KNOWN = 60;

const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;

/** Signed by a device of the same person. */
export interface DeviceStatement { k: 'device' | 'deny'; inbox: string; id: string; by: string; at: number; sig: string }
/** Signed by a device of someone else, `from`. */
export interface ContactStatement { k: 'contact'; inbox: string; id: string; from: string; by: string; at: number; sig: string }
/** The same, closed: only who already knows `from` can open it, so the others do not learn who your friends are. */
export interface ClosedStatement { k: 'closed'; inbox: string; id: string; box: string }
export interface DocumentStatement { k: 'document'; id: string; token: string }
/** Where the encrypted proof is (lib/chat/remote-attachment.ts): one upload, a short pointer in every chat. */
export interface Att { url: string; contentDigest: string; secret: string; salt: string; nonce: string; contentLength: number }
/** A ZKPassport proof, bound to this inbox and this device, that the person sends about themselves. Checked by whoever receives it. */
export interface PassportStatement { k: 'passport'; inbox: string; id: string; att: Att }
export type Statement = DeviceStatement | ContactStatement | ClosedStatement | DocumentStatement | PassportStatement;

/** What is signed. Every field, one per line, under a name of its own: it cannot be mistaken for any other signature. */
export function signedText(s: Omit<DeviceStatement, 'sig'> | Omit<ContactStatement, 'sig'>): string {
  return ['ledger-chat same-person v1', s.k, s.inbox, s.id, 'from' in s ? s.from : s.inbox, s.by, String(s.at)].join('\n');
}

const keyFor = (from: string, id: string, use: 'encrypt' | 'decrypt') =>
  crypto.subtle.importKey('raw', sha256(utf8ToBytes(`ledger-chat same-person closed v1\n${from}\n${id}`)) as BufferSource, 'AES-GCM', false, [use]);

export async function close(s: ContactStatement): Promise<ClosedStatement> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const inside = utf8ToBytes(JSON.stringify([s.by, s.at, s.sig]));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(s.from, s.id, 'encrypt'), inside as BufferSource));
  return { k: 'closed', inbox: s.inbox, id: s.id, box: bytesToHex(iv) + bytesToHex(sealed) };
}
export async function open(s: ClosedStatement, from: string): Promise<ContactStatement | null> {
  try {
    const b = hexToBytes(s.box);
    const inside = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await keyFor(from, s.id, 'decrypt'), b.slice(12));
    const [by, at, sig] = JSON.parse(new TextDecoder().decode(inside));
    const out = { k: 'contact', inbox: s.inbox, id: s.id, from, by, at, sig } as const;
    return valid(out) ? out : null;
  } catch { return null; }
}

export function valid(s: any): s is Statement {
  if (!s || typeof s !== 'object' || !HEX64.test(s.id)) return false;
  if (s.k === 'document') return typeof s.token === 'string' && s.token.length < 2000;
  if (!HEX64.test(s.inbox)) return false;
  if (s.k === 'passport') return validAtt(s.att);
  if (s.k === 'closed') return typeof s.box === 'string' && s.box.length < 1000 && /^(?:[0-9a-f]{2})+$/.test(s.box);
  if (!HEX64.test(s.by) || !HEX128.test(s.sig) || !Number.isSafeInteger(s.at)) return false;
  return s.k === 'device' || s.k === 'deny' || (s.k === 'contact' && HEX64.test(s.from));
}

const validAtt = (a: any): a is Att => !!a && typeof a === 'object' && /^\/api\/chat\/attachments\/[0-9a-f]{32}$/.test(a.url) && HEX64.test(a.contentDigest)
  && HEX64.test(a.secret) && HEX64.test(a.salt) && /^[0-9a-f]{24}$/.test(a.nonce) && Number.isSafeInteger(a.contentLength) && a.contentLength > 0 && a.contentLength <= MAX_PROOF_BYTES;
/** A passport proof is a few hundred kilobytes; anything far larger is not one. */
export const MAX_PROOF_BYTES = 2_000_000;
/** Documents remembered per person: a passport and an identity card, and one renewal. The first ones stay. */
export const DOCS_MAX = 3;

export const pack = (all: readonly Statement[]): string => SIGNAL + JSON.stringify(all.slice(-MAX_STATEMENTS));
export function unpack(content: unknown): Statement[] {
  if (typeof content !== 'string' || !content.startsWith(SIGNAL) || content.length > 20_000) return [];
  try {
    const j = JSON.parse(content.slice(SIGNAL.length));
    return Array.isArray(j) ? j.slice(0, MAX_STATEMENTS).filter(valid) : [];
  } catch { return []; }
}

export type How = 'first' | 'device' | 'contacts' | 'passport' | 'document' | 'me';
export interface Known { how: How; at: number; by?: string[] }
export interface Pending { at: number; denied?: true; by?: string[]; /** It proved a passport, but not one we had seen from them before. */ otherDoc?: true }
/** What this device remembers of a person. */
export interface Person { inbox: string; since: number; /** You have written to them: only then can they vouch for someone else. */ wrote?: true; known: Record<string, Known>; pending: Record<string, Pending>;
  /** Passport proofs sent from a device that was already known when they arrived: not checked until a new device needs them. */
  anchors?: PassportStatement[];
  /** The document identifiers of those proofs, once checked here. */
  docs?: string[] }

export const cleanIds = (ids: readonly unknown[]): string[] => [...new Set(ids.map((i) => String(i ?? '').trim().toLowerCase().replace(/^0x/, '')).filter((i) => HEX64.test(i)))].sort();

/**
 * What the network says today. The first time there is nothing to compare with: what is there is what is known (`before`, if
 * an earlier version of the chat kept it, is used instead, so nothing that changed meanwhile goes unseen).
 */
export function observe(prev: Person | null, inbox: string, ids: readonly string[], now: number, before?: { inbox: string; ids: readonly string[] } | null): Person {
  const today = cleanIds(ids);
  const start = (): Person => ({ inbox, since: now, pending: {}, known: Object.fromEntries((before && before.inbox === inbox && before.ids.length ? cleanIds(before.ids) : today).map((i) => [i, { how: 'first' as const, at: now }])) });
  // Another inbox behind the same address: nobody of the ones known can speak for it.
  const p: Person = prev ? (prev.inbox === inbox ? { ...prev, known: { ...prev.known }, pending: { ...prev.pending } } : { inbox, since: now, known: {}, pending: {} }) : start();
  for (const id of today) if (!p.known[id] && !p.pending[id]) p.pending[id] = { at: now };
  for (const id of Object.keys(p.pending)) if (!today.includes(id)) delete p.pending[id];
  const extra = Object.keys(p.known).filter((i) => !today.includes(i)).sort((a, b) => p.known[a].at - p.known[b].at);
  for (const id of extra.slice(0, Math.max(0, Object.keys(p.known).length - MAX_KNOWN))) delete p.known[id];
  return p;
}

export interface World {
  /** XMTP's own check of a signature made with the key of a device. */
  verify(text: string, sig: Uint8Array, by: Uint8Array): Promise<boolean>;
  /** People you know who could vouch: contacts of yours, with the devices you know of them. */
  contacts(): { inbox: string; name: string; since: number; devices: readonly string[] }[];
  document(token: string, id: string): Promise<boolean>;
  /** The document identifier a passport proof gives, checked on this device; null when it does not hold (passport.ts). */
  passport?(s: PassportStatement): Promise<string | null>;
}

/**
 * Passport proofs the person sent about devices this one knows: the first DOCS_MAX are kept. The device may be gone by the
 * time the proof is read (the phone that was lost): what counts is that the proof names a device that was theirs.
 */
export function remember(p: Person, said: readonly Statement[]): Person {
  const anchors = [...(p.anchors ?? [])];
  for (const s of said) {
    if (anchors.length >= DOCS_MAX) break;
    if (s.k !== 'passport' || s.inbox !== p.inbox || !p.known[s.id]) continue;
    if (!anchors.some((a) => a.att.contentDigest === s.att.contentDigest)) anchors.push(s);
  }
  return anchors.length === (p.anchors?.length ?? 0) ? p : { ...p, anchors };
}

/** Applies what has been said about the devices that wait. Only devices that are in the inbox today speak. */
export async function settle(person: Person, ids: readonly string[], said: readonly Statement[], world: World, now: number): Promise<Person> {
  const p: Person = { ...person, known: { ...person.known }, pending: { ...person.pending } };
  const today = new Set(cleanIds(ids));
  const good = async (s: DeviceStatement | ContactStatement) => {
    try { return await world.verify(signedText(s), hexToBytes(s.sig), hexToBytes(s.by)); } catch { return false; }
  };
  // Said later than the yes: whoever stole one device may have vouched for theirs. What you checked yourself stays.
  for (const [id, k] of Object.entries(p.known)) {
    if (!today.has(id) || k.how === 'first' || k.how === 'me') continue;
    for (const s of said) {
      if (s.k !== 'deny' || s.id !== id || s.inbox !== p.inbox || s.by === id || !p.known[s.by] || !today.has(s.by) || !(await good(s))) continue;
      delete p.known[id];
      p.pending[id] = { at: now, denied: true };
      break;
    }
  }
  const contacts = Object.keys(p.pending).length ? world.contacts().filter((c) => c.inbox !== p.inbox) : [];
  /** Is it one of the documents this person had shown before? Their earlier proofs are checked only now, when it matters. */
  const seenBefore = async (doc: string): Promise<boolean> => {
    if (p.docs?.includes(doc)) return true;
    for (const a of p.anchors ?? []) {
      const d = await world.passport!(a).catch(() => null);
      if (d && !p.docs?.includes(d)) p.docs = [...(p.docs ?? []), d].slice(0, DOCS_MAX);
      if (d === doc) return true;
    }
    return false;
  };
  // A device just accepted can vouch for the next one, so go round until nothing changes.
  for (let moved = true; moved;) {
    moved = false;
    for (const id of Object.keys(p.pending)) {
      const about = said.filter((s) => s.id === id && (s.k === 'document' || s.inbox === p.inbox));
      const theirs = about.filter((s): s is DeviceStatement => (s.k === 'device' || s.k === 'deny') && !!p.known[s.by] && today.has(s.by) && s.by !== id);
      if (!p.pending[id].denied) {
        for (const s of theirs) if (s.k === 'deny' && await good(s)) { p.pending[id] = { at: p.pending[id].at, denied: true }; break; }
      }
      if (p.pending[id].denied) continue;
      let known: Known | null = null;
      for (const s of theirs) if (s.k === 'device' && await good(s)) { known = { how: 'device', at: now }; break; }
      if (!known && world.passport) {
        for (const s of about) {
          if (s.k !== 'passport') continue;
          const doc = await world.passport(s).catch(() => null);
          if (!doc) continue;
          if (await seenBefore(doc)) { known = { how: 'passport', at: now }; break; }
          p.pending[id] = { ...p.pending[id], otherDoc: true };
        }
      }
      if (!known) for (const s of about) if (s.k === 'document' && await world.document(s.token, id).catch(() => false)) { known = { how: 'document', at: now }; break; }
      if (!known) {
        const by = new Map<string, string>();
        for (const c of contacts) {
          if (c.since > p.pending[id].at - KNOWN_FOR_MS) continue;
          for (const s of about) {
            const w = s.k === 'contact' && s.from === c.inbox ? s : s.k === 'closed' ? await open(s, c.inbox) : null;
            if (w && c.devices.includes(w.by) && await good(w)) { by.set(c.inbox, c.name); break; }
          }
        }
        if (by.size) p.pending[id] = { ...p.pending[id], by: [...by.values()] };
        if (by.size >= CONTACTS_NEEDED && now >= p.pending[id].at + WAIT_MS) known = { how: 'contacts', at: now, by: [...by.values()] };
      }
      if (known) { delete p.pending[id]; p.known[id] = known; moved = true; }
    }
  }
  return p;
}

/** You checked it yourself. It is the only thing that lifts a "not mine". */
export function acceptAll(person: Person, now: number): Person {
  const known = { ...person.known };
  for (const id of Object.keys(person.pending)) known[id] = { how: 'me', at: now };
  return { ...person, known, pending: {} };
}

export interface Status {
  state: 'same' | 'waiting' | 'unconfirmed' | 'denied';
  /** The last device that was accepted after the first time, and how. */
  last?: Known;
  /** Who has vouched so far, and until when it waits. */
  by?: string[];
  until?: number;
  pending: string[];
  /** A new device proved a passport that is not one they had shown before. */
  otherDoc?: true;
}
export function statusOf(p: Person): Status {
  const pending = Object.keys(p.pending);
  const all = pending.map((id) => p.pending[id]);
  if (all.some((x) => x.denied)) return { state: 'denied', pending };
  if (all.some((x) => (x.by?.length ?? 0) < CONTACTS_NEEDED)) return { state: 'unconfirmed', pending, by: all.flatMap((x) => x.by ?? []), ...(all.some((x) => x.otherDoc) ? { otherDoc: true as const } : {}) };
  if (all.length) return { state: 'waiting', pending, by: [...new Set(all.flatMap((x) => x.by ?? []))], until: Math.max(...all.map((x) => x.at)) + WAIT_MS };
  const last = Object.values(p.known).filter((k) => k.how !== 'first').sort((a, b) => b.at - a.at)[0];
  return { state: 'same', pending, ...(last ? { last } : {}) };
}
