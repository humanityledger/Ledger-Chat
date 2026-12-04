/**
 * scripts/credential-root.ts — operator step of the Aztec human credential (Phase A).
 *
 *   npx tsx scripts/credential-root.ts            # dry run: prints the root and the leaf count
 *
 * Builds the IdentityCredential tree (lib/aztec/credential-tree.ts) from every HumanCredential row,
 * with the same hashes as contracts/aztec/identity, and prints the root that the issuer publishes with
 * update_root. Publishing is a transaction by the issuer account and stays a deliberate, manual step
 * (docs/AZTEC_HUMAN_CREDENTIAL.md §Operator): this script never sends one.
 */
import { prisma } from '../lib/prisma';
import { CredentialTree, aztecPoseidon2, credentialLeaf } from '../lib/aztec/credential-tree';

async function main() {
  const rows: any[] = await (prisma as any).humanCredential.findMany({ orderBy: { id: 'asc' } });
  const h = await aztecPoseidon2();
  const leaves = new Map<number, bigint>();
  for (const r of rows) {
    leaves.set(r.id - 1, await credentialLeaf(h, { commitment: BigInt(r.commitment), jurisdiction: r.jurisdiction, expiry: BigInt(r.expiry), salt: BigInt(r.salt) }));
  }
  const tree = await CredentialTree.build(h, leaves);
  console.log(JSON.stringify({ leaves: leaves.size, root: '0x' + tree.root.toString(16).padStart(64, '0') }, null, 2));
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
