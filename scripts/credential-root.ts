/**
 * scripts/credential-root.ts — operator step of the Aztec human credential (Phase A).
 *
 *   npx tsx scripts/credential-root.ts                         dry run: the root the next tree would have
 *   npx tsx scripts/credential-root.ts --snapshot              builds the tree and stores it; members get
 *                                                              their paths from it (not yet "published")
 *   npx tsx scripts/credential-root.ts --published 0x… --tx 0x…  records that the issuer's update_root for
 *                                                              that root landed; paths then say "published"
 *   npx tsx scripts/credential-root.ts --revoke 0xwallet       takes a credential out of the next tree
 *
 * The tree (lib/personhood/credential.ts, snapshotLeaves) holds every credential that is not revoked,
 * not expired, and whose account is screened against the current sanctions list (security review M-1),
 * with the same hashes as contracts/aztec/identity. Publishing is a transaction by the issuer account
 * and stays a deliberate, manual step (docs/AZTEC_HUMAN_CREDENTIAL.md §Operator): this script never
 * sends one. Publish at most two roots per hour: the contract keeps the two roots replaced last valid
 * for one hour each and refuses a third update inside both (SEC-I11).
 */
import { createSnapshot, markPublished, revokeCredential, snapshotLeaves } from '../lib/personhood/credential';
import { CredentialTree, aztecPoseidon2 } from '../lib/aztec/credential-tree';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const HEX32 = /^0x[0-9a-fA-F]{64}$/;

async function main() {
  const revoke = arg('--revoke');
  if (revoke) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(revoke)) throw new Error('--revoke needs a 0x wallet address');
    console.log(JSON.stringify({ revoked: await revokeCredential(revoke) }));
    return;
  }
  const published = arg('--published');
  if (published) {
    const tx = arg('--tx');
    if (!HEX32.test(published) || !tx || !HEX32.test(tx)) throw new Error('--published needs a 0x root and --tx a 0x transaction hash');
    const ok = await markPublished(published, tx);
    if (!ok) throw new Error('No unpublished snapshot has that root. Run --snapshot first, and publish exactly the root it printed.');
    console.log(JSON.stringify({ published: published.toLowerCase(), tx }));
    return;
  }
  if (process.argv.includes('--snapshot')) {
    console.log(JSON.stringify(await createSnapshot(), null, 2));
    return;
  }
  const leaves = await snapshotLeaves();
  const tree = await CredentialTree.build(await aztecPoseidon2(), new Map(leaves.map(([i, l]) => [i, BigInt(l)])));
  console.log(JSON.stringify({ dryRun: true, leaves: leaves.length, root: '0x' + tree.root.toString(16).padStart(64, '0') }, null, 2));
}

main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
