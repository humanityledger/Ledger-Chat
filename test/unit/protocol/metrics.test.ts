import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  buildMetrics,
  canonicalJson,
  parseField,
  parseSafeInt,
  storageSlot,
  type Metric,
  type Snapshot,
} from '@/lib/protocol/metrics';

const TOKEN = {
  symbol: 'TKN',
  decimals: 6,
  address: '0x2cd0f3775d129210ecf2165e338e1b6b708f2243ac1b30feb0ac49875366e55d',
  deployTx: '0x0dfc7146b9f807432d06bccf43d3cea88e849455f8f62372ea2b93d41be29136',
  deployBlock: 24544,
};

function snapshot(over: Partial<Snapshot> = {}): Snapshot {
  return {
    nodeHost: 'aztec-mainnet.drpc.org',
    node: { ok: true, blockNumber: 30000, nodeVersion: '6.0.0', l1ChainId: 1, rollupVersion: 2070860440, drift: [] },
    record: { contracts: [], tokens: [TOKEN], audit: false },
    pins: { l1ChainId: 1, rollup: '0xE37A', feeJuicePortal: '0x5343', nodeVersion: '6.0.0', rollupVersion: 2070860440 },
    ...over,
  };
}

const byId = (ms: Metric[], id: string) => {
  const m = ms.find((x) => x.id === id);
  if (!m) throw new Error(`missing metric ${id}`);
  return m;
};

describe('storageSlot', () => {
  it('reads slots from a raw nargo artifact (our own escrow)', () => {
    const artifact = JSON.parse(readFileSync('contracts/aztec/escrow/target/private_escrow-PrivateEscrow.json', 'utf8'));
    expect(storageSlot(artifact, 'PrivateEscrow', 'claims')).toBe(1n);
    expect(storageSlot(artifact, 'PrivateEscrow', 'refunds')).toBe(2n);
    expect(storageSlot(artifact, 'PrivateEscrow', 'nope')).toBeUndefined();
    expect(storageSlot(artifact, 'OtherContract', 'claims')).toBeUndefined();
  });
  it('reads the parsed form and refuses junk', () => {
    expect(storageSlot({ storageLayout: { total_supply: { slot: '0x04' } } }, 'Token', 'total_supply')).toBe(4n);
    expect(storageSlot({ storageLayout: { total_supply: { slot: '0x00' } } }, 'Token', 'total_supply')).toBeUndefined();
    expect(storageSlot(null, 'Token', 'total_supply')).toBeUndefined();
    expect(storageSlot({ outputs: { globals: { storage: 'x' } } }, 'Token', 'total_supply')).toBeUndefined();
  });
});

describe('parsers', () => {
  it('accepts only field elements', () => {
    expect(parseField('0x00')).toBe(0n);
    expect(parseField('0x' + 'f'.repeat(64))).toBeUndefined(); // above the BN254 modulus
    expect(parseField(12)).toBeUndefined();
    expect(parseField('12')).toBeUndefined();
  });
  it('accepts only safe non-negative integers', () => {
    expect(parseSafeInt(5)).toBe(5);
    expect(parseSafeInt('0x10')).toBe(16);
    expect(parseSafeInt(-1)).toBeUndefined();
    expect(parseSafeInt(1.5)).toBeUndefined();
    expect(parseSafeInt('9007199254740993')).toBeUndefined();
  });
});

