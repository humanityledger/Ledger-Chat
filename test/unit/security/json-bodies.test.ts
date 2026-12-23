import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import pending from './raw-json-routes.json';
import { readJson } from '@/lib/security/readJson';

/**
 * Every API route reads JSON through lib/security/readJson.ts. raw-json-routes.json lists the ones that
 * still call req.json() themselves (each guards null and broken JSON on its own). The list only shrinks.
 */
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? files(path.posix.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.posix.join(dir, e.name)] : []));
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
const RAW = /\b(?:req|request)\.(?:clone\(\)\.)?json\(\)/;
const ALL = files('app/api').map((f) => [f, code(f)] as const);

describe('JSON bodies of the API', () => {
  it('no new route calls req.json() itself, and the list has no leftovers', () => {
    expect(ALL.length).toBeGreaterThan(150);
    expect(ALL.filter(([, c]) => RAW.test(c)).map(([f]) => f).sort()).toEqual(pending);
    expect(pending.length).toBeLessThanOrEqual(23);
  });

  it('no route turns a broken body into {} and then trusts it to be an object', () => {
    expect(ALL.filter(([, c]) => /\.json\(\)\.catch\(\(\) => \(\{\}\)\)/.test(c) && RAW.test(c)).map(([f]) => f)).toEqual([]);
  });

  it('every reader answers its refusal', () => {
    for (const [f, c] of ALL) {
      const reads = c.match(/await readJson(?:<[\s\S]*?>)?\(/g)?.length ?? 0;
      const answers = c.match(/if \((?:read\.)?refused\) return (?:read\.)?refused;/g)?.length ?? 0;
      expect(answers, f).toBe(reads);
    }
  });

  it('a report or a ticket with a NUL in its text still gets through', async () => {
    const req = () => new Request('http://localhost/x', { method: 'POST', body: '{"reason":"a\\u0000b"}' });
    expect((await readJson(req(), { allowNul: true })).body).toEqual({ reason: 'a\u0000b' });
    expect((await readJson(req())).refused?.status).toBe(400);
    for (const f of ['app/api/moderation/report/route.ts', 'app/api/support/tickets/route.ts', 'app/api/support/tickets/[id]/route.ts']) {
      expect(code(f)).toContain('allowNul: true');
    }
  });
});
