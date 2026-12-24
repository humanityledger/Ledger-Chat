/**
 * C-017 — GDPR Article 20 Data Export
 * GET /api/user/export
 * Returns all server-side data for the authenticated user as JSON.
 * Does NOT include data encrypted with XMTP (private messages stored client-side).
 */
import { NextRequest, NextResponse } from 'next/server';
import { addressSpellings } from '@/lib/security/address-spellings';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { requireWallet } from '@/lib/security/requireWallet';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  const caller = await requireWallet(req);
  if (caller.errorResponse) return caller.errorResponse;

  const address = caller.walletAddress.toLowerCase();

  // Collect all server-side data for this user. If a part cannot be read, no file is given: one with a part missing
  // looks complete (24 Dec 2026: each part that failed used to be written as empty).
  const spellings = addressSpellings(caller.walletAddress);
  const parts = await Promise.all([
    prisma.user.findFirst({
      where: {
        walletAddress: { in: spellings },
      },
      select: {
        id: true,
        walletAddress: true,
        email: true,
        createdAt: true,
        updatedAt: true,
        displayName: true,
        bio: true,
        avatarUrl: true,
      },
    }),

    prisma.communityMember.findMany({
      where: { walletAddress: { in: spellings } },
      select: {
        communityId: true,
        role: true,
        joinedAt: true,
      },
      take: 1000,
    }),

    prisma.communityPost.findMany({
      where: { authorAddress: { in: spellings } },
      select: {
        id: true,
        communityId: true,
        content: true,
        createdAt: true,
      },
      take: 1000,
      orderBy: { createdAt: 'desc' },
    }),

    prisma.chatContact.findMany({
      where: { owner: { in: spellings } },
      select: {
        peer: true,
        updatedAt: true,
      },
      take: 500,
    }),
  ]).catch((error: unknown) => storeUnavailable('user/export GET', error));
  if (parts instanceof Response) return parts;
  const [profile, communityMemberships, posts, contacts] = parts;

  const exportData = {
    exportedAt: new Date().toISOString(),
    dataController: 'Humanity Ledger',
    subject: address,
    profile,
    communityMemberships,
    publicCommunityPosts: posts,
    contacts,
    note: 'Private messages are stored end-to-end encrypted on XMTP and are not accessible to the server.',
  };

  return new NextResponse(JSON.stringify(exportData, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="humanity-ledger-export-${Date.now()}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
