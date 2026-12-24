/**
 * An API never answers "all well" or "there is nothing" when it could not look (lib/api/store-unavailable.ts). Reads every
 * route of app/api and refuses an answer without a status inside a `catch`; the ones that are right are listed, with why.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { storeUnavailable } from '@/lib/api/store-unavailable';

const RIGHT: Record<string, string> = {
  'provenance/log': 'says success: false',
  'push/send': 'says skipped, with the reason: the notification was not sent',
  'auth/session': 'a session that cannot be read is not a session; the database apart',
  'user/profile': 'saved, with a warning that names what was not',
};
/** The bodies of the `catch` blocks of a file. */
function catches(s: string): string[] {
  return [...s.matchAll(/catch\s*(?:\([^)]*\))?\s*\{/g)].map((m) => { let d = 1; let j = m.index + m[0].length; const i = j; while (d && j < s.length) { d += s[j] === '{' ? 1 : s[j] === '}' ? -1 : 0; j++; } return s.slice(i, j - 1); });
}
describe('failures that look like an answer', () => {
  it('no route has a new one', () => {
    const files = execFileSync('git', ['ls-files', 'app/api/**/route.ts'], { encoding: 'utf8' }).trim().split('\n'); expect(files.length).toBeGreaterThan(150);
    const found = files.filter((f) => catches(readFileSync(f, 'utf8')).some((b) => [...b.matchAll(/(?:NextResponse|Response)\.json\(([\s\S]{0,400}?)\);/g)].some(([, args]) => !/status\s*:|error\s*:/.test(args)))).map((f) => f.slice('app/api/'.length, -'/route.ts'.length));
    expect(found.sort()).toEqual(Object.keys(RIGHT).sort());
  });
  it('the answer: 503, a code, when to come back, and nothing of the error', async () => {
    const r = storeUnavailable('x', new Error('password authentication failed for user "postgres"')); const body = await r.text();
    expect([r.status, r.headers.get('retry-after'), JSON.parse(body).code]).toEqual([503, '10', 'STORE_UNAVAILABLE']); expect(body).not.toMatch(/password|postgres/);
  });
});
