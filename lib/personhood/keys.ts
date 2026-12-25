/**
 * lib/personhood/keys.ts (server only): the two fingerprints that make "one person, one account".
 *
 *   docKey    = HMAC(secret, scope | ZKPassport unique identifier)  - one per document
 *   personKey = HMAC(secret, sorted name tokens | birth date)        - one per person
 *
 * ZKPassport's identifier is per document: a passport and an ID card of the same person give two.
 * The person key closes that gap (and most double nationalities, when the names match). The name
 * and birth date are disclosed to this server for the duration of the request only; they are never
 * logged or stored, and without PERSONHOOD_ID_SECRET the stored keys cannot be tested against guesses.
 *
 * A document whose chip we read ourselves (lib/document, off by default) gives a third one:
 *
 *   documentKeyV2 = HMAC(secret, issuing state | kind | document number)
 *
 * ZKPassport's identifier is made with the country's signature, and a signature on a curve has a valid twin.
 * No signature enters documentKeyV2, so it is the one that keeps one document to one account there.
 */
import { createHmac } from 'node:crypto';
import { PERSONHOOD_SCOPE } from './config';

export function personhoodSecret(v: string | undefined = process.env.PERSONHOOD_ID_SECRET): Buffer | null {
  const s = String(v ?? '').trim();
  return s.length >= 32 ? Buffer.from(s, 'utf8') : null;
}

/** Upper-case Latin letters only, diacritics removed, tokens sorted: order and accents never matter. */
export function normalizeNameTokens(...parts: Array<string | null | undefined>): string {
  return parts
    .filter((x): x is string => typeof x === 'string')
    .join(' ')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ');
}

/** YYYY-MM-DD from a Date, an ISO string or a timestamp; null when it is not a real date. */
export function normalizeBirthdate(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(typeof v === 'number' ? v : String(v));
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  if (y < 1900 || y > new Date().getUTCFullYear()) return null;
  return d.toISOString().slice(0, 10);
}

function hmac(secret: Buffer, label: string): string {
  return createHmac('sha256', secret).update(label, 'utf8').digest('hex');
}

export function docKey(secret: Buffer, uniqueIdentifier: string): string {
  return hmac(secret, `hl/personhood/doc/v1|${PERSONHOOD_SCOPE}|${uniqueIdentifier.trim().toLowerCase()}`);
}

export function personKey(secret: Buffer, names: string, birthdate: string): string | null {
  if (!names || names.split(' ').length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) return null;
  return hmac(secret, `hl/personhood/person/v1|${names}|${birthdate}`);
}

/** The document itself, whatever its signature looks like. The country signed all three values. */
export function documentKeyV2(secret: Buffer, d: { issuer: string; kind: string; number: string }): string {
  if (!/^[A-Z]{1,3}$/.test(d.issuer) || !/^[A-Z]$/.test(d.kind) || !/^[A-Z0-9<]{1,30}$/.test(d.number)) throw new Error('BAD_DOCUMENT_FIELDS');
  return hmac(secret, `hl/personhood/doc/v2|${d.issuer}|${d.kind}|${d.number}`);
}

/** 0x12ab…89cd, so a person recognises their other account without the full address being shown. */
export function maskWallet(w: string): string {
  const s = String(w || '').toLowerCase();
  return /^0x[0-9a-f]{40}$/.test(s) ? `${s.slice(0, 6)}…${s.slice(-4)}` : '';
}


/**
 * The verified name shown to everyone with the gold tick (29 Nov 2026): the first given name and the
 * initial of the surname, as the document has them, in title case: "ANA MARIA" + "GARCIA" ->
 * "Ana G.". Computed on the server from the verified proof only; the person cannot edit it.
 */
export function verifiedDisplayName(firstname: string | null | undefined, lastname: string | null | undefined): string | null {
  const clean = (v: string | null | undefined) => String(v ?? '').replace(/[<]+/g, ' ').replace(/\s+/g, ' ').trim();
  let given = clean(firstname).split(' ')[0] || '';
  let surname = clean(lastname);
  // 5 Dec 2026: an identity card whose name field holds only the surnames (lib/personhood/verify.ts,
  // withEmptyGivenName): the first surname is shown with the initial of the next ("Gonzalez D."), so the
  // account still gets its gold tick instead of asking for a scan that can never add a given name.
  if (!given && surname) {
    const parts = surname.split(' ');
    given = parts[0];
    surname = parts.slice(1).join(' ');
  }
  if (!given || given.length > 40) return null;
  const titled = given
    .toLocaleLowerCase('en-US')
    .split(/([-'’])/)
    .map((part) => (/^[-'’]$/.test(part) ? part : part.charAt(0).toLocaleUpperCase('en-US') + part.slice(1)))
    .join('');
  const initial = surname ? surname.charAt(0).toLocaleUpperCase('en-US') : '';
  return initial ? `${titled} ${initial}.` : titled;
}
