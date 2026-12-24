/**
 * Report a problem (282) and Problem sent (289), 23 Dec 2026, docs/plan/fichas/282-contar-un-problema.md.
 * The rules are called; the screens are drawn with react-dom/server; the wiring is read from the source.
 */
import { readDictionary } from '@/lib/i18n/fragments';
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  parseUserAgent, redactErrorText, buildDayIso, recordClientError, readClientErrors, resetClientErrors, installErrorCapture,
  collectDiagnostics, sanitizeDiagnostics, diagnosticsLines, diagnosticsNote, ERRORS_MAX, ERROR_TEXT_MAX, ERRORS_STORE_KEY,
  type Diagnostics,
} from '@/lib/support/diagnostics';
import { diagnosticsFor, firstMessages, validateNewTicket } from '@/lib/support/policy';
import { SERVER_CAN_READ } from '@/lib/privacy/server-sees';

const read = (f: string) => readFileSync(f, 'utf8');
// With the fragments of each branch, as the app reads them (lib/i18n/messages/README.md).
const DICTS = (['es', 'de', 'ru', 'zh'] as const).map((l) => readDictionary(l) as Record<string, string>);
const translated = (k: string) => DICTS.every((d) => typeof d[k] === 'string' && d[k].length > 0);
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}

const UA = {
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36',
  safariIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  edgeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.86',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  opera: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
};

describe('282 technical data: browser and system families only', () => {
  it('reads the family and the major version, never more', () => {
    expect(parseUserAgent(UA.chromeAndroid)).toEqual({ browser: 'Chrome', browserMajor: 131, system: 'Android' });
    expect(parseUserAgent(UA.safariIos)).toEqual({ browser: 'Safari', browserMajor: 18, system: 'iOS' });
    expect(parseUserAgent(UA.chromeIos)).toEqual({ browser: 'Chrome', browserMajor: 131, system: 'iOS' });
    expect(parseUserAgent(UA.edgeWin)).toEqual({ browser: 'Edge', browserMajor: 131, system: 'Windows' });
    expect(parseUserAgent(UA.firefoxLinux)).toEqual({ browser: 'Firefox', browserMajor: 133, system: 'Linux' });
    expect(parseUserAgent(UA.samsung)).toEqual({ browser: 'Samsung Internet', browserMajor: 27, system: 'Android' });
    expect(parseUserAgent(UA.opera)).toEqual({ browser: 'Opera', browserMajor: 115, system: 'macOS' });
    expect(parseUserAgent(UA.safariMac)).toEqual({ browser: 'Safari', browserMajor: 18, system: 'macOS' });
  });
  it('anything else is Other, with no version', () => {
    expect(parseUserAgent('')).toEqual({ browser: 'Other', browserMajor: null, system: 'Other' });
    expect(parseUserAgent(undefined)).toEqual({ browser: 'Other', browserMajor: null, system: 'Other' });
    expect(parseUserAgent('curl/8.5.0')).toEqual({ browser: 'Other', browserMajor: null, system: 'Other' });
    expect(parseUserAgent('Chrome/99999.0').browserMajor).toBeNull();
  });
  it('the build is a day, from seconds or milliseconds', () => {
    expect(buildDayIso(1766480000)).toBe('2025-12-23');
    expect(buildDayIso(1766480000000)).toBe('2025-12-23');
    expect(buildDayIso('1766480000')).toBe('2025-12-23');
    expect(buildDayIso(undefined)).toBeNull();
    expect(buildDayIso('nope')).toBeNull();
    expect(buildDayIso(-5)).toBeNull();
  });
});

