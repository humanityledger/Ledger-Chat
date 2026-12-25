/** lib/crypto/server-keys.ts and the script that makes the keys: attack A36, a key the root did not appoint. */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { certificateText, certifiedKey, SERVER_CERT_SCHEME, serverSaid, serverSays, type ServerCertificate, type ServerRoots } from '@/lib/crypto/server-keys';
import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { slh_dsa_sha2_256s } from '@noble/post-quantum/slh-dsa.js';
import pinned from '@/deployments/server-signing-roots.json';

const dir = mkdtempSync(path.join(tmpdir(), 'root-'));
const run = (...a: string[]) => execFileSync(process.execPath, ['scripts/security/server-root.mjs', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const at = (d: string) => new Date(d + 'T12:00:00Z');
const secretOf = (f: string) => new Uint8Array(Buffer.from(readFileSync(f, 'utf8').trim().split('.')[1], 'base64url'));

describe('A36', () => {
  it('only a key appointed by a pinned root, for that use and on those days, speaks for the server', async () => {
    const [r1, r2, k1] = ['r1', 'r2', 'k1'].map((x) => path.join(dir, x));
    const out1 = run('root', r1), root = JSON.parse(out1), other = JSON.parse(run('root', r2));
    const certOut = run('key', r1, 'same-person', '2027-01-01', '2027-03-31', k1), cert: ServerCertificate = JSON.parse(certOut);
    // The secrets are in files only their owner reads, and nowhere else.
    for (const f of [r1, r2, k1]) expect(statSync(f).mode & 0o777).toBe(0o600);
    expect(out1 + certOut).not.toContain(readFileSync(r1, 'utf8').trim().split('.')[1].slice(0, 40));
    // The first 32 bytes of an ML-DSA secret key are public: they open the public key too. What follows is not.
    expect(certOut).not.toContain(readFileSync(k1, 'utf8').trim().split('.')[1].slice(44, 84));
    expect(() => run('root', r1)).toThrow(); // never over another
    expect(() => run('key', r1, 'same-person', '2027-01-01', '2028-01-01', path.join(dir, 'k2'))).toThrow(); // a year is too long

    const roots: ServerRoots = { version: 1, roots: [root] };
    const key = secretOf(k1), say = await serverSays('hello', key, 'same-person');
    const ask = (o: { text?: string; sig?: Uint8Array; cert?: unknown; roots?: ServerRoots; now?: Date } = {}) => serverSaid(o.text ?? 'hello', o.sig ?? say, o.cert ?? cert, 'same-person', o.roots ?? roots, o.now ?? at('2027-02-01'));
    expect(await ask()).toBe(true);
    expect(await ask({ roots: { version: 1, roots: [other, root] } })).toBe(true);

    expect(await ask({ roots: { version: 1, roots: [other] } })).toBe(false); // another root
    expect(await ask({ roots: pinned as ServerRoots })).toBe(false); // as delivered: none
    for (const d of ['2026-12-31', '2027-04-01']) expect(await ask({ now: at(d) }), d).toBe(false);
    for (const d of ['2027-01-01', '2027-03-31']) expect(await ask({ now: at(d) }), d).toBe(true);
    expect(await ask({ text: 'hellp' })).toBe(false);
    // A certificate with anything changed: its days, its use, its key.
    const mine = ml_dsa87.keygen(new Uint8Array(32).fill(3)), mineKey = Buffer.from(mine.publicKey).toString('base64url');
    for (const c of [{ ...cert, to: '2027-04-05' }, { ...cert, from: '2026-12-30' }, { ...cert, key: mineKey }, { ...cert, v: 2 }, { ...cert, sig: cert.sig.slice(0, 100) + (cert.sig[100] === 'A' ? 'B' : 'A') + cert.sig.slice(101) }, { ...cert, sig: '' }, { ...cert, use: 'other' }, null, 'x']) {
      expect(await certifiedKey(c, 'same-person', roots, at('2027-02-01')), JSON.stringify(c)?.slice(0, 60)).toBeNull();
    }
    // Signed by the right root, and still not good: for another use, or for a whole year.
    const sign = (c: any) => ({ ...c, sig: Buffer.from(slh_dsa_sha2_256s.sign(new TextEncoder().encode(certificateText(c)), secretOf(r1), { context: new TextEncoder().encode(SERVER_CERT_SCHEME) })).toString('base64url') });
    const { sig: _, ...plain } = cert;
    for (const c of [sign({ ...plain, use: 'other' }), sign({ ...plain, to: '2027-12-31' })]) expect(await certifiedKey(c, 'same-person', roots, at('2027-02-01'))).toBeNull();
    expect(await ask({ sig: await serverSays('hello', mine.secretKey, 'same-person') })).toBe(false);
    rmSync(dir, { recursive: true });
  }, 120_000);
});
