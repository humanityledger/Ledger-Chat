/**
 * lib/play/progress.ts: what stays between games of Overlap (/play): levels, missions, the daily game and
 * what has been won (22 Dec 2026, docs/launch/OVERLAP.md).
 *
 * It lives on this device (localStorage, same site as the chat), so the Appearance studio of Ledger Chat
 * can read it: a stage you reached is a wallpaper there, and some levels are colour themes. Nothing here is
 * money and nothing can be bought. Whoever edits the storage only gives themselves a wallpaper.
 */
import { MAX_POWER, POWERS, STAGES, TOP, type Power, type State } from './engine';

export const PLAY_KEY = 'hl.play.v2';
export const SAVE_KEY = 'hl.play.run.v2';
export const PLAY_URL = 'https://ledgerchat.org/play';

/** The names of the eleven sizes: a conversation, from the first dots to the logo. */
export const NAMES = ['Typing', 'Sent', 'Reaction', 'Voice note', 'Photo', 'Sticker', 'Call', 'Video call', 'Group', 'Community', 'Ledger Chat'] as const;

/** One sky a stage, in order: ids of PLAY_WALLPAPERS (lib/chat/wallpapers.ts). */
export const SKIES = ['play-first-light', 'play-blue-hour', 'play-golden-hour', 'play-rain', 'play-neon-street', 'play-northern-lights', 'play-orbit', 'play-the-overlap'] as const;
/** The level at which each theme of PLAY_THEMES (lib/chat/themes.ts) is won. */
export const THEME_LEVELS: Readonly<Record<string, number>> = { 'play-bubblegum': 3, 'play-seafoam': 6, 'play-arcade': 10, 'play-lava': 15, 'play-gold': 22 };
export type Skin = 'classic' | 'candy' | 'glass' | 'ink' | 'neon' | 'gold';
export const SKIN_LEVELS: Readonly<Record<Skin, number>> = { classic: 1, candy: 2, glass: 5, ink: 8, neon: 12, gold: 18 };
/** Levels that add one power to the start of every free game. */
export const HEAD_STARTS: Readonly<Record<number, Power>> = { 4: 'shake', 9: 'vanish', 14: 'verify' };

export interface Mission { id: string; have: number }
export interface Progress {
  v: 2; xp: number; games: number; best: number; stage: number; biggest: number;
  /** How many of each size were made, ever. */
  made: number[];
  skin: Skin; sound: boolean; missions: Mission[]; done: number;
  daily: { day: number; score: number; streak: number };
  /** Hints already shown. */
  seen: string[];
}

/** XP needed to go from this level to the next one. */
export const levelCost = (level: number): number => 60 + 40 * level;
export function levelOf(xp: number): { level: number; have: number; need: number } {
  let level = 1, have = Math.max(0, xp);
  while (have >= levelCost(level)) { have -= levelCost(level); level++; }
  return { level, have, need: levelCost(level) };
}
/** XP for a game: more for more points, less and less, so a short game still counts. */
export const gameXp = (score: number): number => Math.round(Math.sqrt(Math.max(0, score)) * 0.75);

