/**
 * lib/assistant/budget.ts: the monthly limit, checked before a message leaves and not after.
 *
 * A request carries its own ceiling (max_tokens), so the most it can cost is known beforehand. If that does not fit in
 * what is left of the month, the ceiling comes down; if a useful answer no longer fits, nothing is sent. It counts this
 * device only, and searches bring text whose length nobody knows beforehand: the limit that cannot be crossed is the
 * one in Anthropic's Console, and the page says so.
 */
import { worstMicro, type AgentModel } from './models';

export const MAX_ANSWER = 8_000; // thinking counts too
export const MIN_ANSWER = 1_000;
export const MAX_SEARCHES = 3;
/** Set aside for what each search brings back, in tokens. */
export const SEARCH_READING = 12_000;
/** Above this much for one message, ask first. */
export const ASK_FIRST_MICRO = 250_000;

export const CAPS_USD = [2, 5, 10, 20, 50] as const;
export const DEFAULT_CAP_MICRO = 5_000_000;

export type Plan = { ok: true; maxTokens: number; worst: number } | { ok: false; left: number };

export function planSend(p: { model: AgentModel; promptTokens: number; search: boolean; spent: number; cap: number }): Plan {
  const left = Math.max(0, p.cap - p.spent);
  const searches = p.search ? MAX_SEARCHES : 0;
  const prompt = p.promptTokens + searches * SEARCH_READING;
  const cost = (max: number) => worstMicro(p.model, prompt, max, searches);
  if (cost(MIN_ANSWER) > left) return { ok: false, left };
  let lo = MIN_ANSWER; let hi = MAX_ANSWER;
  if (cost(hi) <= left) return { ok: true, maxTokens: hi, worst: cost(hi) };
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cost(mid) <= left) lo = mid; else hi = mid; }
  return { ok: true, maxTokens: lo, worst: cost(lo) };
}

/** The month a cost belongs to, in the person's own time zone: "2026-12". */
export const monthOf = (at: number | Date = Date.now()): string => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
