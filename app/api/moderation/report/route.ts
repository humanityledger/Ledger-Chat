import { NextRequest, NextResponse } from 'next/server';
import { autoHideOnReports } from '@/lib/moderation/raidStore';
import { prisma } from '@/lib/prisma';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { cleanEvidence, isCommunityId, REPORT_REASON_VALUES } from '@/lib/moderation/policy';
import { storyQuoteKind } from '@/lib/chat/story-reply';
import { createTicket, notifyOperator } from '@/lib/support/store';
import { readJson } from '@/lib/security/readJson';

/**
 * POST /api/moderation/report
 * ───────────────────────────────────────────────────────────────
 * Receives abuse reports from Ledger Chat.
 *
 * - Escalates a message once 3 DIFFERENT people have reported it. Before,
 *   the count included repeat reports, so one account could escalate any
 *   message on its own by reporting it three times.
 * - One report per person and message; reports are rate limited.
 * - Notifies the admin webhook (MODERATION_WEBHOOK_URL) when it escalates.
 * - Reports an account as well as a message (design 195): kind "account" with its address.
 * - "child_safety" escalates on the first report and is marked as such for the person on duty
 *   (Child safety standards, /child-safety; Google Play Child Safety Standards, App Store 1.2).
 * - Moderation and support (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md): the report keeps its
 *   kind, reason, reported account and community, so the operator sees them at /operator (they used to
 *   travel only in the webhook). A whole community can be reported (kind "community"). The reporter may
 *   attach the text they see ("evidence", off by default in the app); otherwise no message text is sent.
 *   An account report may carry a few lines the reporter wrote (design 195, same field, optional).
 *   A child-safety report also opens an urgent support ticket in the reporter's name, so the person on
 *   duty can ask for more and the reporter can follow it in Support.
 * - Stories (25 Dec 2026): story:<id>. Our server holds a story for 24 hours and can read it, so its author and the words of a
 *   text story come from that record and not from the reporter, and stay with the report after the story is gone.
 */
const ESCALATE_AT = 3;
const HASH_RE = /^[A-Za-z0-9:_\-./+=]{8,200}$/;
const REASON_MAX = 200;

