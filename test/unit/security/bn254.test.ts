/**
 * The BN254 warning (Ethereum Foundation, 6 Dec 2026) and Oxide, as Ledger Chat describes them
 * (lib/security/bn254.ts, /docs/bn254, /status, the wallet's Security view). 7 Dec 2026.
 *
 *  1. Every layer of the post-quantum inventory says what BN254 means for it, and the verdict follows
 *     the primitives the layer lists: a layer that names BN254 relies on it (Ethereum L1 aside, which
 *     the Foundation says is not at risk); a layer that names neither BN254 nor Grumpkin does not.
 *  2. A layer that relies on BN254 is never described as "forgeable only once a quantum computer exists".
 *  3. Ledger Chat says funds go through Oxide only when deployments/aztec-mainnet.json records it as
 *     live with a first real operation; otherwise every text says it does not use Oxide yet.
 *  4. Nobody is presented as endorsing Ledger Chat, and the notice is linked from where people look.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import registry from '../../../deployments/aztec-mainnet.json';
import { PQ_LAYERS } from '@/lib/security/post-quantum';
import { BN254_BY_LAYER, BN254_WARNING, CURVES_NOTICE, OXIDE_STAGE_TEXT, oxideIsLive, oxideRecord, publicOxideStage } from '@/lib/security/bn254';
import { bn254 } from '@/lib/docs/pages/bn254';
import { postQuantum } from '@/lib/docs/pages/post-quantum';
import { NAV, DOCS_SLUGS } from '@/lib/docs/registry';
import { STATUS_NOTICES } from '@/lib/status/notices';

const page = JSON.stringify(bn254.blocks);
const TX = '0x' + 'ab'.repeat(32);

describe('BN254 assessment by layer', () => {
  it('covers every layer of the inventory, and only those', () => {
    expect(Object.keys(BN254_BY_LAYER).sort()).toEqual(PQ_LAYERS.map((l) => l.id).sort());
  });
  it('follows the primitives each layer lists', () => {
    for (const l of PQ_LAYERS) {
      const a = BN254_BY_LAYER[l.id];
      const names = /BN254/.test(l.primitives);
      if (l.id === 'ethereum') expect(a.exposure).toBe('not-at-risk');
      else if (names) expect(a.exposure, l.id).toBe('exposed');
      else if (/Grumpkin/.test(l.primitives)) expect(a.exposure, l.id).toBe('unknown');
      else expect(a.exposure, l.id).toBe('not-exposed');
    }
  });
  it('the layers that carry messages never rely on BN254', () => {
    for (const id of ['transport', 'xmtp-welcome', 'xmtp-rest']) expect(BN254_BY_LAYER[id].exposure).toBe('not-exposed');
  });
  it('a layer that relies on BN254 is marked weakened, not "forgeable once a quantum computer exists"', () => {
    for (const l of PQ_LAYERS.filter((x) => BN254_BY_LAYER[x.id].exposure === 'exposed')) {
      expect(l.status, l.id).toBe('classical-weakened');
      expect(l.today, l.id).toMatch(/6 December 2026/);
    }
    expect(PQ_LAYERS.filter((l) => l.status === 'classical-weakened').map((l) => l.id).sort()).toEqual(['aztec-proofs', 'identity']);
  });
  it('tells apart what the NSA published and what others deduce from it (24 Dec 2026)', () => {
    expect(page).toMatch(/It does not say that any of them is broken/);
    expect(page).toMatch(/Filippo Valsorda \[reads it\]/);
    expect(page).toContain(CURVES_NOTICE.url);
    // The page once said that passkeys "are not concerned" and left it there: the question is the account key.
    expect(page).not.toMatch(/not concerned/);
    expect(page).toMatch(/rest on the same curve/);
  });
  it('cites the Ethereum Foundation post itself', () => {
    expect(BN254_WARNING.url).toBe('https://blog.ethereum.org/2026/12/06/bn254-security-warning');
    expect(page).toContain(BN254_WARNING.url);
  });
});

describe('Oxide: said only when it is true', () => {
  it('reads the registry strictly', () => {
    expect(oxideRecord({})).toEqual({ enabled: false, stage: 'evaluating', firstOperation: null });
    expect(oxideRecord({ oxide: { enabled: true, stage: 'nonsense', firstOperation: { tx: 'x', block: 1 } } })).toEqual({ enabled: true, stage: 'evaluating', firstOperation: null });
    expect(oxideRecord({ oxide: { enabled: true, stage: 'live', firstOperation: { tx: TX, block: 7 } } })).toEqual({ enabled: true, stage: 'live', firstOperation: { tx: TX, block: 7 } });
  });
  it('a live stage without enabled and a first real operation is described as staged', () => {
    expect(publicOxideStage({ enabled: true, stage: 'live', firstOperation: null })).toBe('staged');
    expect(publicOxideStage({ enabled: false, stage: 'live', firstOperation: { tx: TX, block: 7 } })).toBe('staged');
    expect(publicOxideStage({ enabled: true, stage: 'live', firstOperation: { tx: TX, block: 7 } })).toBe('live');
    expect(oxideIsLive({ enabled: true, stage: 'spike', firstOperation: { tx: TX, block: 7 } })).toBe(false);
  });
  it('the registry entry exists, and the page, the inventory and the wallet follow it', () => {
    expect((registry as { oxide?: unknown }).oxide).toBeDefined();
    const live = oxideIsLive();
    expect(page).toContain(OXIDE_STAGE_TEXT[publicOxideStage()]);
    const mitigation = PQ_LAYERS.find((l) => l.id === 'aztec-proofs')!.mitigation ?? '';
    if (live) {
      expect(mitigation).not.toMatch(/does not use/);
    } else {
      expect(mitigation).toMatch(/Ledger Chat does not use it yet/);
      expect(page).not.toContain(OXIDE_STAGE_TEXT.live);
    }
    const sec = fs.readFileSync('components/zk/wallet/SecurityCenter.tsx', 'utf8');
    expect(sec).toMatch(/oxideIsLive\(\)/);
  });
  it('the enclave is described with its limits, not as private', () => {
    expect(page).toMatch(/it sees who sends, who receives and how much/);
    expect(page).toMatch(/need a live enclave to sign them/);
  });
});

describe('BN254 notice: placement and wording', () => {
  it('is in the Security group, routed under /docs, and linked from the post-quantum plan and the security model', () => {
    expect(NAV.find((g) => g.title === 'Security')!.pages).toContain(bn254);
    expect(DOCS_SLUGS).toContain('bn254');
    expect(JSON.stringify(postQuantum.blocks)).toContain('(/docs/bn254)');
    expect(fs.readFileSync('lib/docs/pages/security.ts', 'utf8')).toContain('(/docs/bn254)');
    expect(fs.readFileSync('lib/docs/pages/changelog.ts', 'utf8')).toContain('(/docs/bn254)');
  });
  it('is on /status as a dated notice, not an incident', () => {
    const n = STATUS_NOTICES.find((x) => x.id === 'bn254-2026-12-06')!;
    expect(n.href).toBe('/docs/bn254');
    expect(n.date).toBe('2026-12-06');
    expect(n.text).toMatch(/Nothing is down because of it/);
    expect(fs.readFileSync('components/status/StatusBoard.tsx', 'utf8')).toMatch(/STATUS_NOTICES\.map/);
    expect(fs.readFileSync('lib/status/logic.ts', 'utf8')).not.toMatch(/notices/);
  });
  it('never presents anyone as endorsing Ledger Chat, and never says funds are protected by Oxide', () => {
    for (const text of [page, JSON.stringify(STATUS_NOTICES), fs.readFileSync('lib/security/bn254.ts', 'utf8')]) {
      expect(text).not.toMatch(/(endorse|backs|backed by|recommends) (ledger chat|humanity ledger)/i);
      expect(text).not.toMatch(/protected by oxide|oxide[- ]protected/i);
      expect(text).not.toMatch(/\b(price|pump|moon)\b/i);
    }
  });
  it('asks nobody to move funds and warns about people who contact them', () => {
    expect(page).toMatch(/Nothing in this notice asks you to move funds/);
    expect(page).toMatch(/will never ask for your passkey/);
  });
});
