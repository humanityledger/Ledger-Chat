/** The code of whoever reviews the app in a store (lib/g8/humanGate.ts): what it replaces, and what it does not. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { leadingZeroBits } from '@/lib/g8/humanGateMath';
import { issueChallenge, openReceipt, reviewCode, verifyHumanGateSubmission } from '@/lib/g8/humanGate';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-secret-for-humangate-0123456789';
const NOW = Date.parse('2026-12-25T12:00:00Z'), CODE = 'play-7k2m-q9xd-4hvt-w3sn';
afterEach(() => vi.unstubAllEnvs());

function attempt(more: Record<string, unknown>, at = 2000) {
  const { token, payload } = issueChallenge('orbit', undefined, NOW);
  let n = 0; while (leadingZeroBits(createHash('sha256').update(`${payload.seedHex}:${n}`).digest()) < payload.difficulty) n++;
  const sub = { challengeToken: token, mode: 'orbit', powNonce: String(n), trustedRatio: 1, ...more };
  return { sub, send: () => verifyHumanGateSubmission(sub, { now: NOW + at, redis: null }) };
}

it('exists only with a day, not past and not far, and a long code', () => {
  expect(reviewCode(NOW, `2027-02-28:${CODE}`)).toBe('play7k2mq9xd4hvtw3sn');
  for (const raw of [undefined, '', CODE, `2026-12-24:${CODE}`, `2027-12-31:${CODE}`, `2027-13-45:${CODE}`, '2027-02-28:short', '2027-02-28:----------------', `2027-02-28:${CODE} x`]) expect(reviewCode(NOW, raw), String(raw)).toBeNull();
});

it('takes the place of the movement, as people type it on a phone', async () => {
  vi.stubEnv('HUMAN_GATE_REVIEW', `2027-02-28:${CODE}`);
  for (const code of [CODE, ` ${CODE.toUpperCase()} `, 'play 7k2m q9xd 4hvt w3sn']) {
    const r = await attempt({ code }).send();
    expect(r).toMatchObject({ ok: true, byCode: true });
    expect(openReceipt((r as { receipt: string }).receipt, NOW + 3000)).toBeTruthy();
  }
});

it('and of nothing else: the work, the single use, the clock and the wrong code are as always', async () => {
  vi.stubEnv('HUMAN_GATE_REVIEW', `2027-02-28:${CODE}`);
  const once = attempt({ code: CODE });
  expect(await once.send()).toMatchObject({ ok: true });
  expect(await once.send()).toEqual({ ok: false, reason: 'replay' });
  expect(await attempt({ code: CODE, powNonce: 'x' }).send()).toEqual({ ok: false, reason: 'pow' });
  expect(await attempt({ code: CODE }, 500).send()).toEqual({ ok: false, reason: 'server-clock' });
  for (const code of ['', 'play', `${CODE}x`, 'a'.repeat(200)]) expect(await attempt({ code }).send()).toEqual({ ok: false, reason: 'code' });
  expect(await attempt({ code: 7 }).send()).toMatchObject({ ok: false, reason: 'few-samples' });
});

it('without the variable there is no code, and the page does not offer one', async () => {
  vi.stubEnv('HUMAN_GATE_REVIEW', '');
  expect(await attempt({ code: '' }).send()).toEqual({ ok: false, reason: 'code' });
  expect(await attempt({ code: CODE }).send()).toEqual({ ok: false, reason: 'code' });
  expect(readFileSync('app/api/g8/humangate/challenge/route.ts', 'utf8')).toMatch(/\.\.\.\(reviewCode\(\) \? \{ code: true \} : \{\}\)/);
  expect(readFileSync('components/connect/HumanGateCard.tsx', 'utf8')).toMatch(/\{inApp && takesCode && phase !== 'passed'/);
});
