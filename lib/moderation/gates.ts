/**
 * Moderation gates for the community and account routes (16 Dec 2026,
 * docs/plan/PROMPT_MODERACION_Y_SOPORTE.md). Each returns a response to send, or null to go on.
 * The suspension lookup fails closed (operator decision, 17 Dec 2026): when it cannot run, the
 * request is answered 503 "try again", never let through.
 */
import { NextResponse } from 'next/server';
import { canJoin, communityLockedBody, normalizeCommunityStatus, settingsLocked, suspendedBody } from './policy';
import { communityModeration, findSuspensionForWallet, SuspensionCheckUnavailable } from './store';

export const CHECK_UNAVAILABLE_BODY = { error: 'Ledger Chat could not check this account right now. Try again in a minute.', code: 'CHECK_UNAVAILABLE' } as const;

/** 403 with the reason and how to appeal when the person behind this wallet is suspended. */
export async function refuseIfSuspended(wallet: string | null | undefined): Promise<NextResponse | null> {
  if (!wallet) return null;
  let s;
  try {
    s = await findSuspensionForWallet(wallet);
  } catch (e) {
    if (e instanceof SuspensionCheckUnavailable) return NextResponse.json(CHECK_UNAVAILABLE_BODY, { status: 503 });
    throw e;
  }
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