describe('282 errors: what could point at a person is taken out', () => {
  it('links, e-mails, addresses, quoted text, long tokens and long numbers', () => {
    expect(redactErrorText('Failed to fetch https://ledgerchat.org/api/chat/stories?author=0xabc')).toBe('Failed to fetch [link]');
    expect(redactErrorText('No user sara.ruiz@example.com')).toBe('No user [email]');
    expect(redactErrorText(`Unknown peer 0x${'a1'.repeat(20)}`)).toBe('Unknown peer 0x…');
    expect(redactErrorText(`Unexpected token 'H', "Hola Sara, mañana a las 9" is not valid JSON`)).toBe(`Unexpected token 'H', "…" is not valid JSON`);
    expect(redactErrorText('Bad key ' + 'ab'.repeat(32))).toBe('Bad key […]');
    expect(redactErrorText('Bad token eyJhbGciOiJIUzI1NiJ9abc')).toBe('Bad token […]');
    expect(redactErrorText('Order 600123456 failed')).toBe('Order # failed');
    expect(redactErrorText('blob:https://x/1 and data:text/plain,hi')).toBe('[link] and [link]');
  });
  it('keeps an ordinary error as it is, one line, capped', () => {
    expect(redactErrorText("TypeError: Cannot read properties of undefined (reading 'map')")).toBe("TypeError: Cannot read properties of undefined (reading 'map')");
    expect(redactErrorText('a\n\tb\u0000c')).toBe('a b c');
    const long = redactErrorText('x '.repeat(400));
    expect(long.length).toBeLessThanOrEqual(ERROR_TEXT_MAX);
    expect(long.endsWith('…')).toBe(true);
    expect(redactErrorText(42)).toBe('');
    expect(redactErrorText(null)).toBe('');
  });
  it('the same text twice gives the same result (the server redacts again)', () => {
    const once = redactErrorText(`Failed "Hola Sara, mañana" https://x.y/z 0x${'f'.repeat(40)} 1234567`);
    expect(redactErrorText(once)).toBe(once);
  });
  it('no lookbehind in the module (old Safari)', () => {
    expect(read('lib/support/diagnostics.ts')).not.toMatch(/\(\?<[=!]/);
  });
});

describe('282 errors are kept only in this tab', () => {
  beforeEach(() => resetClientErrors());
  it('newest first, the same text once, at most five, none older than a day', () => {
    const s = memStore();
    const t0 = Date.UTC(2026, 11, 23, 8, 0);
    recordClientError('Old one', t0 - 25 * 3_600_000, s);
    for (let i = 0; i < 6; i++) recordClientError(`Error ${String.fromCharCode(65 + i)}`, t0 + i * 60_000, s);
    recordClientError('Error C', t0 + 10 * 60_000, s);
    const list = readClientErrors(t0 + 12 * 60_000, s);
    expect(list.length).toBe(ERRORS_MAX);
    expect(list[0]).toEqual({ minutesAgo: 2, text: 'Error C' });
    expect(list.map((e) => e.text)).toEqual(['Error C', 'Error F', 'Error E', 'Error D', 'Error B']);
    expect(list.some((e) => e.text === 'Old one')).toBe(false);
    expect(s.m.has(ERRORS_STORE_KEY)).toBe(true);
  });
  it('stored already redacted; a full or blocked store falls back to memory', () => {
    const s = memStore();
    recordClientError('Failed https://a.b/c', 1000, s);
    expect(s.m.get(ERRORS_STORE_KEY)).not.toContain('https://');
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    recordClientError('Kept in memory', 2000, broken);
    expect(readClientErrors(62_000, broken).map((e) => e.text)).toContain('Kept in memory');
    recordClientError('', 3000, s);
    recordClientError(undefined, 3000, s);
    expect(readClientErrors(62_000, s).length).toBe(1);
  });
  it('listens for error and unhandledrejection, and stops', () => {
    const listeners = new Map<string, (e: Event) => void>();
    const win = { addEventListener: (k: string, f: (e: Event) => void) => { listeners.set(k, f); }, removeEventListener: (k: string) => { listeners.delete(k); } };
    const stop = installErrorCapture(win as any);
    listeners.get('error')!({ error: new TypeError('x is not a function'), message: 'ignored' } as any);
    listeners.get('unhandledrejection')!({ reason: new Error('Request to 0x' + '1'.repeat(40) + ' failed') } as any);
    listeners.get('unhandledrejection')!({ reason: 'plain text' } as any);
    const texts = readClientErrors(Date.now() + 1000, null).map((e) => e.text);
    expect(texts).toEqual(['Unhandled rejection: plain text', 'Error: Request to 0x… failed', 'TypeError: x is not a function']);
    stop();
    expect(listeners.size).toBe(0);
    expect(installErrorCapture(null)).toBeTypeOf('function');
  });
});

describe('282 the server keeps only known fields', () => {
  const good: Diagnostics = { build: '2026-12-23', browser: 'Chrome', browserMajor: 131, system: 'Android', errors: [{ minutesAgo: 3, text: 'TypeError: x is not a function' }] };
  it('valid data passes as it is, and twice gives the same', () => {
    expect(sanitizeDiagnostics(good)).toEqual(good);
    expect(sanitizeDiagnostics(sanitizeDiagnostics(good))).toEqual(good);
  });
  it('unknown fields, values and bad errors are dropped; text is redacted again', () => {
    const d = sanitizeDiagnostics({
      build: '2026-13-45', browser: 'Netscape', browserMajor: 1.5, system: 'BeOS', userAgent: UA.chromeAndroid, ip: '1.2.3.4',
      errors: [{ minutesAgo: 2, text: 'Failed https://evil.example/?q=1' }, { minutesAgo: -1, text: 'future' }, { minutesAgo: 'x', text: 'nope' }, { minutesAgo: 1, text: '' }, null, 'str',
        ...Array.from({ length: 9 }, (_, i) => ({ minutesAgo: i, text: `E${i}` }))],
    });
    expect(d).toEqual({ build: null, browser: 'Other', browserMajor: null, system: 'Other', errors: [{ minutesAgo: 2, text: 'Failed [link]' }] });
    expect(Object.keys(d!)).toEqual(['build', 'browser', 'browserMajor', 'system', 'errors']);
  });
  it('nothing valid is no data at all', () => {
    expect(sanitizeDiagnostics({})).toBeNull();
    expect(sanitizeDiagnostics([])).toBeNull();
    expect(sanitizeDiagnostics('x')).toBeNull();
    expect(sanitizeDiagnostics(null)).toBeNull();
  });
  it('only a problem report carries it, and errors that still look like a phrase are dropped', () => {
    expect(diagnosticsFor('abuse', good)).toBeNull();
    expect(diagnosticsFor('bug', good)).toEqual(good);
    const words = new Set(['abandon', 'ability', 'able', 'about', 'above', 'absent', 'absorb', 'abstract', 'absurd', 'abuse', 'access', 'accident']);
    const phrase = { ...good, errors: [{ minutesAgo: 1, text: [...words].join(' ') }] };
    expect(diagnosticsFor('bug', phrase, words)).toEqual({ ...good, errors: [] });
    const ok = validateNewTicket({ category: 'bug', subject: 'Problem: Messages', body: 'The chat does not load.', diagnostics: good });
    expect(ok.ok && ok.value.diagnostics).toEqual(good);
    const other = validateNewTicket({ category: 'account', subject: 'Sign in', body: 'I cannot sign in at all.', diagnostics: good });
    expect(other.ok && other.value.diagnostics).toBeNull();
    const none = validateNewTicket({ category: 'bug', subject: 'Problem: Calls', body: 'Calls drop after a minute.' });
    expect(none.ok && none.value.diagnostics).toBeNull();
  });
  it('the ticket starts with the person words, then the note the server wrote', () => {
    const now = new Date('2026-12-23T09:00:00Z');
    const two = firstMessages('0xABC', { body: 'The chat does not load.', diagnostics: good }, 'user', now);
    expect(two.map((m) => [m.author, m.authorWallet])).toEqual([['user', '0xabc'], ['system', 'system']]);
    expect(two[1].createdAt.getTime()).toBe(now.getTime() + 1);
    expect(two[1].body).toBe('Technical data the person chose to add:\nVersion: Build of 2026-12-23\nBrowser: Chrome 131 on Android\nError: 3 min before sending: TypeError: x is not a function');
    expect(firstMessages('0xabc', { body: 'x', diagnostics: null }, 'user', now).length).toBe(1);
    expect(firstMessages('0xabc', { body: 'child safety note' }, 'system', now)).toEqual([{ author: 'system', authorWallet: 'system', body: 'child safety note', createdAt: now }]);
  });
  it('without errors the note says so', () => {
    expect(diagnosticsNote({ ...good, errors: [], browserMajor: null, build: null })).toBe('Technical data the person chose to add:\nVersion: Unknown\nBrowser: Chrome on Android\nLast errors: None in this tab');
  });
});

describe('282 and 289 screens', () => {
  const d: Diagnostics = collectDiagnostics({ userAgent: UA.safariIos, buildEpoch: '1766480000', now: 10, store: memStore() });
  it('collects from this device only what the lines show', () => {
    expect(d).toEqual({ build: '2025-12-23', browser: 'Safari', browserMajor: 18, system: 'iOS', errors: [] });
    for (const l of diagnosticsLines({ ...d, errors: [{ minutesAgo: 1, text: 'x' }] })) {
      expect(translated(l.label), l.label).toBe(true);
      expect(translated(l.value), l.value).toBe(true);
    }
    expect(translated('Last errors') && translated('None in this tab')).toBe(true);
  });
  it('the form: what does not work, what happened, the switch off, and what is sent on request', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { ProblemReportForm, PROBLEM_AREAS } = await import('@/components/support/ProblemReport');
    const html = renderToStaticMarkup(React.createElement(ProblemReportForm, { diagnostics: d, busy: false, onSubmit: () => undefined }));
    expect(html).toContain('What does not work?');
    expect((html.match(/role="radio"/g) || []).length).toBe(PROBLEM_AREAS.length);
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="false" aria-label="Add technical data"');
    expect(html).toContain('See what is sent');
    expect(html).not.toContain('data-testid="problem-what-is-sent"');
    expect(html).toContain('href="/trust#disclosure"');
    expect(html).toMatch(/<button type="submit"[^>]*disabled/);
    const open = renderToStaticMarkup(React.createElement(ProblemReportForm, { diagnostics: d, busy: false, onSubmit: () => undefined, initialShow: true }));
    expect(open).toContain('data-testid="problem-what-is-sent"');
    expect(open).toContain('Build of 2025-12-23');
    expect(open).toContain('Safari 18 on iOS');
    expect(open).toContain('None in this tab');
    expect(open).toContain('Nothing is added now.');
    const on = renderToStaticMarkup(React.createElement(ProblemReportForm, { diagnostics: d, busy: false, onSubmit: () => undefined, initialShow: true, initialAttach: true }));
    expect(on).toContain('This is added to your ticket when you send it.');
  });
  it('problem sent: the ticket, what was added, and the way to it', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { ProblemSent } = await import('@/components/support/ProblemReport');
    const withData = renderToStaticMarkup(React.createElement(ProblemSent, { ticketRef: 'LC-7KQ2MX', withData: true, onOpen: () => undefined, onDone: () => undefined }));
    expect(withData).toContain('Problem sent</h2>');
    expect(withData).toContain('We answer in your ticket LC-7KQ2MX. We added only the technical data you saw in «See what is sent».');
    expect(withData).toContain('ld-status ld-status--ok');
    expect(withData).toContain('Open the ticket');
    const without = renderToStaticMarkup(React.createElement(ProblemSent, { ticketRef: 'LC-7KQ2MX', withData: false, onOpen: () => undefined, onDone: () => undefined }));
    expect(without).toContain('No technical data was added.');
  });
  it('every word passes through t() and is in the four dictionaries; nothing on hover, nothing that loops', () => {
    const src = read('components/support/ProblemReport.tsx');
    const keys = [...src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(15);
    for (const k of keys) expect(translated(k), k).toBe(true);
    for (const a of ['Messages', 'Calls', 'Communities', 'Account and devices', 'Something else']) expect(translated(a), a).toBe(true);
    expect(code(src)).not.toMatch(/hover:|onMouseEnter|group-hover|animate-/);
    expect(code(src)).not.toMatch(/\[PLAZO|response time|within \d/i);
    const center = read('components/support/SupportCenter.tsx');
    for (const k of [...center.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])) expect(translated(k), k).toBe(true);
  });
});