/* Missions: three at a time, each with its own way of playing. */
export interface GameTally { score: number; merges: number; blocked: number; chain: number; biggest: number; stage: number; powers: number; made: number[]; daily: boolean }
interface MissionKind { text: string; goal: number; xp: number; /** 'one': in a single game. 'sum': over as many as it takes. */ mode: 'one' | 'sum'; of: (g: GameTally) => number }
const make = (size: number, goal: number, xp: number): MissionKind => ({ text: goal === 1 ? `Make a ${NAMES[size]} bubble` : `Make ${goal} ${NAMES[size]} bubbles`, goal, xp, mode: 'sum', of: (g) => g.made[size] ?? 0 });
export const MISSIONS: Readonly<Record<string, MissionKind>> = {
  // In the order they are given: the first ones teach the game.
  merge60: { text: 'Merge 60 bubbles', goal: 60, xp: 40, mode: 'sum', of: (g) => g.merges },
  voice5: make(3, 5, 40),
  chain4: { text: 'Chain 4 merges in a row', goal: 4, xp: 40, mode: 'one', of: (g) => g.chain },
  spam5: { text: 'Block 5 spam bubbles', goal: 5, xp: 50, mode: 'sum', of: (g) => g.blocked },
  score8k: { text: 'Score 8,000 in one game', goal: 8_000, xp: 50, mode: 'one', of: (g) => g.score },
  photo6: make(4, 6, 50),
  power3: { text: 'Use 3 powers', goal: 3, xp: 40, mode: 'sum', of: (g) => g.powers },
  call2: make(6, 2, 60),
  daily1: { text: "Play today's game", goal: 1, xp: 50, mode: 'sum', of: (g) => (g.daily ? 1 : 0) },
  chain7: { text: 'Chain 7 merges in a row', goal: 7, xp: 70, mode: 'one', of: (g) => g.chain },
  score20k: { text: 'Score 20,000 in one game', goal: 20_000, xp: 70, mode: 'one', of: (g) => g.score },
  video1: make(7, 1, 80),
  spam20: { text: 'Block 20 spam bubbles', goal: 20, xp: 80, mode: 'sum', of: (g) => g.blocked },
  merge400: { text: 'Merge 400 bubbles', goal: 400, xp: 90, mode: 'sum', of: (g) => g.merges },
  nopower: { text: 'Score 15,000 without powers', goal: 15_000, xp: 90, mode: 'one', of: (g) => (g.powers === 0 ? g.score : 0) },
  sticker15: make(5, 15, 80),
  score35k: { text: 'Score 35,000 in one game', goal: 35_000, xp: 110, mode: 'one', of: (g) => g.score },
  group1: make(8, 1, 120),
  spamgame: { text: 'Block 15 spam bubbles in one game', goal: 15, xp: 100, mode: 'one', of: (g) => g.blocked },
  chain10: { text: 'Chain 10 merges in a row', goal: 10, xp: 110, mode: 'one', of: (g) => g.chain },
  call12: make(6, 12, 120),
  score60k: { text: 'Score 60,000 in one game', goal: 60_000, xp: 150, mode: 'one', of: (g) => g.score },
  video6: make(7, 6, 140),
  merge1500: { text: 'Merge 1,500 bubbles', goal: 1_500, xp: 160, mode: 'sum', of: (g) => g.merges },
  nopower40: { text: 'Score 40,000 without powers', goal: 40_000, xp: 160, mode: 'one', of: (g) => (g.powers === 0 ? g.score : 0) },
  community1: make(9, 1, 220),
  chain14: { text: 'Chain 14 merges in a row', goal: 14, xp: 180, mode: 'one', of: (g) => g.chain },
  group5: make(8, 5, 200),
  score100k: { text: 'Score 100,000 in one game', goal: 100_000, xp: 240, mode: 'one', of: (g) => g.score },
  logo1: make(TOP, 1, 400),
};
const ORDER = Object.keys(MISSIONS);
const REPEATS = ORDER.slice(9); // once they are all done, the harder ones come round again
const missionAt = (n: number): string => (n < ORDER.length ? ORDER[n] : REPEATS[(n - ORDER.length) % REPEATS.length]);

export const fresh = (): Progress => ({
  v: 2, xp: 0, games: 0, best: 0, stage: -1, biggest: 0, made: Array(TOP + 1).fill(0), skin: 'classic', sound: true,
  missions: [0, 1, 2].map((n) => ({ id: missionAt(n), have: 0 })), done: 0, daily: { day: 0, score: 0, streak: 0 }, seen: [],
});

