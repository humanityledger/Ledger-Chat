/** The computer finishes a link on a bad connection without calling a success a failure (lib/link/hydrate.ts, 25 Dec 2026). */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { signInAndReturn } from '@/lib/auth/session-check';
import { landingAfterSignIn } from '@/lib/beta/landing';
import { hydrateFromPhone } from '@/lib/link/hydrate';
import { safeReturnPath } from '@/lib/security/safeRedirect';

const ME = '0x' + 'ab'.repeat(20); const OTHER = '0x' + 'cd'.repeat(20);
const say = (status: number, body: unknown = {}) => ({ status, ok: status < 300, json: async () => body }) as unknown as Response;
/** Each entry is what the server answers in turn; 'lost' is an answer that never came back. */
const server = (hydrate: Array<Response | 'lost'>, signedInAs: string | null) => vi.fn(async (url: string) => {
  if (url === '/api/auth/verify-session') return signedInAs ? say(200, { authenticated: true, user: { address: signedInAs } }) : say(401, { authenticated: false });
  const a = hydrate.shift() ?? 'lost'; if (a === 'lost') throw new TypeError('Failed to fetch'); return a;
});
const run = (request: ReturnType<typeof server>) => hydrateFromPhone({ uuid: 'u', claim: 'c'.repeat(64), wallet: ME, deviceId: 'd' }, { request: request as unknown as typeof fetch, wait: async () => {} });

describe('the claim of a linked computer', () => {
  it('signs in at the first try', async () => { const s = server([say(200, { address: ME, deviceId: 'd1' })], null); expect(await run(s)).toEqual({ address: ME, deviceId: 'd1' }); expect(s).toHaveBeenCalledTimes(1); });
  it('is tried again when no answer came, or the server had a problem of its own', async () => { expect(await run(server(['lost', say(502), say(200, { address: ME, deviceId: 'd1' })], null))).toEqual({ address: ME, deviceId: 'd1' }); });
  it('counts as done when the first answer was lost on the way back and the server already signed this browser in', async () => { expect(await run(server(['lost', say(410)], ME))).toEqual({ address: ME, deviceId: 'd' }); });
  it('does not take an older session of another account for this one', async () => { expect(await run(server(['lost', say(410)], OTHER))).toBeNull(); expect(await run(server(['lost', say(401)], null))).toBeNull(); });
  it('is refused at once when the server says no, without asking who is signed in', async () => { const s = server([say(401)], ME); expect(await run(s)).toBeNull(); expect(s).toHaveBeenCalledTimes(1); });
  it('gives up after three tries without a connection', async () => { const s = server([], null); expect(await run(s)).toBeNull(); expect(s.mock.calls.filter(([u]) => u === '/api/auth/qr-hydrate')).toHaveLength(3); });
  it('is asked for by one question at a time', () => {
    const src = readFileSync('components/landing/ConnectPage.tsx', 'utf8');
    expect(src).toMatch(/if \(asking\) return;\s*asking = true;[\s\S]{0,300}qr-poll/); expect(src).toMatch(/finally \{\s*asking = false;/);
  });
});

describe('a phone without a session that reads the code of a computer', () => {
  it('signs in and goes on with the same code', () => {
    const code = '/scan?payload=' + encodeURIComponent('https://ledgerchat.org/connect?s=abc&p=' + 'k'.repeat(43) + '&pin=1234');
    const back = new URL(signInAndReturn('/scan', code.slice('/scan'.length)), 'https://ledgerchat.org').searchParams.get('returnUrl');
    expect(safeReturnPath(back)).toBe(code); expect(landingAfterSignIn(back, null as never)).toBe(code);
    expect(safeReturnPath(new URL(signInAndReturn('//evil.example', ''), 'https://ledgerchat.org').searchParams.get('returnUrl'))).toBe('/chat');
  });
  it('is not sent to an empty sign-in by either gate', () => {
    for (const f of ['components/layout/TitaniumGate.tsx', 'components/shared/LinkedGate.tsx']) { const src = readFileSync(f, 'utf8'); expect(src.match(/router\.(push|replace)\(signInAndReturn\(pathname\)\)/g), f).toHaveLength(2); expect(src, f).not.toMatch(/router\.(push|replace)\('\/connect/); }
  });
  it('is sent to sign in, never to connect a wallet: a wallet has not opened an account since 29 Nov 2026', () => {
    const scan = readFileSync('app/scan/page.tsx', 'utf8');
    expect(scan).not.toMatch(/useWalletWindow|useAppKit|Connect Wallet/); expect(scan).toContain('<a href={signInAt}');
    for (const f of ['lib/scan/sessionHandshake.ts', 'app/api/auth/qr-mobile-link/route.ts']) expect(readFileSync(f, 'utf8')).toContain("'Sign in on this phone first, then scan the code again.'");
  });
});
