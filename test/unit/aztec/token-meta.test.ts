import fs from 'node:fs';
import { decodeCompressedString, encodeCompressedString, readTokenMeta, tokenMetaSlots } from '@/lib/aztec/token-meta';

const artifact = { storageLayout: { name: { slot: '0x05' }, symbol: { slot: '0x07' }, decimals: { slot: '0x09' } } };

describe('token metadata read from the node', () => {
  it('compressed strings round-trip, NUL padding removed, at most 31 bytes', () => {
    for (const t of ['Some Token', 'TKN', 'A longer name, with signs.', 'x'.repeat(31)]) expect(decodeCompressedString(encodeCompressedString(t))).toBe(t);
    expect(() => encodeCompressedString('x'.repeat(32))).toThrow();
    expect(() => decodeCompressedString(1n << 248n)).toThrow();
  });

  it('reads name, symbol and decimals from the slots of the artifact, never from assumed slots', async () => {
    expect(tokenMetaSlots(artifact)).toEqual({ name: 5n, symbol: 7n, decimals: 9n });
    expect(() => tokenMetaSlots({ storageLayout: { name: { slot: '0x05' } } })).toThrow(/storage slot/);
    const store: Record<string, bigint> = { '5': encodeCompressedString('Some Token'), '7': encodeCompressedString('TKN'), '9': 6n };
    expect(await readTokenMeta(artifact, async (s) => store[s.toString()])).toEqual({ name: 'Some Token', symbol: 'TKN', decimals: 6 });
    await expect(readTokenMeta(artifact, async (s) => (s === 9n ? 300n : 0n))).rejects.toThrow(/u8/);
  });

  it('the preflight reads the metadata from the node', () => {
    expect(fs.readFileSync('test/live/aztec-mainnet-preflight.live.test.ts', 'utf8')).toMatch(/readTokenMeta\(TokenContractArtifact/);
  });
});
