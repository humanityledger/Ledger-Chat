/** The weekly post-quantum re-check (scripts/security/pq-reverify.mjs), 4 Dec 2026. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { kexOf, wasmHasXwing } from '../../../scripts/security/pq-reverify.mjs';
import { PQ_LAYERS } from '@/lib/security/post-quantum';

describe('post-quantum re-verify', () => {
  it('reads kex from a Cloudflare trace', () => {
    expect(kexOf('fl=1\nh=ledgerchat.org\nkex=X25519MLKEM768\ntls=TLSv1.3\n')).toBe('X25519MLKEM768');
    expect(kexOf('tls=TLSv1.3\nkex=X25519\n')).toBe('X25519');
    expect(kexOf('nothing')).toBeNull();
  });
  it('finds X-Wing in wasm bytes', () => {
    expect(wasmHasXwing(Buffer.from('\0asm..XWING_MLKEM_768_DRAFT_6..'))).toBe(true);
    expect(wasmHasXwing(Buffer.from('\0asm..MLKEM..'))).toBe(false);
  });
  it('checks exactly the layers the inventory calls hybrid, weekly, on Node 24', () => {
    expect(PQ_LAYERS.filter((l) => l.status === 'hybrid').map((l) => l.id).sort()).toEqual(['device-keys', 'transport', 'xmtp-welcome']);
    const script = fs.readFileSync('scripts/security/pq-reverify.mjs', 'utf8');
    for (const l of PQ_LAYERS.filter((x) => x.status === 'hybrid')) expect(script).toContain(`${l.id}:`);
    const wf = fs.readFileSync('.github/workflows/pq-reverify.yml', 'utf8');
    expect(wf).toMatch(/schedule:/);
    expect(wf).toMatch(/node-version: '24'/);
    expect(wf).toContain('node scripts/security/pq-reverify.mjs');
  });
});
