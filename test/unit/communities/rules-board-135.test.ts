/**
 * Design 135 (26 Dec 2026, wave 96): community rules, form B of docs/plan/fichas/135-normas-de-la-comunidad.md,
 * chosen by the operator in the chat on 26-12-2026 (docs/plan/DECISIONES_2026-12-26.md). The rules are a
 * pinned post of the owner or an admin: no column, route or setting is added.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { RULES_HEADINGS, RULES_MAX_CHARS, composeRules, findRules, mayEditRules, parseRulesPost, rulesLines, sameRules } from '@/lib/communities/rules';
import { MAX_OPEN_POST } from '@/lib/communities/open';
import { manageGroups, manageRows } from '@/components/communities/CommunityManage';
import { ROW_HELP, type Rank } from '@/lib/communities/settings';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const OWNER = '0x' + 'a'.repeat(40), ADMIN = '0x' + 'b'.repeat(40), MOD = '0x' + 'c'.repeat(40), MEMBER = '0x' + 'd'.repeat(40);
const ranks: Record<string, Rank> = { [OWNER]: 'OWNER', [ADMIN]: 'ADMIN', [MOD]: 'MODERATOR', [MEMBER]: 'MEMBER' };
const rankOf = (a: string) => ranks[a.toLowerCase()] ?? null;

describe('from what an admin types to the rules', () => {
  it('one per line, trimmed, empty lines and leading bullets or numbers dropped', () => {
    expect(rulesLines('  Respeto  \n\n• Sin spam\n- Ofertas en su canal\r\n2) Nada fuera sin permiso\n   ')).toEqual(['Respeto', 'Sin spam', 'Ofertas en su canal', 'Nada fuera sin permiso']);
    expect(rulesLines('')).toEqual([]);
    expect(rulesLines('\n \n')).toEqual([]);
  });
  it('the post reads as rules in any app, and reads back the same', () => {
    const post = composeRules('Normas de la comunidad', ['Respeto', 'Sin spam']);
    expect(post).toBe('Normas de la comunidad\n• Respeto\n• Sin spam');
    expect(parseRulesPost(post)).toEqual(['Respeto', 'Sin spam']);
    // An empty heading falls back to the English one.
    expect(composeRules(' ', ['x']).split('\n')[0]).toBe('Community rules');
  });
  it('a post is rules only with one of the headings and at least one rule', () => {
    expect(parseRulesPost('Normas\n• x')).toBeNull();
    expect(parseRulesPost('Community rules')).toBeNull();
    expect(parseRulesPost('hola\nCommunity rules\n• x')).toBeNull();
    expect(parseRulesPost(null)).toBeNull();
    for (const h of RULES_HEADINGS) expect(parseRulesPost(`${h}\n• x`)).toEqual(['x']);
  });
  it('the headings are exactly what the four dictionaries say for «Community rules»', () => {
    const values = ['es', 'de', 'ru', 'zh'].map((l) => JSON.parse(read(`lib/i18n/messages/${l}.json`))['Community rules']);
    expect([...RULES_HEADINGS].sort()).toEqual(['Community rules', ...values].sort());
  });
  it('is as long as a post of an open community may be', () => {
    expect(RULES_MAX_CHARS).toBe(MAX_OPEN_POST);
  });
});

describe('who writes the rules, and which post they are', () => {
  it('only the owner and admins write them', () => {
    expect([mayEditRules('OWNER'), mayEditRules('ADMIN'), mayEditRules('MODERATOR'), mayEditRules('MEMBER'), mayEditRules(null)]).toEqual([true, true, false, false, false]);
  });
  const rules = (id: string, author: string, at: number, ...lines: string[]) => ({ id, content: composeRules('Community rules', lines), authorAddress: author, createdAt: at });
  it('the newest pinned rules post of an owner or admin; a member’s or a moderator’s with the same heading is not', () => {
    const pinned = [
      rules('m', MEMBER, 30, 'Members rule'),
      rules('d', MOD, 25, 'Moderators rule'),
      { id: 'x', content: 'just a pinned post', authorAddress: ADMIN, createdAt: 20 },
      rules('a2', ADMIN, 10, 'New'),
      rules('o1', OWNER, 5, 'Old'),
    ];
    expect(findRules(pinned, rankOf)).toEqual({ id: 'a2', lines: ['New'], updatedAt: 10, authorAddress: ADMIN });
  });
  it('none: no pinned post, none from an editor, or no author', () => {
    expect(findRules([], rankOf)).toBeNull();
    expect(findRules([rules('m', MEMBER, 1, 'x')], rankOf)).toBeNull();
    expect(findRules([{ id: 'z', content: 'Community rules\n• x', authorAddress: null }], rankOf)).toBeNull();
  });
  it('reads a date from the post whatever its form, and none when there is none', () => {
    expect(findRules([{ ...rules('a', ADMIN, 0, 'x'), createdAt: '2026-12-02T10:00:00Z' }], rankOf)?.updatedAt).toBe(Date.parse('2026-12-02T10:00:00Z'));
    expect(findRules([{ ...rules('a', ADMIN, 0, 'x'), createdAt: null }], rankOf)?.updatedAt).toBeNull();
  });
  it('saving the same rules again is a no-op', () => {
    const r = { id: 'a', lines: ['x', 'y'], updatedAt: 1, authorAddress: ADMIN };
    expect(sameRules(r, ['x', 'y'])).toBe(true);
    expect(sameRules(r, ['y', 'x'])).toBe(false);
    expect(sameRules(null, [])).toBe(true);
    expect(sameRules(null, ['x'])).toBe(false);
  });
});

describe('Manage › Rules (source)', () => {
  const manage = read('components/communities/CommunityManage.tsx');
  const view = read('components/communities/CommunityRules.tsx');

  it('every member has the row, after «Pinned posts», with its help in every language', () => {
    expect(manage).toContain("const visibleRows = [withInfo[0], { view: 'rules' as const, label: 'Rules' }, ...withInfo.slice(1)];");
    // manageRows is unchanged; the row joins the everyday group.
    expect(manageRows({ isOwner: false, isAdmin: false })[0].view).toBe('pinned');
    const rows = [manageRows({ isOwner: false, isAdmin: false })[0], { view: 'rules' as const, label: 'Rules' }, ...manageRows({ isOwner: false, isAdmin: false }).slice(1)];
    expect(manageGroups(rows)[0].rows.map((r) => r.view)).toEqual(['pinned', 'rules', 'members', 'invite']);
    expect(ROW_HELP.rules).toBeTruthy();
    for (const l of ['es', 'de', 'ru', 'zh']) expect(JSON.parse(read(`lib/i18n/messages/${l}.json`))[ROW_HELP.rules], l).toBeTruthy();
    expect(manage).toMatch(/view === 'rules' && \(\s*<CommunityRulesView/);
  });

  it('«Got it» only goes back: nothing is sent and nobody is told who read them', () => {
    expect(view).toMatch(/onClick=\{onDone\}>\{t\("Got it"\)\}/);
  });

  it('the editor is for the owner and admins of a community that can hold rules, not frozen or removed', () => {
    expect(view).toMatch(/const editor = mayEditRules\(rank\) && supported && !locked;/);
    expect(view).toMatch(/const locked = settingsLocked\(community\?\.moderationStatus\);/);
    expect(view).toMatch(/\{editor && load !== 'loading' && \(/);
  });

  it('encrypted: one group post, then its pin, and the old rules unpinned; open: the posts route and PIN_MESSAGE', () => {
    expect(view).toMatch(/newId = \(await postToGroup\(xmtpClient, group, content\)\) \?\? null;[\s\S]*?await postToGroup\(xmtpClient, group, encodePin\(newId\)\);/);
    expect(view).toMatch(/postToGroup\(xmtpClient, group, encodeUnpin\(rules\.id\)\)/);
    expect(view).toMatch(/f\(`\$\{base\}\/posts`, \{ method: 'POST'/);
    expect(view).toMatch(/action: pin \? 'PIN_MESSAGE' : 'UNPIN_MESSAGE'/);
    // No new route, column or setting.
    expect(view).not.toMatch(/UPDATE_RULES|\/api\/[^'"`]*rules/);
    expect(read('prisma/schema.prisma')).not.toMatch(/\brules\s+String/);
  });

  it('says where the rules live, as the community says it of its posts', () => {
    expect(view).toContain('The rules are an encrypted post, pinned in the main channel. Only members read them; our server does not.');
    expect(view).toContain('anyone on Ledger Chat can read it, and so can our server.');
  });

  it('the harness draws it at view=rules, and the shots list has it', async () => {
    const { HARNESS_COMMUNITY_VIEWS, rulesFixtureFetch } = await import('@/components/chat/e2e/communityFixtures');
    expect(HARNESS_COMMUNITY_VIEWS).toContain('rules');
    const d = await (await rulesFixtureFetch('/api/chat/communities/harness-open/posts?pinned=1')).json();
    expect(parseRulesPost(d.posts[0].content)).toHaveLength(4);
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-community-rules', '/chat?e2e=communities&view=rules']");
  });

  it('every new sentence is in the four dictionaries', () => {
    const keys = [...view.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(15);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
