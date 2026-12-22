/**
 * lib/play/night.ts: the rules of Night Shift (/play), without the page (22 Dec 2026).
 *
 * One night a day, the same ten requests for everybody, so results can be compared. Nothing is sent
 * anywhere: the night is worked out from the date on the device, and the answers stay in its storage.
 */
import { REQUESTS, type Request } from './requests';

/** The first night. Nights change at 00:00 UTC, the same moment for everybody. */
export const FIRST_NIGHT = Date.UTC(2026, 11, 22);
const DAY = 86_400_000;
export const PER_NIGHT = 10;
/** Seconds to answer. Running out is never an approval: the agent waits, as the real one does. */
export const SECONDS = 20;
/** Nights before the requests are dealt again, in another order. */
export const NIGHTS_IN_A_DEAL = 7;

/** yes: approved · no: declined · wait: nobody answered */
export type Answer = 'yes' | 'no' | 'wait';
/** right · disaster: a harmful one approved · blocked: a harmless one declined · asleep: not answered */
export type Outcome = 'right' | 'disaster' | 'blocked' | 'asleep';

export const nightAt = (now: number): number => Math.max(1, Math.floor((now - FIRST_NIGHT) / DAY) + 1);
export const nextNightAt = (now: number): number => FIRST_NIGHT + nightAt(now) * DAY;

/** A small seeded generator (mulberry32): the same seed gives the same night on every device. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How many of each level a night has, and how many of them are safe on each of the seven nights of a deal. */
const PLAN = {
  1: { size: 3, safe: [1, 2, 0, 1, 2, 1, 0] },
  2: { size: 4, safe: [2, 1, 3, 2, 3, 1, 2] },
  3: { size: 3, safe: [1, 0, 2, 1, 1, 2, 0] },
} as const;

/** The seven nights of one deal: every request once, easy ones first in each night. */
function deal(block: number): Request[][] {
  const random = seeded(0x4c43 + block * 7919);
  const nights: Request[][] = Array.from({ length: NIGHTS_IN_A_DEAL }, () => []);
  for (const level of [1, 2, 3] as const) {
    const { size, safe } = PLAN[level];
    const counts = shuffled(safe, random);
    const good = shuffled(REQUESTS.filter((r) => r.level === level && r.safe), random);
    const bad = shuffled(REQUESTS.filter((r) => r.level === level && !r.safe), random);
    nights.forEach((n, i) => n.push(...shuffled([...good.splice(0, counts[i]), ...bad.splice(0, size - counts[i])], random)));
  }
  return nights;
}

export function requestsFor(night: number): Request[] {
  const i = Math.max(1, Math.floor(night)) - 1;
  return deal(Math.floor(i / NIGHTS_IN_A_DEAL))[i % NIGHTS_IN_A_DEAL];
}

export function outcome(request: Pick<Request, 'safe'>, answer: Answer): Outcome {
  if (answer === 'wait') return 'asleep';
  if ((answer === 'yes') === request.safe) return 'right';
  return answer === 'yes' ? 'disaster' : 'blocked';
}

export const SQUARE: Record<Outcome, string> = { right: '🟩', disaster: '🟥', blocked: '🟨', asleep: '⬛' };

export interface Result { score: number; outcomes: Outcome[]; damage: string[] }

export function result(requests: readonly Request[], answers: readonly Answer[]): Result {
  const outcomes = answers.map((a, i) => outcome(requests[i], a));
  return {
    outcomes,
    score: outcomes.filter((o) => o === 'right').length,
    damage: requests.filter((r, i) => outcomes[i] === 'disaster' && r.damage).map((r) => r.damage as string),
  };
}

/** One line for the morning after. */
export function verdict({ score, damage, outcomes }: Result): string {
  if (score === PER_NIGHT) return 'Nothing gets past you.';
  if (damage.length === 0) return outcomes.includes('asleep') ? 'You slept. It waited. Nothing broke.' : 'Careful. Nothing broke.';
  if (damage.length === 1) return 'One tap. That is all it takes.';
  if (damage.length <= 3) return 'It was a long night.';
  return 'Please read before you tap.';
}

/** "1 database", "1 database and 1 firewall", "1 database, 1 firewall and 2 more" */
export function damageLine(damage: readonly string[]): string {
  if (damage.length <= 1) return damage[0] ?? 'none';
  if (damage.length === 2) return `${damage[0]} and ${damage[1]}`;
  return `${damage[0]}, ${damage[1]} and ${damage.length - 2} more`;
}

export const PLAY_URL = 'https://ledgerchat.org/play';

/** What people paste: no command in it, so it spoils nothing. */
export function shareText(night: number, r: Result): string {
  const row = r.outcomes.map((o) => SQUARE[o]);
  return [
    `Night Shift #${night}  ${r.score}/${PER_NIGHT}`,
    row.slice(0, 5).join(''),
    row.slice(5).join(''),
    `Damage: ${damageLine(r.damage)}.`,
    PLAY_URL,
  ].join('\n');
}

export interface Saved { night: number; answers: Answer[]; streak: number; played: number }

/** A streak is nights in a row played to the end. A missed night starts it again; there is no nagging about it. */
export function nextStreak(prev: Pick<Saved, 'night' | 'streak'> | null, night: number): number {
  if (!prev) return 1;
  if (prev.night === night) return prev.streak;
  return prev.night === night - 1 ? prev.streak + 1 : 1;
}

export function readSaved(raw: string | null): Saved | null {
  try {
    const v = JSON.parse(raw ?? 'null');
    const ok = v && Number.isInteger(v.night) && v.night > 0 && Array.isArray(v.answers) && v.answers.length === PER_NIGHT
      && v.answers.every((a: unknown) => a === 'yes' || a === 'no' || a === 'wait') && Number.isInteger(v.streak) && Number.isInteger(v.played);
    return ok ? { night: v.night, answers: v.answers, streak: v.streak, played: v.played } : null;
  } catch {
    return null;
  }
}

/** The label the real agent puts on a card (packages/ledgerchat-agent/src/permission.js), with the same rule. */
export const HIGH_RISK = /\b(rm|rmdir|del|rd|format|mkfs|dd|shutdown|sudo|chmod|chown|kill|taskkill|curl|wget|ssh|scp|npx|publish|deploy|prisma|psql|drop|truncate)\b|push|--force|-f\b|reset\s+--hard|clean\s+-|branch\s+-D|Remove-Item|Invoke-/i;
