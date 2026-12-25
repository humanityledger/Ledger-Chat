/**
 * One window holds the message database, and the engine never starts without it (24 Dec 2026). Two windows
 * with the real engine: scripts/xmtp/two-windows.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';

/** Web Locks shared by the windows of one browser: exclusive, in order, with an abort signal. */
function browserLocks() {
  let held = false; const queue: Array<() => void> = [];
  return {
    async request(_n: string, o: { signal?: AbortSignal }, cb: () => Promise<void>) {
      while (held) await new Promise<void>((ok, no) => { queue.push(ok); o.signal?.addEventListener('abort', () => { queue.splice(queue.indexOf(ok), 1); no(new DOMException('', 'AbortError')); }); });
      held = true;
      try { await cb(); } finally { held = false; queue.shift()?.(); }
    },
  };
}
/** Each window has its own copy of the module, as in a browser. */
const win = async () => { vi.resetModules(); return import('@/lib/xmtp/db-lock'); };
const free = async () => 'free' as const;

describe('the lock', () => {
  it('a second window waits, and takes over when the first lets go', async () => {
    const locks = browserLocks(), a = await win(), b = await win();
    await a.takeMessageDb({ locks, probe: free });
    let taken = false;
    const second = b.takeMessageDb({ locks, probe: free, waitMs: 2_000 }).then(() => { taken = true; });
    await new Promise((r) => setTimeout(r, 30));
    expect(taken).toBe(false);
    a.releaseMessageDb();
    await second;
    expect(b.holdsMessageDb()).toBe(true);
    expect(a.holdsMessageDb()).toBe(false);
  });

  it('gives up with its own error, keeps nothing, and can try again', async () => {
    const locks = browserLocks(), a = await win(), b = await win();
    await a.takeMessageDb({ locks, probe: free });
    await expect(b.takeMessageDb({ locks, probe: free, waitMs: 30 })).rejects.toMatchObject({ name: 'XmtpDbBusyError' });
    expect(b.holdsMessageDb()).toBe(false);
    a.releaseMessageDb();
    await b.takeMessageDb({ locks, probe: free, waitMs: 500 });
  });

  it('files still held without the lock (an older version, a page that is closing) are waited for', async () => {
    const locks = browserLocks(), a = await win(), b = await win();
    let left = 2;
    await a.takeMessageDb({ locks, probe: async () => (left-- > 0 ? 'busy' : 'free') });
    expect(left).toBe(-1);
    a.releaseMessageDb();
    await expect(b.takeMessageDb({ locks, probe: async () => 'busy', waitMs: 20 })).rejects.toMatchObject({ name: 'XmtpDbBusyError' });
    await a.takeMessageDb({ locks, probe: free, waitMs: 500 }); // the one that gave up let go of the lock
  });

  it('where the browser cannot be asked, the engine starts as before', async () => {
    const a = await win();
    await a.takeMessageDb({ locks: null, probe: async () => 'unknown' });
    await a.takeMessageDb(); // here: no locks, no worker
    await a.takeMessageDb({ locks: { request: async () => { throw new DOMException('', 'SecurityError'); } }, probe: async () => 'unknown', waitMs: 200 });
  });
});

