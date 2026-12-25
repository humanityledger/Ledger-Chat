/** scripts/ops/smoke.mjs run against a site of our own: what it lets pass and what it calls broken, from a country that is closed. */
import { execFile } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';

type Page = { status?: number; body: string };
const HEADERS = { 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'self'", 'x-content-type-options': 'nosniff' };
/** Production as the runners of GitHub see it: the app closed, the rest open. */
const SITE: Record<string, Page> = {
  '/': { body: 'home' },
  '/api/health': { body: JSON.stringify({ ok: true, version: { commit: 'abc' } }) },
  '/api/status/alpha': { body: JSON.stringify({ alerts: [] }) },
  '/connect': { status: 451, body: 'Unavailable in US. '.repeat(20) },
  '/child-safety': { body: '<h1>Child safety standards</h1>' },
  '/account/delete': { body: '<h1>Delete your Ledger Chat account</h1>' },
  '/docs/privacy': { body: '<h1>Privacy Policy</h1>' },
  '/.well-known/assetlinks.json': { body: '[]' },
};

async function smoke(changes: Record<string, Page> = {}) {
  const site = { ...SITE, ...changes };
  const server = http.createServer((q, s) => {
    const page = site[new URL(q.url ?? '/', 'http://x').pathname] ?? { status: 404, body: '' };
    s.writeHead(page.status ?? 200, HEADERS); s.end(page.body);
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const out = await new Promise<{ code: number; text: string }>((ok) => {
    execFile(process.execPath, ['scripts/ops/smoke.mjs', url], (e, stdout) => ok({ code: e ? Number(e.code) : 0, text: stdout }));
  });
  server.close();
  return out;
}

describe('after each deploy', () => {
  it('the app closed in this country is well; the pages of Google Play are open', async () => {
    const { code, text } = await smoke();
    expect(code, text).toBe(0);
    expect(text).toContain('ok   Google Play /child-safety');
    expect(text).toContain('names no app yet');
  });
  it.each(['/child-safety', '/account/delete', '/docs/privacy', '/.well-known/assetlinks.json'])('%s closed like the app is a failure', async (path) => {
    const { code, text } = await smoke({ [path]: { status: 451, body: 'Unavailable in US. '.repeat(20) } });
    expect(code).toBe(1);
    expect(text).toMatch(new RegExp(`FAIL Google Play ${path.startsWith('/.') ? 'assetlinks' : path}`));
  });
  it('says which app the domain names', async () => {
    const { code, text } = await smoke({ '/.well-known/assetlinks.json': { body: JSON.stringify([{ target: { package_name: 'org.ledgerchat.app' } }]) } });
    expect(code).toBe(0);
    expect(text).toContain('names org.ledgerchat.app');
  });
});
