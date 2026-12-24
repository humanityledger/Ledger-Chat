/**
 * lib/assistant/models.ts: the three models offered and what they cost.
 *
 * Prices read on 24 December 2026 at https://platform.claude.com/docs/en/about-claude/pricing. One dollar per million
 * tokens is one millionth of a dollar per token, so every price here is in micro-dollars per token and every
 * amount in whole micro-dollars. Anthropic can change them: what the person pays is what their Console says.
 */
export const PRICES_READ_ON = '2026-12-24';

export type ModelId = 'claude-haiku-5-5' | 'claude-sonnet-5-6' | 'claude-opus-5-6';
export type Effort = 'low' | 'medium';
interface Rate { input: number; output: number; cacheRead: number }
export interface AgentModel { id: ModelId; label: string; name: string; effort: Effort; rate: Rate; long?: { over: number; rate: Rate } }

export const MODELS: readonly AgentModel[] = [
  {
    id: 'claude-haiku-5-5', label: 'Fast', name: 'Claude Haiku 5.5', effort: 'low',
    rate: { input: 0.1, output: 0.5, cacheRead: 0.01 },
    long: { over: 100_000, rate: { input: 0.5, output: 2.5, cacheRead: 0.05 } },
  },
  { id: 'claude-sonnet-5-6', label: 'Balanced', name: 'Claude Sonnet 5.6', effort: 'medium', rate: { input: 2, output: 10, cacheRead: 0.1 } },
  { id: 'claude-opus-5-6', label: 'Deep', name: 'Claude Opus 5.6', effort: 'medium', rate: { input: 4, output: 20, cacheRead: 0.2 } },
];
export const DEFAULT_MODEL: ModelId = 'claude-sonnet-5-6';
export const modelOf = (id: unknown): AgentModel => MODELS.find((m) => m.id === id) ?? MODELS.find((m) => m.id === DEFAULT_MODEL)!;

/** Writing to the five-minute cache costs a quarter more than reading the words plainly. */
const CACHE_WRITE = 1.25;
export const SEARCH_MICRO = 10_000; // $10 for 1,000 searches

export interface Usage { input: number; output: number; cacheWrite: number; cacheRead: number; searches: number }
export const NO_USAGE: Usage = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, searches: 0 };
export const addUsage = (a: Usage, b: Usage): Usage => ({
  input: a.input + b.input, output: a.output + b.output, cacheWrite: a.cacheWrite + b.cacheWrite, cacheRead: a.cacheRead + b.cacheRead, searches: a.searches + b.searches,
});

const rateFor = (m: AgentModel, promptTokens: number): Rate => (m.long && promptTokens > m.long.over ? m.long.rate : m.rate);

/** What one request cost. A model's long-prompt price counts the whole prompt, cached or not. */
export function costMicro(m: AgentModel, u: Usage): number {
  const r = rateFor(m, u.input + u.cacheWrite + u.cacheRead);
  return Math.ceil(u.input * r.input + u.cacheWrite * r.input * CACHE_WRITE + u.cacheRead * r.cacheRead + u.output * r.output + u.searches * SEARCH_MICRO - 1e-9);
}

/** The most a request can cost with this prompt and this ceiling for the answer. */
export function worstMicro(m: AgentModel, promptTokens: number, maxTokens: number, searches = 0): number {
  return costMicro(m, { ...NO_USAGE, cacheWrite: promptTokens, output: maxTokens, searches });
}

/**
 * Tokens of a text, guessed high: half its UTF-8 bytes. Anthropic gives about 2.5 characters per token for the current
 * models, in English; Cyrillic takes two bytes a letter and Chinese three, and cost more tokens a letter too.
 */
export const guessTokens = (text: string): number => Math.ceil(new TextEncoder().encode(text).length / 2);
/** Anthropic counts an image in patches of 28 by 28 pixels. */
export const imageTokens = (width: number, height: number): number => Math.ceil(width / 28) * Math.ceil(height / 28);

/** "$0.0004", "$0.02", "$5". Never "$0.00" for something that cost money. */
export function money(micro: number, locale = 'en'): string {
  const usd = micro / 1e6;
  const digits = usd === 0 || usd >= 1 ? 2 : usd >= 0.01 ? 2 : 4;
  if (micro > 0 && usd < 0.0001) return `< ${money(100, locale)}`;
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(usd) ? 0 : digits, maximumFractionDigits: digits }).format(usd);
}
