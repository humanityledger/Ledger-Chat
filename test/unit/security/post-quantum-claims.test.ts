/**
 * The post-quantum plan (3 Dec 2026): every statement about quantum protection comes from
 * lib/security/post-quantum.ts, and only layers seen working are called hybrid.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { PQ_LAYERS, PQ_PHASES, PQ_FORBIDDEN_CLAIMS } from '@/lib/security/post-quantum';
import { oxideIsLive } from '@/lib/security/bn254';
import { postQuantum } from '@/lib/docs/pages/post-quantum';
import { NAV, DOCS_SLUGS } from '@/lib/docs/registry';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const pageText = JSON.stringify(postQuantum.blocks);

describe('post-quantum inventory', () => {
  it('calls exactly three layers hybrid: the connection, XMTP Welcome messages and the transfer of keys between devices', () => {
    expect(PQ_LAYERS.filter((l) => l.status === 'hybrid').map((l) => l.id).sort()).toEqual(['device-keys', 'transport', 'xmtp-welcome']);
  });
  it('says plainly what the account key and the private wallet rest on, and that old recordings are not covered', () => {
    const key = PQ_LAYERS.find((l) => l.id === 'account-key')!;
    expect(key.status).toBe('classical-forgery');
    expect(key.today).toMatch(/private wallet are derived from one of those signatures/);
    expect(PQ_LAYERS.find((l) => l.id === 'device-keys')!.today).toMatch(/recording made while it was in use is not protected/);
  });
  it('the XMTP version we ship is the one whose module carries X-Wing', () => {
    const lock = JSON.parse(read('package-lock.json'));
    const v: string = lock.packages['node_modules/@xmtp/wasm-bindings'].version;
    const [maj, min, pat] = v.split('.').map(Number);
    expect(maj * 1e6 + min * 1e3 + pat).toBeGreaterThanOrEqual(1 * 1e6 + 6 * 1e3 + 6);
  });
  it('payments, proofs and signatures stay classical until Aztec and Ethereum move', () => {
    for (const id of ['account-key', 'aztec-notes', 'aztec-proofs', 'ethereum', 'identity', 'onion']) {
      expect(PQ_LAYERS.find((l) => l.id === id)!.status.startsWith('classical')).toBe(true);
    }
  });
  it('since the BN254 warning (6 Dec 2026), no layer that relies on BN254 is "forgeable only once a quantum computer exists"', () => {
    // Ethereum L1 lists BN254 among its precompiles; the Ethereum Foundation states L1 is not at risk.
    for (const l of PQ_LAYERS.filter((x) => /BN254/.test(x.primitives) && x.id !== 'ethereum')) {
      expect(l.status, l.id).toBe('classical-weakened');
    }
  });
  it('no mitigation says Ledger Chat uses Oxide until the registry records a live first operation', () => {
    const withMitigation = PQ_LAYERS.filter((l) => l.mitigation);
    expect(withMitigation.map((l) => l.id)).toContain('aztec-proofs');
    if (!oxideIsLive()) {
      for (const l of withMitigation) {
        expect(l.mitigation, l.id).not.toMatch(/\b(is used|are used|used for|now uses|uses oxide|protected by)\b/i);
      }
      expect(PQ_LAYERS.find((l) => l.id === 'aztec-proofs')!.mitigation).toMatch(/does not use it yet/);
    }
  });
  it('the onion layer stays without traffic while it is classical', () => {
    const callers = ['components/terminal/LedgerChatV2.tsx'].map(read).join('\n');
    expect(callers).not.toMatch(/sendViaOnion\(/);
    expect(read('lib/onion/OnionCrypto.ts')).not.toMatch(/Quantum Onion/);
  });
  it('only phase 0 is done; phases tied to Aztec and Ethereum say so', () => {
    expect(PQ_PHASES.filter((p) => p.state === 'done').map((p) => p.id)).toEqual(['phase-0']);
    expect(PQ_PHASES.filter((p) => p.state === 'depends on others').length).toBe(3);
  });
});

describe('post-quantum claims', () => {
  it('the page is in the Security group and routed under /docs', () => {
    expect(NAV.find((g) => g.title === 'Security')!.pages).toContain(postQuantum);
    expect(DOCS_SLUGS).toContain('post-quantum');
  });
  it('no overstated claim on the page, in the inventory or in the security documents', () => {
    const texts = [pageText, read('lib/security/post-quantum.ts').split('PQ_FORBIDDEN_CLAIMS')[0], read('SECURITY.md'), read('docs/TRUST.md')];
    for (const t of texts) for (const re of PQ_FORBIDDEN_CLAIMS) expect(re.test(t)).toBe(false);
  });
  it('the security documents agree with the inventory', () => {
    expect(read('SECURITY.md')).toMatch(/\| Quantum resistance \| Partial/);
    expect(read('SECURITY.md')).not.toMatch(/\| Quantum resistance \| None\./);
    expect(read('docs/TRUST.md')).not.toMatch(/Nothing is quantum resistant/);
    expect(pageText).toMatch(/X25519MLKEM768/);
  });
});
