/**
 * Moderation rules with no I/O (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md).
 *
 * Who is an operator, what a report may carry, what each community moderation status allows, and when a
 * suspension applies. The routes and stores call these; test/unit/moderation/moderation-policy.test.ts
 * pins them.
 */

export const REPORT_KINDS = ['message', 'account', 'member', 'community', 'story'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** Report reasons the app offers (components/chat/ReportMessageSheet.tsx REPORT_REASONS; for an account, also
 * lib/moderation/report-reasons.ts ACCOUNT_REPORT_REASONS, design 195). */
export const REPORT_REASON_VALUES = ['spam', 'harassment', 'sexual', 'child_safety', 'other', 'investment_scam', 'impersonation'] as const;

export const EVIDENCE_MAX = 2000;
export const MODERATION_REASON_MAX = 500;

const ADDR_RE = /^0x[0-9a-f]{40,64}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Operator wallets: ADMIN_ADDRESSES (comma separated), else ADMIN_WALLET_ADDRESS. Lowercase, valid only. */
export function parseOperatorList(adminAddresses?: string | null, adminWallet?: string | null): Set<string> {
  const raw = (adminAddresses && adminAddresses.trim()) ? adminAddresses : (adminWallet || '');
  return new Set(
    raw.split(',').map((a) => a.trim().toLowerCase()).filter((a) => ADDR_RE.test(a)),
  );
}

export function isAddress(v: unknown): v is string {
  return typeof v === 'string' && ADDR_RE.test(v.toLowerCase());
}

export function isCommunityId(v: unknown): v is string {
  return typeof v === 'string' && ID_RE.test(v);
}

/** Text the reporter chose to attach: trimmed and cut, or null. */
export function cleanEvidence(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\u0000/g, '').trim();
  return s ? s.slice(0, EVIDENCE_MAX) : null;
}

export function cleanReason(v: unknown, max = MODERATION_REASON_MAX): string {
  return typeof v === 'string' ? v.replace(/\u0000/g, '').trim().slice(0, max) : '';
}

/** The key a report is filed under: one report per person and key. */
export function reportKey(kind: ReportKind, opts: { messageHash?: string; address?: string; communityId?: string; storyId?: string }): string | null {
  const a = opts.address?.toLowerCase();
  switch (kind) {
    case 'account': return a && ADDR_RE.test(a) ? `account:${a}` : null;
    case 'member': return a && ADDR_RE.test(a) && isCommunityId(opts.communityId) ? `member:${opts.communityId}:${a}` : null;
    case 'community': return isCommunityId(opts.communityId) ? `community:${opts.communityId}` : null;
    case 'story': return isCommunityId(opts.storyId) ? `story:${opts.storyId}` : null;
    default: return typeof opts.messageHash === 'string' && /^[A-Za-z0-9:_\-./+=]{8,200}$/.test(opts.messageHash) ? opts.messageHash : null;
  }
}

// ── Communities ────────────────────────────────────────────────────────────────────────────────────

/** PENDING_REVIEW (16 Dec 2026, lib/moderation/raid.ts): a public community waiting for the operator before it
 *  appears in Discover; members use it normally. */
export const COMMUNITY_MODERATION_STATUSES = ['ACTIVE', 'PENDING_REVIEW', 'HIDDEN', 'FROZEN', 'REMOVED'] as const;
export type CommunityModerationStatus = (typeof COMMUNITY_MODERATION_STATUSES)[number];

export const COMMUNITY_ACTIONS = ['approve', 'hide', 'unhide', 'freeze', 'unfreeze', 'remove', 'restore'] as const;
export type CommunityAction = (typeof COMMUNITY_ACTIONS)[number];

export function normalizeCommunityStatus(v: unknown): CommunityModerationStatus {
  return (COMMUNITY_MODERATION_STATUSES as readonly string[]).includes(String(v)) ? (v as CommunityModerationStatus) : 'ACTIVE';
}

/** The status an operator action leads to, or an error when it does not apply to the current status. */
export function applyCommunityAction(current: unknown, action: CommunityAction): { ok: true; status: CommunityModerationStatus } | { ok: false; error: string } {
  const s = normalizeCommunityStatus(current);
  switch (action) {
    case 'approve': return s === 'PENDING_REVIEW' ? { ok: true, status: 'ACTIVE' } : { ok: false, error: `The community is not waiting for review (${s})` };
    case 'hide': return s === 'ACTIVE' || s === 'PENDING_REVIEW' ? { ok: true, status: 'HIDDEN' } : { ok: false, error: `Cannot hide a community that is ${s}` };
    case 'unhide': return s === 'HIDDEN' ? { ok: true, status: 'ACTIVE' } : { ok: false, error: `The community is not hidden (${s})` };
    case 'freeze': return s === 'ACTIVE' || s === 'HIDDEN' || s === 'PENDING_REVIEW' ? { ok: true, status: 'FROZEN' } : { ok: false, error: `Cannot freeze a community that is ${s}` };
    case 'unfreeze': return s === 'FROZEN' ? { ok: true, status: 'ACTIVE' } : { ok: false, error: `The community is not frozen (${s})` };
    case 'remove': return s !== 'REMOVED' ? { ok: true, status: 'REMOVED' } : { ok: false, error: 'The community is already removed' };
    case 'restore': return s === 'REMOVED' ? { ok: true, status: 'ACTIVE' } : { ok: false, error: `The community is not removed (${s})` };
  }
}

