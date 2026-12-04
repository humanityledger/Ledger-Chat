/**
 * G7 v3 draft (4 Dec 2026): proof of possession of the incoming viewing key, inside the E2E chat.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { G, GRUMPKIN_N, IVSK_POP_TTL_MS, add, answerChallenge, checkAnswer, makeChallenge, mul, popContext, type IvskChallenge } from '@/lib/aztec/ivsk-challenge';
import { isOnGrumpkin } from '@/lib/aztec/grumpkin';

const err = async (f: () => Promise<unknown>) => { try { await f(); return ''; } catch (e) { return (e as Error).message; } };
const ctx = popContext('0x' + 'ab'.repeat(32), 'inboxA', 'inboxB', 'aztec:1:2070860440');

describe('Grumpkin arithmetic', () => {
  it('n*G is the identity, 2G = G+G and is on the curve, (a+b)G = aG + bG', () => {
    const s = (p: { x: bigint; y: bigint } | null) => (p ? `${p.x},${p.y}` : 'O');
    expect(mul(GRUMPKIN_N, G)).toBeNull();
    const g2 = mul(2n, G)!;
    expect(s(add(G, G))).toBe(s(g2));
    expect(isOnGrumpkin(g2.x, g2.y)).toBe(true);
    const a = 123456789n, b = 987654321987654321n;
    expect(s(mul(a + b, G))).toBe(s(add(mul(a, G), mul(b, G))));
    expect(s(mul(GRUMPKIN_N - 1n, G))).toBe(s({ x: G!.x, y: BigInt('21888242871839275222246405745257275088548364400416034343698204186575808495617') - G!.y }));
  });
});

describe('ivsk possession challenge', () => {
  const ivsk = 0x1234567890abcdef1234567890abcdefn;
  const ivpk = mul(ivsk, G)!;

  it('the holder of ivsk answers; the verifier accepts', async () => {
    const { challenge, secret } = makeChallenge(ctx);
    const r = await answerChallenge(challenge, ivsk, ctx);
    expect(await checkAnswer(challenge, secret, ivpk, r)).toBe(true);
  });

  it('someone with another key cannot answer for this ivpk', async () => {
    const { challenge, secret } = makeChallenge(ctx);
    const r = await answerChallenge(challenge, ivsk + 1n, ctx);
    expect(await checkAnswer(challenge, secret, ivpk, r)).toBe(false);
  });

  it('an answer is bound to its challenge: another nonce, context or point fails', async () => {
    const one = makeChallenge(ctx); const two = makeChallenge(ctx);
    const r = await answerChallenge(one.challenge, ivsk, ctx);
    expect(await checkAnswer(two.challenge, two.secret, ivpk, r)).toBe(false);
    const moved: IvskChallenge = { ...one.challenge, nonce: '0x' + '00'.repeat(32) };
    expect(await checkAnswer(moved, one.secret, ivpk, r)).toBe(false);
  });

  it('the prover refuses another context, an expired or over-long challenge, and points off the curve', async () => {
    const now = Date.now();
    const { challenge } = makeChallenge(ctx, now);
    expect(await err(() => answerChallenge(challenge, ivsk, popContext('0x' + 'cd'.repeat(32), 'inboxA', 'inboxB', 'aztec:1:2070860440'), now))).toMatch(/another address/);
    expect(await err(() => answerChallenge(challenge, ivsk, ctx, now + IVSK_POP_TTL_MS + 1))).toMatch(/expired/);
    expect(await err(() => answerChallenge({ ...challenge, expiresAt: now + IVSK_POP_TTL_MS * 10 }, ivsk, ctx, now))).toMatch(/expired/);
    const off = { ...challenge, ephemeral: { x: challenge.ephemeral.x, y: '0x' + (BigInt(challenge.ephemeral.y) + 1n).toString(16).padStart(64, '0') } };
    expect(await err(() => answerChallenge(off, ivsk, ctx, now))).toMatch(/not on the curve/);
  });

  it('the answer is a domain-separated hash, never the shared point', async () => {
    const { challenge } = makeChallenge(ctx);
    const r = await answerChallenge(challenge, ivsk, ctx);
    const S = mul(ivsk, { x: BigInt(challenge.ephemeral.x), y: BigInt(challenge.ephemeral.y) })!;
    expect(r).toMatch(/^0x[0-9a-f]{64}$/);
    expect(r).not.toContain(S.x.toString(16));
    expect(fs.readFileSync('lib/aztec/ivsk-challenge.ts', 'utf8')).toContain("IVSK_POP_SCHEME = 'hl/ivsk-pop/v1'");
  });

  it('off by default and never on the payment path', () => {
    const src = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    expect(src).toContain("if (!IVSK_POP_ENABLED()) throw new Error('This check is not enabled in this build.');");
    const run = src.slice(src.indexOf('private async runLocked('), src.indexOf('private async runLocked(') + 4000);
    expect(run).not.toMatch(/ivsk/i);
  });
});
