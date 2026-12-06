/**
 * lib/aztec/credential-client.ts (browser): the member's side of Phase A of the Aztec human credential
 * (docs/AZTEC_HUMAN_CREDENTIAL.md).
 *
 *   member     = this account's Aztec address (verify_and_claim hashes msg_sender)
 *   secret     = H([salt, signingKey], DOM_SEP__IDENTITY_SECRET), from the open private wallet's own keys:
 *                the same on every device that opens the account, never sent anywhere
 *   commitment = H([member, secret], DOM_SEP__IDENTITY_COMMITMENT)   (lib/aztec/credential-tree.ts)
 *
 * The device sends only the commitment, receives the issuer's terms and its Merkle path, and checks on its
 * own that the path leads from its leaf to the root the server names, before trusting either.
 */
import { CredentialTree, aztecPoseidon2, credentialLeaf, identityCommitment, rootFromPath, DEPTH } from './credential-tree';

export type PreparedCredential = { leafIndex: number; root: string; expiry: number };
export type PrepareResult =
  | { ok: true; credential: PreparedCredential }
  | { ok: false; code: 'WALLET_CLOSED' | 'NOT_SCREENED' | 'NOT_VERIFIED' | 'PATH_MISMATCH' | 'FAILED' };

const hex = (v: bigint) => '0x' + v.toString(16).padStart(64, '0');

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
      if (body?.error === 'NOT_SCREENED') return { ok: false, code: 'NOT_SCREENED' };
      if (body?.error === 'NOT_VERIFIED') return { ok: false, code: 'NOT_VERIFIED' };
      return { ok: false, code: 'FAILED' };
    }
    const p = await fetch('/api/personhood/credential/path', { credentials: 'include', cache: 'no-store' });
    const path = (await p.json().catch(() => null)) as { leafIndex: number; siblings: string[]; root: string } | null;
    if (!p.ok || !path || !Array.isArray(path.siblings) || path.siblings.length !== DEPTH) return { ok: false, code: 'FAILED' };
    // Trust nothing the server says until the path leads from this device's own leaf to its root.
    const leaf = await credentialLeaf(h, { commitment, jurisdiction: body.terms.jurisdiction, expiry: BigInt(body.terms.expiry), salt: BigInt(body.terms.salt) });
    const root = await rootFromPath(h, leaf, { leafIndex: path.leafIndex, siblings: path.siblings.map((s) => BigInt(s)) });
    if (path.leafIndex !== body.terms.leafIndex || hex(root) !== path.root.toLowerCase()) return { ok: false, code: 'PATH_MISMATCH' };
    return { ok: true, credential: { leafIndex: path.leafIndex, root: path.root, expiry: body.terms.expiry } };
  } catch {
    return { ok: false, code: 'FAILED' };
  }
}

export { CredentialTree };
