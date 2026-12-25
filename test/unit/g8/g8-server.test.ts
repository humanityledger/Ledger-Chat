import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { checkPublicInputs, verifyAdmissionProof, G8_CIRCUIT, type AdmissionProof, type VerifierState } from '@/lib/g8/verifier';
import { contextBinding, hex32 } from '@/lib/g8/hash';
import { normFingerprint, normAddr } from '@/lib/g8/server';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

async function proof(over: Partial<AdmissionProof['publicInputs']> = {}, tNow = 1_800_000_000, ctx: Partial<AdmissionProof['context']> = {}): Promise<AdmissionProof> {
  const context = { wallet: '0x' + 'a'.repeat(40), inbox: 'inbox-a', nonce: 'f'.repeat(32), tNow, ...ctx };
  return { proofHex: '0x00', context, publicInputs: { root: '0x01', sanctionRoot: '0x02', scope: '0x03', tag: '0x04', context: hex32(await contextBinding(context)), tMin: 1_800_000_000, tierMask: 1, ...over } };
}
function state(over: Partial<VerifierState> = {}): VerifierState {
  const issued = new Set(['f'.repeat(32)]);
  return {
    roots: ['0x01', '0x09'], sanctionRoot: '0x02', myScope: '0x03', now: 1_800_000_000_000,
    wallet: '0x' + 'a'.repeat(40), inbox: 'inbox-a', requiredTierMask: 1,
    consumeNonce: async (n: string) => issued.delete(n),
    ...over,
  };
}
const st = state();

describe('G8 verifier (fail-closed)', () => {
  it('checks root (incl. grace), sanctions, scope, freshness and context binding', async () => {
    expect(await checkPublicInputs(await proof(), st)).toEqual({ ok: true, tag: '0x04' });
    expect(await checkPublicInputs(await proof({ root: '0x09' }), st)).toEqual({ ok: true, tag: '0x04' });
    expect((await checkPublicInputs(await proof({ root: '0x07' }), st))).toEqual({ ok: false, reason: 'root' });
    expect((await checkPublicInputs(await proof({ sanctionRoot: '0x07' }), st))).toEqual({ ok: false, reason: 'sanctions' });
    expect((await checkPublicInputs(await proof({ scope: '0x07' }), st))).toEqual({ ok: false, reason: 'scope' });
    expect((await checkPublicInputs(await proof({}, 1_800_000_500), st))).toEqual({ ok: false, reason: 'stale' });
    const stolen = await proof(); stolen.context = { ...stolen.context, wallet: '0x' + 'e'.repeat(40) };
    expect(await checkPublicInputs(stolen, st)).toEqual({ ok: false, reason: 'context' });
  });
  // Security review H-2 (6 December 2026): t_min and the tier mask bind only at the verifier's level.
  it('refuses a proof whose t_min or tier mask is below what the verifier requires', async () => {
    expect(await checkPublicInputs(await proof({ tMin: 0 }), st)).toEqual({ ok: false, reason: 'expiry' });
    expect(await checkPublicInputs(await proof({ tMin: 1_800_000_000 - 3600 }), st)).toEqual({ ok: false, reason: 'expiry' });
    expect(await checkPublicInputs(await proof({ tierMask: 0 }), st)).toEqual({ ok: false, reason: 'tier' });
    expect(await checkPublicInputs(await proof({ tierMask: 2 }), state({ requiredTierMask: 3 }))).toEqual({ ok: false, reason: 'tier' });
    expect(await checkPublicInputs(await proof({ tierMask: 3 }), state({ requiredTierMask: 3 }))).toEqual({ ok: true, tag: '0x04' });
    // A stricter proof than required is fine.
    expect(await checkPublicInputs(await proof({ tMin: 1_800_100_000, tierMask: 7 }), st)).toEqual({ ok: true, tag: '0x04' });
  });
  // Security review M-2: the context is this verifier's own wallet and inbox, and the nonce is single use.
  it('binds the context to the session wallet and to this inbox, not to what the proof says', async () => {
    // A proof made for another wallet, presented by this session: refused even though it is internally consistent.
    expect(await checkPublicInputs(await proof({}, 1_800_000_000, { wallet: '0x' + 'b'.repeat(40) }), st)).toEqual({ ok: false, reason: 'context' });
    expect(await checkPublicInputs(await proof({}, 1_800_000_000, { inbox: 'inbox-b' }), st)).toEqual({ ok: false, reason: 'context' });
  });
  it('refuses a replayed proof, and a nonce it never issued', async () => {
    const s = state();
    const p = await proof();
    // Pinned (CI wrote lib/g8/circuit-pin.json): this fake proof fails the proof check instead.
    expect(await verifyAdmissionProof(p, s)).toEqual({ ok: false, reason: G8_CIRCUIT ? 'proof' : 'circuit-not-pinned' });
    expect(await verifyAdmissionProof(p, s)).toEqual({ ok: false, reason: 'replay' });
    expect(await verifyAdmissionProof(await proof({}, 1_800_000_000, { nonce: '1'.repeat(32) }), state())).toEqual({ ok: false, reason: 'replay' });
    expect(await verifyAdmissionProof(await proof(), state({ consumeNonce: async () => { throw new Error('store down'); } }))).toEqual({ ok: false, reason: 'replay' });
  });
  it('rejects every proof until the compiled circuit is pinned, and a fake one after (never fakes Level 2)', async () => {
    expect(await verifyAdmissionProof(await proof(), state())).toEqual({ ok: false, reason: G8_CIRCUIT ? 'proof' : 'circuit-not-pinned' });
  });
  it('server stores only fingerprints and addresses in canonical form', () => {
    expect(normFingerprint('a'.repeat(64))).toBe('a'.repeat(64));
    expect(normFingerprint('0x' + 'a'.repeat(64))).toBeNull();
    expect(normAddr(' 0x' + 'A'.repeat(40))).toBe('0x' + 'a'.repeat(40));
    const schema = read('prisma/schema.prisma');
    expect(schema).toMatch(/model G8BlockedFingerprint \{[\s\S]*fingerprint String/);
    expect(schema).not.toMatch(/model G8BlockedFingerprint \{[^}]*tag /);
  });
  it('routes use requireWallet, rate limits and mutual blocks', () => {
    for (const r of ['app/api/g8/challenge/route.ts', 'app/api/g8/invite/route.ts', 'app/api/g8/blocks/route.ts']) {
      const s = read(r);
      expect(s).toMatch(/requireWallet\(req\)/);
      expect(s).toMatch(/checkRateLimit\(auth\.walletAddress, /);
    }
    expect(read('app/api/g8/invite/route.ts')).toMatch(/already used/);
    expect(read('app/api/g8/challenge/route.ts')).toMatch(/isMutuallyBlocked/);
  });
});
