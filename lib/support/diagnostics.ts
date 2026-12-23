/**
 * Technical data a person may add to a problem they report (designs 282 and 289, 23 Dec 2026,
 * docs/plan/fichas/282-contar-un-problema.md). No I/O and no Node imports: the app and the server
 * share it.
 *
 * What it is, and nothing else:
 *   - the day this build was made (NEXT_PUBLIC_BUILD_EPOCH), not the commit;
 *   - the browser family and its major version, and the system family, read from the user agent;
 *   - the last errors of this tab (at most 5), with how many minutes before sending each happened.
 *
 * Errors are kept only in this tab (sessionStorage, else memory) and leave the device only when the
 * person turns on «Add technical data» and sends. Before they are kept, and again on the server,
 * addresses, links, e-mails, long numbers, long tokens and quoted text are taken out of them
 * (redactErrorText), so a message or a contact that ends up in an error's text is not sent.
 * The server checks every field against this file (sanitizeDiagnostics) and writes the note itself
 * (diagnosticsNote): it never stores text the app wrote.
 */

export const ERRORS_MAX = 5;
export const ERROR_TEXT_MAX = 160;
/** Errors older than this are not offered. */
export const ERROR_MAX_AGE_MIN = 24 * 60;
export const ERRORS_STORE_KEY = 'ledger_support_errors';

export const BROWSERS = ['Chrome', 'Edge', 'Firefox', 'Safari', 'Samsung Internet', 'Opera', 'Other'] as const;
export type Browser = (typeof BROWSERS)[number];
export const SYSTEMS = ['iOS', 'Android', 'Windows', 'macOS', 'ChromeOS', 'Linux', 'Other'] as const;
export type SystemName = (typeof SYSTEMS)[number];

export type DiagnosticError = { minutesAgo: number; text: string };
export type Diagnostics = {
  /** The day the running build was made, YYYY-MM-DD (UTC), or null when unknown. */
  build: string | null;
  browser: Browser;
  browserMajor: number | null;
  system: SystemName;
  errors: DiagnosticError[];
};

