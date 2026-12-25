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
 * ZKPassport. What changes is that an Aztec app can then check "one verified human" privately and
 * unlinkably per scope, inside its own private function (IdentityCredential SEC-I10), with
 * nullifiers enforced by the Aztec kernel, without asking us.
 *
 * Security review, 6 December 2026:
 *   M-1  a credential lasts 90 days and is renewed only while the account's screening is current
 *        (SCREENING_LIST_VERSION); a published tree holds only unexpired, unrevoked leaves of
 *        accounts screened against the current list, so a change to the list reaches everyone at
 *        the next publication.
 *   L-3  expiry is a 64-bit column, and an insert error is no longer reported as a taken commitment.
 *   L-4  paths are served from the snapshot the operator built and published, never rebuilt per
 *        request from every row.
 *   R-1  a path says whether its root is published on Aztec or still waiting.
 *   L-6  a member whose commitment changed (new Aztec account) moves its credential after a fresh
 *        ZKPassport scan, but only while the credential has never been in a published tree. Claims
 *        are nullified per member, so a new member would reopen every scope the old one used and
 *        let one person act twice (SEC-I2): after the first publication the move is refused
 *        (COMMITMENT_LOCKED). A per-person nullifier is Phase B.
 */
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { bindingForWallet, faceChecked } from './store';
import { JURISDICTION_SCREENED, screeningOf, screenedWallets } from './screening';

const db = prisma as any;
/** BN254 scalar field: every value the contract hashes must be below it. */
export const FR = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
/** A credential lasts 90 days (M-1); the claim transaction cannot land after expiry (SEC-I7). */
export const CREDENTIAL_TTL_S = 90 * 24 * 60 * 60;
/** Asking again within this window before expiry, or after it, renews the credential. */
export const RENEW_WINDOW_S = 14 * 24 * 60 * 60;
/** A commitment may be replaced only this soon after a fresh ZKPassport scan (L-6). */
export const REBIND_WINDOW_S = 15 * 60;
/**
 * Jurisdiction 0 was "not disclosed" until 6 Dec 2026, but IdentityCredential refuses 0 (and the
 * sanctioned floor), so such a leaf could never be claimed. Credentials now carry JURISDICTION_SCREENED
 * (lib/personhood/screening.ts) and are issued only to accounts whose document passed screening.
 */
export const JURISDICTION_UNDISCLOSED = 0;
export { JURISDICTION_SCREENED };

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

/** expiry is a BigInt column (L-3); unix seconds stay far below 2^53. */
const secs = (v: unknown): number => Number(v);

function terms(row: any): CredentialTerms {
  return { leafIndex: row.id - 1, commitment: row.commitment, salt: row.salt, expiry: secs(row.expiry), jurisdiction: row.jurisdiction };
}

async function rowFor(wallet: string): Promise<any | null> {
  return db.humanCredential.findUnique({ where: { wallet: wallet.toLowerCase() } });
}

export async function credentialFor(wallet: string): Promise<CredentialTerms | null> {
  const row = await rowFor(wallet);
  return row && !row.revokedAt ? terms(row) : null;
}

export type IssueCode = 'NOT_VERIFIED' | 'NOT_SCREENED' | 'BAD_COMMITMENT' | 'COMMITMENT_TAKEN' | 'COMMITMENT_LOCKED' | 'REVOKED' | 'UNAVAILABLE';
export type IssueResult = { ok: true; terms: CredentialTerms } | { ok: false; code: IssueCode };

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

/**
 * One leaf per verified account. Asking again returns the same terms, renewed when close to expiry;
 * a different commitment is refused unless the account scanned its document again just now (L-6).
 */
