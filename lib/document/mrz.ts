/**
 * lib/document/mrz.ts: the machine-readable zone inside data group 1 (ICAO Doc 9303, parts 4, 5 and 6).
 *
 * The country signed these characters, so the check digits add no security. They catch what a signature
 * cannot: a zone read with the wrong layout, where every later field would be somebody else's data.
 */
import { refuse } from './errors';
import { readTlv, unwrap } from './tlv';

export interface Mrz {
  format: 'TD1' | 'TD2' | 'TD3';
  /** 'P' passport, 'I', 'A' or 'C' identity card or permit. */
  kind: string;
  /** Issuing state as written, without filler: 'ESP', 'D'. */
  issuer: string;
  number: string;
  nationality: string;
  surname: string;
  given: string;
  /** YYYY-MM-DD */
  birth: string;
  /** The zone has two digits for the year and both centuries are possible for a living person. */
  centuryUncertain: boolean;
  sex: 'F' | 'M' | 'X';
  expiry: string;
}

const value = (c: string): number => (c === '<' ? 0 : c <= '9' ? c.charCodeAt(0) - 48 : c.charCodeAt(0) - 55);
export function checkDigit(s: string): string {
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += value(s[i]) * [7, 3, 1][i % 3];
  return String(sum % 10);
}
function mustCheck(field: string, digit: string, blankMayBeFiller = false): void {
  if (blankMayBeFiller && digit === '<' && /^<*$/.test(field)) return;
  if (!/^[0-9]$/.test(digit) || checkDigit(field) !== digit) refuse('MRZ_CHECK');
}

const plain = (s: string) => s.replace(/</g, ' ').replace(/\s+/g, ' ').trim();
const bare = (s: string) => s.replace(/<+$/, '');

function isoDate(year: number, mmdd: string): string | null {
  const m = Number(mmdd.slice(0, 2));
  const d = Number(mmdd.slice(2));
  const t = new Date(Date.UTC(year, m - 1, d));
  return t.getUTCFullYear() === year && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}

/** Nobody alive is older than this. */
const OLDEST = 125;

/**
 * Two digits, two centuries. The later one is taken unless it has not happened yet, which is what the
 * fingerprints of today's accounts were made with. A person of 100 and a child of 0 share the digits, so the
 * doubt is reported instead of hidden (attack A17).
 */
export function birthDate(yymmdd: string, today: Date): { birth: string; uncertain: boolean } {
  if (!/^\d{6}$/.test(yymmdd)) refuse('MRZ_DATE'); // a birth date with unknown parts names no one person
  const now = today.toISOString().slice(0, 10);
  const yy = Number(yymmdd.slice(0, 2));
  const alive = (d: string | null): d is string => d !== null && d <= now && Number(now.slice(0, 4)) - Number(d.slice(0, 4)) <= OLDEST;
  const late = isoDate(2000 + yy, yymmdd.slice(2));
  const early = isoDate(1900 + yy, yymmdd.slice(2));
  if (alive(late)) return { birth: late, uncertain: alive(early) };
  if (alive(early)) return { birth: early, uncertain: false };
  return refuse('MRZ_DATE');
}

function expiryDate(yymmdd: string): string {
  if (!/^\d{6}$/.test(yymmdd)) refuse('MRZ_DATE');
  return isoDate(2000 + Number(yymmdd.slice(0, 2)), yymmdd.slice(2)) ?? refuse('MRZ_DATE');
}

/** A number too long for its field goes on in the optional data, with its check digit at the end (TD1 and TD2). */
function documentNumber(field: string, digit: string, optional: string): string {
  if (digit !== '<') {
    mustCheck(field, digit);
    return bare(field);
  }
  const rest = optional.slice(0, optional.indexOf('<') === -1 ? optional.length : optional.indexOf('<'));
  if (rest.length < 2) refuse('MRZ_CHECK');
  const whole = field + rest.slice(0, -1);
  mustCheck(whole, rest.slice(-1));
  return bare(whole);
}

export function parseMrz(z: string, today: Date): Mrz {
  if (!/^[A-Z0-9<]+$/.test(z)) refuse('MRZ_FORMAT');
  const format = z.length === 88 ? 'TD3' : z.length === 72 ? 'TD2' : z.length === 90 ? 'TD1' : refuse('MRZ_FORMAT');
  let name: string, number: string, nat: string, dob: string, sex: string, exp: string;
  if (format === 'TD1') {
    const [a, b, c] = [z.slice(0, 30), z.slice(30, 60), z.slice(60)];
    [dob, sex, exp, nat, name] = [b.slice(0, 6), b[7], b.slice(8, 14), b.slice(15, 18), c];
    mustCheck(dob, b[6]);
    mustCheck(exp, b[14]);
    mustCheck(a.slice(5) + b.slice(0, 7) + b.slice(8, 15) + b.slice(18, 29), b[29]);
    number = documentNumber(a.slice(5, 14), a[14], a.slice(15));
  } else {
    const w = format === 'TD3' ? 44 : 36;
    const [a, b] = [z.slice(0, w), z.slice(w)];
    [nat, dob, sex, exp, name] = [b.slice(10, 13), b.slice(13, 19), b[20], b.slice(21, 27), a.slice(5)];
    mustCheck(dob, b[19]);
    mustCheck(exp, b[27]);
    if (format === 'TD3') {
      mustCheck(b.slice(0, 9), b[9]);
      mustCheck(b.slice(28, 42), b[42], true);
      mustCheck(b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 43), b[43]);
      number = bare(b.slice(0, 9));
    } else {
      mustCheck(b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 35), b[35]);
      number = documentNumber(b.slice(0, 9), b[9], b.slice(28, 35));
    }
  }
  const issuer = bare(z.slice(2, 5));
  const kind = z[0];
  if (!/^[PIACV]$/.test(kind) || kind === 'V' || !/^[A-Z]{1,3}$/.test(issuer) || !/^[A-Z0-9]+(<[A-Z0-9]+)*$/.test(number)) refuse('MRZ_FORMAT');
  // Surname << given names. A surname that fills the field leaves no room for the separator.
  const cut = name.indexOf('<<');
  const surname = plain(cut === -1 ? name : name.slice(0, cut));
  if (!surname) refuse('MRZ_FORMAT');
  const { birth, uncertain } = birthDate(dob, today);
  return {
    format, kind, issuer, number, nationality: bare(nat), surname, given: cut === -1 ? '' : plain(name.slice(cut + 2)),
    birth, centuryUncertain: uncertain, sex: sex === 'F' || sex === 'M' ? sex : 'X', expiry: expiryDate(exp),
  };
}

/** Data group 1: tag 61 { 5F1F: the zone }, and nothing else. */
export function parseDg1(dg1: Uint8Array, today: Date): Mrz {
  const inner = unwrap(dg1, 0x61, 'MRZ_FORMAT', 'MRZ_FORMAT');
  const t = readTlv(inner, 0);
  if (t.tag !== 0x5f1f || t.end !== inner.length) refuse('MRZ_FORMAT');
  return parseMrz(Buffer.from(inner.subarray(t.start, t.end)).toString('latin1'), today);
}

/** An expired document proves who someone was, not that the country still stands behind it. */
export function assertCurrent(m: Mrz, today: Date): void {
  if (m.expiry < today.toISOString().slice(0, 10)) refuse('DOCUMENT_EXPIRED');
}