export async function POST(req: NextRequest) {
  try {
    const reporterAddress = await getVerifiedCaller(req);
    if (!reporterAddress) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit(reporterAddress, { max: 20, windowSec: 3600, prefix: 'rl:mod-report' });
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many reports. Try again later.' }, { status: 429, headers: retryAfter(rl) });
    }

    const { body, refused } = await readJson<any>(req, { allowEmpty: true, allowNul: true });
    if (refused) return refused;
    const { timestamp, reason, reportedAddress } = body ?? {};
    const kind: 'message' | 'account' | 'community' = body?.kind === 'account' ? 'account' : body?.kind === 'community' ? 'community' : 'message';
    const reportedValid = typeof reportedAddress === 'string' && /^0x[0-9a-fA-F]{40,64}$/.test(reportedAddress);
    if (kind === 'account' && (!reportedValid || reportedAddress.toLowerCase() === reporterAddress.toLowerCase())) {
      return NextResponse.json({ error: 'Missing or invalid account' }, { status: 400 });
    }
    const communityId = isCommunityId(body?.communityId) ? body.communityId : null;
    if (kind === 'community' && !communityId) {
      return NextResponse.json({ error: 'Missing or invalid community' }, { status: 400 });
    }
    // An account or a community report is filed under its own key, so the same rules apply: one report per person.
    const messageHash = kind === 'account' ? `account:${String(reportedAddress).toLowerCase()}`
      : kind === 'community' ? `community:${communityId}`
      : body?.messageHash;

    if (typeof messageHash !== 'string' || !HASH_RE.test(messageHash)) {
      return NextResponse.json({ error: 'Missing or invalid message hash' }, { status: 400 });
    }
    const when = typeof timestamp === 'number' || typeof timestamp === 'string' ? new Date(timestamp) : new Date();
    const safeWhen = Number.isNaN(when.getTime()) ? new Date() : when;
    const safeReason = typeof reason === 'string' ? reason.slice(0, REASON_MAX) : 'Not specified';
    // A member reported from a community (MemberSheet: member:<community>:<address>) keeps its community.
    const memberMatch = /^member:([A-Za-z0-9_-]{1,64}):/.exec(messageHash);
    const storyMatch = /^story:([A-Za-z0-9_-]{1,64})$/.exec(messageHash);
    const story = storyMatch
      ? await prisma.story.findUnique({ where: { id: storyMatch[1] }, select: { authorAddress: true, mediaType: true, contentUrl: true } }).catch(() => null)
      : null;
    if (story && story.authorAddress.toLowerCase() === reporterAddress.toLowerCase()) {
      return NextResponse.json({ error: 'This story is yours' }, { status: 400 });
    }
    const storedKind = memberMatch ? 'member' : storyMatch ? 'story' : kind;
    const storedCommunity = communityId ?? memberMatch?.[1] ?? null;
    // A message: the text the reporter chose to attach. An account: the details they wrote (design 195).
    const evidence = storyMatch ? (story && storyQuoteKind(story.mediaType) === 'text' ? cleanEvidence(story.contentUrl) : null)
      : kind === 'message' || kind === 'account' ? cleanEvidence(body?.evidence) : null;
    const reported = storyMatch ? story?.authorAddress.toLowerCase() ?? null : reportedValid ? String(reportedAddress).toLowerCase() : null;
    const safeReported = reported ?? 'unknown';
    const childSafety = safeReason === 'child_safety';

    // One report per person per message.
    const already = await prisma.moderationReport.findFirst({
      where: { messageHash, reporterAddress },
      select: { id: true },
    });
    if (!already) {
      const data = { reporterAddress, messageHash, timestamp: safeWhen, status: 'PENDING' };
      const detail = {
        kind: storedKind,
        reason: (REPORT_REASON_VALUES as readonly string[]).includes(safeReason) ? safeReason : safeReason.slice(0, 80),
        reportedAddress: reported,
        communityId: storedCommunity,
        evidence,
      };
      // Until migration 20261216120000 is applied the detail columns do not exist: the report is still kept.
      await (prisma.moderationReport as any).create({ data: { ...data, ...detail } })
        .catch(() => prisma.moderationReport.create({ data }));
    }

    const reporters = await prisma.moderationReport.findMany({
      where: { messageHash },
      select: { reporterAddress: true, status: true },
      distinct: ['reporterAddress'],
      take: 50,
    });
    const reportCount = reporters.length;
    const wasEscalated = reporters.some(r => r.status === 'ESCALATED');

    let autoAction: string | null = null;
    if (reportCount >= (childSafety ? 1 : ESCALATE_AT)) {
      autoAction = 'ESCALATED';
      if (!wasEscalated || childSafety) { // a child-safety report always reaches the person on duty
        await prisma.moderationReport.updateMany({ where: { messageHash }, data: { status: 'ESCALATED' } });
        const webhookUrl = process.env.MODERATION_WEBHOOK_URL;
        if (webhookUrl) {
          try {
            await fetch(webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                event: childSafety ? 'CHILD_SAFETY_REPORT' : kind === 'account' ? 'ACCOUNT_ESCALATED' : 'MESSAGE_ESCALATED',
                kind,
                messageHash,
                reportCount,
                reportedAddress: safeReported,
                reason: safeReason,
                timestamp: new Date().toISOString(),
              }),
              signal: AbortSignal.timeout(5_000),
            });
          } catch (webhookErr) {
            console.warn('[Moderation] Webhook notify failed:', webhookErr);
          }
        }
      }
    }

    // Several people (or one child-safety report) take a public community out of Discover until the
    // operator looks at it (lib/moderation/raid.ts shouldAutoHide).
    if (storedKind === 'community' && storedCommunity) void autoHideOnReports(storedCommunity);

    // A child at risk: an urgent ticket the person on duty answers in Support (once per reporter and target).
    let ticketRef: string | null = null;
    if (childSafety && !already) {
      try {
        const ticket = await createTicket(reporterAddress, {
          category: 'child_safety',
          subject: kind === 'community' ? 'Child safety report about a community' : kind === 'account' ? 'Child safety report about an account' : storedKind === 'member' ? 'Child safety report about a member of a community' : storedKind === 'story' ? 'Child safety report about a story' : 'Child safety report about a message',
          body: `Report sent from the app. Target: ${messageHash}.${evidence ? (kind === 'account' || storedKind === 'member' ? ' The reporter added details.' : storedKind === 'story' ? ' The words of the story are kept with the report.' : ' The reporter attached the text they see.') : ''} Reply here to ask the reporter for anything else.`,
          communityId: storedCommunity,
          reportedAddress: reported,
        }, { priority: 'urgent', reportKey: messageHash, author: 'system' });
        ticketRef = ticket.ref;
        await notifyOperator('CHILD_SAFETY_TICKET', ticket);
      } catch (e) {
        console.warn('[Moderation] child-safety ticket not created:', (e as Error)?.message);
      }
    }

    return NextResponse.json({
      ticketRef,
      success: true,
      message: 'Report submitted. Our moderation team will review it.',
      autoAction,
      reportCount,
    });
  } catch (error) {
    console.error('[Moderation Report Error]:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