const count = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
/** Whatever is in the storage, made safe to use. */
export function parseProgress(raw: string | null): Progress {
  const p = fresh();
  let o: Record<string, unknown>;
  try { o = JSON.parse(raw ?? '') as Record<string, unknown>; } catch { return p; }
  if (!o || typeof o !== 'object' || o.v !== 2) return p;
  p.xp = count(o.xp); p.games = count(o.games); p.best = count(o.best); p.done = count(o.done); p.biggest = Math.min(TOP, count(o.biggest));
  p.stage = typeof o.stage === 'number' && o.stage >= 0 ? Math.min(STAGES.length - 1, Math.floor(o.stage)) : -1;
  if (Array.isArray(o.made)) p.made = p.made.map((_, i) => count((o.made as unknown[])[i]));
  if (typeof o.skin === 'string' && o.skin in SKIN_LEVELS && SKIN_LEVELS[o.skin as Skin] <= levelOf(p.xp).level) p.skin = o.skin as Skin;
  p.sound = o.sound !== false;
  if (Array.isArray(o.seen)) p.seen = o.seen.filter((x): x is string => typeof x === 'string').slice(0, 20);
  if (Array.isArray(o.missions)) {
    const ms = (o.missions as Mission[]).filter((m) => m && typeof m.id === 'string' && m.id in MISSIONS).map((m) => ({ id: m.id, have: count(m.have) }));
    if (ms.length === 3) p.missions = ms;
  }
  const d = o.daily as Progress['daily'] | undefined;
  if (d && typeof d === 'object') p.daily = { day: count(d.day), score: count(d.score), streak: count(d.streak) };
  return p;
}

/** What this device has won, for the Appearance studio of Ledger Chat. */
export function loadProgress(): Progress { try { return parseProgress(localStorage.getItem(PLAY_KEY)); } catch { return fresh(); } }

/* What is won. */
export interface Reward { kind: 'sky' | 'theme' | 'skin' | 'power'; id: string; level?: number }
export const ownsSky = (p: Progress, id: string): boolean => (SKIES as readonly string[]).indexOf(id) <= p.stage && (SKIES as readonly string[]).includes(id);
export const ownsTheme = (p: Progress, id: string): boolean => id in THEME_LEVELS && levelOf(p.xp).level >= THEME_LEVELS[id];
/** What a level gives, if anything. */
export function rewardsAt(level: number): Reward[] {
  const r: Reward[] = [];
  for (const [id, l] of Object.entries(THEME_LEVELS)) if (l === level) r.push({ kind: 'theme', id, level });
  for (const [id, l] of Object.entries(SKIN_LEVELS)) if (l === level && l > 1) r.push({ kind: 'skin', id, level });
  if (HEAD_STARTS[level]) r.push({ kind: 'power', id: HEAD_STARTS[level], level });
  return r;
}
export function nextReward(level: number): Reward | null {
  for (let l = level + 1; l <= 40; l++) { const r = rewardsAt(l); if (r.length) return r[0]; }
  return null;
}
/** The powers a free game starts with. The daily game and the challenges start the same for everyone. */
export function startPowers(level: number): Record<Power, number> {
  const s: Record<Power, number> = { vanish: 1, shake: 1, verify: 1 };
  for (const [l, p] of Object.entries(HEAD_STARTS)) if (level >= Number(l)) s[p] = Math.min(MAX_POWER, s[p] + 1);
  return s;
}

/* The daily game: the same bubbles for everyone, one try a day. */
const DAY = 86_400_000;
const FIRST = Date.UTC(2026, 11, 22) / DAY;
export const dayNumber = (now: number): number => Math.max(1, Math.floor(now / DAY) - FIRST + 1);
export const daySeed = (day: number): number => (Math.imul(day, 0x9e3779b1) ^ 0x0ec7a11) >>> 0;

export interface Challenge { seed: number; score: number }
/** A challenge is a link with the seed and the score to beat: `?c=<seed>.<score>` in base 36. */
export const challengeUrl = (c: Challenge): string => `${PLAY_URL}?c=${(c.seed >>> 0).toString(36)}.${Math.round(c.score).toString(36)}`;
export function readChallenge(q: string | null): Challenge | null {
  const m = /^([0-9a-z]{1,7})\.([0-9a-z]{1,6})$/.exec(q ?? '');
  if (!m) return null;
  const seed = parseInt(m[1], 36), score = parseInt(m[2], 36);
  return seed <= 0xffffffff && score > 0 && score < 100_000_000 ? { seed, score } : null;
}

