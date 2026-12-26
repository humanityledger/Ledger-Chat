/**
 * lib/backup/encrypted-archive.ts — a file only its owner can open (alignment items 45 and 90).
 *
 * The person chooses a passphrase; nothing about it leaves the device. Whoever gets the file can try
 * passphrases on their own machines for as long as they like, so each try has to be expensive:
 *
 *   v2 (written since 26 Dec 2026)  Argon2id, 64 MiB and three passes: the second choice of RFC 9106 §4, with one
 *      lane instead of four, because here they would run one after the other. Each try needs its own 64 MiB,
 *      which is what graphics cards are short of. The whole header is authenticated.
 *   v1 (still opened)               PBKDF2-SHA256, 600,000 rounds: no memory needed, the cheapest thing there
 *      is for a graphics card.
 *
 * Both give an AES-256-GCM key; the salt and the IV are random per file. The file is JSON so it can be
 * inspected: its header says how it was sealed, its body is ciphertext. A wrong passphrase or a modified file
 * fails the GCM tag check and nothing is restored. The cost comes in the file, so a reader takes only a
 * reasonable one: a file made by somebody else must not hang the phone.
 *
 * Argon2id is not in WebCrypto: it is the one of @noble/hashes, in a worker (archive-kdf.ts).
 */
import { argon2idKey, type Argon2Cost } from './archive-kdf';

export const ARCHIVE_FORMAT = 'ledger-chat-archive';
export const ARCHIVE_VERSION = 2;
export const ARGON2_COST: Argon2Cost = { m: 65_536, t: 3, p: 1 };
/** What a file may ask for: never under 19 MiB, and at most twice our memory and one pass more, some ten seconds of a phone. */
const ARGON2_LIMITS = { m: [19_456, 131_072], t: [1, 4], p: [1, 4] } as const;
/** Ours were all 600,000. */
const PBKDF2_LIMITS = [100_000, 2_000_000] as const;
export const MIN_PASSPHRASE = 12;

/** What this version writes. */
export interface SealedArchive {
  format: typeof ARCHIVE_FORMAT;
  v: typeof ARCHIVE_VERSION;
  kdf: 'Argon2id';
  m: number;
  t: number;
  p: number;
  salt: string;
  iv: string;
  ciphertext: string;
}
/** What versions before 26 Dec 2026 wrote. */
export interface SealedArchiveV1 {
  format: typeof ARCHIVE_FORMAT;
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function chunkedB64(u: Uint8Array): string {
  let out = '';
  for (let i = 0; i < u.length; i += 0x8000) out += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(out);
}

export function passphraseProblem(p: string): string | null {
  if (p.length < MIN_PASSPHRASE) return `Use at least ${MIN_PASSPHRASE} characters.`;
  if (/^(.)\1+$/.test(p)) return 'Use more than one repeated character.';
  return null;
}

const utf8 = (s: string) => new TextEncoder().encode(s);
/** The same words are the same bytes on every keyboard: an accent can be typed as one character or as two. */
const words = (passphrase: string) => utf8(passphrase.normalize('NFC'));
const within = (n: unknown, [from, to]: readonly [number, number]): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= from && n <= to;

type Header = Omit<SealedArchive, 'ciphertext'>;
const headerBytes = (h: Header) => utf8(JSON.stringify([h.format, h.v, h.kdf, h.m, h.t, h.p, h.salt, h.iv]));

async function keyV2(passphrase: string, h: Header): Promise<CryptoKey> {
  const raw = await argon2idKey(words(passphrase), unb64(h.salt), { m: h.m, t: h.t, p: h.p });
  try { return await crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']); } finally { raw.fill(0); }
}

async function keyV1(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', utf8(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

/** Seals any JSON-serialisable value. Throws if the passphrase is too weak. */
export async function sealArchive(data: unknown, passphrase: string, cost: Argon2Cost = ARGON2_COST): Promise<SealedArchive> {
  const problem = passphraseProblem(passphrase);
  if (problem) throw new Error(problem);
  const header: Header = {
    format: ARCHIVE_FORMAT, v: ARCHIVE_VERSION, kdf: 'Argon2id', ...cost,
    salt: b64(crypto.getRandomValues(new Uint8Array(16))), iv: b64(crypto.getRandomValues(new Uint8Array(12))),
  };
  const key = await keyV2(passphrase, header);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: unb64(header.iv) as BufferSource, additionalData: headerBytes(header) as BufferSource }, key, utf8(JSON.stringify(data)) as BufferSource));
  return { ...header, ciphertext: chunkedB64(ct) };
}

/** Opens a sealed archive of any version. Throws "Wrong passphrase or damaged file." on any failure of the tag. */
export async function openArchive<T = unknown>(sealed: unknown, passphrase: string): Promise<T> {
  const s = (sealed ?? {}) as Partial<SealedArchive> | Partial<SealedArchiveV1>;
  const said = s.format === ARCHIVE_FORMAT && [s.salt, s.iv, s.ciphertext].every((x) => typeof x === 'string' && x);
  const v2 = said && s.v === 2 && s.kdf === 'Argon2id' && within(s.m, ARGON2_LIMITS.m) && within(s.t, ARGON2_LIMITS.t) && within(s.p, ARGON2_LIMITS.p);
  const v1 = said && s.v === 1 && s.kdf === 'PBKDF2-SHA256' && within(s.iterations, PBKDF2_LIMITS);
  if (!v1 && !v2) throw new Error('This is not a Ledger Chat archive.');
  const open = async (key: CryptoKey, aad: Uint8Array) =>
    JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv!) as BufferSource, additionalData: aad as BufferSource }, key, unb64(s.ciphertext!) as BufferSource))) as T;
  try {
    if (v2) return await open(await keyV2(passphrase, s as SealedArchive), headerBytes(s as SealedArchive));
    // v1 took the passphrase as the keyboard gave it, so both ways of writing an accent are tried.
    const old = s as SealedArchiveV1;
    let wrong: unknown;
    for (const typed of new Set([passphrase, passphrase.normalize('NFC'), passphrase.normalize('NFD')])) {
      try { return await open(await keyV1(typed, unb64(old.salt), old.iterations), utf8(`${ARCHIVE_FORMAT}/v1`)); } catch (e) { wrong = e; }
    }
    throw wrong;
  } catch {
    throw new Error('Wrong passphrase or damaged file.');
  }
}
