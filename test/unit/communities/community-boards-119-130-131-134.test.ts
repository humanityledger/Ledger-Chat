/**
 * Designs 119 (create a community), 131 (its first channels), 130 (a new channel) and 134 (join
 * request sent), 16 Dec 2026: the board structure on the existing pieces, with the same behaviour,
 * and only the sentences the code backs.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CREATE_STEPS, FIRST_CHANNEL, createStepNumber } from '@/components/communities/CreateCommunitySheet';
import { requestedCommunityName } from '@/components/communities/JoinRequestSentSheet';
import { FIXTURE_COMMUNITY, fixtureFetch, harnessCommunityView, HARNESS_COMMUNITY_VIEWS } from '@/components/chat/e2e/communityFixtures';
import { isMlsCommunity, mlsGroupOf } from '@/lib/communities/mls-membership';
import { rankIn } from '@/lib/communities/settings';
import { HARNESS_ME } from '@/components/chat/e2e/chatFixtures';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const sheet = read('components/communities/CreateCommunitySheet.tsx');
const manage = read('components/communities/CommunityManage.tsx');
const sent = read('components/communities/JoinRequestSentSheet.tsx');
const tab = read('components/chat/LedgerCommunitiesTab.tsx');
const v2 = read('components/terminal/LedgerChatV2.tsx');
const route = read('app/api/chat/communities/route.ts');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));
const tKeys = (src: string) => [...src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('119 and 131: creating a community in two steps', () => {
  it('numbers the steps: basics is 1 of 2, the channels step (and while creating) is 2 of 2, the result has none', () => {
    expect(CREATE_STEPS).toBe(2);
    expect(createStepNumber('basics')).toBe(1);
    expect(createStepNumber('channels')).toBe(2);
    expect(createStepNumber('creating')).toBe(2);
    expect(createStepNumber('done')).toBeNull();
  });
  it('says the step in words, not with dots', () => {
    expect(sheet).toContain("t('Step {n} of {total}', { n: stepNo, total: CREATE_STEPS })");
    expect(sheet).not.toMatch(/dots\.map/);
  });
  it('step 1 asks who can join with a radio group and points to the approval setting instead of inventing one', () => {
    expect(sheet).toMatch(/<LdRadioGroup<'private' \| 'public'>/);
    expect(sheet).toContain("t('End-to-end encrypted. Not listed; only people with your invite link can join.')");
    expect(sheet).toContain("t('Not encrypted. Listed in Discover; anyone on Ledger Chat can read it and join at once. It cannot be made private later.')");
    expect(sheet).toContain('Manage › Moderation and slow mode');
    expect(read('lib/communities/settings.ts')).toContain("{ key: 'requireApproval', label: 'Approve new members before they join'");
    expect(sheet).not.toMatch(/With approval|Con aprobación/);
  });
  it('step 2 shows the channel the server really creates, and offers no starting channels it would not create', () => {
    expect(FIRST_CHANNEL).toBe('general');
    expect(route).toMatch(/channels: \{ create: \[\{ name: 'general'[^\n]*xmtpGroupId: mlsGroupId \}\] \}/);
    expect(sheet).toContain('#{FIRST_CHANNEL}');
    expect(sheet).not.toMatch(/Presentaciones|Eventos|Introductions|'Events'/);
    expect(sheet).toContain("t('Create «{name}»', { name: name.trim() })");
  });
  it('creating keeps its behaviour: waits for the client, MLS group first, server second, failures back on step 2', () => {
    expect(sheet).toMatch(/await waitForClient\(getClient\)/);
    expect(sheet).toMatch(/mls: true, xmtpGroupId: groupId/);
    expect(sheet).toMatch(/catch \(e\) \{[\s\S]{0,200}setStep\('channels'\);/);
    expect(sheet).not.toMatch(/'privacy'/);
    // Progress while creating is a still note, not a loop.
    expect(sheet).toMatch(/<LdNote icon="clock">\{status\}<\/LdNote>/);
    expect(sheet).not.toMatch(/animate-|hover:/);
  });
});

describe('130: a new channel', () => {
  it('has a title, the community name, a Name label and its own primary action', () => {
    expect(manage).toContain('data-testid="new-channel"');
    expect(manage).toContain("t('New channel')");
    expect(manage).toMatch(/community\?\.name \? <p className="ld-small">/);
    expect(manage).toContain("t('Create the channel')");
  });
  it('sends the same request as before: name and, in an MLS community, the group id', () => {
    expect(manage).toMatch(/action: 'CREATE_CHANNEL', communityId, name: n, \.\.\.\(xmtpGroupId \? \{ xmtpGroupId \} : \{\}\)/);
  });
});

describe('134: join request sent', () => {
  it('reads the community name from the join answer, trimmed and bounded', () => {
    expect(requestedCommunityName({ status: 'PENDING_APPROVAL', community: { id: 'c', name: '  Lectores  ' } })).toBe('Lectores');
    expect(requestedCommunityName({ community: { name: 'x'.repeat(200) } })).toHaveLength(80);
    expect(requestedCommunityName({ community: { name: '   ' } })).toBeNull();
    expect(requestedCommunityName({ community: { name: 42 } })).toBeNull();
    expect(requestedCommunityName({})).toBeNull();
    expect(requestedCommunityName(null)).toBeNull();
  });
  it('replaces the toast in both places a join can answer PENDING_APPROVAL', () => {
    expect(tab).toMatch(/PENDING_APPROVAL'\) \{[\s\S]{0,120}setRequestSent\(\{ name: requestedCommunityName\(d\) \}\)/);
    expect(tab).toContain('<JoinRequestSentSheet name={requestSent.name}');
    expect(v2).toMatch(/PENDING_APPROVAL'\) \{\s*setJoinRequestSent\(\{ name: requestedCommunityName\(data\) \}\)/);
    expect(v2).toContain('<JoinRequestSentSheet name={joinRequestSent.name}');
    expect(tab + v2).not.toContain('Request sent to {name}. You can open it once an admin approves you.');
  });
  it('promises nothing the code does not do: no withdraw, no notice on approval', () => {
    const keys = tKeys(sent);
    expect(keys).not.toContain('Withdraw the request');
    expect(keys.join(' ')).not.toMatch(/let you know|notify/i);
    expect(read('lib/communities/join-requests.ts')).toContain('Requests are not members: they read nothing');
    expect(sent).toContain('role="dialog"');
    expect(sent).toMatch(/e\.key === 'Escape'/);
  });
});

describe('harness and texts', () => {
  it('the harness views fall back to step 1 and use a community you own, without writing the MLS flag', () => {
    expect(HARNESS_COMMUNITY_VIEWS.slice(0, 4)).toEqual(['create', 'create-channels', 'channels', 'request-sent']);
    expect(harnessCommunityView(null)).toBe('create');
    expect(harnessCommunityView('nope')).toBe('create');
    expect(harnessCommunityView('channels')).toBe('channels');
    expect(rankIn(FIXTURE_COMMUNITY, HARNESS_ME)).toBe('OWNER');
    // Only the create route may set the MLS flag (test/communities/r17-acceptance.test.ts).
    expect(isMlsCommunity(FIXTURE_COMMUNITY)).toBe(false);
    expect(mlsGroupOf(FIXTURE_COMMUNITY)).toBeNull();
    expect(FIXTURE_COMMUNITY.channels.every((c) => c.xmtpGroupId)).toBe(true);
  });
  it('the fixture fetch answers the community and nothing else, without the network', async () => {
    const r = await fixtureFetch(`/api/chat/communities/${FIXTURE_COMMUNITY.id}`);
    expect((await r.json()).community.name).toBe('Lectores de Vallecas');
    expect(await (await fixtureFetch('/api/chat/communities', { method: 'PATCH' })).json()).toEqual({});
  });
  it('is mounted behind the harness flag and captured by the screenshot script', () => {
    const surface = read('components/chat/surface/ChatSurface.tsx');
    expect(surface).toMatch(/const CommunitiesHarness = E2E \? dynamic/);
    expect(surface).toContain("harnessName() === 'communities'");
    const shots = read('scripts/ui/screenshots.mjs');
    for (const v of ['/chat?e2e=communities', 'view=create-channels', 'view=channels', 'view=request-sent']) expect(shots).toContain(v);
  });
  it('every key of the four screens is in the four dictionaries, with the same placeholders', () => {
    const keys = new Set([...tKeys(sheet), ...tKeys(sent), 'New channel', 'Create the channel', 'Name']);
    for (const l of LOCALES) for (const k of keys) {
      expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
      expect(placeholders(dicts[l][k]), `${l}: ${k}`).toEqual(placeholders(k));
    }
  });
});
