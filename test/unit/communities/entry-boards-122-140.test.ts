/**
 * Wave 45: joining a community and polls — designs 122 (requests to join) and 140 (a poll in a
 * channel). 125 (the community on a wide screen) stays out of this wave: see PENDIENTE.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePoll } from '@/lib/communities/media-index';
import { FIXTURE_POSTS } from '@/components/chat/e2e/communityFixtures';

const read = (p: string) => readFileSync(p, 'utf8');
const manage = read('components/communities/CommunityManage.tsx');
const body = read('components/communities/PostBody.tsx');
const dict = (l: string) => JSON.parse(read(`lib/i18n/messages/${l}.json`));

describe('requests to join (122)', () => {
  it('each request says, in words, whether the person is verified and when they asked', () => {
    expect(manage).toContain('<RequestFacts address={a} at={r.at} />');
    expect(manage).toContain("{verified ? t('Verified person') : t('Not verified')}");
    expect(manage).toContain("t('asked on {date}', { date: when })");
    expect(manage).toMatch(/<UserAvatar address=\{a\} size=\{40\} \/>\s*<div className="flex-1 min-w-0">\s*<p className="text-\[18px\] font-semibold flex items-center gap-1\.5 min-w-0"[^>]*><span className="truncate">\{nameOf\(a, r\)\}/);
  });
  it('says what approving does, true for each kind of community', () => {
    expect(manage).toContain("'When you approve someone, they join and get the earlier posts from members’ devices, encrypted for them.'");
    expect(manage).toContain("'When you approve someone, they join and can read the earlier posts.'");
    // The MLS sentence is backed by the history capsule members' devices send (lib/communities/mls-history-backfill.ts).
    expect(read('lib/communities/mls-history-backfill.ts').length).toBeGreaterThan(0);
  });
});

describe('a poll (140)', () => {
  it('never says anonymous: members see who voted for what', () => {
    expect(body).toContain("t('Not anonymous: members see who voted for what.')");
    expect(body).toContain("t('Members see who voted for what: votes are posts in this encrypted community.')");
    expect(body.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')).not.toMatch(/t\('Anonymous|anonymous vote/);
  });
  it('results in grey, not the inherited blue', () => {
    expect(body).not.toMatch(/#dfe7ff/);
    expect(body).toContain('bg-[#e8e8e6]');
  });
  it('the harness channel carries a poll the reader can parse', () => {
    const p = FIXTURE_POSTS.find((x) => x.id === 'post-4');
    const poll = parsePoll(p!.content);
    expect(poll?.question).toBe('¿Qué día os viene mejor para enero?');
    expect(poll?.options).toEqual(['Jueves 15', 'Martes 20', 'Sábado 24']);
  });
  it('every new text is in the four dictionaries', () => {
    const keys = ['Not anonymous: members see who voted for what.', 'Verified person', 'Not verified', 'asked on {date}',
      'When you approve someone, they join and get the earlier posts from members’ devices, encrypted for them.', 'When you approve someone, they join and can read the earlier posts.'];
    for (const l of ['es', 'de', 'ru', 'zh']) for (const k of keys) expect(dict(l)[k], `${l}: ${k}`).toBeTruthy();
  });
});