export async function issueCredential(wallet: string, commitmentHex: unknown, now = Date.now()): Promise<IssueResult> {
  const w = wallet.toLowerCase();
  const nowS = Math.floor(now / 1000);
  try {
    if (!faceChecked(await bindingForWallet(w))) return { ok: false, code: 'NOT_VERIFIED' };
    const screening = await screeningOf(w);
    if (!screening.current) return { ok: false, code: 'NOT_SCREENED' };
    const c = parseField(commitmentHex);
    if (c === null) return { ok: false, code: 'BAD_COMMITMENT' };
    const existing = await rowFor(w);

    if (existing?.revokedAt) return { ok: false, code: 'REVOKED' };

    if (existing && existing.commitment !== toHex(c)) {
      // L-6: the same verified person, a new Aztec account. Never once the leaf was published: the
      // old member may already have claimed scopes that a new member would claim again (SEC-I2).
      if (existing.publishedAt) return { ok: false, code: 'COMMITMENT_LOCKED' };
      // Only right after a fresh scan of the document, so a stolen session alone cannot move it.
      const fresh = screening.lastAt && nowS - Math.floor(screening.lastAt.getTime() / 1000) <= REBIND_WINDOW_S;
      if (!fresh) return { ok: false, code: 'COMMITMENT_TAKEN' };
      try {
        const row = await db.humanCredential.update({
          where: { wallet: w, publishedAt: null },
          data: { commitment: toHex(c), salt: toHex(randomField()), expiry: BigInt(nowS + CREDENTIAL_TTL_S), jurisdiction: JURISDICTION_SCREENED },
        });
        return { ok: true, terms: terms(row) };
      } catch (e) {
        // P2002: the commitment is another row's. P2025: published meanwhile. Either way, not moved.
        const code = (e as { code?: string })?.code;
        if (code === 'P2025') return { ok: false, code: 'COMMITMENT_LOCKED' };
        return { ok: false, code: isUniqueViolation(e) ? 'COMMITMENT_TAKEN' : 'UNAVAILABLE' };
      }
    }

    if (existing) {
      const exp = secs(existing.expiry);
      const stale = existing.jurisdiction === JURISDICTION_UNDISCLOSED;
      if (stale || exp - nowS <= RENEW_WINDOW_S) {
        // Renewal (M-1) — only reached with a current screening — or a pre-6-Dec leaf with jurisdiction 0.
        const row = await db.humanCredential.update({
          where: { wallet: w },
          data: { expiry: BigInt(exp - nowS <= RENEW_WINDOW_S ? nowS + CREDENTIAL_TTL_S : exp), jurisdiction: JURISDICTION_SCREENED },
        });
        return { ok: true, terms: terms(row) };
      }
      return { ok: true, terms: terms(existing) };
    }

    try {
      const row = await db.humanCredential.create({
        data: { wallet: w, commitment: toHex(c), salt: toHex(randomField()), expiry: BigInt(nowS + CREDENTIAL_TTL_S), jurisdiction: JURISDICTION_SCREENED },
      });
      return { ok: true, terms: terms(row) };
    } catch (e) {
      // L-3: only a uniqueness conflict means "taken" (a race on UNIQUE(wallet) or UNIQUE(commitment)).
      if (!isUniqueViolation(e)) return { ok: false, code: 'UNAVAILABLE' };
      const again = await rowFor(w);
      return again && again.commitment === toHex(c) && !again.revokedAt ? { ok: true, terms: terms(again) } : { ok: false, code: 'COMMITMENT_TAKEN' };
    }
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}

/** Operator action (scripts/credential-root.ts --revoke): the leaf leaves the tree at the next publication. */
export async function revokeCredential(wallet: string, now = new Date()): Promise<boolean> {
  const r = await db.humanCredential.updateMany({ where: { wallet: wallet.toLowerCase(), revokedAt: null }, data: { revokedAt: now } });
  return r.count > 0;
}

// ─── Snapshots (L-4, R-1) ────────────────────────────────────────────────────

export type SnapshotLeaf = [index: number, leafHex: string];

/**
 * The leaves the next published tree must hold: rows that are not revoked, not expired, and whose
 * account is screened against the current list (M-1). Leaf index = id - 1, so a leaf never moves.
 */
export async function snapshotLeaves(now = Date.now()): Promise<SnapshotLeaf[]> {
  const nowS = Math.floor(now / 1000);
  const rows: any[] = await db.humanCredential.findMany({
    where: { revokedAt: null },
    orderBy: { id: 'asc' },
    select: { id: true, wallet: true, commitment: true, salt: true, expiry: true, jurisdiction: true },
  });
  const screened = await screenedWallets(rows.map((r) => r.wallet));
  const { aztecPoseidon2, credentialLeaf } = await import('@/lib/aztec/credential-tree');
  const h = await aztecPoseidon2();
  const out: SnapshotLeaf[] = [];
  for (const r of rows) {
    if (secs(r.expiry) <= nowS || r.jurisdiction === JURISDICTION_UNDISCLOSED || !screened.has(r.wallet)) continue;
    const leaf = await credentialLeaf(h, { commitment: BigInt(r.commitment), jurisdiction: r.jurisdiction, expiry: BigInt(secs(r.expiry)), salt: BigInt(r.salt) });
    out.push([r.id - 1, toHex(leaf)]);
  }
  return out;
}

/** Builds the tree from the current rows and stores it as a snapshot. Operator only (scripts/credential-root.ts). */
export async function createSnapshot(now = Date.now()): Promise<{ id: number; root: string; leafCount: number }> {
  const leaves = await snapshotLeaves(now);
  const { CredentialTree, aztecPoseidon2 } = await import('@/lib/aztec/credential-tree');
  const tree = await CredentialTree.build(await aztecPoseidon2(), new Map(leaves.map(([i, l]) => [i, BigInt(l)])));
  const root = toHex(tree.root);
  const row = await db.credentialSnapshot.upsert({
    where: { root },
    create: { root, leafCount: leaves.length, leaves },
    update: {},
  });
  return { id: row.id, root, leafCount: leaves.length };
}

/**
 * Records that the issuer published `root` with update_root (scripts/credential-root.ts --published),
 * and marks every credential in that tree as published: from then on it cannot move to another
 * commitment (L-6, SEC-I2).
 */
export async function markPublished(root: string, tx: string, now = new Date()): Promise<boolean> {
  const r = await db.credentialSnapshot.updateMany({ where: { root: root.toLowerCase(), publishedAt: null }, data: { publishedAt: now, publishTx: tx } });
  if (r.count === 0) return false;
  const snap = await db.credentialSnapshot.findUnique({ where: { root: root.toLowerCase() }, select: { leaves: true } });
  const ids = ((snap?.leaves ?? []) as SnapshotLeaf[]).map(([i]) => i + 1);
  for (let k = 0; k < ids.length; k += 5000) {
    await db.humanCredential.updateMany({ where: { id: { in: ids.slice(k, k + 5000) }, publishedAt: null }, data: { publishedAt: now } });
  }
  return true;
}

export type CredentialPath = {
  leafIndex: number;
  siblings: string[];
  root: string;
  salt: string;
  expiry: number;
  jurisdiction: number;
  /** True once the operator recorded the update_root transaction for this root. */
  published: boolean;
};
export type PathResult = { ok: true; path: CredentialPath } | { ok: false; code: 'NO_CREDENTIAL' | 'NOT_IN_TREE_YET' };

/** Trees by root, built once per process: a snapshot never changes, and its root names its leaves. */
const trees = new Map<string, Promise<{ tree: any; has: Map<number, string> }>>();

/** The leaves are read from the database only when this process has not built that tree yet. */
function treeOf(snap: { id: number; root: string }) {
  let t = trees.get(snap.root);
  if (!t) {
    t = (async () => {
      const { CredentialTree, aztecPoseidon2 } = await import('@/lib/aztec/credential-tree');
      const row = await db.credentialSnapshot.findUnique({ where: { id: snap.id }, select: { leaves: true } });
      const leaves = (row?.leaves ?? []) as SnapshotLeaf[];
      const has = new Map<number, string>(leaves.map(([i, l]) => [i, l.toLowerCase()]));
      return { tree: await CredentialTree.build(await aztecPoseidon2(), new Map([...has].map(([i, l]) => [i, BigInt(l)]))), has };
    })();
    t.catch(() => trees.delete(snap.root));
    trees.set(snap.root, t);
    if (trees.size > 4) trees.delete(trees.keys().next().value as string);
  }
  return t;
}

/**
 * The caller's own Merkle path (GET /api/personhood/credential/path), from the newest snapshot that
 * holds the caller's current leaf: the newest published one first, else the newest one at all.
 */
export async function credentialPath(wallet: string): Promise<PathResult> {
  const row = await rowFor(wallet);
  if (!row || row.revokedAt) return { ok: false, code: 'NO_CREDENTIAL' };
  const mine = terms(row);
  const { aztecPoseidon2, credentialLeaf } = await import('@/lib/aztec/credential-tree');
  const leaf = toHex(
    await credentialLeaf(await aztecPoseidon2(), { commitment: BigInt(mine.commitment), jurisdiction: mine.jurisdiction, expiry: BigInt(mine.expiry), salt: BigInt(mine.salt) }),
  );
  const head = { id: true, root: true, publishedAt: true };
  const candidates: any[] = [
    await db.credentialSnapshot.findFirst({ where: { publishedAt: { not: null } }, orderBy: { id: 'desc' }, select: head }),
    await db.credentialSnapshot.findFirst({ orderBy: { id: 'desc' }, select: head }),
  ].filter(Boolean);
  for (const snap of candidates) {
    const { tree, has } = await treeOf({ id: snap.id, root: snap.root });
    if (has.get(mine.leafIndex) !== leaf) continue;
    const p = tree.path(mine.leafIndex);
    return {
      ok: true,
      path: { leafIndex: mine.leafIndex, siblings: p.siblings.map(toHex), root: toHex(tree.root), salt: mine.salt, expiry: mine.expiry, jurisdiction: mine.jurisdiction, published: !!snap.publishedAt },
    };
  }
  return { ok: false, code: 'NOT_IN_TREE_YET' };
}
