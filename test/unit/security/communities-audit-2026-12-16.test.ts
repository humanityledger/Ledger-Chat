/**
 * Communities security audit, 16 Dec 2026 (docs/audit/COMMUNITIES_SECURITY_AUDIT_2026-12-16.md). One test per
 * fixed finding: pure helpers by calling them, routes by reading their source.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanCommunityText, channelPrice, channelCurrency, channelPosition, isSafeCommunityAvatar, maySeeJoinCode, MAX_CHANNELS } from '@/lib/communities/sanitize';
import { flagImpersonation, decidePublicFace } from '@/lib/moderation/raid';

const read = (f: string) => readFileSync(f, 'utf8');

describe('C-00 a second creation route bypassed every check', () => {
  it('POST /api/communities is gone; its listing shows active public communities only, without channels', () => {
    const src = read('app/api/communities/route.ts');
    expect(src).toMatch(/export async function POST\(\) \{\n {2}return NextResponse\.json\(\{ error: 'Gone'/);
    expect(src).not.toMatch(/community\.create\(/);
    expect(src).toMatch(/moderationStatus: 'ACTIVE'/);
    expect(src).not.toMatch(/channels: \{ orderBy/);
  });
});

describe('C-01 C-02 C-03 C-05 what strangers and members receive', () => {
  it('Discover drops group ids, moderation notes and inline pictures', () => {
    const src = read('app/api/chat/communities/route.ts');
    expect(src).toMatch(/const \{ avatarUrl: _a, moderationReason: _r, moderatedAt: _m, channels, \.\.\.rest \} = c;/);
    expect(src).toMatch(/channels: \(channels \|\| \[\]\)\.map\(\(\{ xmtpGroupId: _g, \.\.\.ch \}: any\) => ch\)/);
  });
  it('the invite code goes only to whoever may invite', () => {
    expect(maySeeJoinCode('OWNER', false)).toBe(true);
    expect(maySeeJoinCode('ADMIN', false)).toBe(true);
    expect(maySeeJoinCode('MODERATOR', null)).toBe(true);
    expect(maySeeJoinCode('MEMBER', false)).toBe(false);
    expect(maySeeJoinCode('MEMBER', undefined)).toBe(false);
    expect(maySeeJoinCode('MEMBER', true)).toBe(true);
    expect(read('app/api/chat/communities/route.ts')).toMatch(/maySeeJoinCode\(role, m\.community\.permissions\?\.addUsers\) \? \{ joinCode \} : \{\}/);
    expect(read('app/api/chat/communities/[id]/route.ts')).toMatch(/const showCode = isMember && maySeeJoinCode\(myRole, community\.permissions\?\.addUsers\)/);
  });
  it('going private rotates the invite code on both routes', () => {
    expect(read('app/api/chat/communities/route.ts')).toMatch(/const rotate = isPrivate === true \? \{ joinCode: generateJoinCode\(\) \+ generateJoinCode\(\) \} : \{\}/);
    expect(read('app/api/chat/communities/[id]/route.ts')).toMatch(/if \(data\.isPrivate === true && community\.isPrivate === false\) data\.joinCode = randomBytes\(20\)/);
  });
});

describe('C-04 C-11 a public face is reviewed on every path', () => {
  it('UPDATE_INFO passes the review', () => {
    expect(read('app/api/chat/communities/route.ts')).toMatch(/if \(current && current\.isPrivate === false && current\.moderationStatus === 'ACTIVE' && \(data\.name !== undefined \|\| data\.description !== undefined\)\)/);
  });
  it('names that pass for Ledger Chat or a partner wait for review', () => {
    expect(flagImpersonation('Ledger Chat Support')).toBe('ledger chat');
    expect(flagImpersonation('L.e.d.g.e.r-C.h.a.t oficial')).toBe('ledger chat');
    expect(flagImpersonation('ZKPassport help desk')).toBe('zkpassport');
    expect(flagImpersonation('Lectores de Vallecas')).toBeNull();
    expect(decidePublicFace({ reviewAll: false, surgeActive: false, accountAgeDays: 30, name: 'Humanity Ledger airdrop' }).reasons).toEqual(['impersonation:humanity ledger']);
  });
});

describe('C-06 nobody is added without a say', () => {
  it('an admin adds someone who asked, or who saved the admin as a contact; never a suspended person', () => {
    const src = read('app/api/chat/communities/[id]/members/route.ts');
    expect(src).toMatch(/if \(suspended\) return NextResponse\.json\(\{ error: 'This person cannot be added\.', code: 'SUSPENDED' \}, \{ status: 403 \}\)/);
    expect(src).toMatch(/if \(!asked && !knows\)/);
    expect(src).toMatch(/owner_peer: \{ owner: target, peer: caller \}/);
  });
});

describe('C-07 C-09 C-13 what goes into the database', () => {
  it('names lose control, bidi-override and invisible characters', () => {
    expect(cleanCommunityText('Ledger‮Chat', 60)).toBe('LedgerChat');
    expect(cleanCommunityText('Le​dger⁦ Chat\u0007', 60)).toBe('Ledger Chat');
    expect(cleanCommunityText('  two   spaces  ', 60)).toBe('two spaces');
    expect(cleanCommunityText('x'.repeat(100), 60)).toHaveLength(60);
    expect(cleanCommunityText(42, 60)).toBe('');
  });
  it('pictures: https up to 2 KB of URL, or a small PNG, JPEG or WebP; no SVG, no GIF', () => {
    expect(isSafeCommunityAvatar('https://example.com/a.png')).toBe(true);
    expect(isSafeCommunityAvatar('https://example.com/' + 'a'.repeat(3000))).toBe(false);
    expect(isSafeCommunityAvatar('http://example.com/a.png')).toBe(false);
    expect(isSafeCommunityAvatar('data:image/png;base64,AAAA')).toBe(true);
    expect(isSafeCommunityAvatar('data:image/svg+xml;base64,AAAA')).toBe(false);
    expect(isSafeCommunityAvatar('data:image/png;base64,' + 'A'.repeat(250_000))).toBe(false);
  });
  it('channel price, currency, position and count are checked', () => {
    expect(channelPrice('5')).toEqual({ ok: true, value: 5 });
    expect(channelPrice(null)).toEqual({ ok: true, value: null });
    expect(channelPrice('abc').ok).toBe(false);
    expect(channelPrice(-1).ok).toBe(false);
    expect(channelPrice(Infinity).ok).toBe(false);
    expect(channelCurrency('usdc')).toEqual({ ok: true, value: 'USDC' });
    expect(channelCurrency({ set: 'x' }).ok).toBe(false);
    expect(channelPosition(3)).toBe(3);
    expect(channelPosition('3')).toBeNull();
    expect(channelPosition(-1)).toBeNull();
    const src = read('app/api/chat/communities/route.ts');
    expect(src).toMatch(/if \(count >= MAX_CHANNELS\)/);
    expect(MAX_CHANNELS).toBe(50);
  });
});

describe('C-08 C-14 C-15 C-16 C-17', () => {
  it('following a re-created community respects Ledger Chat\'s decision', () => {
    expect(read('app/api/chat/communities/join/route.ts')).toMatch(/const closedNext = refuseJoin\(next\);/);
  });
  it('posts of a removed community are for its members only, on both read routes', () => {
    expect(read('app/api/chat/communities/[id]/posts/route.ts')).toMatch(/if \(community\.isPrivate \|\| community\.moderationStatus === 'REMOVED'\)/);
    expect(read('app/api/chat/communities/posts/route.ts')).toMatch(/if \(community\.isPrivate \|\| community\.moderationStatus === 'REMOVED'\)/);
  });
  it('bad numbers and dates answer 400, not 500', () => {
    const src = read('app/api/chat/communities/posts/route.ts');
    expect(src).toMatch(/if \(!Number\.isFinite\(parsedLimit\)\) return NextResponse\.json\(\{ error: 'Invalid limit' \}, \{ status: 400 \}\)/);
    expect(src).toMatch(/Number\.isNaN\(Date\.parse\(d\)\)/);
  });
  it('C-18 a body that is not JSON answers 400', () => {
    // POST and PATCH: lib/security/readJson.ts answers 400 (test/unit/security/read-json.test.ts).
    expect(read('app/api/chat/communities/route.ts').match(/await readJson<any>\(req[^;]*\);\n    if \(refused\) return refused;/g)).toHaveLength(2);
  });
  it('an owner without a member row can open the member list', () => {
    expect(read('app/api/chat/communities/[id]/members/route.ts')).toMatch(/mine\?\.role === 'ADMIN'/);
  });
  it('only established accounts take a community out of Discover by reporting it', () => {
    const src = read('lib/moderation/raidStore.ts');
    expect(src).toMatch(/\(accountAgeDays\(b\.createdAt\) \?\? 0\) >= NEW_ACCOUNT_DAYS/);
    expect(src).toMatch(/r\.reason === 'child_safety' && established\.has/);
  });
});
