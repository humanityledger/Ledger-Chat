/** What stays between games of Overlap and what it opens in the chat (lib/play/progress.ts, 22 Dec 2026). */
import fs from 'node:fs';
import { STAGES, TOP, create } from '@/lib/play/engine';
import {
  MISSIONS, NAMES, SKIES, THEME_LEVELS, challengeUrl, dayNumber, daySeed, finish, fresh, levelCost, levelOf, nextReward, ownsSky, ownsTheme,
  parseProgress, parseRun, readChallenge, rewardsAt, shareText, startPowers, type GameTally, type Progress,
} from '@/lib/play/progress';
import { PLAY_THEMES, findChatTheme } from '@/lib/chat/themes';
import { PLAY_WALLPAPERS, resolveWallpaper } from '@/lib/chat/wallpapers';

const tally = (o: Partial<GameTally> = {}): GameTally => ({ score: 0, merges: 0, blocked: 0, chain: 0, biggest: 0, stage: 0, powers: 0, made: Array(TOP + 1).fill(0), daily: false, ...o });
const at = (level: number): Progress => { let xp = 0; for (let l = 1; l < level; l++) xp += levelCost(l); return { ...fresh(), xp }; };

describe('what you win is used in Ledger Chat', () => {
  it('there is one wallpaper for each stage, and it resolves in the chat', () => {
    expect(SKIES).toHaveLength(STAGES.length);
    expect(PLAY_WALLPAPERS.map((w) => w.id)).toEqual([...SKIES]);
    for (const id of SKIES) expect(resolveWallpaper(id)?.id).toBe(id);
  });
  it('every theme of the game has a level, and it resolves in the chat', () => {
    expect(PLAY_THEMES.map((t) => t.id)).toEqual(Object.keys(THEME_LEVELS));
    for (const t of PLAY_THEMES) expect(findChatTheme(t.id)).toBe(t);
  });
  it('nothing is yours before you earn it', () => {
    expect(SKIES.some((id) => ownsSky(fresh(), id))).toBe(false); expect(PLAY_THEMES.some((t) => ownsTheme(fresh(), t.id))).toBe(false);
    expect(SKIES.filter((id) => ownsSky({ ...fresh(), stage: 2 }, id))).toEqual(SKIES.slice(0, 3)); expect(ownsSky({ ...fresh(), stage: 7 }, 'scene-city')).toBe(false);
    expect(ownsTheme(at(2), 'play-bubblegum')).toBe(false); expect(ownsTheme(at(3), 'play-bubblegum')).toBe(true);
  });
  it('signing out of the chat keeps it', () => { expect(fs.readFileSync('hooks/useSystemSignOut.ts', 'utf8')).toContain("lower.startsWith('hl.play.')"); });
});