/** Browser and system families from a user agent. Order matters: Edge, Opera and Samsung also say Chrome. */
export function parseUserAgent(ua: unknown): { browser: Browser; browserMajor: number | null; system: SystemName } {
  const s = typeof ua === 'string' ? ua.slice(0, 512) : '';
  const major = (re: RegExp): number | null => {
    const m = s.match(re);
    const n = m ? Number(m[1]) : NaN;
    return Number.isInteger(n) && n > 0 && n < 1000 ? n : null;
  };
  let browser: Browser = 'Other';
  let browserMajor: number | null = null;
  if (/Edg(?:e|A|iOS)?\/\d/.test(s)) { browser = 'Edge'; browserMajor = major(/Edg(?:e|A|iOS)?\/(\d+)/); }
  else if (/OPR\/\d|Opera\//.test(s)) { browser = 'Opera'; browserMajor = major(/(?:OPR|Opera)\/(\d+)/); }
  else if (/SamsungBrowser\/\d/.test(s)) { browser = 'Samsung Internet'; browserMajor = major(/SamsungBrowser\/(\d+)/); }
  else if (/Firefox\/\d|FxiOS\/\d/.test(s)) { browser = 'Firefox'; browserMajor = major(/(?:Firefox|FxiOS)\/(\d+)/); }
  else if (/CriOS\/\d|Chrome\/\d|Chromium\/\d/.test(s)) { browser = 'Chrome'; browserMajor = major(/(?:CriOS|Chrome|Chromium)\/(\d+)/); }
  else if (/Safari\/\d/.test(s) && /Version\/\d/.test(s)) { browser = 'Safari'; browserMajor = major(/Version\/(\d+)/); }

  let system: SystemName = 'Other';
  if (/iPhone|iPad|iPod/.test(s)) system = 'iOS';
  else if (/Android/.test(s)) system = 'Android';
  else if (/CrOS/.test(s)) system = 'ChromeOS';
  else if (/Windows/.test(s)) system = 'Windows';
  else if (/Macintosh|Mac OS X/.test(s)) system = 'macOS';
  else if (/Linux|X11/.test(s)) system = 'Linux';
  return { browser, browserMajor, system };
}

/** YYYY-MM-DD (UTC) for a build epoch in seconds or milliseconds, or null. */
export function buildDayIso(epoch: unknown): string | null {
  const n = typeof epoch === 'string' ? Number(epoch) : typeof epoch === 'number' ? epoch : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  const d = new Date(n < 1e12 ? n * 1000 : n);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 2024 || d.getUTCFullYear() > 2100) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * The text of an error, with what could point at a person taken out: links, e-mails, 0x addresses,
 * quoted text of 8 characters or more, tokens of 20 characters or more that contain a digit or are hex, and runs
 * of 5 digits or more. Whitespace collapsed, at most ERROR_TEXT_MAX characters. No lookbehind (old Safari).
 */
export function redactErrorText(input: unknown): string {
  if (typeof input !== 'string') return '';
  let s = input.slice(0, 2000).replace(/[\u0000-\u001f\u007f]+/g, ' ');
  s = s.replace(/\b(?:https?|wss?|blob|data|file|chrome-extension|moz-extension):\S*/gi, '[link]');
  s = s.replace(/[^\s@'"`<>()]+@[^\s@'"`<>()]+\.[^\s@'"`<>()]+/g, '[email]');
  s = s.replace(/"[^"]{8,}"|'[^']{8,}'|`[^`]{8,}`|«[^»]{8,}»|“[^”]{8,}”/g, '"…"');
  s = s.replace(/\b0x[0-9a-f]{4,}\b/gi, '0x…');
  s = s.replace(/[A-Za-z0-9+/=_-]{20,}/g, (w) => (/\d/.test(w) || /^[0-9a-f]+$/i.test(w) ? '[…]' : w));
  s = s.replace(/\d{5,}/g, '#');
  s = s.replace(/\s+/g, ' ').trim();
  return s.length > ERROR_TEXT_MAX ? s.slice(0, ERROR_TEXT_MAX - 1) + '…' : s;
}

type ErrorStore = { getItem(k: string): string | null; setItem(k: string, v: string): void };
type StoredError = { at: number; text: string };
let memory: StoredError[] = [];

function storeOf(store?: ErrorStore | null): ErrorStore | null {
  if (store !== undefined) return store;
  try { return typeof window !== 'undefined' ? window.sessionStorage : null; } catch { return null; }
}

function readStored(store: ErrorStore | null): StoredError[] {
  if (!store) return memory;
  try {
    const v = JSON.parse(store.getItem(ERRORS_STORE_KEY) || '[]');
    return Array.isArray(v) ? v.filter((e) => e && typeof e.at === 'number' && typeof e.text === 'string') : [];
  } catch { return memory; }
}

function writeStored(store: ErrorStore | null, list: StoredError[]): void {
  memory = list;
  if (!store) return;
  try { store.setItem(ERRORS_STORE_KEY, JSON.stringify(list)); } catch { /* full or blocked: memory keeps them */ }
}

/** Keeps one error of this tab, already redacted. The same text again moves to the end instead of repeating. */
export function recordClientError(text: unknown, now = Date.now(), store?: ErrorStore | null): void {
  const clean = redactErrorText(text);
  if (!clean) return;
  const s = storeOf(store);
  const list = readStored(s).filter((e) => e.text !== clean);
  list.push({ at: now, text: clean });
  writeStored(s, list.slice(-ERRORS_MAX));
}

/** The errors this tab kept, newest first, with minutes before `now`; older than a day are left out. */
export function readClientErrors(now = Date.now(), store?: ErrorStore | null): DiagnosticError[] {
  const out: DiagnosticError[] = [];
  for (const e of readStored(storeOf(store))) {
    const minutesAgo = Math.floor((now - e.at) / 60_000);
    if (minutesAgo < 0 || minutesAgo > ERROR_MAX_AGE_MIN) continue;
    out.push({ minutesAgo, text: redactErrorText(e.text) });
  }
  return out.reverse().slice(0, ERRORS_MAX);
}

/** Test-only: forget the in-memory list. */
export function resetClientErrors(): void { memory = []; }

/** Listens for this tab's errors (window error and unhandled rejections). Returns the way to stop. */
export function installErrorCapture(win: Pick<Window, 'addEventListener' | 'removeEventListener'> | null = typeof window !== 'undefined' ? window : null): () => void {
  if (!win) return () => undefined;
  const onError = (e: Event) => {
    const ev = e as ErrorEvent;
    const err = ev.error as { name?: unknown; message?: unknown } | undefined;
    const name = typeof err?.name === 'string' ? err.name : 'Error';
    const message = typeof err?.message === 'string' ? err.message : typeof ev.message === 'string' ? ev.message : '';
    if (message) recordClientError(`${name}: ${message}`);
  };
  const onRejection = (e: Event) => {
    const r = (e as PromiseRejectionEvent).reason as { name?: unknown; message?: unknown } | string | undefined;
    if (typeof r === 'string') recordClientError(`Unhandled rejection: ${r}`);
    else if (r && typeof r.message === 'string') recordClientError(`${typeof r.name === 'string' ? r.name : 'Error'}: ${r.message}`);
  };
  win.addEventListener('error', onError);
  win.addEventListener('unhandledrejection', onRejection);
  return () => { win.removeEventListener('error', onError); win.removeEventListener('unhandledrejection', onRejection); };
}

/** What this device would add to a report now. */
export function collectDiagnostics(opts: { userAgent?: unknown; buildEpoch?: unknown; now?: number; store?: ErrorStore | null } = {}): Diagnostics {
  const ua = parseUserAgent(opts.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : ''));
  return { build: buildDayIso(opts.buildEpoch), ...ua, errors: readClientErrors(opts.now ?? Date.now(), opts.store) };
}

/** The server's check: only known fields and values; error text redacted again. Null when there is nothing valid. */
export function sanitizeDiagnostics(input: unknown): Diagnostics | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const v = input as Record<string, unknown>;
  const build = typeof v.build === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.build) && buildDayIso(Date.parse(`${v.build}T00:00:00Z`)) === v.build ? v.build : null;
  const browser = (BROWSERS as readonly string[]).includes(String(v.browser)) ? (v.browser as Browser) : 'Other';
  const browserMajor = Number.isInteger(v.browserMajor) && (v.browserMajor as number) > 0 && (v.browserMajor as number) < 1000 ? (v.browserMajor as number) : null;
  const system = (SYSTEMS as readonly string[]).includes(String(v.system)) ? (v.system as SystemName) : 'Other';
  const errors: DiagnosticError[] = [];
  if (Array.isArray(v.errors)) {
    for (const e of v.errors.slice(0, ERRORS_MAX)) {
      const m = (e as Record<string, unknown> | null)?.minutesAgo;
      const text = redactErrorText((e as Record<string, unknown> | null)?.text);
      if (!text || !Number.isInteger(m) || (m as number) < 0 || (m as number) > ERROR_MAX_AGE_MIN) continue;
      errors.push({ minutesAgo: m as number, text });
    }
  }
  if (!build && browser === 'Other' && browserMajor === null && system === 'Other' && errors.length === 0) return null;
  return { build, browser, browserMajor, system, errors };
}