export type Mode = 'free' | 'daily' | 'challenge';
export interface Ending {
  score: number; best: boolean; xp: number; before: number; after: number;
  missions: { text: string; xp: number }[]; rewards: Reward[]; streak: number;
}

/** Counts a finished game: XP, missions, the daily game and what was won. Changes nothing in `p`; returns the new one. */
export function finish(p: Progress, g: GameTally, mode: Mode, day: number): { progress: Progress; ending: Ending } {
  const n: Progress = { ...p, made: p.made.map((x, i) => x + (g.made[i] ?? 0)), games: p.games + 1, best: Math.max(p.best, g.score), biggest: Math.max(p.biggest, g.biggest), stage: Math.max(p.stage, g.stage) };
  let xp = gameXp(g.score);
  const missions: Ending['missions'] = [];
  n.missions = p.missions.map((m) => {
    const k = MISSIONS[m.id];
    const have = k.mode === 'one' ? Math.max(m.have, k.of(g)) : m.have + k.of(g);
    if (have < k.goal) return { id: m.id, have };
    missions.push({ text: k.text, xp: k.xp }); xp += k.xp; n.done++;
    return { id: '', have: 0 };
  });
  // The next mission in line that is not already on the list.
  let at = 3 + p.done;
  n.missions = n.missions.map((m) => {
    if (m.id) return m;
    while (n.missions.some((q) => q.id === missionAt(at))) at++;
    const id = missionAt(at++);
    return { id, have: 0 };
  });
  let streak = 0;
  if (mode === 'daily' && p.daily.day !== day) {
    streak = p.daily.day === day - 1 ? p.daily.streak + 1 : 1;
    n.daily = { day, score: g.score, streak };
    xp += Math.min(7, streak) * 10;
  }
  n.xp = p.xp + xp;
  const a = levelOf(p.xp).level, b = levelOf(n.xp).level;
  const rewards: Reward[] = [];
  for (let s = p.stage + 1; s <= n.stage; s++) rewards.push({ kind: 'sky', id: SKIES[s] });
  for (let l = a + 1; l <= b; l++) rewards.push(...rewardsAt(l));
  return { progress: n, ending: { score: g.score, best: g.score > p.best && p.games > 0, xp, before: p.xp, after: n.xp, missions, rewards, streak } };
}

export function shareText(o: { mode: Mode; day: number; score: number; biggest: number; target?: number }): string {
  const n = o.score.toLocaleString('en-US');
  const got = `${n} points and a ${NAMES[o.biggest]} bubble`;
  if (o.mode === 'daily') return `Overlap, game ${o.day}: ${got}. Same bubbles for everyone today.`;
  if (o.target && o.score > o.target) return `I beat your ${o.target.toLocaleString('en-US')} in Overlap: ${got}. Your turn, same bubbles.`;
  return `Overlap: ${got}. Same bubbles, your turn. Can you beat it?`;
}

/** A game left half way, to go on with it later. */
export interface Run { mode: Mode; day: number; target: number; state: State; made: number[]; used: number }
export function parseRun(raw: string | null, today: number): Run | null {
  try {
    const r = JSON.parse(raw ?? '') as Run;
    const s = r?.state;
    if (!s || !Array.isArray(s.bodies) || s.bodies.length > 200 || s.over || !Array.isArray(s.rnd) || !Array.isArray(r.made) || !POWERS.every((p) => Number.isFinite(s.powers?.[p]))) return null;
    if (!s.bodies.every((b) => Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.r) && b.size >= 0 && b.size <= TOP)) return null;
    if (r.mode === 'daily' && r.day !== today) return null;
    return r;
  } catch { return null; }
}
