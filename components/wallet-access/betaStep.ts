/** What /wallet says about cUSDC, from GET /api/beta/cusdc/status. The server decides; this only words it. */
export interface BetaStatus {
  member: boolean;
  active: boolean;
  open: boolean;
  access: boolean;
  visibility: 'send' | 'exits' | 'hidden';
  notice: { version: string; text: string[] };
}

export type BetaStep = 'ok' | 'confirm' | 'not-member' | 'exits' | 'unknown';

export function betaStep(b: BetaStatus | null): BetaStep {
  if (!b) return 'unknown';
  if (b.access) return 'ok';
  if (!b.member) return 'not-member';
  // An active member of an open beta without access is missing only the current notice (cusdcBetaDecision).
  if (b.active && b.open) return 'confirm';
  return 'exits';
}