describe('the client', () => {
  const create = vi.fn();
  let take = vi.fn(async () => {}); const letGo = vi.fn();
  const signer = { getAddress: async () => '0x' + 'c'.repeat(40), signMessage: vi.fn(async () => '0x' + '1'.repeat(130)) };
  beforeEach(() => {
    vi.resetModules(); create.mockReset(); letGo.mockReset(); take = vi.fn(async () => {});
    vi.doMock('@xmtp/browser-sdk', () => ({ Client: { create, canMessage: async () => new Map() } }));
    vi.doMock('@/lib/xmtp/wallet-kind', () => ({ detectWalletKind: async () => ({ type: 'EOA' }), isPlainEcdsa: () => true, SCW_CHAINS: [], COUNTERFACTUAL_DEFAULT_CHAIN: 8453 }));
    vi.doMock('@/lib/xmtp/db-lock', async (real) => ({ ...(await real<typeof import('@/lib/xmtp/db-lock')>()), takeMessageDb: () => take(), releaseMessageDb: letGo, probeMessageDb: async () => 'busy' }));
  });
  afterEach(() => { vi.doUnmock('@/lib/xmtp/db-lock'); vi.doUnmock('@xmtp/browser-sdk'); vi.doUnmock('@/lib/xmtp/wallet-kind'); });

  it('never starts the engine, nor asks for a signature, while another window has the messages', async () => {
    const { getXMTPClient } = await import('@/lib/xmtp/client');
    const { XmtpDbBusyError } = await import('@/lib/xmtp/db-lock');
    take = vi.fn(async () => { throw new XmtpDbBusyError(); });
    await expect(getXMTPClient(signer)).rejects.toMatchObject({ name: 'XmtpDbBusyError' });
    expect(create).not.toHaveBeenCalled();
    expect(signer.signMessage).not.toHaveBeenCalled();
    take = vi.fn(async () => {});
    create.mockResolvedValue({ inboxId: 'i', installationId: 'x', conversations: {}, close() {} });
    await getXMTPClient(signer); // and starts once it is free
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('lets go when the client closes, or when it could not start', async () => {
    const { getXMTPClient, destroyXMTPClient } = await import('@/lib/xmtp/client');
    create.mockRejectedValueOnce(new Error('no network'));
    await expect(getXMTPClient(signer)).rejects.toThrow('no network');
    expect(letGo).toHaveBeenCalled();
    letGo.mockClear();
    create.mockResolvedValue({ inboxId: 'i', installationId: 'x', conversations: {}, close() {} });
    await getXMTPClient(signer);
    expect(letGo).not.toHaveBeenCalled();
    destroyXMTPClient('0x' + 'c'.repeat(40));
    expect(letGo).toHaveBeenCalled();
  });
});

describe('signals between devices are never messages', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('the thread, the history and the poll use the one list of the chat', () => {
    expect(chat).toContain("return !isSystemSignal(c) || c.startsWith(CALL_LOG_PREFIX);");
    expect(chat).toContain("} else if (typeof content === 'string' && !isSystemSignal(content)) {");
    expect(chat).toContain('if (isSystemSignal(m.content)) return false;');
    // No list of its own left in a filter.
    expect(chat).not.toMatch(/if \(c\.startsWith\('__(?:REACT|READ|PIN|TYPING)__'\)\) return false;/);
    const list = chat.slice(chat.indexOf('export const isSystemSignal'), chat.indexOf('isControlContent(content);'));
    for (const p of ['__SIGNAL_', '__KEY_', '__CLEAR__', '__READ__', '__DELIVERED__']) expect(list).toContain(`'${p}'`);
  });
});

describe('a change that the last closing cut in half', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  /** The worker's messages, by hand. */
  const withWorker = async (say: (post: (m: unknown) => void) => void) => {
    const ended = vi.fn();
    vi.stubGlobal('Worker', class { onmessage: ((e: { data: unknown }) => void) | null = null; constructor() { queueMicrotask(() => say((m) => this.onmessage?.({ data: m }))); } terminate() { ended(); } });
    vi.stubGlobal('navigator', { storage: { getDirectory: async () => ({}) } });
    return { ...(await win()), diag: await import('@/lib/xmtp/diag'), ended };
  };

  it('is undone before the engine starts, however long it takes, and is written down', async () => {
    vi.useFakeTimers();
    let post: (m: unknown) => void = () => {};
    const w = await withWorker((p) => { post = p; p('here'); p('undoing'); });
    const state = w.probeMessageDb();
    await vi.advanceTimersByTimeAsync(25_000);
    expect(w.ended).not.toHaveBeenCalled(); // ending the worker here would cut it in half again
    post(['undone', 'unused']); post('free');
    expect(await state).toBe('free');
    expect(w.diag.diagEvents().filter((e) => e.kind === 'db_cut_change').map((e) => e.detail?.what)).toEqual(['undone', 'unused']);
  });
  it('a worker that never arrives does not keep anybody out', async () => {
    vi.useFakeTimers();
    const w = await withWorker(() => {});
    const state = w.probeMessageDb();
    await vi.advanceTimersByTimeAsync(w.LOAD_LIMIT_MS + 100);
    expect(await state).toBe('unknown');
    expect(w.ended).toHaveBeenCalledOnce();
  });
  // Found by a second reader (25 Dec 2026): in these the engine started all the same, over a half-undone change.
  for (const [name, said] of [['arrives and says nothing more', ['here']], ['is undoing and does not finish', ['here', 'undoing']]] as const) {
    it(`a worker that ${name} is not a yes`, async () => {
      vi.useFakeTimers();
      const w = await withWorker((p) => said.forEach(p));
      const state = w.probeMessageDb();
      await vi.advanceTimersByTimeAsync(w.ANSWER_LIMIT_MS - 100);
      expect(w.ended).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(await state).toBe('unfinished');
    });
  }
  it('a worker that breaks once it is here is not a yes either; one that never came is', async () => {
    for (const [said, answer] of [[['here'], 'unfinished'], [[], 'unknown']] as const) {
      let fail = () => {};
      vi.stubGlobal('Worker', class { onmessage: ((e: { data: unknown }) => void) | null = null; onerror: (() => void) | null = null; constructor() { fail = () => this.onerror?.(); queueMicrotask(() => { said.forEach((m) => this.onmessage?.({ data: m })); fail(); }); } terminate() {} });
      vi.stubGlobal('navigator', { storage: { getDirectory: async () => ({}) } });
      expect(await (await win()).probeMessageDb()).toBe(answer);
    }
  });
  it('once this page knows of an unfinished one, not knowing is not enough: only "free" starts the engine', async () => {
    const locks = browserLocks(), a = await win();
    const answers = ['unfinished', 'unknown', 'unknown', 'free'] as const; let i = 0;
    const probe = async () => answers[i++];
    await expect(a.takeMessageDb({ locks, probe, waitMs: 0 })).rejects.toMatchObject({ unfinished: true });
    await expect(a.takeMessageDb({ locks, probe, waitMs: 0 })).rejects.toMatchObject({ unfinished: true }); // also on the next try
    await expect(a.takeMessageDb({ locks, probe, waitMs: 0 })).rejects.toMatchObject({ unfinished: true });
    await a.takeMessageDb({ locks, probe });
    expect(a.holdsMessageDb()).toBe(true);
    a.releaseMessageDb();
    await a.takeMessageDb({ locks, probe: async () => 'unknown' }); // paid: back to the rule for browsers that cannot say
  });
  it('when the person starts again without those files, nothing is owed any more', async () => {
    const a = await win();
    await expect(a.takeMessageDb({ locks: null, probe: async () => 'unfinished', waitMs: 0 })).rejects.toMatchObject({ unfinished: true });
    a.messageDbWiped();
    await a.takeMessageDb({ locks: null, probe: async () => 'unknown', waitMs: 0 });
  });
  it('it says so in seconds, before the screen would blame the connection', async () => {
    vi.useFakeTimers();
    const a = await win(), t = Date.now(); let failed = 0;
    a.takeMessageDb({ locks: null, probe: async () => 'unfinished' }).catch(() => { failed = Date.now() - t; });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(failed).toBeGreaterThan(0); expect(failed).toBeLessThan(6_000);
    expect(a.ANSWER_LIMIT_MS).toBeLessThan(45_000);
  });
  it('while it cannot be finished the engine does not start; when it can, it does', async () => {
    const locks = browserLocks(), a = await win(), b = await win();
    await expect(a.takeMessageDb({ locks, probe: async () => 'unfinished', waitMs: 10 })).rejects.toMatchObject({ name: 'XmtpDbBusyError', unfinished: true, message: expect.stringContaining('XMTP_DB_UNFINISHED') });
    expect(a.holdsMessageDb()).toBe(false);
    vi.useFakeTimers();
    let left = 2, taken = false;
    const go = b.takeMessageDb({ locks, probe: async () => (left-- > 0 ? 'unfinished' : 'free') }).then(() => { taken = true; });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(taken).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    await go;
    expect(b.holdsMessageDb()).toBe(true);
  });
  it('the worker undoes it only with every file of the engine in its hands', () => {
    const code = fs.readFileSync('lib/xmtp/db-probe.worker.ts', 'utf8');
    expect(code.indexOf('createSyncAccessHandle())')).toBeLessThan(code.indexOf('undoCutChanges(open)'));
    expect(code).toMatch(/hasCutChanges\(open\)[\s\S]*'undoing'[\s\S]*undoCutChanges\(open\)[\s\S]*includes\('failed'\)\) return 'unfinished'[\s\S]*return 'free'/);
    expect(code.indexOf("postMessage('here')")).toBeLessThan(code.indexOf('void probe()'));
  });
});
