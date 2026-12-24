/**
 * The private wallet's root from the passkey's secret (lib/aztec/wallet/root-v2.ts): fixed vectors computed apart, in Python
 * (RFC 5869), and proof that nothing uses it yet. A changed letter in a label is a lost wallet, so it has to fail here (A31).
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
import { depositSecretV2, walletKeysV2, walletRootV2 } from '@/lib/aztec/wallet/root-v2';
import { deriveAccountKeys as walletKeysV1, WALLET_TYPED_DATA_ALPHA } from '@/lib/aztec/wallet/keys';
import { accountFromPrf, deriveAccountKeys } from '@/lib/g8/passkeyAccount';

const FR = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const FQ = 21888242871839275222246405745257275088696311157297823662689037894645226208583n;
const PASSKEY = Uint8Array.from({ length: 32 }, (_, i) => i);
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
/** root, secret, salt, signing key, store key, claim secret 0, Oxide salt 3 */
const VECTORS = {
  alpha: ['707fb06ca031bea43424e9dfb7dbd8c5a8ab6d82fa02ce75141662b9984d6f02', '0xc04cbc19d5d9d2d807031e7bfe5e213fd5fa0db3fc40749d520a211bdde4652', '0x706f7313fdb21e2e26161713e34bb2d83ead3151195c84f656299534a450717', '0x178be5df9018978658a855b0bc225fc14f778c52fbf2405fb2ee064fd155921e', '418b5145cc1de2a460650b342e562e2e492a9d2ef92477a9503ce9b85ee6604f', '0x4e92bb79f4c9165251f9618c933f79132abc4366815d649e26107be058a8ddc', '0x156b85ef216e509855b592db9ebeb4e1f0fcfc172910903aaa5fe28866b199e1'],
  test: ['f5d6896c46bc827dc7582eacedc6f2e97f28c59233667624bd282fccdfd9c02f', '0x110ce183b2dd027f30dde98816273e319fb1505ecde095afd00c01cdd2612363', '0x3839b9857b8b3b9c4a7abe61e77879f4135ab6d8f0bb21fec8f8c4745f026e6', '0x1e0c68fccef7ee2e5324e6a5295556872249f51510b804231d8d251eb4421e22', '5c189607d3c3141fe37b390912eb8a0712bd8db8c2f631f75ad8453be5e2c508', '0x19ca795d9c81851fd53a5df9882d33a2e9037b4c4590d55e0fddf90526d65b92', '0x1ad342b5c5ca9b2958c7f6e7d138908088fadfaaf9cd713217dc66c021806aa7'],
} as const;

describe('A31: the labels are fixed', () => {
  for (const network of ['alpha', 'test'] as const) it(`${network}: every key is the one computed apart`, async () => {
    const root = await walletRootV2(PASSKEY, network), k = await walletKeysV2(root, FR, FQ);
    const h = (x: bigint) => '0x' + x.toString(16);
    expect([hex(root), h(k.secret), h(k.salt), h(k.signingKey), hex(k.storeKey), h(await depositSecretV2(root, 'fee-juice-claim', 0, FR)), h(await depositSecretV2(root, 'oxide-deposit', 3, FR))]).toEqual(VECTORS[network]);
  });
  it('refuses a short secret, a network it does not know and an index that is not one', async () => {
    await expect(walletRootV2(new Uint8Array(31), 'alpha')).rejects.toThrow('NO_PRF');
    await expect(walletRootV2(PASSKEY, 'mainnet' as never)).rejects.toThrow('network');
    await expect(walletKeysV2(new Uint8Array(65), FR, FQ)).rejects.toThrow('32 bytes');
    const root = await walletRootV2(PASSKEY, 'alpha');
    for (const i of [-1, 0.5, NaN]) await expect(depositSecretV2(root, 'oxide-deposit', i, FR)).rejects.toThrow('index');
  });
});

describe('A30: having the secp256k1 key', () => {
  it('opens the wallet of today without the passkey, and gives nothing of the new one', async () => {
    const td = WALLET_TYPED_DATA_ALPHA as any;
    // The owner, with the passkey; and whoever only has the account's secp256k1 key.
    const owner = await accountFromPrf(PASSKEY), stolen = privateKeyToAccount((await deriveAccountKeys(PASSKEY)).evmKey);
    const v1 = await walletKeysV1(await owner.signTypedData(td), FR, FQ), thief = await walletKeysV1(await stolen.signTypedData(td), FR, FQ);
    expect(thief).toEqual(v1); // why v2 exists
    // The only thing they could give the new derivation is what they have: it leads somewhere else.
    const mine = await walletRootV2(PASSKEY, 'alpha');
    const has = [Buffer.from((await deriveAccountKeys(PASSKEY)).evmKey.slice(2), 'hex'), Buffer.from((await stolen.signTypedData(td)).slice(2), 'hex')];
    for (const x of has) expect(hex(await walletRootV2(new Uint8Array(x), 'alpha'))).not.toBe(hex(mine));
    const v2 = await walletKeysV2(mine, FR, FQ);
    for (const x of [v1.secret, v1.salt, v1.signingKey, BigInt((await deriveAccountKeys(PASSKEY)).aztecSecret)]) expect([v2.secret, v2.salt, v2.signingKey]).not.toContain(x);
  });
});

it('nothing uses it until ADR 009 is approved', () => {
  const uses: string[] = [];
  const walk = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.(tsx?|mjs)$/.test(e.name) && p !== 'lib/aztec/wallet/root-v2.ts' && /['"][^'"]*wallet\/root-v2(\.ts)?['"]|['"]\.\/root-v2(\.ts)?['"]/.test(readFileSync(p, 'utf8').replace(/file: 'lib[^']*'/g, ''))) uses.push(p); } };
  ['app', 'lib', 'components', 'hooks', 'scripts'].forEach(walk);
  expect(uses).toEqual([]);
});
