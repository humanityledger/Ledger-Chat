/**
 * scripts/bench-senders.ts (E-1007, deep pass 21 Dec 2026): a deterministic, synthetic benchmark of the client-side
 * bookkeeping around registerChatPeers and ensureSender (lib/aztec/wallet/client.ts) at 10, 100 and 1,000 senders.
 *
 *   npx tsx scripts/bench-senders.ts
 *
 * What it measures: the localStorage scan for `hl.aztec_peer.*` keys, the address checks, the per-tab Set that
 * de-duplicates senders, and the number of registerSender calls, with a stub in place of the PXE. The loop below
 * mirrors client.ts registerChatPeers line for line; if that method changes, change this mirror with it.
 *
 * What it does not measure: the cost of registerSender inside the PXE, and the cost every registered sender adds to
 * note discovery on each sync. Both are UNVERIFIED: they need a real PXE and are the numbers that matter at scale.
 */
const isAztecAddress = (s: string) => /^0x[0-9a-fA-F]{64}$/.test(s);

class MemStorage {
  private m = new Map<string, string>();
  private order: string[] = []; // key(i) in O(1), as browsers do, so the stub does not dominate the timing
  get length() { return this.order.length; }
  key(i: number) { return this.order[i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { if (!this.m.has(k)) this.order.push(k); this.m.set(k, v); }
}

// Deterministic addresses: no randomness, so two runs do the same work.
const addr = (i: number) => '0x' + (i + 1).toString(16).padStart(64, '0');
const ME = addr(999_999);

function setup(n: number, otherKeys: number) {
  const ls = new MemStorage();
  for (let i = 0; i < otherKeys; i++) ls.setItem(`hl.other.${i}`, 'x');
  for (let i = 0; i < n; i++) ls.setItem(`hl.aztec_peer.inbox${i}`, addr(i));
  return ls;
}

/** Mirror of PrivateWalletClient.registerChatPeers with the PXE call stubbed. */
async function registerChatPeers(ls: MemStorage, registered: Set<string>, pxe: { calls: number }) {
  let added = 0;
  const keys: string[] = [];
  for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k?.startsWith('hl.aztec_peer.')) keys.push(k); }
  for (const k of keys) {
    const a = (ls.getItem(k) || '').trim();
    if (!isAztecAddress(a) || a.toLowerCase() === ME || registered.has(a.toLowerCase())) continue;
    pxe.calls++;
    registered.add(a.toLowerCase());
    added++;
  }
  return added;
}

async function main() {
  const OTHER = 2_000; // other localStorage keys a long-lived browser holds (settings, activity, caches)
  console.log('senders | first pass ms | second pass ms | registerSender calls (first, second)');
  for (const n of [10, 100, 1_000]) {
    const ls = setup(n, OTHER);
    const registered = new Set<string>();
    const pxe = { calls: 0 };
    const t0 = performance.now();
    await registerChatPeers(ls, registered, pxe);
    const t1 = performance.now();
    const first = pxe.calls;
    await registerChatPeers(ls, registered, pxe);
    const t2 = performance.now();
    console.log(`${String(n).padStart(7)} | ${(t1 - t0).toFixed(2).padStart(12)} | ${(t2 - t1).toFixed(2).padStart(14)} | ${first}, ${pxe.calls - first}`);
  }
  console.log('\nPXE-side cost of registerSender and of note discovery per registered sender: UNVERIFIED (needs a real PXE).');
}

void main();
