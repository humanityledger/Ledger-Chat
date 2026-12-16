/**
 * Defence against waves of abusive public communities (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md
 * §4 bis). Pure rules, no I/O; lib/moderation/raidStore.ts applies them and
 * test/unit/moderation/raid-defense.test.ts pins them.
 *
 * The idea: a public community's face (name, description, picture) is what strangers see in Discover. When
 * there is a reason for doubt, the community is created anyway but waits in PENDING_REVIEW, out of
 * Discover, until the operator approves it. Its members can already use it with an invite. Reasons:
 *   - the operator turned on «Review every new public community» (manual switch), or the surge breaker did
 *     (too many public communities in a few minutes, e.g. a coordinated wave);
 *   - the account is new (verified less than NEW_ACCOUNT_DAYS ago);
 *   - the name or description matches the obscene-words filter.
 * On top: per-person daily limits, and a community reported by several people leaves Discover on its own
 * until the operator looks at it.
 */

export const NEW_ACCOUNT_DAYS = 7;
/** Per person and day. */
export const PUBLIC_COMMUNITIES_PER_DAY = 3;
export const COMMUNITIES_PER_DAY = 10;
/** Surge breaker: this many new public communities, from everyone, within the window, turns review on. */
export const SURGE_WINDOW_MINUTES = 10;
export const SURGE_THRESHOLD = 30;
export const SURGE_LOCKDOWN_MINUTES = 60;
/** Distinct reporters that take a community out of Discover on their own (1 for a child at risk). */
export const REPORTS_TO_HIDE = 3;

// ── Obscene-words filter ──────────────────────────────────────────────────────────────────────────
// It only sends a community to review; it never refuses on its own, so a false positive costs an
// operator's click, not a person's community. Lists in the languages of Ledger Chat's users.

/** Whole words only (short or common inside innocent words). */
const EXACT_RAW = [
  // en
  'sex', 'sexy', 'xxx', 'porn', 'porno', 'nude', 'nudes', 'naked', 'cock', 'dick', 'dicks', 'pussy', 'tits', 'boobs', 'anal', 'milf', 'nsfw', 'onlyfans', 'hentai', 'fuck', 'fucking', 'slut', 'whore', 'rape', 'cp', 'nigger', 'nigga', 'faggot',
  // es
  'sexo', 'polla', 'pene', 'coño', 'tetas', 'puta', 'putas', 'follar', 'culo', 'desnudas', 'desnudos', 'zorra', 'mamada', 'violacion', 'violación',
  // ro
  'pula', 'pizda', 'futai', 'futut', 'muie',
  // ru (Latin and Cyrillic)
  'хуй', 'пизда', 'ебать', 'блядь', 'секс', 'порно', 'сиськи', 'шлюха', 'xuy', 'pizdec',
  // de
  'ficken', 'fotze', 'schwanz', 'titten', 'nackt', 'hure', 'nutte',
  // it, fr, pt
  'cazzo', 'scopare', 'troia', 'baise', 'salope', 'chatte', 'caralho', 'buceta', 'foder', 'putaria',
];

/** Roots that do not occur inside ordinary words (checked inside every word and in the joined text). */
const ROOTS_RAW = [
  'porn', 'pornhub', 'xvideo', 'xhamster', 'onlyfan', 'hentai', 'pedofil', 'pedophil', 'paedophil', 'lolicon', 'shota', 'childporn', 'jailbait', 'preteen',
  'blowjob', 'handjob', 'deepthroat', 'creampie', 'gangbang', 'bukkake', 'cumshot', 'masturb', 'orgasm', 'erotic', 'nudist', 'sexting',
  'motherfuck', 'fucker', 'bitches', 'pussies', 'pendejo', 'pornograf', 'pajero', 'mamadas', 'futaie', 'pizd', 'muist',
  'порн', 'ебл', 'хуе', 'пизд', 'педоф', 'mrdat', 'fickt', 'pornos',
  '色情', '成人视频', '裸聊', '约炮', '黄片',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't' };

/** Lowercase, no accents (but Cyrillic and CJK kept), leetspeak undone, letters repeated 3+ times collapsed. */
export function normalizeForFilter(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0134578@$!|+]/g, (c) => LEET[c] ?? c)
    .replace(/(.)\1{2,}/gu, '$1$1');
}

// The lists go through the same normalisation as the text (й → и, ñ → n, …), so they always meet.
const EXACT = new Set(EXACT_RAW.map((w) => normalizeForFilter(w)));
const ROOTS = [...new Set(ROOTS_RAW.map((w) => normalizeForFilter(w)))];

