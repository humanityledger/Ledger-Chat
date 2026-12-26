/**
 * lib/ops/retention.ts: how long the server keeps what has an end, in one place (24 Dec 2026).
 *
 * Each row is a promise already made, in the privacy page, in lib/privacy/server-sees.ts or by the feature itself; none
 * is new. Until today most of them had nobody who kept them: an expired status stopped being shown and stayed in the
 * database. The job that applies them is lib/ops/clean.ts.
 *
 * A model of prisma/schema.prisma with `expiresAt` must be here or in KEPT, with its reason
 * (test/unit/ops/retention.test.ts reads the schema).
 */
const MIN = 60_000; const HOUR = 60 * MIN; const DAY = 24 * HOUR;

export interface Rule {
  model: string;
  /** Column compared with now − after. */
  column: 'expiresAt' | 'createdAt' | 'timestamp';
  after: number;
  why: string;
}

export const RULES: readonly Rule[] = [
  // The photo goes first: its row is found from the status (lib/ops/clean.ts deleteStatusFiles).
  { model: 'Story', column: 'expiresAt', after: 0, why: 'A status is kept for 24 hours' },
  { model: 'StatusMedia', column: 'expiresAt', after: 0, why: 'The photo of a status, with it' },
  { model: 'SiweNonce', column: 'expiresAt', after: 10 * MIN, why: 'A sign-in challenge is used once, at once' },
  { model: 'PersonhoodChallenge', column: 'expiresAt', after: 30 * MIN, why: 'A verified request waits 30 minutes to be claimed (PERSONHOOD_VERIFIED_TTL_MS)' },
  { model: 'Session', column: 'expiresAt', after: DAY, why: 'A session that has ended, with its IP address' },
  { model: 'HumanitySession', column: 'expiresAt', after: DAY, why: 'The same, with the browser it was opened in' },
  // The two of scripts/db-maintenance.mjs that had no other owner. That script can still be run by hand.
  { model: 'PendingChatMessage', column: 'createdAt', after: 7 * DAY, why: 'A message that waits for a device, seven days (app/api/chat/queue)' },
  { model: 'LoginGeoEvent', column: 'createdAt', after: 90 * DAY, why: 'Where an account was opened from, ninety days' },
  { model: 'Notification', column: 'createdAt', after: 90 * DAY, why: 'C-009: ninety days' },
  // C3-006: a row for each change of a setting, which nobody deleted. It grew with every tap; the IP address it had is no longer written.
  { model: 'AuditLog', column: 'timestamp', after: 90 * DAY, why: 'Which settings an account changed and when, ninety days as the other records of use' },
];

/** With an end, and kept on purpose. */
export const KEPT: Readonly<Record<string, string>> = {
  Subscription: 'What somebody paid for and until when: accounting',
  AlphaInvite: 'A code that has ended must still be recognised as used or ended',
  CusdcBetaInvite: 'The same, and it is the list of who is in the beta',
  CallRoom: 'Nothing in the code writes it',
  CallRoomToken: 'Nothing in the code writes it',
  VerificationCode: 'Nothing in the code writes it',
  StatusUpdate: 'Nothing in the code writes it (a status is a Story)',
};
