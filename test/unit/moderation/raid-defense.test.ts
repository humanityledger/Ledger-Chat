/**
 * Defence against waves of abusive public communities (16 Dec 2026, lib/moderation/raid.ts). Pure rules by
 * calling them; routes and screens by reading their source.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import {
  flagObscene, normalizeForFilter, decidePublicFace, creationLimit, isSurge, shouldAutoHide, accountAgeDays,
  reviewReasonText, NEW_ACCOUNT_DAYS, PUBLIC_COMMUNITIES_PER_DAY, COMMUNITIES_PER_DAY, SURGE_THRESHOLD, REPORTS_TO_HIDE,
} from '@/lib/moderation/raid';
import { applyCommunityAction, inDiscover, canJoin, settingsLocked } from '@/lib/moderation/policy';

const read = (f: string) => readFileSync(f, 'utf8');

describe('obscene-words filter', () => {
  it('catches plain, accented, leetspeak, spaced and Cyrillic forms', () => {
    expect(flagObscene('hola porno gratis')).toBe('porno');
    expect(flagObscene('P0RN0 club')).toBeTruthy();
    expect(flagObscene('p o r n night')).toBeTruthy();
    expect(flagObscene('s.e.x party')).toBe('sex');
    expect(flagObscene('Fotos de COÑO')).toBeTruthy();
    expect(flagObscene('группа хуй')).toBeTruthy();
    expect(flagObscene('free onlyfans leaks')).toBeTruthy();
    expect(flagObscene('', 'nudes every day')).toBe('nudes');
    expect(flagObscene('看黄片')).toBeTruthy();
  });
  it('leaves ordinary names alone', () => {
    for (const ok of ['Lectores de Vallecas', 'Class of 2026', 'Assassin fans', 'Torpedo team', 'Curve finance', 'Pedro y amigos', 'Analysis club', 'Sussex walkers', 'Cocktail hour', 'Scunthorpe united', 'Bitcoin Timișoara']) {
      expect(flagObscene(ok), ok).toBeNull();
    }
  });
  it('normalises before matching', () => {
    expect(normalizeForFilter('PÓRN!!!')).toBe('pornii');
    expect(normalizeForFilter('seeeexxx')).toBe('seexx');
  });
});

describe('who waits for review', () => {
  const base = { reviewAll: false, surgeActive: false, accountAgeDays: 30, name: 'Book club', description: 'We read' };
  it('an established account with a clean name goes straight to Discover', () => {
    expect(decidePublicFace(base)).toEqual({ status: 'ACTIVE', reasons: [] });
  });
  it('review mode, a surge, a new account or a flagged word each send it to review', () => {
    expect(decidePublicFace({ ...base, reviewAll: true }).reasons).toEqual(['review_all']);
    expect(decidePublicFace({ ...base, surgeActive: true }).reasons).toEqual(['surge']);
    expect(decidePublicFace({ ...base, accountAgeDays: NEW_ACCOUNT_DAYS - 1 }).reasons).toEqual(['new_account']);
    expect(decidePublicFace({ ...base, accountAgeDays: null }).status).toBe('PENDING_REVIEW');
    expect(decidePublicFace({ ...base, name: 'xxx party' }).reasons).toEqual(['words:xx']);
  });
  it('the reason members read says why in plain words', () => {
    expect(reviewReasonText(['words:sex'])).toMatch(/name or description/);
    expect(reviewReasonText(['surge'])).toMatch(/reviewing new public communities/);
    expect(reviewReasonText(['new_account'])).toMatch(/new accounts/);
  });
});

describe('limits, surge and reports', () => {
  it('per-person daily limits', () => {
    expect(creationLimit({ publicToday: 0, allToday: 0 }, true)).toBeNull();
    expect(creationLimit({ publicToday: PUBLIC_COMMUNITIES_PER_DAY, allToday: 3 }, true)?.code).toBe('PUBLIC_COMMUNITY_DAILY_LIMIT');
    expect(creationLimit({ publicToday: PUBLIC_COMMUNITIES_PER_DAY, allToday: 3 }, false)).toBeNull();
    expect(creationLimit({ publicToday: 0, allToday: COMMUNITIES_PER_DAY }, false)?.code).toBe('COMMUNITY_DAILY_LIMIT');
  });
  it('the surge breaker and the report threshold', () => {
    expect(isSurge(SURGE_THRESHOLD - 1)).toBe(false);
    expect(isSurge(SURGE_THRESHOLD)).toBe(true);
    expect(shouldAutoHide(REPORTS_TO_HIDE - 1, false)).toBe(false);
    expect(shouldAutoHide(REPORTS_TO_HIDE, false)).toBe(true);
    expect(shouldAutoHide(1, true)).toBe(true);
  });
  it('account age from the verification date', () => {
    const now = Date.parse('2026-12-16T12:00:00Z');
    expect(accountAgeDays('2026-12-14T12:00:00Z', now)).toBe(2);
    expect(accountAgeDays(null, now)).toBeNull();
  });
});

describe('the review status', () => {
  it('is out of Discover, open to invited people, settings not locked, and approved to ACTIVE', () => {
    expect(inDiscover('PENDING_REVIEW')).toBe(false);
    expect(canJoin('PENDING_REVIEW')).toBe(true);
    expect(settingsLocked('PENDING_REVIEW')).toBe(false);
    expect(applyCommunityAction('PENDING_REVIEW', 'approve')).toEqual({ ok: true, status: 'ACTIVE' });
    expect(applyCommunityAction('ACTIVE', 'approve').ok).toBe(false);
    expect(applyCommunityAction('PENDING_REVIEW', 'remove')).toEqual({ ok: true, status: 'REMOVED' });
  });
});

describe('the routes apply it', () => {
  it('creating: daily limit, review for doubtful public faces, surge check', () => {
    const src = read('app/api/chat/communities/route.ts');
    expect(src).toMatch(/const limit = creationLimit\(await creationCounts\(caller\), wantsPublic\)/);
    expect(src).toMatch(/if \(limit\) return NextResponse\.json\(limit, \{ status: 429, headers: retryIn\(3600\) \}\)/);
    expect(src).toMatch(/const face = wantsPublic \? await decideFor\(caller, \{ name, description \}\) : null/);
    expect(src).toMatch(/\.\.\.review,\n {10}\},/);
    expect(src).toMatch(/if \(wantsPublic\) void checkSurge\(\)/);
    // Going public later passes the same review.
    expect(src).toMatch(/if \(current\?\.isPrivate && current\.moderationStatus === 'ACTIVE'\)/);
  });
  it('renaming, a new picture or going public on the detail route is reviewed too', () => {
    const src = read('app/api/chat/communities/[id]/route.ts');
    expect(src).toMatch(/data\.name !== undefined \|\| data\.description !== undefined \|\| data\.avatarUrl !== undefined \|\| data\.isPrivate === false/);
  });
  it('a community report can take it out of Discover; suspending takes the owner\'s communities with them', () => {
    expect(read('app/api/moderation/report/route.ts')).toMatch(/if \(storedKind === 'community' && storedCommunity\) void autoHideOnReports\(storedCommunity\)/);
    expect(read('app/api/operator/suspensions/route.ts')).toMatch(/const communities = await cascadeOwnedCommunities\(gate\.operator, wallet, mode, reason\)/);
  });
  it('bulk actions and switches are for operators only', () => {
    for (const f of ['app/api/operator/communities/bulk/route.ts', 'app/api/operator/switches/route.ts']) {
      const src = read(f);
      const handlers = (src.match(/export async function (GET|POST)/g) ?? []).length;
      expect((src.match(/await requireOperator\(req\)/g) ?? []).length, f).toBe(handlers);
    }
    expect(read('app/api/operator/communities/bulk/route.ts')).toMatch(/ids\.length > MAX/);
  });
  it('the switches table has its migration', () => {
    expect(existsSync('prisma/migrations/20261216150000_moderation_switches/migration.sql')).toBe(true);
    expect(read('prisma/schema.prisma')).toMatch(/model ModerationSwitch \{/);
  });
  it('the creator and the admins are told why it is not in Discover yet', () => {
    expect(read('components/communities/CreateCommunitySheet.tsx')).toMatch(/moderationStatus === 'PENDING_REVIEW'\) toast\(/);
    expect(read('components/communities/ModerationBanner.tsx')).toMatch(/status === 'PENDING_REVIEW'/);
    const panel = read('components/operator/OperatorPanel.tsx');
    expect(panel).toMatch(/\/api\/operator\/switches/);
    expect(panel).toMatch(/\/api\/operator\/communities\/bulk/);
  });
});
