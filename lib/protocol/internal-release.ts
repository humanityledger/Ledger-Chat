/**
 * Internal release gate (PLI, docs/plan/PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md §4; ADR 007).
 *
 * The operator decided on 17 December 2026 that no external audit is sought or awaited. Where the
 * code used to wait for an audit, it now waits for an internal release of that scope, recorded in
 * deployments/aztec-mainnet.json → internalRelease by the operator in a commit of their own, after
 * the evidence of PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md §4.3 is green.
 *
 * An internal release is NOT an audit: hasAudit() (lib/protocol/agreement-gate.ts) never reads it,
 * `audit` stays null, and no text may call it an audit, a certification or a third-party approval.
 *
 * Fail-closed: an unknown scope, a missing field, a malformed date or commit, or an empty evidence
 * list means no release. The on-disk checks (evidence files exist, commit is an ancestor of HEAD)
 * run in CI: test/unit/protocol/internal-release.test.ts.
 */

export const RELEASE_SCOPES = [
  'agreements',
  'agreements-cusdc',
  'caps',
  'portal-l1',
  'pq-envelope',
  'xmtp-cutover',
  'zk-mainnet',
  'g8-admission',
] as const;

export type ReleaseScope = (typeof RELEASE_SCOPES)[number];

export interface ReleaseEntry {
  decidedBy: 'operator';
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** Path of the ADR that records the decision. */
  adr: string;
  /** Full or abbreviated (7-40 hex) commit that contains the evidence. */
  commit: string;
  /** Repo paths of the verification reports and tests behind the release. Never empty. */
  evidence: string[];
  /** pq-envelope only: modules allowed to import lib/crypto/ml-kem. A closed list, never a pattern. */
  importers?: string[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const COMMIT = /^[0-9a-f]{7,40}$/;
const REPO_PATH = /^(?!\/)(?!.*\.\.)[A-Za-z0-9_.\-/]+$/;

export function isReleaseScope(s: unknown): s is ReleaseScope {
  return typeof s === 'string' && (RELEASE_SCOPES as readonly string[]).includes(s);
}

/** Shape problems of one entry; empty when the entry is well formed. */
export function entryProblems(scope: string, raw: unknown): string[] {
  const out: string[] = [];
  if (!isReleaseScope(scope)) out.push(`unknown scope "${scope}"`);
  const e = raw as Partial<ReleaseEntry> | null;
  if (!e || typeof e !== 'object' || Array.isArray(e)) return [...out, `${scope}: not an object`];
  if (e.decidedBy !== 'operator') out.push(`${scope}: decidedBy must be "operator"`);
  if (typeof e.date !== 'string' || !ISO_DATE.test(e.date) || Number.isNaN(Date.parse(e.date))) out.push(`${scope}: date must be YYYY-MM-DD`);
  if (typeof e.adr !== 'string' || !REPO_PATH.test(e.adr) || !e.adr.startsWith('docs/ADR/')) out.push(`${scope}: adr must be a path under docs/ADR/`);
  if (typeof e.commit !== 'string' || !COMMIT.test(e.commit)) out.push(`${scope}: commit must be 7-40 lowercase hex`);
  if (!Array.isArray(e.evidence) || e.evidence.length === 0) out.push(`${scope}: evidence must list at least one path`);
  else if (e.evidence.some((p) => typeof p !== 'string' || !REPO_PATH.test(p))) out.push(`${scope}: every evidence entry must be a repo path`);
  if (e.importers !== undefined) {
    if (scope !== 'pq-envelope') out.push(`${scope}: importers is only allowed for pq-envelope`);
    else if (!Array.isArray(e.importers) || e.importers.some((p) => typeof p !== 'string' || !REPO_PATH.test(p) || p.includes('*'))) {
      out.push(`${scope}: importers must be explicit repo paths`);
    }
  }
  return out;
}

/** Every shape problem of a record's internalRelease field. A missing field is not a problem: it means nothing is released. */
export function internalReleaseProblems(record: unknown): string[] {
  const ir = (record as { internalRelease?: unknown } | null)?.internalRelease;
  if (ir === undefined || ir === null) return [];
  if (typeof ir !== 'object' || Array.isArray(ir)) return ['internalRelease must be an object'];
  return Object.entries(ir as Record<string, unknown>).flatMap(([k, v]) => entryProblems(k, v));
}

/** The entry for a scope when, and only when, it is well formed. */
export function releaseEntry(record: unknown, scope: ReleaseScope): ReleaseEntry | null {
  const ir = (record as { internalRelease?: unknown } | null)?.internalRelease;
  if (!ir || typeof ir !== 'object' || Array.isArray(ir)) return null;
  if (!Object.prototype.hasOwnProperty.call(ir, scope)) return null;
  const raw = (ir as Record<string, unknown>)[scope];
  return entryProblems(scope, raw).length === 0 ? (raw as ReleaseEntry) : null;
}

export function hasInternalRelease(record: unknown, scope: ReleaseScope): boolean {
  return releaseEntry(record, scope) !== null;
}
