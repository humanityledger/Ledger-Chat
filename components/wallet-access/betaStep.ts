/** What /wallet says about cUSDC, from GET /api/beta/cusdc/status. The server decides; this only words it. */
export interface BetaStatus {
  member: boolean;
  active: boolean;
  open: boolean;
  access: boolean;
  visibility: 'send' | 'exits' | 'hidden';
  /** Why not, in the server's words (app/api/beta/cusdc/status/route.ts). */
  accessReasons?: string[];
  notice: { version: string; text: string[] };
}

export type BetaStep = 'ok' | 'document' | 'confirm' | 'not-member' | 'exits' | 'unknown';

export function betaStep(b: BetaStatus | null): BetaStep {
  if (!b) return 'unknown';
  if (b.access) return 'ok';
  if (!b.member) return 'not-member';
  // The notice is confirmed and only the document is missing: asking for the notice again would change nothing.
  if (b.accessReasons?.some((r) => r.includes('ZKPassport'))) return 'document';
  // An active member of an open beta without access is missing only the current notice (cusdcBetaDecision).
  if (b.active && b.open) return 'confirm';
  return 'exits';
}
