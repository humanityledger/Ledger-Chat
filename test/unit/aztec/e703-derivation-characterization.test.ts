/**
 * E-703 characterisation (deep pass 21 Dec 2026). lib/aztec/wallet/keys.ts is frozen; this test documents what it does
 * today and changes nothing. The derivation hashes the raw 65-byte signature, v included, without normalising it: the
 * same signer and message signed with a high s instead of a low s, or with v in {0, 1} instead of {27, 28}, open a
 * different Aztec account. docs/design/E703_ROOT_SIG_MIGRATION.md is the migration design. If this test fails, the
 * derivation changed: every existing account is at stake, so stop and read that document.
 */
import { describe, expect, it } from 'vitest';
import { deriveAccountKeys, deriveStoreEncryptionKey } from '@/lib/aztec/wallet/keys';

const FR = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const FQ = 21888242871839275222246405745257275088696311157297823662689037894645226208583n;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n; // secp256k1 order

const hex = (n: bigint, bytes: number) => n.toString(16).padStart(bytes * 2, '0');
// Synthetic, not a real signature by anyone: r and a low s chosen for the test.
const R = 0x1111111111111111111111111111111111111111111111111111111111111111n;
const S_LOW = 0x2222222222222222222222222222222222222222222222222222222222222222n;
const S_HIGH = N - S_LOW;
const sig = (s: bigint, v: number) => `0x${hex(R, 32)}${hex(s, 32)}${hex(BigInt(v), 1)}`;
const short = async (h: string) => {
  const k = await deriveAccountKeys(h, FR, FQ);
  return [k.secret, k.salt, k.signingKey].map((x) => x.toString(16).slice(0, 12)).join(':');
};

describe('E-703: the account derivation today (frozen code, read only)', () => {
  it('pins the outputs for every v and both s forms', async () => {
    const out: Record<string, string> = {};
    for (const [name, s] of [['low', S_LOW], ['high', S_HIGH]] as const) {
      for (const v of [27, 28, 0, 1]) out[`${name}-s v=${v}`] = await short(sig(s, v));
    }
    expect(out).toMatchInlineSnapshot(`
      {
        "high-s v=0": "1930edc11de7:239ae93dc4ea:c35c833f47da",
        "high-s v=1": "efe36200ce52:282d5a427558:2e5c048db46e",
        "high-s v=27": "5e813a8160ee:1115f307978c:1334ff01d8f8",
        "high-s v=28": "74dcc70ebad8:1214c883abf0:292139e75313",
        "low-s v=0": "10a2bc71e507:eb878ef80a2f:71b522bbdd26",
        "low-s v=1": "238422cd3fe2:4d5d7072cf9e:2eda24343dcc",
        "low-s v=27": "baa47f57f69b:305f38e464c7:9f74ccee789a",
        "low-s v=28": "b70fab2f067e:1275e08bc8a7:140ce6ce7ac4",
      }
    `);
  });
  it('every variant is a different account: no normalisation of s or v', async () => {
    const all = new Set<string>();
    for (const s of [S_LOW, S_HIGH]) for (const v of [27, 28, 0, 1]) all.add(await short(sig(s, v)));
    expect(all.size).toBe(8);
  });
  it('the store key also depends on the raw bytes', async () => {
    const a = Buffer.from(await deriveStoreEncryptionKey(sig(S_LOW, 27))).toString('hex');
    const b = Buffer.from(await deriveStoreEncryptionKey(sig(S_LOW, 0))).toString('hex');
    expect(a).not.toBe(b);
  });
  it('a signature shorter than 64 bytes is refused', async () => {
    await expect(deriveAccountKeys('0x' + '11'.repeat(63), FR, FQ)).rejects.toThrow('Invalid signature.');
  });
});
