/**
 * Moderation gates for the community and account routes (16 Dec 2026,
 * docs/plan/PROMPT_MODERACION_Y_SOPORTE.md). Each returns a response to send, or null to go on.
 * Lookups fail open (lib/moderation/store.ts): a missing table never locks everyone out.
 */
import { NextResponse } from 'next/server';
import { canJoin, communityLockedBody, normalizeCommunityStatus, settingsLocked, suspendedBody } from './policy';
import { communityModeration, findSuspensionForWallet } from './store';

/** 403 with the reason and how to appeal when the person behind this wallet is suspended. */
export async function refuseIfSuspended(wallet: string | null | undefined): Promise<NextResponse | null> {
  if (!wallet) return null;
  const s = await findSuspensionForWallet(wallet);
  return s ? NextResponse.json(suspendedBody(s), { status: 403 }) : null;
}

/** 423 while Ledger Chat froze or removed the community: settings, invites and roles stay as they are. */
export async function refuseIfCommunityLocked(communityId: string | null | undefined): Promise<NextResponse | null> {
  if (!communityId) return null;
  const m = await communityModeration(String(communityId));
  return settingsLocked(m.status) ? NextResponse.json(communityLockedBody(m.status, m.reason), { status: 423 }) : null;
}

/** For a community row already loaded: 423 when nobody may join it. */
export function refuseJoin(community: { moderationStatus?: unknown; moderationReason?: string | null } | null | undefined): NextResponse | null {
  if (!community || canJoin(community.moderationStatus)) return null;
  return NextResponse.json(communityLockedBody(normalizeCommunityStatus(community.moderationStatus), community.moderationReason), { status: 423 });
}