describe('buildMetrics', () => {
  it('states the mainnet record as it is: no escrow, no fees, private volume not measurable', () => {
    const ms = buildMetrics(snapshot());
    expect(byId(ms, 'escrows')).toMatchObject({ status: 'not-deployed', value: '0' });
    expect(byId(ms, 'protocol-fees')).toMatchObject({ status: 'not-deployed' });
    expect(byId(ms, 'protocol-fees').value).toBeUndefined();
    expect(byId(ms, 'protocol-fees').detail).toMatch(/Phase 0 pending/);
    expect(byId(ms, 'shielded-volume')).toMatchObject({ status: 'not-measurable' });
    expect(byId(ms, 'shielded-volume').value).toBeUndefined();
    expect(byId(ms, 'audit')).toMatchObject({ status: 'not-deployed', value: 'None (Alpha)' });
    expect(byId(ms, 'contracts')).toMatchObject({ status: 'live', value: '1' });
  });

  it('the retired test token has no row, in any state of the record (25 Dec 2026)', () => {
    for (const s of [snapshot(), snapshot({ record: undefined }), snapshot({ record: { contracts: [], tokens: [], audit: false } })]) {
      expect(JSON.stringify(buildMetrics(s))).not.toMatch(/supply|minting|Humanity Ledger/i);
    }
  });

  it('with nothing in use, it says so and does not hide that a test token existed', () => {
    const m = byId(buildMetrics(snapshot({ record: { contracts: [], tokens: [], audit: false } })), 'contracts');
    expect(m).toMatchObject({ status: 'live', value: '0' });
    expect(m.detail).toMatch(/No contract of ours is in use there\. The test token of November 2026 is retired\./);
  });

  it('fails closed: a node that does not answer gives no figures, never zeros or old values', () => {
    const ms = buildMetrics(
      snapshot({
        node: { ok: false, error: 'node_getBlockNumber timed out' },
      }),
    );
    expect(byId(ms, 'aztec-node')).toMatchObject({ status: 'unavailable', value: 'Node not responding' });
    expect(byId(ms, 'aztec-node').raw).toBeUndefined();
    expect(byId(ms, 'l1-pins').status).toBe('unavailable');
  });

  it('a node that differs from the pins is a mismatch', () => {
    const ms = buildMetrics(
      snapshot({ node: { ok: true, blockNumber: 1, nodeVersion: '6.0.1', l1ChainId: 1, rollupVersion: 1, drift: ['rollupVersion 1 (expected 2070860440)'] } }),
    );
    expect(byId(ms, 'aztec-node').status).toBe('mismatch');
    expect(byId(ms, 'l1-pins').status).toBe('mismatch');
  });

  it('an invalid deployment record authorises nothing and shows no count', () => {
    const ms = buildMetrics(snapshot({ record: undefined }));
    expect(byId(ms, 'contracts')).toMatchObject({ status: 'unavailable' });
    expect(byId(ms, 'contracts').value).toBeUndefined();
  });

  it('states that each account pays its own network fees, with no sponsorship metric', () => {
    const ms = buildMetrics(snapshot());
    expect(byId(ms, 'fee-payer')).toMatchObject({ group: 'onboarding', value: 'Paid by each account' });
    expect(ms.some((m) => /sponsor/i.test(m.id))).toBe(false);
  });
});

describe('the payment token and the closed beta (the wallet Protocol tab)', () => {
  const CUSDC = { name: 'Clean USDC', address: '0x30112e52178143b74cf6037d047bbba924f4b0db8aab587a340aacfc6ecb4f38', decimals: 6, issuer: 'human.tech (Shield bridge)', verifiedOnChain: true, readOn: '2026-11-19' };
  const withBeta = (beta: { enabled: boolean; until?: string; maxTesters?: number }, cusdc: typeof CUSDC | undefined = CUSDC) =>
    snapshot({ record: { contracts: [], tokens: [TOKEN], audit: false, cusdc, beta } });

  it('cUSDC is the payment token, with its contract address and issuer', () => {
    const m = byId(buildMetrics(withBeta({ enabled: true, until: '2027-02-23T23:59:59Z' })), 'cusdc');
    expect(m).toMatchObject({ status: 'live', value: 'cUSDC', raw: CUSDC.address, group: 'token' });
    expect(m.detail).toMatch(/human\.tech/);
    expect(m.detail).toMatch(/neither issues nor holds/);
  });

  it('the beta is open only while enabled, before its end and with a verified token', () => {
    const now = new Date('2026-11-25T08:00:00Z');
    expect(byId(buildMetrics(withBeta({ enabled: true, until: '2027-02-23T23:59:59Z', maxTesters: 100 }), now), 'cusdc-beta')).toMatchObject({ status: 'live', value: 'Open, by invitation' });
    expect(byId(buildMetrics(withBeta({ enabled: false, until: '2027-02-23T23:59:59Z' }), now), 'cusdc-beta').value).toBe('Closed');
    expect(byId(buildMetrics(withBeta({ enabled: true, until: '2026-11-01T00:00:00Z' }), now), 'cusdc-beta').value).toBe('Closed');
    expect(byId(buildMetrics(withBeta({ enabled: true, until: '2027-02-23T23:59:59Z' }, { ...CUSDC, verifiedOnChain: false }), now), 'cusdc-beta').value).toBe('Closed');
  });

  it('the wallet tab and /protocol show cUSDC and never a retired token', () => {
    const src = readFileSync('components/protocol/ProtocolSummary.tsx', 'utf8');
    expect(src).toContain("id: 'cusdc'");
    expect(src).toContain("id: 'cusdc-beta'");
    expect(readFileSync('components/protocol/ProtocolDashboard.tsx', 'utf8')).not.toMatch(/supply|minting|Humanity Ledger/i);
  });
});

describe('canonicalJson', () => {
  it('sorts keys at every level, drops undefined and writes bigint as decimal', () => {
    expect(canonicalJson({ b: 1, a: { d: 2n, c: undefined, b: [{ z: 1, y: 2 }] } })).toBe('{"a":{"b":[{"y":2,"z":1}],"d":"2"},"b":1}');
  });
  it('the same content always hashes the same', () => {
    const h = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');
    expect(h({ x: 1, y: [2, 3] })).toBe(h({ y: [2, 3], x: 1 }));
  });
});
