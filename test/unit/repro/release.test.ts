import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
// @ts-expect-error plain JavaScript: it runs with nothing but Node.js
import { compare, publicVariables, readRelease, RELEASE_PATH, releaseFiles, releaseRoot, sha256 } from '../../../scripts/repro/release.mjs';

const script = (name: string) => resolve('scripts/repro', name);
const run = (name: string, args: string[], cwd: string, env: Record<string, string> = {}) =>
  new Promise<{ code: number; out: string }>((done) => execFile(process.execPath, [script(name), ...args], { cwd, env: { PATH: process.env.PATH!, ...env } }, (e, a, b) => done({ code: e ? Number(e.code) : 0, out: a + b })));

let dir: string;
const put = (at: string, text: string) => { mkdirSync(dirname(join(dir, at)), { recursive: true }); writeFileSync(join(dir, at), text); };
const COMMIT = 'ab'.repeat(20);
const RELAY = 'https://relay.ledgerchat.org';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'release-'));
  put('.next/BUILD_ID', 'aBcDeFgHiJkLmNoP');
  put('.next/required-server-files.json', JSON.stringify({ config: { env: { NEXT_PUBLIC_BUILD_EPOCH: '1798160000000' } } }));
  put('.next/static/chunks/main-1.js', `const relay="${RELAY}"`);
  put('.next/static/aBcDeFgHiJkLmNoP/_buildManifest.js', 'self.x=1');
  put('.next/static/css/a.css', 'a{}');
  put('.next/server/secret.js', 'server only');
  put('public/sw.js', 'self.y=1');
  put('public/icon.png', 'png');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const write = async (env: Record<string, string> = {}) => {
  const r = await run('write-release.mjs', [], dir, { RAILWAY_GIT_COMMIT_SHA: COMMIT, ...env });
  return { ...r, release: JSON.parse(readFileSync(join(dir, 'public', RELEASE_PATH), 'utf8')) };
};

describe('the list of a release', () => {
  it('has what the browser is given and nothing of the server', async () => {
    const { release } = await write();
    expect(Object.keys(release.files)).toEqual(['/_next/static/aBcDeFgHiJkLmNoP/_buildManifest.js', '/_next/static/chunks/main-1.js', '/_next/static/css/a.css', '/sw.js']);
    expect(release).toMatchObject({ v: 1, commit: COMMIT, epoch: '1798160000000', buildId: 'aBcDeFgHiJkLmNoP', node: process.version, hidden: [] });
    expect(release.folder).toMatch(/release-\w+$/); // where it was built
    expect(release.root).toBe(sha256(Object.entries(release.files).map(([at, h]) => `${h}  ${at}\n`).join('')));
    expect(readRelease(release).root).toBe(release.root);
  });

  it('publishes a value only when the browser has it already, or it is a switch', async () => {
    const { release, out } = await write({ NEXT_PUBLIC_RELAY: RELAY, NEXT_PUBLIC_FLAG: 'on', NEXT_PUBLIC_MISTAKE: 'sk_live_4f9a', NEXT_PUBLIC_EMPTY: '', DATABASE_URL: 'postgres://secret' });
    expect(release.variables).toEqual({ NEXT_PUBLIC_FLAG: 'on', NEXT_PUBLIC_RELAY: RELAY });
    expect(release.hidden).toEqual(['NEXT_PUBLIC_MISTAKE']);
    expect(JSON.stringify(release) + out).not.toMatch(/sk_live|postgres/);
    expect(publicVariables({ NEXT_PUBLIC_A: 'x"y' }, () => false).hidden).toEqual(['NEXT_PUBLIC_A']);
  });

  it('does not stop a deploy when it cannot be written', async () => {
    rmSync(join(dir, '.next', 'BUILD_ID'));
    const r = await run('write-release.mjs', [], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('release not written');
  });

  it('is refused when it was changed or points outside', async () => {
    const { release } = await write();
    const files = { ...release.files, '/sw.js': '0'.repeat(64) };
    expect(() => readRelease({ ...release, files })).toThrow('own root');
    for (const at of ['//evil.example/x.js', '/../x.js', '/a?b', 'x.js']) expect(() => readRelease({ ...release, files: { [at]: '0'.repeat(64) }, root: releaseRoot({ [at]: '0'.repeat(64) }) })).toThrow('not a release');
    for (const bad of [null, {}, { ...release, v: 2 }, { ...release, commit: 'main' }, { ...release, folder: '/app; rm -rf /' }, { ...release, folder: 'app' }, { ...release, variables: { PATH: '/tmp' } }]) expect(() => readRelease(bad)).toThrow();
    expect(compare({ a: '1', b: '2' }, { b: '3', c: '4' })).toEqual(['different  b', 'extra      c', 'missing    a']);
  });

  it('is open to anybody, without a session and from any country', async () => {
    const { middleware } = await import('@/middleware');
    const res = await middleware(new NextRequest(`https://ledgerchat.org${RELEASE_PATH}`, { headers: { 'cf-ipcountry': 'US' } }), {} as never);
    expect(res?.status).toBe(200);
    expect(res?.headers.get('location')).toBeNull();
  });
});

describe('building it again', () => {
  it('stops in another folder, where the files could not be the same', async () => {
    const { release } = await write();
    const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, env: { PATH: process.env.PATH!, HOME: dir, GIT_AUTHOR_NAME: 'x', GIT_AUTHOR_EMAIL: 'x@x', GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: 'x@x' } }).toString().trim();
    git('init', '-q'); git('add', 'public/sw.js'); git('commit', '-qm', 'x');
    const list = join(dir, 'list.json');
    const rebuild = async (change: object) => { writeFileSync(list, JSON.stringify({ ...release, commit: git('rev-parse', 'HEAD'), ...change })); return run('rebuild.mjs', [list], dir); };
    expect(await rebuild({ folder: '/app' })).toMatchObject({ code: 2, out: expect.stringContaining('The release was built in /app') });
    expect(await rebuild({ commit: COMMIT })).toMatchObject({ code: 2, out: expect.stringContaining('git checkout') });
  });
});

