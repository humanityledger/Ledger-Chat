/**
 * 24 Dec 2026: an encrypted community whose channel no open device held. Members' devices answered
 * "outside" every few seconds and nobody told the owner, the only one who can recreate the channel.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const G = 'ab'.repeat(16);
const OWNER = `0x${'11'.repeat(20)}`;
const ADMIN = `0x${'22'.repeat(20)}`;
const MEMBER = `0x${'33'.repeat(20)}`;
vi.mock('@/lib/xmtp/groups', async (orig) => ({ ...(await orig<object>()), resolveGroupForClient: vi.fn(async () => null) }));
import { syncCommunitiesMlsMembership } from '@/lib/communities/mls';
import { JOIN_HINT_MS, JOIN_RECREATE_MS, someoneInside, type AnswerReport } from '@/lib/communities/join-status';

const community = { id: 'c1', name: 'Vecinos', communityMls: true, ownerAddress: OWNER, channels: [{ id: 'g', xmtpGroupId: G }], members: [{ walletAddress: OWNER, role: 'ADMIN' }, { walletAddress: ADMIN, role: 'ADMIN' }, { walletAddress: MEMBER, role: 'MEMBER' }], _count: { members: 3 } };
const f = vi.fn(async () => new Response(JSON.stringify({ community }), { status: 200 })) as unknown as typeof fetch;
const run = (me: string, told: (c: { id: string; name: string }) => void) => syncCommunitiesMlsMembership({}, me, f, 0, true, new Set(['c1']), told);
afterEach(() => vi.clearAllMocks());

describe('a channel nobody open can let people into', () => {
  it('tells the owner and an admin, never a plain member', async () => {
    for (const [who, times] of [[OWNER, 1], [ADMIN, 1], [MEMBER, 0]] as const) {
      const told = vi.fn();
      await run(who, told);
      expect(told, who).toHaveBeenCalledTimes(times);
      if (times) expect(told).toHaveBeenCalledWith({ id: 'c1', name: 'Vecinos', apart: false });
    }
  });
  it('any device inside that answered means it is not locked', () => {
    const r = (o: AnswerReport['ch'][string]): AnswerReport => ({ at: 1, role: 'member', ch: { [G]: o } });
    expect(someoneInside([])).toBe(false);
    expect(someoneInside([r('outside'), r('outside')])).toBe(false);
    for (const o of ['added', 'current', 'failed'] as const) expect(someoneInside([r('outside'), r(o)])).toBe(true);
  });
  it('the button comes when the screen says only a device inside can help', () => { expect(JOIN_RECREATE_MS).toBe(JOIN_HINT_MS); });
});
