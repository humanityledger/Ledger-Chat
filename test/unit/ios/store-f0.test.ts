/**
 * iPhone app, phase F0 (docs/audit/IOS/ESTADO.md, 15 Dec 2026):
 *  - the dormant Google sign-in is gone (App Store 2.5.19; 4.8 would follow if it were offered);
 *  - /.well-known/ is served without a session, so Apple can read apple-app-site-association and
 *    security.txt is not redirected to /connect;
 *  - the contact page names the support address chosen for the App Store listing (T13).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');
const code = (p: string) =>
  fs.readFileSync(path.join(root, p), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

describe('no dormant Google sign-in', () => {
  it('lib/auth.ts has no Google provider', () => {
    const src = code('lib/auth.ts');
    expect(src).not.toMatch(/next-auth\/providers\/google|GoogleProvider|GOOGLE_CLIENT_(ID|SECRET)/);
  });

  it("NextAuth's Google routes answer 410 at the edge; session routes stay served", async () => {
    const { isRetiredApiRoute } = await import('@/lib/security/retiredRoutes');
    expect(isRetiredApiRoute('/api/auth/signin/google')).toBe(true);
    expect(isRetiredApiRoute('/api/auth/callback/google')).toBe(true);
    expect(isRetiredApiRoute('/api/auth/callback/google/')).toBe(true);
    for (const r of ['/api/auth/verify-session', '/api/auth/session-heal', '/api/siwe/verify']) {
      expect(isRetiredApiRoute(r)).toBe(false);
    }
  });
});

describe('/.well-known/ without a session', () => {
  it('is a public prefix, matched by whole path segment', async () => {
    const { isPublicPath } = await import('@/middleware');
    expect(isPublicPath('/.well-known/apple-app-site-association')).toBe(true);
    expect(isPublicPath('/.well-known/security.txt')).toBe(true);
    expect(isPublicPath('/.well-known-evil/x')).toBe(false);
  });
});

describe('support contact (T13)', () => {
  it('the contact page offers help@ledgerchat.org for help with the app', async () => {
    const { contact } = await import('@/lib/docs/pages/company');
    const cards = contact.blocks.flatMap((b: any) => (b.t === 'cards' ? b.items : []));
    const help = cards.find((c: any) => c.href === 'mailto:help@ledgerchat.org');
    expect(help).toBeTruthy();
    expect(help.text).toContain('help@ledgerchat.org');
  });
});
