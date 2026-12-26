/**
 * Design 135 «Community rules» (26 Dec 2026; the operator chose form B of
 * docs/plan/fichas/135-normas-de-la-comunidad.md): the rules are an ordinary post, pinned in the main
 * channel, written by the owner or an admin. In an encrypted community (MLS) it is an encrypted group
 * message, so only members read it and our server learns nothing new; in an open community it is a
 * post like any other there. No column, route or setting is added.
 *
 * The post reads as rules in any app, old or new: a heading line, then one rule per line.
 *
 *   Community rules
 *   • Be kind.
 *   • No spam.
 *
 * Pure, so Manage, its tests and the harness agree.
 */
import { MAX_OPEN_POST } from '@/lib/communities/open';
import type { Rank } from '@/lib/communities/settings';

/**
 * The heading line, as each language writes it (the four dictionaries' value of «Community rules»,
 * and the English key). A pinned post whose first line is one of these, by the owner or an admin,
 * is the community's rules.
 */
export const RULES_HEADINGS = ['Community rules', 'Normas de la comunidad', 'Regeln der Community', 'Правила сообщества', '社区规则'] as const;

/** The longest rules post: the limit an open community already puts on any post. */
export const RULES_MAX_CHARS = MAX_OPEN_POST;

const BULLET = '• ';

/** Only the owner and admins write the rules (the editInfo ability of lib/communities/roles.ts). */
export function mayEditRules(rank: Rank | null | undefined): boolean {
  return rank === 'OWNER' || rank === 'ADMIN';
}

/** From what the admin typed to the rules: one per line, trimmed, empty lines and bullets dropped. */
export function rulesLines(text: string): string[] {
  return String(text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[•·*-]|\d+[.)])\s+/, '').trim())
    .filter((l) => l.length > 0);
}

/** The post that carries the rules, with the heading in the admin's language. */
export function composeRules(heading: string, lines: readonly string[]): string {
  return [heading.trim() || RULES_HEADINGS[0], ...lines.map((l) => `${BULLET}${l}`)].join('\n');
}

/** The rules a post carries, or null when it is not a rules post. */
export function parseRulesPost(content: string | null | undefined): string[] | null {
  const text = String(content || '');
  const [first, ...rest] = text.split(/\r?\n/);
  if (!(RULES_HEADINGS as readonly string[]).includes((first || '').trim())) return null;
  const lines = rulesLines(rest.join('\n'));
  return lines.length > 0 ? lines : null;
}

export interface RulesPostLike { id: string; content: string; authorAddress?: string | null; createdAt?: number | string | Date | null }
export interface CommunityRules { id: string; lines: string[]; updatedAt: number | null; authorAddress: string | null }

const toMs = (v: RulesPostLike['createdAt']): number | null => {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : v instanceof Date ? v.getTime() : Date.parse(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * The community's rules: the first of the pinned posts (newest pin first) that is a rules post
 * written by someone who may write the rules. A member's post with the same heading is not the rules.
 */
export function findRules(pinnedNewestFirst: readonly RulesPostLike[], rankOf: (address: string) => Rank | null): CommunityRules | null {
  for (const p of pinnedNewestFirst) {
    const lines = parseRulesPost(p?.content);
    if (!lines) continue;
    const author = String(p.authorAddress || '').toLowerCase();
    if (!author || !mayEditRules(rankOf(author))) continue;
    return { id: p.id, lines, updatedAt: toMs(p.createdAt), authorAddress: author };
  }
  return null;
}

/** True when saving would change nothing (the same rules, in the same order). */
export function sameRules(current: CommunityRules | null, lines: readonly string[]): boolean {
  const a = current?.lines ?? [];
  return a.length === lines.length && a.every((l, i) => l === lines[i]);
}
