/**
 * Wake-ups that say nothing (docs/research/WAKEUP_PRIVACY.md).
 *
 * Hiding which box a phone reads is useless if the moment it reads says who wrote to it. Here the schedule is a function
 * of the clock and nothing else: every device wakes at the same minutes, reads exactly one round, and reads it whether or
 * not anything was sent. A quantity fixed before the traffic exists cannot carry information about it.
 *
 * Nothing here decides anything about a conversation. That is the point: no input of any function in this file depends
 * on what anybody said, and the laboratory shows the cost of that choice with the same numbers the research used.
 */
import { BOX, BOXES_PER_PERSON, KEEP_ROUNDS } from './params';
import { ANSWER_SIZE, readSize } from './wire';

/** Minutes between wake-ups. Twenty is three an hour, the most Apple's documentation allows; fewer arrive (appleShare). */
export const WAKE_PERIOD_MIN = 20;
export const WAKE_PERIODS_MIN = [5, 10, 15, 20, 30, 60] as const;

/**
 * The round and the wake-up are one clock. A round shorter than the period would force a phone to read every round it
 * slept through not to miss a message: at a round of 2 s and a wake-up every 20 minutes that is 600 readings a wake-up,
 * 115 MB a day instead of 197 KB.
 */
export const roundMsFor = (periodMin: number) => periodMin * 60_000;
export const roundsToCatchUp = (periodMin: number, roundMs: number) => Math.max(1, Math.round((periodMin * 60_000) / roundMs));
/** How long the hall still holds a message when the round is the wake-up. */
export const retentionMin = (periodMin: number) => periodMin * KEEP_ROUNDS;

/** The wake-up that covers an instant, and the next one. Both from the clock alone. */
export const wakeIndex = (periodMin: number, epochMs: number) => Math.floor(epochMs / (periodMin * 60_000));
export const wakeAt = (periodMin: number, index: number) => index * periodMin * 60_000;
export const nextWakeMs = (periodMin: number, epochMs: number) => wakeAt(periodMin, wakeIndex(periodMin, epochMs) + 1);
export const wakesPerDay = (periodMin: number) => Math.round(1440 / periodMin);

/**
 * Bytes on the wire for one wake-up, both servers together. Read off the sizes of the protocol, not estimated: a reading
 * is the same length whatever it asks for, so this does not depend on the traffic either.
 */
export const bytesPerWake = (bits: number) => 2 * (readSize(bits) + ANSWER_SIZE);
export const bytesPerMessage = () => 2 * (8 + 4 + 32 + BOX * BOXES_PER_PERSON);
export const kbPerDay = (periodMin: number, bits: number) => (wakesPerDay(periodMin) * bytesPerWake(bits)) / 1024;

/**
 * Battery. MODELLED, never measured: the LTE state machine of Huang et al. (MobiSys 2012) — 0.31 J to promote the radio,
 * a tail of 11.6 s at 1.06 W, 0.0025 J/KB — on a battery of 11.5 Wh. The tail is 99 % of it, so what this really counts
 * is how often the radio is woken, and it is worth exactly what that model is worth on a phone nobody has held.
 */
const J_PROMOTE = 0.31, TAIL_S = 11.6, TAIL_W = 1.06, J_PER_KB = 0.0025, BATTERY_WH = 11.5;
export const joulesPerWake = (bits: number) => J_PROMOTE + TAIL_S * TAIL_W + (bytesPerWake(bits) / 1024) * J_PER_KB;
export const batteryPctDay = (periodMin: number, bits: number) =>
  (100 * wakesPerDay(periodMin) * joulesPerWake(bits)) / (BATTERY_WH * 3600);

/**
 * How long a message waits. A message is written at a uniform moment inside a period, so it waits half a period on
 * average for the next wake-up; the platform delivers each wake-up with probability `delivered`, and a dropped one is
 * simply the next. Checked against the simulation of the research (11, 21, 52 and 192 minutes at 100, 67, 33 and 10 %).
 */
export const waitMeanMin = (periodMin: number, delivered = 1) =>
  periodMin / 2 + (periodMin * (1 - delivered)) / Math.max(delivered, 1e-9);
export const waitPct95Min = (periodMin: number, delivered = 1) =>
  delivered >= 1 ? periodMin : periodMin * Math.ceil(Math.log(0.05) / Math.log(1 - delivered));

/**
 * Apple delivers one or two background wake-ups an hour across every application, and guarantees none of them: this is the
 * share of the timetable that arrives at two an hour. Waking more often than that asks for more and does not get it.
 */
export const APPLE_WAKES_PER_HOUR = 2;
export const appleShare = (periodMin: number) => Math.min(1, (APPLE_WAKES_PER_HOUR * periodMin) / 60);

/**
 * What the attack got, measured: `scripts/blind/presence.c`, 256 people, 20 runs, 14 days, best of ten attacks. `floor`
 * is the same attack against a pairing drawn at random, where there is nothing to find; it is above pure chance (0.39 %)
 * because an attacker that keeps the best of ten tries finds something by luck. Read every number against the floor.
 */
export interface Measured { readonly name: string; readonly day1: number; readonly day14: number }
export const MEASURED: readonly Measured[] = [
  { name: 'today', day1: 30.3, day14: 100.0 },
  { name: 'schedule', day1: 1.4, day14: 20.8 },
  { name: 'decoys', day1: 1.1, day14: 1.7 },
  { name: 'read', day1: 0.9, day14: 1.4 },
  { name: 'floor', day1: 0.9, day14: 0.8 },
];
export const measured = (name: string) => MEASURED.find((m) => m.name === name) ?? MEASURED[MEASURED.length - 1];
/** The same at each period. It stays between 1.1 and 2.0 % whatever the period; the table above is at 20 minutes. */
export const ATTACK_BY_PERIOD: Readonly<Record<number, number>> = { 5: 1.8, 10: 1.6, 15: 2.0, 20: 1.4, 30: 1.5, 60: 1.1 };

/**
 * A session with nobody there. The application opening by itself is what stops "she opened it two minutes after he did"
 * from being an answer; the research measured it as the difference between 20.8 % and 1.7 %. The count per day is drawn
 * from the clock and a per-device secret, never from the traffic.
 */
export const DECOYS_PER_DAY = 25;
export const decoyMinutes = (dayIndex: number, secret: number, perDay = DECOYS_PER_DAY): number[] => {
  const out: number[] = [];
  let x = (Math.imul(dayIndex + 1, 0x9e3779b1) ^ Math.imul(secret | 0, 0x85ebca6b)) >>> 0;
  for (let i = 0; i < perDay; i++) { x = (Math.imul(x ^ (x >>> 15), 0x2545f491) + 0x6d2b79f5) >>> 0; out.push(x % 1440); }
  return out.sort((a, b) => a - b);
};