describe('282 and 289 wiring', () => {
  const center = read('components/support/SupportCenter.tsx');
  it('Support opens the form from its list and from ?category=bug, and sends the data only when switched on', () => {
    expect(center).toContain("startCategory === 'bug' ? 'problem'");
    expect(center).toContain('data-testid="open-problem-report"');
    expect(center).toContain("...(p.diagnostics ? { diagnostics: p.diagnostics } : {})");
    expect(center).toContain("category: 'bug', subject: problemSubject(p.area, t)");
    expect(center).toContain("setView('sent')");
    expect(center).toContain('<ProblemSent ticketRef={sent.ref}');
  });
  it('the route keeps its caller from the session and its limit; the store writes the note itself', () => {
    const route = read('app/api/support/tickets/route.ts');
    expect(route).toContain('const caller = await getVerifiedCaller(req);');
    expect(route).toContain("prefix: 'rl:support-ticket'");
    expect(route).toContain('createTicket(caller, checked.value)');
    expect(route).not.toMatch(/x-wallet-address|x-web3-address|x-forwarded-for/i);
    const store = read('lib/support/store.ts');
    expect(store).toContain("const messages = firstMessages(w, t, opts.author ?? 'user');");
    expect(store).toContain('messages: { create: messages }');
    expect(read('lib/support/policy.ts')).toContain('const diagnostics = diagnosticsFor(category, input?.diagnostics, wordlist);');
  });
  it('the app keeps this tab errors from the start, and nothing else sends them', () => {
    expect(read('components/ui/ErrorSuppressor.tsx')).toContain('useEffect(() => installErrorCapture(), []);');
    expect(read('components/layout/AppShell.tsx')).toContain('<ErrorSuppressor />');
    const users = ['components/support/SupportCenter.tsx', 'components/support/ProblemReport.tsx', 'components/ui/ErrorSuppressor.tsx', 'lib/support/policy.ts'];
    for (const f of users) expect(read(f)).toMatch(/diagnostics/);
    expect(code(read('lib/support/diagnostics.ts'))).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/);
  });
  it('220 says our server sees tickets and the data added to them', () => {
    const row = SERVER_CAN_READ.find((r) => r.label.startsWith('Support tickets'));
    expect(row?.evidence).toEqual(['app/api/support/tickets/route.ts', 'lib/support/diagnostics.ts']);
    expect(translated(row!.label) && translated(row!.note!)).toBe(true);
  });
  it('the shots, the harness and the map rows', () => {
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("'harness-support-problem', 'harness-support-problem-sent'");
    expect(shots).toContain("/chat?e2e=support&category=bug");
    expect(read('components/chat/e2e/SupportHarness.tsx')).toContain('/chat?e2e=support&category=bug');
    const map = read('docs/design/INTEGRATION_MAP.md').split('\n');
    for (const n of ['282', '289']) expect(map.find((l) => l.startsWith(`| ${n} |`)) ?? '', n).toMatch(/components\/support\/ProblemReport\.tsx.* \| Integrado \|$/);
    expect(read('docs/plan/fichas/282-contar-un-problema.md')).toContain('Pantallas: 282, 289');
  });
});
