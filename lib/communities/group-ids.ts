/** lib/communities/group-ids.ts (server only): one encrypted group is the channel of one community. */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/** The refusal when a channel already has this group, or null. An error of the database is the caller's: nothing is saved without knowing. */
export async function refuseGroupInUse(xmtpGroupId: string): Promise<NextResponse | null> {
  const taken = await prisma.communityChannel.findFirst({ where: { xmtpGroupId: { in: [...new Set([xmtpGroupId, xmtpGroupId.toLowerCase()])] } }, select: { id: true } });
  return taken ? NextResponse.json({ error: 'This encrypted group already belongs to a channel. Try again: a new one is made.', code: 'GROUP_IN_USE' }, { status: 409 }) : null;
}
