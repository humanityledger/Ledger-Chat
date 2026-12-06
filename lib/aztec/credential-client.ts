/**
 * lib/aztec/credential-client.ts (browser): the member's side of Phase A of the Aztec human credential
 * (docs/AZTEC_HUMAN_CREDENTIAL.md).
 *
 *   member     = this account's Aztec address (verify_and_claim hashes its `member` argument, which an
 *                application may pass only with this account's authentication witness)
 *   secret     = H([salt, signingKey], DOM_SEP__IDENTITY_SECRET), from the open private wallet's own keys:
 *                the same on every device that opens the account, never sent anywhere
 *   commitment = H([member, secret], DOM_SEP__IDENTITY_COMMITMENT)   (lib/aztec/credential-tree.ts)
 *
 * The device sends only the commitment, receives the issuer's terms and its Merkle path, and checks on its
 * own that the path leads from its leaf to the root the server names, before trusting either.
 */
import { CredentialTree, aztecPoseidon2, credentialLeaf, identityCommitment, rootFromPath, DEPTH } from './credential-tree';

/**
 * `published`: the root of the tree that holds this leaf is on Aztec (security review R-1).
 * `inTree` false: the issuer accepted the commitment, and the leaf will be in the next tree it builds.
 */
export type PreparedCredential = { leafIndex: number; root: string | null; expiry: number; inTree: boolean; published: boolean };
export type PrepareCode = 'WALLET_CLOSED' | 'NOT_SCREENED' | 'NOT_VERIFIED' | 'COMMITMENT_TAKEN' | 'COMMITMENT_LOCKED' | 'REVOKED' | 'PATH_MISMATCH' | 'FAILED';
export type PrepareResult = { ok: true; credential: PreparedCredential } | { ok: false; code: PrepareCode };

const hex = (v: bigint) => '0x' + v.toString(16).padStart(64, '0');
const KNOWN: PrepareCode[] = ['NOT_SCREENED', 'NOT_VERIFIED', 'COMMITMENT_TAKEN', 'COMMITMENT_LOCKED', 'REVOKED'];

export async function prepareAztecCredential(): Promise<PrepareResult> {
  const { getPrivateWallet } = await import('./wallet/client');
  let inputs: { member: bigint; secret: bigint };
  try {
    inputs = await getPrivateWallet().identityCredentialInputs();
  } catch {
    return { ok: false, code: 'WALLET_CLOSED' };
  }
  try {
    const h = await aztecPoseidon2();
    const commitment = await identityCommitment(h, inputs.member, inputs.secret);
    const res = await fetch('/api/personhood/credential', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commitment: hex(commitment) }),
    });
    const body = (await res.json().catch(() => null)) as { terms?: { leafIndex: number; salt: string; expiry: number; jurisdiction: number }; error?: string } | null;
    if (!res.ok || !body?.terms) {
      const code = KNOWN.find((k) => k === body?.error);
      return { ok: false, code: code ?? 'FAILED' };
    }
    const p = await fetch('/api/personhood/credential/path', { credentials: 'include', cache: 'no-store' });
    const path = (await p.json().catch(() => null)) as { leafIndex: number; siblings: string[]; root: string; published?: boolean; error?: string } | null;
    if (p.status === 409 && path?.error === 'NOT_IN_TREE_YET') {
      return { ok: true, credential: { leafIndex: body.terms.leafIndex, root: null, expiry: body.terms.expiry, inTree: false, published: false } };
    }
    if (!p.ok || !path || !Array.isArray(path.siblings) || path.siblings.length !== DEPTH) return { ok: false, code: 'FAILED' };
    // Trust nothing the server says until the path leads from this device's own leaf to its root.
    const leaf = await credentialLeaf(h, { commitment, jurisdiction: body.terms.jurisdiction, expiry: BigInt(body.terms.expiry), salt: BigInt(body.terms.salt) });
    const root = await rootFromPath(h, leaf, { leafIndex: path.leafIndex, siblings: path.siblings.map((s) => BigInt(s)) });
    if (path.leafIndex !== body.terms.leafIndex || hex(root) !== path.root.toLowerCase()) return { ok: false, code: 'PATH_MISMATCH' };
    return { ok: true, credential: { leafIndex: path.leafIndex, root: path.root, expiry: body.terms.expiry, inTree: true, published: path.published === true } };
  } catch {
    return { ok: false, code: 'FAILED' };
  }
}

export { CredentialTree };