/**
 * The lines «See what is sent» shows and the server writes, in the same order. `label` and the
 * template of `value` are English keys for t(); `vars` fills them.
 */
export function diagnosticsLines(d: Diagnostics): { label: string; value: string; vars?: Record<string, string | number> }[] {
  const lines: { label: string; value: string; vars?: Record<string, string | number> }[] = [
    { label: 'Version', value: d.build ? 'Build of {day}' : 'Unknown', vars: d.build ? { day: d.build } : undefined },
    { label: 'Browser', value: d.browserMajor ? '{browser} {major} on {system}' : '{browser} on {system}', vars: { browser: d.browser, major: d.browserMajor ?? '', system: d.system } },
  ];
  if (d.errors.length === 0) lines.push({ label: 'Last errors', value: 'None in this tab' });
  for (const e of d.errors) lines.push({ label: 'Error', value: '{minutes} min before sending: {text}', vars: { minutes: e.minutesAgo, text: e.text } });
  return lines;
}

function fill(template: string, vars?: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, k) => (vars && k in vars ? String(vars[k]) : all));
}

/** The note the server adds to the ticket, in English, written from checked values only. */
export function diagnosticsNote(d: Diagnostics): string {
  const body = diagnosticsLines(d).map((l) => `${l.label}: ${fill(l.value, l.vars)}`).join('\n');
  return `Technical data the person chose to add:\n${body}`;
}
