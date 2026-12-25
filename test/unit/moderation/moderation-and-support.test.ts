/**
 * Moderation, support tickets, visibility and coin marks (16 Dec 2026,
 * docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §8). Pure rules are tested by calling them; routes and
 * screens by reading their source, as test/unit/moderation/store-moderation.test.ts does.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import {
  parseOperatorList, reportKey, cleanEvidence, applyCommunityAction, inDiscover, canJoin, settingsLocked,
  suspensionIsLive, suspensionMatches, suspensionUntil, groupReports, EVIDENCE_MAX, normalizeCommunityStatus,
} from '@/lib/moderation/policy';
import {
  makeTicketRef, isTicketRef, validateNewTicket, validateReply, priorityFor, userCanSetStatus, statusAfterReply,
  hasUnseenReply, TICKET_CATEGORIES,
} from '@/lib/support/policy';
import { CATEGORY_LABELS, STATUS_LABELS, TICKET_STATUSES } from '@/lib/support/categories';
import { hasTokenMark, hasUsdcMark } from '@/components/tokens/TokenLogo';
import { PUBLIC_TIP_TOKENS } from '@/lib/payments/publicTipTokens';
import { retiredPageTarget } from '@/lib/security/retiredRoutes';

const read = (f: string) => readFileSync(f, 'utf8');
const A = (c: string) => '0x' + c.repeat(40);

describe('operators', () => {
  it('reads ADMIN_ADDRESSES, falls back to ADMIN_WALLET_ADDRESS, lowercases and drops junk', () => {
    expect([...parseOperatorList(`${A('A')}, nope ,${A('b')}`, A('c'))]).toEqual([A('a'), A('b')]);
    expect([...parseOperatorList('', A('C'))]).toEqual([A('c')]);
    expect(parseOperatorList(undefined, undefined).size).toBe(0);
  });
  it('every /api/operator route checks the operator itself, and the list never reaches the client', () => {
    for (const f of [
      'app/api/operator/reports/route.ts', 'app/api/operator/communities/route.ts', 'app/api/operator/communities/[id]/route.ts',
      'app/api/operator/suspensions/route.ts', 'app/api/operator/suspensions/[id]/route.ts', 'app/api/operator/tickets/route.ts',
      'app/api/operator/tickets/[id]/route.ts', 'app/api/operator/actions/route.ts',
    ]) {
      const src = read(f);
      const handlers = (src.match(/export async function (GET|POST|PATCH|DELETE)/g) ?? []).length;
      expect((src.match(/await requireOperator\(req\)/g) ?? []).length, f).toBeGreaterThanOrEqual(f.includes('tickets/[id]') ? 1 : handlers);
    }
    expect(read('app/api/operator/me/route.ts')).toMatch(/\{ operator: !!\(await operatorFor\(req\)\) \}/);
    const guard = read('lib/moderation/operator.ts');
    expect(guard).toMatch(/resolveVerifiedCaller\(req\)/);
    expect(guard).toMatch(/requireAdmin\(req\) === null/);
    expect(read('components/operator/OperatorPanel.tsx')).not.toMatch(/ADMIN_ADDRESSES|ADMIN_WALLET_ADDRESS/);
  });
});

describe('reports', () => {
  it('one key per target', () => {
    expect(reportKey('account', { address: A('A') })).toBe(`account:${A('a')}`);
    expect(reportKey('community', { communityId: 'abc_1' })).toBe('community:abc_1');
    expect(reportKey('member', { communityId: 'c1', address: A('b') })).toBe(`member:c1:${A('b')}`);
    expect(reportKey('community', { communityId: 'bad id' })).toBeNull();
    expect(reportKey('message', { messageHash: 'short' })).toBeNull();
  });
  it('attached text is trimmed and capped', () => {
    expect(cleanEvidence('  hi  ')).toBe('hi');
    expect(cleanEvidence('   ')).toBeNull();
    expect(cleanEvidence(42)).toBeNull();
    expect(cleanEvidence('x'.repeat(EVIDENCE_MAX + 50))).toHaveLength(EVIDENCE_MAX);
  });
  it('groups by target, counts people once, child safety first', () => {
    const g = groupReports([
      { messageHash: 'k1', reporterAddress: A('a'), reason: 'spam', status: 'PENDING', timestamp: '2026-12-16T10:00:00Z' },
      { messageHash: 'k1', reporterAddress: A('A'), reason: 'spam', status: 'PENDING', timestamp: '2026-12-16T10:05:00Z' },
      { messageHash: 'k1', reporterAddress: A('b'), reason: 'sexual', status: 'ESCALATED', timestamp: '2026-12-16T10:06:00Z' },
      { messageHash: 'k2', reporterAddress: A('c'), reason: 'child_safety', status: 'ESCALATED', timestamp: '2026-12-16T09:00:00Z', kind: 'community', communityId: 'c9', evidence: 'text' },
    ]);
    expect(g.map((x) => x.key)).toEqual(['k2', 'k1']);
    expect(g[1].reporters).toBe(2);
    expect(g[1].status).toBe('ESCALATED');
    expect(g[1].reasons).toEqual({ spam: 2, sexual: 1 });
    expect(g[0]).toMatchObject({ childSafety: true, kind: 'community', communityId: 'c9', evidence: ['text'] });
  });
  it('the report keeps kind, reason, account, community and chosen text; a child-safety report opens an urgent ticket', () => {
    const route = read('app/api/moderation/report/route.ts');
    expect(route).toMatch(/kind: storedKind/);
    expect(route).toMatch(/communityId: storedCommunity/);
    // A message: the text chosen; an account: the details written (design 195, 24 Dec 2026); never for a community.
    // A story (25 Dec 2026): from our own record, never from the body (report-story-and-member.dom.test.ts).
    expect(route).toMatch(/: kind === 'message' \|\| kind === 'account' \? cleanEvidence\(body\?\.evidence\) : null;/);
    expect(route).toMatch(/if \(childSafety && !already\)/);
    expect(route).toMatch(/\{ priority: 'urgent', reportKey: messageHash, author: 'system' \}/);
    // The identity is the session's, never the body's.
    expect(route).toMatch(/const reporterAddress = await getVerifiedCaller\(req\)/);
  });
  it('the sheet sends the text only when the person switches it on, and says so', () => {
    const sheet = read('components/chat/ReportMessageSheet.tsx');
    expect(sheet).toMatch(/const \[includeText, setIncludeText\] = useState\(false\)/);
    expect(sheet).toMatch(/setIncludeText\(false\)/);
    expect(sheet).toMatch(/We send moderation this message's text, its fingerprint and the reason/);
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    expect(v2).toMatch(/\.\.\.\(includeText \? \{ evidence: content\.slice\(0, 2000\) \} : \{\}\)/);
  });
  it('a member can report a community from Manage', () => {
    const manage = read('components/communities/CommunityManage.tsx');
    expect(manage).toMatch(/kind: 'community', communityId, reason/);
    expect(manage).toMatch(/view === 'report' && !isOwner/);
  });
});

describe('communities', () => {
  it('each action leads to one status, and only from where it applies', () => {
    expect(applyCommunityAction('ACTIVE', 'hide')).toEqual({ ok: true, status: 'HIDDEN' });
    expect(applyCommunityAction('HIDDEN', 'freeze')).toEqual({ ok: true, status: 'FROZEN' });
    expect(applyCommunityAction('FROZEN', 'remove')).toEqual({ ok: true, status: 'REMOVED' });
    expect(applyCommunityAction('REMOVED', 'restore')).toEqual({ ok: true, status: 'ACTIVE' });
    expect(applyCommunityAction('REMOVED', 'hide').ok).toBe(false);
    expect(applyCommunityAction('ACTIVE', 'unfreeze').ok).toBe(false);
    expect(normalizeCommunityStatus('weird')).toBe('ACTIVE');
  });
  it('Discover, joining and settings follow the status', () => {
    expect(['ACTIVE', 'HIDDEN', 'FROZEN', 'REMOVED'].map(inDiscover)).toEqual([true, false, false, false]);
    expect(['ACTIVE', 'HIDDEN', 'FROZEN', 'REMOVED'].map(canJoin)).toEqual([true, true, false, false]);
    expect(['ACTIVE', 'HIDDEN', 'FROZEN', 'REMOVED'].map(settingsLocked)).toEqual([false, false, true, true]);
  });
  it('the routes apply the gates', () => {
    const list = read('app/api/chat/communities/route.ts');
    expect(list).toMatch(/where: \{ isPrivate: false, moderationStatus: 'ACTIVE' \}/);
    expect(list).toMatch(/const suspended = await refuseIfSuspended\(caller\)/);
    expect(list).toMatch(/refuseIfCommunityLocked\(communityId\)/);
    const join = read('app/api/chat/communities/join/route.ts');
    expect(join).toMatch(/const suspended = await refuseIfSuspended\(caller\)/);
    expect(join).toMatch(/const closed = refuseJoin\(community\)/);
    expect((read('app/api/chat/communities/[id]/members/route.ts').match(/refuseIfCommunityLocked\(communityId\)/g) ?? []).length).toBe(2);
    const detail = read('app/api/chat/communities/[id]/route.ts');
    expect(detail).toMatch(/community\.moderationStatus === 'REMOVED' && !isMember/);
    expect(read('app/api/chat/stories/route.ts')).toMatch(/const suspended = await refuseIfSuspended\(caller\)/);
  });
  it('deleting a community deletes its posts too, on both routes, and never one Ledger Chat froze or removed', () => {
    for (const f of ['app/api/chat/communities/route.ts', 'app/api/chat/communities/[id]/route.ts']) {
      const src = read(f);
      expect(src, f).toMatch(/communityPost\.deleteMany\(\{ where: \{ communityId/);
      expect(src, f).toMatch(/\$transaction\(\[/);
    }
  });
  it('members see who acted and why, and can appeal', () => {
    const banner = read('components/communities/ModerationBanner.tsx');
    expect(banner).toMatch(/\/support\?category=appeal/);
    expect(banner).toMatch(/Ledger Chat removed this community\./);
    expect(read('components/communities/CommunityReader.tsx')).toMatch(/<ModerationBanner community=\{moderation\}/);
    expect(read('components/communities/CommunityManage.tsx')).toMatch(/<ModerationBanner community=\{community\} isAdmin=\{isAdmin\} \/>/);
  });
});

describe('suspensions', () => {
  const s = { id: '1', wallet: A('a'), docKeys: ['d1', 'd2'], personKey: 'p1', reason: 'x' };
  it('match the wallet, any document or the person', () => {
    expect(suspensionMatches(s, { wallet: A('A') })).toBe(true);
    expect(suspensionMatches(s, { wallet: A('b'), docKeys: ['d2'] })).toBe(true);
    expect(suspensionMatches(s, { wallet: A('b'), personKey: 'p1' })).toBe(true);
    expect(suspensionMatches(s, { wallet: A('b'), docKeys: ['d9'], personKey: 'p9' })).toBe(false);
  });
  it('end when lifted or past their date', () => {
    const now = Date.parse('2026-12-16T12:00:00Z');
    expect(suspensionIsLive(s, now)).toBe(true);
    expect(suspensionIsLive({ ...s, liftedAt: new Date(now) }, now)).toBe(false);
    expect(suspensionIsLive({ ...s, until: new Date(now - 1) }, now)).toBe(false);
    expect(suspensionUntil('7', now)?.toISOString()).toBe('2026-12-23T12:00:00.000Z');
    expect(suspensionUntil('', now)).toBeNull();
    expect(suspensionUntil(-3, now)).toBeNull();
  });
  it('another document of the person cannot open a new account, and the app says so', () => {
    expect(read('lib/personhood/store.ts')).toMatch(/suspendedPerson = await findSuspensionForPerson\(docKey, personKey\);[\s\S]*return \{ ok: false, code: 'CHECK_UNAVAILABLE' \};[\s\S]*if \(suspendedPerson\) return \{ ok: false, code: 'SUSPENDED' \}/);
    expect(read('components/connect/PersonhoodVerify.tsx')).toMatch(/case 'SUSPENDED':/);
  });
  it('the suspension check fails closed (operator decision, 17 Dec 2026), and keeps no document data', () => {
    const store = read('lib/moderation/store.ts');
    expect(store).toMatch(/suspension lookup failed, refusing/);
    expect(store).not.toMatch(/lookup failed, allowing/);
    expect(read('lib/moderation/gates.ts')).toMatch(/SuspensionCheckUnavailable\) return NextResponse\.json\(CHECK_UNAVAILABLE_BODY, \{ status: 503 \}\)/);
    expect(read('app/api/chat/communities/[id]/members/route.ts')).toMatch(/suspended === 'unavailable'/);
    expect(read('components/connect/PersonhoodVerify.tsx')).toMatch(/case 'CHECK_UNAVAILABLE':/);
    expect(read('prisma/schema.prisma')).toMatch(/model PersonSuspension \{[^}]*docKeys\s+String\[\]/);
  });
});

describe('tickets', () => {
  it('references are LC- and six unambiguous characters', () => {
    const ref = makeTicketRef(new Uint8Array([0, 1, 2, 3, 30, 255]));
    expect(isTicketRef(ref)).toBe(true);
    expect(ref.slice(3)).not.toMatch(/[IOL01]/);
    for (let i = 0; i < 50; i++) expect(isTicketRef(makeTicketRef())).toBe(true);
  });
  it('validates the form and refuses recovery phrases and keys', () => {
    const ok = validateNewTicket({ category: 'abuse', subject: 'Obscene group', body: 'A public group named hola posts obscene pictures.' });
    expect(ok.ok).toBe(true);
    expect(validateNewTicket({ category: 'nope', subject: 'abc', body: '0123456789' })).toMatchObject({ ok: false, code: 'CATEGORY' });
    expect(validateNewTicket({ category: 'bug', subject: 'ab', body: '0123456789' })).toMatchObject({ ok: false, code: 'SUBJECT' });
    const key = 'ab'.repeat(32);
    expect(validateNewTicket({ category: 'account', subject: 'my key', body: `here it is ${key} please` })).toMatchObject({ ok: false, code: 'SECRET' });
    const words = new Set(['abandon', 'ability', 'able', 'about', 'above', 'absent', 'absorb', 'abstract', 'absurd', 'abuse', 'access', 'accident']);
    const phrase = [...words].join(' ');
    expect(validateReply({ body: phrase }, words)).toMatchObject({ ok: false, code: 'SECRET' });
    expect(validateReply({ body: '   ' })).toMatchObject({ ok: false, code: 'BODY' });
  });
  it('priority, transitions and unseen answers', () => {
    expect(priorityFor('child_safety')).toBe('urgent');
    expect(priorityFor('appeal')).toBe('high');
    expect(priorityFor('bug')).toBe('normal');
    expect(userCanSetStatus('OPEN', 'CLOSED')).toBe(true);
    expect(userCanSetStatus('CLOSED', 'CLOSED')).toBe(false);
    expect(userCanSetStatus('RESOLVED', 'OPEN')).toBe(true);
    expect(userCanSetStatus('OPEN', 'RESOLVED')).toBe(false);
    expect(statusAfterReply('OPEN', 'operator')).toBe('WAITING_USER');
    expect(statusAfterReply('WAITING_USER', 'user')).toBe('OPEN');
    expect(statusAfterReply('RESOLVED', 'user')).toBe('OPEN');
    expect(hasUnseenReply({ lastOperatorAt: '2026-12-16T10:00:00Z', userSeenAt: '2026-12-16T09:00:00Z' })).toBe(true);
    expect(hasUnseenReply({ lastOperatorAt: '2026-12-16T10:00:00Z', userSeenAt: '2026-12-16T11:00:00Z' })).toBe(false);
    expect(hasUnseenReply({ lastOperatorAt: null })).toBe(false);
  });
  it('a person only reaches their own tickets; identity comes from the session', () => {
    const one = read('app/api/support/tickets/[id]/route.ts');
    expect(one).toMatch(/const ticket = await getTicket\(id, caller\)/);
    expect(one).toMatch(/\{ error: 'Not found' \}, \{ status: 404/);
    const list = read('app/api/support/tickets/route.ts');
    expect(list).toMatch(/const caller = await getVerifiedCaller\(req\)/);
    expect(list).not.toMatch(/body\??\.wallet/);
    expect(read('lib/support/store.ts')).toMatch(/if \(wallet\) where\.wallet = wallet\.toLowerCase\(\)/);
  });
  it('/support is served: the old redirect to /docs/contact is gone (it hid the page in production)', () => {
    expect(retiredPageTarget('/support')).toBeNull();
    expect(retiredPageTarget('/operator')).toBeNull();
    expect(retiredPageTarget('/contact')).toBe('/docs/contact');
  });
  it('every category and status has a label; Settings links to Support', () => {
    for (const c of TICKET_CATEGORIES) expect(CATEGORY_LABELS[c]).toBeTruthy();
    for (const s of TICKET_STATUSES) expect(STATUS_LABELS[s]).toBeTruthy();
    expect(read('components/chat/LedgerSettingsFull.tsx')).toMatch(/\{ id: 'support', label: 'Support and reports'[^\n]*href: '\/support' \}/);
    expect(existsSync('app/support/page.tsx') && existsSync('app/operator/page.tsx')).toBe(true);
  });
});

describe('visibility', () => {
  it('settings sheets are capped at the screen and scroll inside', () => {
    const s = read('components/chat/LedgerSettingsFull.tsx');
    expect(s).toMatch(/maxHeight: 'calc\(100dvh - max\(12px, env\(safe-area-inset-top\)\)\)'/);
    expect(s).toMatch(/className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid="settings-sheet-scroll"/);
    expect(read('components/link/LinkedDevicesPanel.tsx')).toMatch(/className="sticky top-0 z-10 -mx-6 mb-4 flex/);
  });
  it('the new screens respect safe areas and wrap long text (Frame and AskSheet in components/operator/kit.tsx)', () => {
    const kit = read('components/operator/kit.tsx');
    expect(kit).toMatch(/env\(safe-area-inset-top\)/);
    expect(kit).toMatch(/env\(safe-area-inset-bottom\)/);
    expect(kit).toMatch(/min-h-\[100dvh\]/);
    expect(kit).toMatch(/maxHeight: 'calc\(100dvh - max\(12px, env\(safe-area-inset-top\)\)\)'/);
    // The chips row scrolls sideways through ScrollRow (17 Dec 2026: fade and arrows instead of a hard cut).
    expect(kit).toMatch(/<ScrollRow /);
    expect(read('components/shared/ScrollRow.tsx')).toMatch(/overflow-x-auto/);
    for (const f of ['components/support/SupportCenter.tsx', 'components/operator/OperatorPanel.tsx']) {
      const src = read(f);
      expect(src, f).toMatch(/<Frame /);
      expect(src, f).toMatch(/break-words/);
      expect(src, f).toMatch(/min-h-\[44px\]|min-h-\[48px\]/);
    }
  });
});

describe('coin marks', () => {
  it('the four public tip coins show a real mark', () => {
    for (const t of PUBLIC_TIP_TOKENS) expect(hasTokenMark(t.symbol), t.symbol).toBe(true);
    expect(hasUsdcMark('cUSDC')).toBe(true);
    expect(hasTokenMark('HLC')).toBe(false);
  });
  it('the files exist, are plain SVG and are attributed', () => {
    for (const f of ['eth', 'usdt', 'dai']) {
      const svg = read(`public/tokens/${f}.svg`);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).not.toMatch(/<script|\son[a-z]+=|href=|foreignObject/i);
    }
    const attribution = read('public/tokens/ATTRIBUTION.md');
    expect(attribution).toMatch(/cryptocurrency-icons/);
    expect(attribution).toMatch(/CC0-1\.0/);
  });
  it('the tip picker and the send sheet use them, and the sheet no longer translates an icon', () => {
    expect(read('components/chat/settings/PublicTipTokenPicker.tsx')).toMatch(/<TokenLogo symbol=\{t\.symbol\} size=\{32\} \/>/);
    const send = read('components/chat/NativeCryptoSendModal.tsx');
    expect(send).toMatch(/DAI: <TokenLogo symbol="DAI" size=\{20\} \/>/);
    expect(send).not.toMatch(/tr\(t\.icon\)/);
  });
});

describe('suspension check fails closed (operator decision, 17 Dec 2026)', () => {
  it('throws SuspensionCheckUnavailable when the table cannot be read, and the gate answers 503', async () => {
    const g = globalThis as unknown as { prisma?: unknown };
    const before = g.prisma;
    g.prisma = { personSuspension: { findMany: async () => { throw new Error('db down'); } }, personhoodBinding: { findUnique: async () => null }, personhoodDocument: { findMany: async () => [] } };
    try {
      const { vi } = await import('vitest');
      vi.resetModules();
      const store = await import('@/lib/moderation/store');
      await expect(store.findSuspensionForWallet('0x' + 'a'.repeat(40))).rejects.toBeInstanceOf(store.SuspensionCheckUnavailable);
      await expect(store.findSuspensionForPerson('d'.repeat(64), null)).rejects.toBeInstanceOf(store.SuspensionCheckUnavailable);
      const gates = await import('@/lib/moderation/gates');
      const res = await gates.refuseIfSuspended('0x' + 'a'.repeat(40));
      expect(res?.status).toBe(503);
      expect(await res?.json()).toMatchObject({ code: 'CHECK_UNAVAILABLE' });
    } finally {
      g.prisma = before;
    }
  });
});
