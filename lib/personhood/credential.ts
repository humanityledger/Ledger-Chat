/**
 * lib/personhood/credential.ts (server only): Phase A of the Aztec human credential
 * (docs/AZTEC_HUMAN_CREDENTIAL.md).
 *
 * A person verified with ZKPassport (PersonhoodBinding) can ask for one leaf in the
 * IdentityCredential tree (contracts/aztec/identity, lib/aztec/credential-tree.ts). The device
 * sends only its commitment H([member, secret]); the secret never leaves it. The server picks the
 * salt and expiry and keeps one row per account. Building the tree and publishing its root with
 * update_root is the operator's job (scripts/credential-root.ts), so nothing here talks to Aztec.
 *
 * Trust in Phase A: the issuer (this server) decides who gets a leaf, as it decides today who passes
 * ZKPassport. What changes is that any Aztec app can then check "one verified human" privately and
 * unlinkably per scope, with nullifiers enforced by the Aztec kernel, without asking us.
 */
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { bindingForWallet } from './store';

const db = prisma as any;
/** BN254 scalar field: every value the contract hashes must be below it. */
export const FR = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
/** A credential lasts one year; the claim transaction cannot land after expiry (SEC-I7). */
export const CREDENTIAL_TTL_S = 365 * 24 * 60 * 60;
/** Jurisdiction 0 = not disclosed. The server keeps no nationality (docs/PERSONHOOD.md). */
export const JURISDICTION_UNDISCLOSED = 0;

export type CredentialTerms = { leafIndex: number; commitment: string; salt: string; expiry: number; jurisdiction: number };

export function parseField(hex: unknown): bigint | null {
  if (typeof hex !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(hex)) return null;
  const v = BigInt(hex);
  return v > 0n && v < FR ? v : null;
}

const toHex = (v: bigint) => '0x' + v.toString(16).padStart(64, '0');

function randomField(): bigint {
  for (;;) {
    const v = BigInt('0x' + randomBytes(32).toString('hex')) >> 2n; // < 2^254
    if (v > 0n && v < FR) return v;
  }
}

function terms(row: any): CredentialTerms {
  return { leafIndex: row.id - 1, commitment: row.commitment, salt: row.salt, expiry: row.expiry, jurisdiction: row.jurisdiction };
}

export async function credentialFor(wallet: string): Promise<CredentialTerms | null> {
  const row = await db.humanCredential.findUnique({ where: { wallet: wallet.toLowerCase() } });
  return row ? terms(row) : null;
}

export type IssueResult = { ok: true; terms: CredentialTerms } | { ok: false; code: 'NOT_VERIFIED' | 'BAD_COMMITMENT' | 'COMMITMENT_TAKEN' };

/** One leaf per verified account. Asking again returns the same terms; a different commitment is refused. */
export async function issueCredential(wallet: string, commitmentHex: unknown, now = Date.now()): Promise<IssueResult> {
  const w = wallet.toLowerCase();
  if (!(await bindingForWallet(w))) return { ok: false, code: 'NOT_VERIFIED' };
  const c = parseField(commitmentHex);
  if (c === null) return { ok: false, code: 'BAD_COMMITMENT' };
  const existing = await credentialFor(w);
  if (existing) return existing.commitment === toHex(c) ? { ok: true, terms: existing } : { ok: false, code: 'COMMITMENT_TAKEN' };
  try {
    const row = await db.humanCredential.create({
      data: { wallet: w, commitment: toHex(c), salt: toHex(randomField()), expiry: Math.floor(now / 1000) + CREDENTIAL_TTL_S, jurisdiction: JURISDICTION_UNDISCLOSED },
    });
    return { ok: true, terms: terms(row) };
  } catch {
    // UNIQUE(commitment) or a race on UNIQUE(wallet): read back what won.
    const again = await credentialFor(w);
    return again && again.commitment === toHex(c) ? { ok: true, terms: again } : { ok: false, code: 'COMMITMENT_TAKEN' };
  }
}