/** Shown in Discover only when active and public. */
export function inDiscover(status: unknown): boolean {
  return normalizeCommunityStatus(status) === 'ACTIVE';
}

/** Nobody new joins a frozen or removed community. */
export function canJoin(status: unknown): boolean {
  const s = normalizeCommunityStatus(status);
  return s === 'ACTIVE' || s === 'HIDDEN' || s === 'PENDING_REVIEW';
}

/** Settings, invite link and roles are locked while frozen or removed. */
export function settingsLocked(status: unknown): boolean {
  const s = normalizeCommunityStatus(status);
  return s === 'FROZEN' || s === 'REMOVED';
}

/** The answer a route gives when a community's moderation status refuses the request. */
export function communityLockedBody(status: unknown, reason?: string | null) {
  const s = normalizeCommunityStatus(status);
  return {
    error: s === 'REMOVED' ? 'Ledger Chat removed this community.' : 'Ledger Chat froze this community.',
    code: s === 'REMOVED' ? 'COMMUNITY_REMOVED' : 'COMMUNITY_FROZEN',
    reason: reason || null,
  };
}

// ── People ─────────────────────────────────────────────────────────────────────────────────────────

export type SuspensionRow = {
  id: string;
  wallet: string;
  docKeys?: string[] | null;
  personKey?: string | null;
  reason: string;
  until?: Date | string | null;
  liftedAt?: Date | string | null;
};

export function suspensionIsLive(s: SuspensionRow, now: number = Date.now()): boolean {
  if (s.liftedAt) return false;
  if (s.until && new Date(s.until).getTime() <= now) return false;
  return true;
}

/** A suspension applies to a wallet, to any document of the person, or to the person's key. */
export function suspensionMatches(s: SuspensionRow, who: { wallet?: string | null; docKeys?: string[]; personKey?: string | null }): boolean {
  const w = who.wallet?.toLowerCase();
  if (w && s.wallet.toLowerCase() === w) return true;
  const mine = new Set(s.docKeys ?? []);
  if ((who.docKeys ?? []).some((d) => mine.has(d))) return true;
  return !!(s.personKey && who.personKey && s.personKey === who.personKey);
}

export const SUSPENSION_MAX_DAYS = 3650;

/** Days → end date, or null (until lifted). */
export function suspensionUntil(days: unknown, now: number = Date.now()): Date | null {
  const n = typeof days === 'number' ? days : typeof days === 'string' && days.trim() ? Number(days) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(now + Math.min(Math.floor(n), SUSPENSION_MAX_DAYS) * 86_400_000);
}

export function suspendedBody(s: Pick<SuspensionRow, 'reason' | 'until'>) {
  return {
    error: 'Your access to this part of Ledger Chat is suspended.',
    code: 'SUSPENDED',
    reason: s.reason,
    until: s.until ? new Date(s.until).toISOString() : null,
    appeal: '/support?category=appeal',
  };
}

// ── Reports for the operator ───────────────────────────────────────────────────────────────────────

export type ReportRow = {
  messageHash: string;
  reporterAddress: string;
  kind?: string | null;
  reason?: string | null;
  reportedAddress?: string | null;
  communityId?: string | null;
  evidence?: string | null;
  status: string;
  timestamp: Date | string;
};

export type ReportGroup = {
  key: string;
  kind: string;
  reporters: number;
  reasons: Record<string, number>;
  reportedAddress: string | null;
  communityId: string | null;
  evidence: string[];
  status: string;
  childSafety: boolean;
  first: string;
  last: string;
};

const STATUS_RANK: Record<string, number> = { ESCALATED: 3, PENDING: 2, RESOLVED: 1 };

/** Reports grouped by what they point at; child safety first, then escalated, then by most reporters. */
export function groupReports(rows: ReportRow[]): ReportGroup[] {
  const by = new Map<string, ReportGroup & { _who: Set<string> }>();
  for (const r of rows) {
    const t = new Date(r.timestamp).toISOString();
    let g = by.get(r.messageHash);
    if (!g) {
      g = { key: r.messageHash, kind: r.kind || 'message', reporters: 0, reasons: {}, reportedAddress: null, communityId: null, evidence: [], status: r.status, childSafety: false, first: t, last: t, _who: new Set() };
      by.set(r.messageHash, g);
    }
    g._who.add(r.reporterAddress.toLowerCase());
    const reason = r.reason || 'not_given';
    g.reasons[reason] = (g.reasons[reason] ?? 0) + 1;
    if (reason === 'child_safety') g.childSafety = true;
    g.reportedAddress = g.reportedAddress ?? r.reportedAddress ?? null;
    g.communityId = g.communityId ?? r.communityId ?? null;
    if (r.evidence && g.evidence.length < 5) g.evidence.push(r.evidence);
    if ((STATUS_RANK[r.status] ?? 0) > (STATUS_RANK[g.status] ?? 0)) g.status = r.status;
    if (t < g.first) g.first = t;
    if (t > g.last) g.last = t;
  }
  return [...by.values()]
    .map(({ _who, ...g }) => ({ ...g, reporters: _who.size }))
    .sort((a, b) => Number(b.childSafety) - Number(a.childSafety)
      || (STATUS_RANK[b.status] ?? 0) - (STATUS_RANK[a.status] ?? 0)
      || b.reporters - a.reporters
      || (a.last < b.last ? 1 : -1));
}
