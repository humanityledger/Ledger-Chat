/**
 * B7: the G8 verifier once the circuit is pinned (lib/g8/circuit-pin.json, written by CI). bb.js is
 * simulated here to check what the verifier hands it; the real verification runs in CI.
 */
import { describe, expect, it, vi } from 'vitest';
import { contextBinding, hex32 } from '@/lib/g8/hash';

const VK = 'ab'.repeat(100);
const calls: Array<{ proof: Uint8Array; publicInputs: string[]; verificationKey: Uint8Array }> = [];
let answer = true;
let destroyed = 0;

vi.mock('@/lib/g8/circuit-pin.json', () => ({ default: { artifactSha256: 'c'.repeat(64), vkHex: VK } }));
vi.mock('@aztec-foundation/bb.js', () => ({
  Barretenberg: { new: async () => ({ destroy: async () => { destroyed++; } }) },
  UltraHonkVerifierBackend: class {
    constructor(public api: unknown) {}
    async verifyProof(x: { proof: Uint8Array; publicInputs: string[]; verificationKey: Uint8Array }) {
      calls.push(x);
      return answer;
    }
  },
}));

const { G8_CIRCUIT, parseCircuitPin, verifyAdmissionProof } = await import('@/lib/g8/verifier');

async function setup(nonce = 'f'.repeat(32)) {
  const context = { wallet: '0x' + 'a'.repeat(40), inbox: 'inbox-a', nonce, tNow: 1_800_000_000 };
  const p = { proofHex: '0x0102', context, publicInputs: { root: '0x01', sanctionRoot: '0x02', scope: '0x03', tag: '0x04', context: hex32(await contextBinding(context)), tMin: 1_800_000_000, tierMask: 1 } };
  const issued = new Set([nonce]);
  const st = { roots: ['0x01'], sanctionRoot: '0x02', myScope: '0x03', now: 1_800_000_000_000, wallet: context.wallet, inbox: 'inbox-a', requiredTierMask: 1, consumeNonce: async (n: string) => issued.delete(n) };
  return { p, st, binding: await contextBinding(context) };
}

describe('G8 verifier with a pinned circuit', () => {
  it('reads the pin', () => {
    expect(G8_CIRCUIT).toEqual({ artifactSha256: 'c'.repeat(64), vkHex: VK });
  });

  it('hands bb.js the pinned VK and the seven public inputs in circuit order, as 32-byte fields', async () => {
    const { p, st, binding } = await setup();
    expect(await verifyAdmissionProof(p, st)).toEqual({ ok: true, tag: '0x04' });
    const c = calls.at(-1)!;
    expect(Buffer.from(c.verificationKey).toString('hex')).toBe(VK);
    expect(Buffer.from(c.proof).toString('hex')).toBe('0102');
    const f = (x: bigint | number) => '0x' + BigInt(x).toString(16).padStart(64, '0');
    expect(c.publicInputs).toEqual([f(1n), f(2n), f(3n), f(4n), f(binding), f(1_800_000_000), f(1)]);
    expect(destroyed).toBeGreaterThan(0);
  });

  it('a proof the backend rejects is refused, and the nonce is still spent', async () => {
    answer = false;
    const { p, st } = await setup('e'.repeat(32));
    expect(await verifyAdmissionProof(p, st)).toEqual({ ok: false, reason: 'proof' });
    answer = true;
    expect(await verifyAdmissionProof(p, st)).toEqual({ ok: false, reason: 'replay' });
  });

  it('a malformed pin pins nothing', () => {
    expect(parseCircuitPin(null)).toBeNull();
    expect(parseCircuitPin({})).toBeNull();
    expect(parseCircuitPin({ artifactSha256: 'c'.repeat(64), vkHex: 'zz' })).toBeNull();
    expect(parseCircuitPin({ artifactSha256: 'c'.repeat(63), vkHex: VK })).toBeNull();
    expect(parseCircuitPin({ artifactSha256: 'c'.repeat(64), vkHex: 'ab' })).toBeNull();
  });
});