describe('progress', () => {
  it('levels go up one after another', () => {
    expect(levelOf(0)).toEqual({ level: 1, have: 0, need: 100 }); expect(levelOf(99).level).toBe(1); expect(levelOf(100).level).toBe(2);
    for (let l = 1; l < 40; l++) expect(levelOf(at(l).xp)).toEqual({ level: l, have: 0, need: levelCost(l) });
    expect(nextReward(1)).toEqual(rewardsAt(2)[0]);
  });
  it('a game counts once: XP, best, sizes, stage and what it wins', () => {
    const p = fresh();
    const { progress: q, ending } = finish(p, tally({ score: 12_000, merges: 70, chain: 5, biggest: 5, stage: 2, made: [0, 9, 9, 5, 2, 1, 0, 0, 0, 0, 0] }), 'free', 1);
    expect(p).toEqual(fresh());
    expect(q).toMatchObject({ games: 1, best: 12_000, biggest: 5, stage: 2, done: 3 }); expect(q.made[1]).toBe(9);
    expect(ending.missions.map((m) => m.text)).toEqual(['Merge 60 bubbles', 'Make 5 Voice note bubbles', 'Chain 4 merges in a row']);
    expect(ending.rewards.filter((r) => r.kind === 'sky').map((r) => r.id)).toEqual(SKIES.slice(0, 3)); expect(ending.rewards.some((r) => r.kind === 'skin')).toBe(true);
    expect(new Set(q.missions.map((m) => m.id)).size).toBe(3); expect(q.missions.every((m) => m.have === 0 && !p.missions.some((n) => n.id === m.id))).toBe(true);
  });
  it('there are always three different missions, also after they are all done', () => {
    let p = fresh(); const win = tally({ score: 500_000, merges: 5_000, blocked: 99, chain: 40, biggest: TOP, stage: 7, made: Array(TOP + 1).fill(99), daily: true });
    for (let i = 0; i < 60; i++) { p = finish(p, i % 2 ? win : { ...win, powers: 9 }, 'free', 1).progress; expect(new Set(p.missions.map((m) => m.id)).size).toBe(3); expect(p.missions.every((m) => m.id in MISSIONS)).toBe(true); }
    expect(Object.keys(MISSIONS)).toHaveLength(30);
  });
  it("the daily game counts once a day and the days in a row add up", () => {
    let p = finish(fresh(), tally({ score: 100, daily: true }), 'daily', 5).progress; expect(p.daily).toEqual({ day: 5, score: 100, streak: 1 });
    p = finish(p, tally({ score: 900 }), 'daily', 5).progress; expect(p.daily.score).toBe(100);
    p = finish(p, tally({ score: 300 }), 'daily', 6).progress; expect(p.daily.streak).toBe(2);
    p = finish(p, tally({ score: 300 }), 'daily', 9).progress; expect(p.daily.streak).toBe(1);
  });
  it('more powers at the start with the level, never in the shared games', () => { expect(startPowers(1)).toEqual({ vanish: 1, shake: 1, verify: 1 }); expect(startPowers(14)).toEqual({ vanish: 2, shake: 2, verify: 2 }); });
  it('reads back what it wrote, and anything broken starts clean', () => {
    const p = { ...at(6), best: 5, stage: 3, skin: 'glass' as const, seen: ['start'], sound: false };
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
    for (const bad of [null, '', '{', '[]', '{"v":1}', '7']) expect(parseProgress(bad)).toEqual(fresh());
    expect(parseProgress('{"v":2,"xp":-5,"stage":99,"made":"x","skin":"gold","missions":[{"id":"__proto__"}],"daily":3}')).toMatchObject({ xp: 0, stage: STAGES.length - 1, skin: 'classic', missions: fresh().missions });
  });
  it('a saved game is offered again only if it can go on', () => {
    const run = { mode: 'daily', day: 3, target: 0, state: create(4), made: [], used: 0 };
    expect(parseRun(JSON.stringify(run), 3)?.state).toEqual(run.state); expect(parseRun(JSON.stringify(run), 4)).toBeNull();
    expect(parseRun(JSON.stringify({ ...run, state: { ...run.state, over: true } }), 3)).toBeNull(); expect(parseRun('{"state":{"bodies":[{}]}}', 3)).toBeNull(); expect(parseRun(null, 3)).toBeNull();
  });
});

describe('sharing', () => {
  it('a challenge link carries the bubbles and the score', () => {
    const c = { seed: 0xfedcba98, score: 48_210 }; const u = new URL(challengeUrl(c));
    expect(u.origin + u.pathname).toBe('https://ledgerchat.org/play'); expect(readChallenge(u.searchParams.get('c'))).toEqual(c);
    for (const bad of [null, '', 'x', '1.', '.5', '1.0', '<b>.1', 'zzzzzzz.5', '1.2.3']) expect(readChallenge(bad)).toBeNull();
  });
  it('the daily game changes each day and is the same everywhere', () => {
    expect(dayNumber(Date.UTC(2026, 11, 22, 23, 59))).toBe(1); expect(dayNumber(Date.UTC(2026, 11, 23))).toBe(2); expect(dayNumber(0)).toBe(1);
    expect(new Set(Array.from({ length: 400 }, (_, i) => daySeed(i + 1))).size).toBe(400);
  });
  it('says how far it got, and promises nothing', () => {
    const t = shareText({ mode: 'challenge', day: 1, score: 1234, biggest: 8, target: 1000 }); expect(t).toContain('1,234'); expect(t).toContain(NAMES[8]);
    const all = ['components/play/Overlap.tsx', 'lib/play/progress.ts', 'app/play/page.tsx'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    expect(all).not.toMatch(/\b(earn|tokens?|airdrop|cUSDC|cash|invite code)\b/i);
  });
});
