import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { passesScreening, JURISDICTION_SCREENED, SANCTIONED_NATIONALITIES } from '@/lib/personhood/screening';
import { CredentialTree, aztecPoseidon2, credentialLeaf, identityCommitment, rootFromPath, DOM_SEP__IDENTITY_SECRET } from '@/lib/aztec/credential-tree';

/** 6 Dec 2026: Phase A of the Aztec human credential, end to end except the contract call (docs/AZTEC_HUMAN_CREDENTIAL.md). */
const code = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
// IdentityCredential's fixed floor (contracts/aztec/identity: KP 408, IR 364, SY 760, CU 192) and its `jurisdiction > 0`.
const FLOOR = [408, 364, 760, 192];

describe('sanctions screening', () => {
  it('passes a real three-letter nationality outside the floor, and nothing else', () => {
    expect(passesScreening('ESP')).toBe(true);
    expect(passesScreening('rou')).toBe(true);
    for (const n of SANCTIONED_NATIONALITIES) expect(passesScreening(n)).toBe(false);
    expect(passesScreening('irn')).toBe(false);
    for (const bad of ['', 'D', 'D<<', 'ESPA', null, undefined, 724]) expect(passesScreening(bad as any)).toBe(false);
  });

  it('the screened jurisdiction is one the contract accepts and no ISO country', () => {
    expect(JURISDICTION_SCREENED).toBeGreaterThan(999);
    for (const f of FLOOR) expect(JURISDICTION_SCREENED).not.toBe(f);
    const contract = code('contracts/aztec/identity/src/main.nr');
    expect(contract).toContain('assert(jurisdiction > 0');
  });

  it('is recorded at verification, required at issuance, and the nationality is never stored', () => {
    const verify = code('app/api/personhood/verify/route.ts');
    expect(verify).toContain("await recordScreening(dKey, disclosed(body.queryResult, 'nationality'));");
    const issue = code('lib/personhood/credential.ts');
    expect(issue).toContain("if (!screening.current) return { ok: false, code: 'NOT_SCREENED' };");
    expect(issue).toContain('jurisdiction: JURISDICTION_SCREENED }');
    const schema = readFileSync('prisma/schema.prisma', 'utf8');
    const model = schema.slice(schema.indexOf('model PersonhoodScreening'), schema.indexOf('}', schema.indexOf('model PersonhoodScreening')));
    expect(model).not.toMatch(/nationality|country/i);
    expect(readFileSync('prisma/migrations/20261206120000_personhood_screening/migration.sql', 'utf8')).toContain('CREATE TABLE IF NOT EXISTS "PersonhoodScreening"');
  });
});

describe('member side, with the real Poseidon2', () => {
  it('the device finds its own leaf in the issuer tree and rejects a wrong root', async () => {
    const h = await aztecPoseidon2();
    const member = 0x1234n, salt = 0xabcdn, signingKey = 0x5678n;
    const secret = await h([salt, signingKey], DOM_SEP__IDENTITY_SECRET);
    const commitment = await identityCommitment(h, member, secret);
    const mine = { commitment, jurisdiction: JURISDICTION_SCREENED, expiry: 2_000_000_000n, salt: 0x99n };
    const leaves = new Map<number, bigint>([
      [0, await credentialLeaf(h, { commitment: 7n, jurisdiction: JURISDICTION_SCREENED, expiry: 2_000_000_000n, salt: 1n })],
      [1, await credentialLeaf(h, mine)],
      [2, await credentialLeaf(h, { commitment: 9n, jurisdiction: JURISDICTION_SCREENED, expiry: 2_000_000_000n, salt: 2n })],
    ]);
    const tree = await CredentialTree.build(h, leaves);
    const path = tree.path(1);
    expect(await rootFromPath(h, await credentialLeaf(h, mine), path)).toBe(tree.root);
    // A path for someone else's leaf does not lead from mine to the root.
    expect(await rootFromPath(h, await credentialLeaf(h, mine), tree.path(2))).not.toBe(tree.root);
  });

  it('the secret comes from the open wallet and only the commitment is sent', () => {
    const wallet = code('lib/aztec/wallet/client.ts');
    expect(wallet).toContain('async identityCredentialInputs(): Promise<{ member: bigint; secret: bigint }>');
    const client = code('lib/aztec/credential-client.ts');
    expect(client).toContain('body: JSON.stringify({ commitment: hex(commitment) })');
    expect(client).not.toMatch(/JSON\.stringify\(\{[^}]*secret/);
    expect(client).toContain("return { ok: false, code: 'PATH_MISMATCH' }");
    expect(code('components/personhood/IdentitySettingsPanel.tsx')).toContain('<AztecCredentialCard />');
    expect(code('app/api/personhood/credential/path/route.ts')).toContain('credentialPath(me)');
    expect(client).toContain("path?.error === 'NOT_IN_TREE_YET'");
  });
});
