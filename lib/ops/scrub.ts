/**
 * lib/ops/scrub.ts: what a log line may say. Everything the server writes about an error passes here first
 * (lib/logger.ts, instrumentation.ts). It takes out who somebody is and what opens something: addresses, emails,
 * telephones, IPs, tokens, cookies, keys, signatures, the query of a URL and the user of a database URL.
 *
 * Written so that a mistake hides too much, never too little, and so that it cannot be made slow or endless: a string is
 * cut before it is read, an object is followed four levels down, and a circular one ends.
 */
const MAX_TEXT = 4_000; const MAX_DEPTH = 4; const MAX_ITEMS = 20;
const HIDDEN = '[hidden]';
/** Keys whose value is never written, whatever it is. */
const SECRET_KEY = /(^|[_-])(authorization|cookie|set-cookie|password|passwd|secret|token|jwt|pepper|private_?key|api_?key|signature|seed|mnemonic|otp|pin|code|proof|nonce|ciphertext|body|content|message_?text|plaintext)s?$/i;

export function scrubText(input: string, max = MAX_TEXT): string {
  const s = input.length > max ? `${input.slice(0, max)}… (${input.length} characters)` : input;
  return s
    // user:password@ of any URL, then the query and the fragment, where tokens and keys travel.
    .replace(/\b([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/@]{1,300}@/gi, `$1${HIDDEN}@`)
    .replace(/(\/[^\s?#"'`)]{0,300})[?#][^\s"'`)]{1,2000}/g, '$1')
    .replace(/\b(Bearer|Basic|AWS4-HMAC-SHA256)\s+[^\s"',]+/gi, `$1 ${HIDDEN}`)
    .replace(/\beyJ[\w-]{5,}\.[\w-]+(\.[\w-]*)?/g, HIDDEN)
    .replace(/\b(sk|pk|rk|re|whsec|ghp|gho|xox[abp])[-_][\w-]{10,}/g, HIDDEN)
    .replace(/[\w.%+-]{1,64}@[\w-]{1,63}(\.[\w-]{1,63}){1,4}/g, '[email]')
    // An address stays recognisable to who already knows it (0x1234…abcd), as in the rest of the app.
    .replace(/\b0x[0-9a-f]{16,}\b/gi, (h) => `${h.slice(0, 6)}…${h.slice(-4)}`)
    .replace(/\b[0-9a-f]{32,}\b/gi, (h) => `${h.slice(0, 4)}…${h.slice(-4)}`)
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]')
    .replace(/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{0,4}(?::[0-9a-f]{1,4})*\b/gi, '[ip]')
    .replace(/(^|[\s"'(:=])\+\d[\d\s().-]{7,18}\d\b/g, '$1[phone]')
    // One line is one event: nothing written by a person can start another.
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ');
}

export function scrub(value: unknown, depth = 0, seen: WeakSet<object> = new WeakSet()): unknown {
  if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return scrubText(value);
  if (typeof value === 'bigint') return String(value);
  if (typeof value !== 'object') return `[${typeof value}]`;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '[date]' : value.toISOString();
  if (seen.has(value)) return '[circular]';
  if (depth >= MAX_DEPTH) return '[…]';
  seen.add(value);
  if (value instanceof Error) {
    const code = (value as { code?: unknown }).code;
    return { name: scrubText(String(value.name)), message: scrubText(String(value.message)), ...(typeof code === 'string' || typeof code === 'number' ? { code: scrubText(String(code)) } : {}), ...(value.cause ? { cause: scrub(value.cause, depth + 1, seen) } : {}) };
  }
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return `[${value.byteLength} bytes]`;
  if (Array.isArray(value)) return [...value.slice(0, MAX_ITEMS).map((v) => scrub(v, depth + 1, seen)), ...(value.length > MAX_ITEMS ? [`… ${value.length - MAX_ITEMS} more`] : [])];
  const out: Record<string, unknown> = {}; let n = 0;
  for (const k in value) {
    if (n++ >= MAX_ITEMS) { out['…'] = 'more'; break; }
    let v: unknown; try { v = (value as Record<string, unknown>)[k]; } catch { v = '[unreadable]'; }
    out[scrubText(k)] = SECRET_KEY.test(k) && v !== null && v !== undefined ? HIDDEN : scrub(v, depth + 1, seen);
  }
  return out;
}