describe('checking a site from outside', () => {
  let server: Server;
  let origin: string;
  let html: string;
  let change: Record<string, string>;
  let signedIn: string;
  beforeEach(async () => {
    await write();
    signedIn = '';
    html = '<script src="/_next/static/chunks/main-1.js"></script><script src="/i18n/es.0123456789abcdef.js"></script><script>1</script>';
    change = {};
    const files = releaseFiles(dir);
    server = createServer((q, r) => {
      const at = q.url!;
      if (['/', '/connect', '/docs/bn254'].includes(at)) return r.end(html);
      if (at === RELEASE_PATH) return r.end(change[at] ?? readFileSync(join(dir, 'public', at)));
      if (at === signedIn) { r.statusCode = 303; r.setHeader('location', '/connect'); return r.end(); }
      if (!(at in files) || change[at] === '') { r.statusCode = 404; return r.end(); }
      return r.end(change[at] ?? readFileSync(join(dir, at.startsWith('/_next/') ? `.next/${at.slice(7)}` : `public${at}`)));
    });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterEach(() => new Promise((ok) => server.close(ok)));
  const check = (...args: string[]) => run('check-site.mjs', [origin, ...args], dir);

  it('passes when every file is the one of the list', async () => {
    const r = await check();
    expect(r.out).toContain('ok      4 files are the ones of the list');
    expect(r.out).toContain(COMMIT);
    expect(r.code).toBe(0);
  });

  it('finds a script that was changed, one that is missing and one that nobody listed', async () => {
    change = { '/_next/static/chunks/main-1.js': 'steal()', '/sw.js': '' };
    html += '<script async src="/_next/static/chunks/only-for-you.js"></script><script src="https://evil.example/x.js"></script>';
    const r = await check();
    expect(r.code).toBe(1);
    expect(r.out).toContain('different  /_next/static/chunks/main-1.js');
    expect(r.out).toContain('missing    /sw.js');
    expect(r.out).toContain('/ loads a script that is not in the list');
    expect(r.out).toContain('https://evil.example/x.js');
  });

  it('a site that changes its files and its list has another root than the build', async () => {
    const before = JSON.parse(readFileSync(join(dir, 'public', RELEASE_PATH), 'utf8'));
    const files = { ...before.files, '/sw.js': sha256('steal()') };
    change = { '/sw.js': 'steal()', [RELEASE_PATH]: JSON.stringify({ ...before, files, root: releaseRoot(files) }) };
    expect((await check()).code).toBe(0); // Alone it cannot know. That is why somebody else builds it.
    const r = await check(before.root);
    expect(r.code).toBe(1);
    expect(r.out).toContain('the root is not the expected one');
  });

  it('says which scripts it could not see, and never excuses one of the build', async () => {
    signedIn = '/sw.js';
    expect(await check()).toMatchObject({ code: 0, out: expect.stringContaining('not looked at: /sw.js') });
    signedIn = '/_next/static/chunks/main-1.js';
    expect(await check()).toMatchObject({ code: 1, out: expect.stringContaining('missing    /_next/static/chunks/main-1.js') });
  });

  it('says so when there is no list', async () => {
    change = { [RELEASE_PATH]: '{}' };
    expect((await check()).code).toBe(2);
  });
});
