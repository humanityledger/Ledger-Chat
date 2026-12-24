/**
 * lib/personhood/identity-words.ts: what the identity card needs to be drawn, and nothing of how it is kept
 * (lib/personhood/identity-local.ts, which hands these on). Apart since 25 Dec 2026: the front page draws a sample card and a phone
 * downloaded the whole store with it, on a page with 60 KB in total (scripts/ui/mobile-budget.mjs).
 */
export type LocalIdentity = {
  wallet: string;
  firstname: string;
  lastname: string;
  birthdate: string | null;
  nationality: string | null;
  verifiedAt: string;
  method: IdentityMethod;
};

/** How the document was checked. 'chip': by us, without comparing a face (lib/personhood/chip.ts, off). */
export type IdentityMethod = 'zkpassport' | 'chip';
/** Every card kept until 24 Dec 2026 came from ZKPassport; so does one that says nothing we know. */
export const identityMethod = (v: unknown): IdentityMethod => (v === 'chip' ? 'chip' : 'zkpassport');

/** "GARCÍA LÓPEZ" stays as written; ZKPassport may return names in upper case, shown in title case. */
export function displayName(id: Pick<LocalIdentity, 'firstname' | 'lastname'>): string {
  const tc = (x: string) => x.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
  return `${tc(id.firstname || '')} ${tc(id.lastname || '')}`.trim();
}
