/**
 * Communities: every member reads and writes (1 December 2026). Five members, some devices
 * offline, one person with two devices: whoever is online acts, the waiting device never blocks.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { WelcomeQueue } from '@/lib/communities/welcome-queue';
import { communitiesToWelcome, markWaitingHere } from '@/lib/communities/waiting-here';
import { reconcileMembers, serverMembers } from '@/lib/communities/mls-membership';

const w = (n: number) => '0x' + String(n).repeat(40).slice(0, 40);
const FIVE = [1, 2, 3, 4, 5].map(w);

describe('community access with five members', () => {
  it('any online member adds everyone the server lists and never removes anyone', () => {
    const c = { ownerAddress: FIVE[0], members: FIVE.slice(1).map((walletAddress) => ({ walletAddress, role: 'MEMBER' })) };
    expect(serverMembers(c).sort()).toEqual([...FIVE].sort());
    // Only the owner and member 2 are in the group; member 3 is online and acts.
    const plan = reconcileMembers(serverMembers(c), [FIVE[0], FIVE[1], FIVE[2]], FIVE[2]);
    expect(plan.add.sort()).toEqual([FIVE[3], FIVE[4]].sort());
    expect(plan.remove).toEqual([]);
  });

  it('every online member and the waiting person’s own devices see who is waiting', () => {
    const q = new WelcomeQueue(60_000);
    q.add('c1', FIVE[3], 0); // member 4, new phone
    q.add('c1', FIVE[4], 1); // member 5, new computer
    for (const m of FIVE.slice(0, 3)) expect(q.pendingFor(['c1'], m, 2)).toEqual([{ communityId: 'c1', waiting: 2 }]);
    // Member 4's other device (same wallet) acts too.
    expect(q.pendingFor(['c1'], FIVE[3], 2)).toEqual([{ communityId: 'c1', waiting: 2, own: true }]);
  });

  it('the welcomer skips only the case where the one waiting is this very tab', () => {
    markWaitingHere('c9', true);
    expect(communitiesToWelcome([{ communityId: 'c9', waiting: 1, own: true }])).toEqual([]);
    expect(communitiesToWelcome([{ communityId: 'c9', waiting: 2, own: true }])).toEqual(['c9']);
    markWaitingHere('c9', false);
    expect(communitiesToWelcome([{ communityId: 'c9', waiting: 1, own: true }])).toEqual(['c9']);
    expect(communitiesToWelcome([{ communityId: 'c8', waiting: 1 }, { communityId: '' }])).toEqual(['c8']);
  });

  it('acts every 4 s while someone waits, and the reader never blocks', () => {
    const hook = fs.readFileSync('hooks/useCommunityWelcomer.ts', 'utf8');
    expect(hook).toMatch(/export const WAITING_EVERY_MS = 4_000;/);
    expect(hook).toMatch(/const ids = communitiesToWelcome\(/);
    const reader = fs.readFileSync('components/communities/CommunityReader.tsx', 'utf8');
    expect(reader).toContain('data-testid="mls-access-steps"');
    expect(reader).toContain("window.addEventListener('beforeunload', warn)");
    expect(reader).toContain('markWaitingHere(communityId, true)');
    expect(reader).toContain('data-testid="mls-history-pending"');
    expect(reader).not.toMatch(/lg-sync-dot|animate-(pulse|ping|spin)/);
    // The composer stays open while waiting (posts are queued, then sent).
    expect(reader).not.toMatch(/const mayWrite = !awaitingAccess/);
  });
});