/** The first word or root that matched, or null. */
export function flagObscene(...parts: (string | null | undefined)[]): string | null {
  const text = normalizeForFilter(parts.filter(Boolean).join(' '));
  if (!text.trim()) return null;
  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  for (const w of words) {
    if (EXACT.has(w)) return w;
    for (const r of ROOTS) if (w.includes(r)) return r;
  }
  // "p o r n", "p.o.r.n", "s-e-x": runs of single letters joined back together.
  const joined = text.replace(/(?:^|[^\p{L}\p{N}])((?:\p{L}[^\p{L}\p{N}]+){2,}\p{L})(?=$|[^\p{L}\p{N}])/gu, (m) => ' ' + m.replace(/[^\p{L}\p{N}]+/gu, '') + ' ');
  for (const w of joined.split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    if (EXACT.has(w)) return w;
    for (const r of ROOTS) if (w.includes(r)) return r;
  }
  // CJK has no spaces: look inside the whole text.
  for (const r of ROOTS) if (/[㐀-鿿]/.test(r) && text.includes(r)) return r;
  return null;
}

// ── Impersonation ─────────────────────────────────────────────────────────────────────────────────
// A public community that calls itself Ledger Chat, its support or a partner is how a phishing link
// travels (security audit 16 Dec 2026, C-11). It waits for review like a flagged word.
const RESERVED = ['ledger chat', 'humanity ledger', 'soporte oficial', 'official support', 'support team', 'equipo de soporte', 'aztec network', 'aztec labs', 'zkpassport', 'xmtp labs', 'ledger sas', 'admin team', 'moderators team'];
const RESERVED_NORM = RESERVED.map((w) => normalizeForFilter(w).replace(/[^\p{L}\p{N}]+/gu, ''));

/** The reserved name a community's name or description uses, or null. */
export function flagImpersonation(...parts: (string | null | undefined)[]): string | null {
  const squashed = normalizeForFilter(parts.filter(Boolean).join(' ')).replace(/[^\p{L}\p{N}]+/gu, '');
  if (!squashed) return null;
  for (let i = 0; i < RESERVED_NORM.length; i++) if (squashed.includes(RESERVED_NORM[i])) return RESERVED[i];
  return null;
}

// ── Decision for a public face ────────────────────────────────────────────────────────────────────

export type FaceDecision = { status: 'ACTIVE' | 'PENDING_REVIEW'; reasons: string[] };

/**
 * Whether a public community (new, renamed, given a new picture, or made public) goes straight to
 * Discover or waits for review. Private communities are never in Discover and are not checked here.
 */
export function decidePublicFace(input: {
  reviewAll: boolean;
  surgeActive: boolean;
  accountAgeDays: number | null;
  name?: string | null;
  description?: string | null;
}): FaceDecision {
  const reasons: string[] = [];
  if (input.reviewAll) reasons.push('review_all');
  if (input.surgeActive) reasons.push('surge');
  if (input.accountAgeDays === null || input.accountAgeDays < NEW_ACCOUNT_DAYS) reasons.push('new_account');
  const word = flagObscene(input.name, input.description);
  if (word) reasons.push(`words:${word}`);
  const reserved = flagImpersonation(input.name, input.description);
  if (reserved) reasons.push(`impersonation:${reserved}`);
  return { status: reasons.length ? 'PENDING_REVIEW' : 'ACTIVE', reasons };
}

/** The reason members and the operator read, in plain words (English source for t()). */
export function reviewReasonText(reasons: string[]): string {
  if (reasons.some((r) => r.startsWith('words:') || r.startsWith('impersonation:'))) return 'The name or description needs a look before it appears in Discover.';
  if (reasons.includes('surge') || reasons.includes('review_all')) return 'Ledger Chat is reviewing new public communities before they appear in Discover.';
  if (reasons.includes('new_account')) return 'Communities from new accounts appear in Discover after a quick review.';
  return 'Waiting for review before it appears in Discover.';
}

/** Per-person limits: null when allowed, else the refusal. */
export function creationLimit(counts: { publicToday: number; allToday: number }, wantsPublic: boolean): { error: string; code: string } | null {
  if (counts.allToday >= COMMUNITIES_PER_DAY) {
    return { error: `You created ${COMMUNITIES_PER_DAY} communities today. Try again tomorrow.`, code: 'COMMUNITY_DAILY_LIMIT' };
  }
  if (wantsPublic && counts.publicToday >= PUBLIC_COMMUNITIES_PER_DAY) {
    return { error: `You created ${PUBLIC_COMMUNITIES_PER_DAY} public communities today. Make this one private, or try again tomorrow.`, code: 'PUBLIC_COMMUNITY_DAILY_LIMIT' };
  }
  return null;
}

/** Surge breaker: true when the last window saw more new public communities than the threshold. */
export function isSurge(recentPublicCount: number): boolean {
  return recentPublicCount >= SURGE_THRESHOLD;
}

/** A community leaves Discover on its own after this many distinct reporters (1 for a child at risk). */
export function shouldAutoHide(distinctReporters: number, childSafety: boolean): boolean {
  return childSafety ? distinctReporters >= 1 : distinctReporters >= REPORTS_TO_HIDE;
}

export function accountAgeDays(verifiedAt: Date | string | null | undefined, now: number = Date.now()): number | null {
  if (!verifiedAt) return null;
  const t = new Date(verifiedAt).getTime();
  return Number.isFinite(t) ? Math.max(0, (now - t) / 86_400_000) : null;
}
