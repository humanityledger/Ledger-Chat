/**
 * /api/beta/cusdc/status: the signed-in wallet's place in the closed cUSDC beta.
 *   GET   { wallet, open, reasons, member, active, access, accessReasons, visibility, capacity, remaining, notice: { version, text } }
 *   POST  { notice: true, noticeVersion }  records that the member confirmed the current notice
 *
 * `access` is true only when the beta is open and this wallet is an active member who confirmed
 * the current notice (lib/beta/cusdc-beta.ts). The client shows cUSDC only on access: true, and
 * CUSDC_GATES stay untouched. Signed session only; stores the confirmation time and version only.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { parseAgreementCaps } from '@/lib/aztec/wallet/config';
import {
  BETA_NOTICE, BETA_NOTICE_VERSION, betaCapacity, cusdcBetaDecision, cusdcBetaEntry, cusdcBetaProgram, cusdcBetaVisibility, cusdcCap, recordedCusdc,
} from '@/lib/beta/cusdc-beta';
import { confirmBetaNotice, memberState, remainingPlaces } from '@/lib/beta/cusdc-beta-store';
import type { MemberState } from '@/lib/beta/cusdc-beta';
import { prismaBetaStore } from '@/lib/beta/cusdc-beta-prisma';
import { applyBetaPass } from '@/lib/beta/pass';
import { chatWithoutDocument, visibilityWithoutDocument } from '@/lib/access/chat-without-document';
import { personhoodRequired } from '@/lib/personhood/config';
import { bindingForWallet, faceChecked, readBinding } from '@/lib/personhood/store';
import { requestState, type RequestState } from '@/lib/beta/cusdc-beta-request';
import { hasReservedInvite, prismaRequestStore } from '@/lib/beta/cusdc-beta-request-prisma';
import record from '../../../../../deployments/aztec-mainnet.json';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

async function who(req: NextRequest) {
  const a = (await getVerifiedCaller(req))?.toLowerCase() ?? null;
  return a && /^0x[0-9a-f]{40}$/.test(a) ? a : null;
}

function programInput(now: Date) {
  const entry = cusdcBetaEntry(record);
  const cusdc = recordedCusdc(record);
  let caps: Readonly<Record<string, bigint>> = {};
  try {
    caps = parseAgreementCaps(JSON.parse(process.env.NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS || 'null'));
  } catch {
    caps = {};
  }
  return { entry, cusdc, cap: cusdcCap(caps, cusdc), now };
}

export async function GET(req: NextRequest) {
  const w = await who(req);
  if (!w) return NextResponse.json({ error: 'Sign in with your Ethereum wallet.' }, { status: 401, headers: NO_STORE });
  const input = programInput(new Date());
  const program = cusdcBetaProgram(input);
  let member: MemberState | null = null;
  let members: number | null = null;
  let request: RequestState = 'none';
  let reserved = false;
  // 24 Dec 2026: an account that began with a chip and no face check (lib/personhood/chip.ts, off) is a document, not a
  // proven person: it cannot send either, whichever way the chat is open.
  let noFace = false;
  // When the invitation was redeemed: Settings shows it (components/beta/BetaMembership.tsx).
  let since: string | null = null;
  try {
    [member, members] = await Promise.all([
      prismaBetaStore.findMember(w).then((row) => {
        const at = (row as { joinedAt?: unknown } | null)?.joinedAt;
        since = at instanceof Date && !Number.isNaN(at.getTime()) ? at.toISOString() : null;
        return memberState(row);
      }),
      // Only the capacity pill needs this; without it the page shows no count.
      prismaBetaStore.countMembers().catch(() => null),
    ]);
    if (personhoodRequired()) {
      const row = await readBinding(w);
      noFace = !!row && !faceChecked(row);
    }
    // A request sent from /beta, and an invitation the operator reserved for this wallet. Neither is
    // needed for access, so a failure here never closes the page.
    if (!member) {
      [request, reserved] = await Promise.all([
        prismaRequestStore.find(w).then(requestState).catch(() => 'none' as const),
        hasReservedInvite(w, new Date()).catch(() => false),
      ]);
    }
  } catch {
    // Fail-closed: no database answer means no access.
    return NextResponse.json({ error: 'The beta status is not available right now.' }, { status: 503, headers: NO_STORE });
  }
  // Chatting without a document (off by default) never lets an account send cUSDC without it. The wallet asks
  // here before every payment, so this is the check that counts. No database answer: not verified.
  // 18 Dec 2026 (the operator): from today, not only after the temporary Ethereum access ends. The required switch,
  // not the enforced one: that access still lets those accounts in, and their money can still leave (exits).
  const needsDocument = noFace || (chatWithoutDocument() && personhoodRequired() && !(await bindingForWallet(w).catch(() => null)));
  const decision = cusdcBetaDecision({ ...input, member });
  const access = needsDocument && decision.ok ? { ok: false as const, reasons: ['Verify with ZKPassport to send cUSDC.'] } : decision;
  const visibility = cusdcBetaVisibility({ ...input, member });
  const capacity = betaCapacity(input.entry);
  const res = NextResponse.json(
    {
      // The signed-in wallet, so /beta shows which account joins.
      wallet: w,
      // The chat is open to everyone; the pass marks a member, and cUSDC is checked per payment.
      gate: input.entry?.enabled === true,
      open: program.ok,
      reasons: program.ok ? [] : program.reasons,
      member: !!member,
      active: !!member?.active,
      since: member ? since : null,
      access: access.ok,
      accessReasons: access.ok ? [] : access.reasons,
      // send | exits | hidden: a revoked member or a paused beta keeps the balance visible (exits).
      visibility: needsDocument ? visibilityWithoutDocument(visibility) : visibility,
      capacity,
      remaining: remainingPlaces(capacity, members),
      notice: { version: BETA_NOTICE_VERSION, text: BETA_NOTICE },
      request,
      reserved,
    },
    { headers: NO_STORE },
  );
  // The chat pass follows membership on every read: set for members (revoked ones too), cleared otherwise.
  await applyBetaPass(res, w, !!member);
  return res;
}

export async function POST(req: NextRequest) {
  const w = await who(req);
  if (!w) return NextResponse.json({ error: 'Sign in with your Ethereum wallet.' }, { status: 401, headers: NO_STORE });
  // JSON only: a cross-site form cannot send application/json without a preflight (CSRF defence in depth).
  if (!(req.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'Send JSON.' }, { status: 415, headers: NO_STORE });
  }
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  try {
    const r = await confirmBetaNotice(prismaBetaStore, { wallet: w, notice: body?.notice, noticeVersion: body?.noticeVersion, now: new Date() });
    return NextResponse.json(r.body, { status: r.status, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'The beta status is not available right now.' }, { status: 503, headers: NO_STORE });
  }
}
