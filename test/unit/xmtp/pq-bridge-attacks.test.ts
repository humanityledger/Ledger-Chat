/**
 * What a second reading did to the meeting point of the chat and the post-quantum layer (lib/xmtp/pq-bridge.ts) on 26 Dec 2026,
 * kept as tests: no message in clear while the layer is on, whatever fails, and nothing of the layer on the screen.
 */
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

let k = 0;
/** Two people with one device each, and two conversations underneath. */
function world() {
  const tag = `w${++k}`, A = `inbox-a-${tag}-0001`, B = `inbox-b-${tag}-0001`;
  const [iA, iB] = ['a', 'b'].map((x) => `${x}${k}`.padEnd(8, '0').repeat(8).slice(0, 64));
  const roster: Record<string, string[]> = { [A]: [iA], [B]: [iB] };
  const history: any[] = [];
  const client = (inbox: string, installation: string, peer: string) => {
    const dms = ['1', '2'].map((x) => ({ id: `${tag}-dm-${x}`, peerInboxId: async () => peer, messages: async () => [...history] }));
    return { inboxId: inbox, installationId: installation, dms, preferences: { inboxStateFromInboxIds: async (q: string[]) => q.map((i) => ({ installations: (roster[i] ?? []).map((id) => ({ id })) })) }, conversations: { getConversationById: async (id: string) => dms.find((d) => d.id === id) ?? null } } as any;
  };
  let seq = 0;
  const msg = (who: string, content: string, dm = `${tag}-dm-1`) => { const m = { id: `${tag}m${++seq}`, conversationId: dm, senderInboxId: who, content, sentAtNs: BigInt(seq) * 1_000_000n }; history.push(m); return m; };
  return { A, B, iA, iB, roster, history, ana: client(A, iA, B), bea: client(B, iB, A), client, msg, pair: `dm:${[A, B].sort().join(':')}` };
}
type World = ReturnType<typeof world>;
async function load(on = true) { vi.resetModules(); vi.stubEnv('NEXT_PUBLIC_PQ_DM', on ? '1' : ''); return import('@/lib/xmtp/pq-bridge'); }
type Bridge = Awaited<ReturnType<typeof load>>;
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Sends as lib/xmtp/client.ts does; `published` false is a message that stays on this device. */
async function send(br: Bridge, w: World, text: string, dm = w.ana.dms[0], published = true) {
  const out = await br.pqOutgoing(w.ana, dm, text);
  const all = [...out.pre, out.content];
  if (!published) return { out, sent: null };
  let sent: any = null;
  for (const c of all) { sent = w.msg(w.A, c, dm.id); await br.pqPosted(w.ana, dm.id, c); }
  await br.pqAfterSend(w.ana, dm.id, sent.id, out.plain, out.content);
  return { out, sent };
}
async function on(br: Bridge, w: World) {
  for (const [who, c] of [[w.A, w.ana], [w.B, w.bea]] as const) { const p = (await (await br.pqControlFor(c, c.dms[0]))!.enable())!; w.msg(who, p); await br.pqPosted(c, c.dms[0].id, p); }
  for (const c of [w.ana, w.bea]) await br.pqTransformList(c, w.history);
}
const sealed = (c: string) => c.startsWith('{"type":"hl.pq"');
const texts = async (br: Bridge, c: any, list: any[]) => (await br.pqTransformList(c, list)).map((m) => m.content);

describe('never in clear while the layer is on', () => {
  it('when it is not known who the other person is, it does not go; the next try does', async () => {
    let br = await load(); const w = world(); await on(br, w); await send(br, w, 'primero');
    let fail = true;
    const again = { id: 'a-new-handle', peerInboxId: async () => { if (fail) { fail = false; throw new Error('worker timeout'); } return w.B; } };
    await expect(br.pqOutgoing(w.ana, again, 'secreto')).rejects.toThrow('not known yet');
    expect(sealed((await br.pqOutgoing(w.ana, again, 'secreto')).content)).toBe(true);
    // The same after opening the app again.
    br = await load(); fail = true;
    await expect(br.pqOutgoing(w.ana, { ...again, id: 'another' }, 'secreto')).rejects.toThrow('not known yet');
  });

  it('when the key of the store cannot be read, it does not go, and the good state stays', async () => {
    let br = await load(); const w = world(); await on(br, w); await send(br, w, 'primero');
    br = await load();
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...a: Parameters<typeof real>) { if (a[0] === 'meta') throw new Error('UnknownError: internal error'); return real.apply(this, a); } as typeof real;
    try { await expect(br.pqOutgoing(w.ana, w.ana.dms[0], 'secreto')).rejects.toThrow('internal error'); } finally { IDBDatabase.prototype.transaction = real; }
    expect(sealed((await send(br, w, 'después')).out.content)).toBe(true);
    expect((await texts(br, w.bea, w.history))).toEqual(['primero', 'después']);
  });

  it('when sealing fails, it does not go', async () => {
    const br = await load(); const w = world(); await on(br, w); await send(br, w, 'primero');
    const real = crypto.subtle.encrypt;
    vi.spyOn(crypto.subtle, 'encrypt').mockImplementation(function (this: SubtleCrypto, ...a: Parameters<typeof real>) { return (a[2] as Uint8Array).byteLength === 7 ? Promise.reject(new Error('no memory')) : real.apply(crypto.subtle, a); } as typeof real);
    await expect(br.pqOutgoing(w.ana, w.ana.dms[0], 'secreto')).rejects.toThrow('no memory');
  });

  it('two pages with the layer in memory do not seal with the same key', async () => {
    const one = await load(); const w = world(); await on(one, w); await send(one, w, 'primero');
    const two = await load();
    for (const br of [one, two]) await br.pqTransformList(w.ana, w.history);
    const [x, y] = [JSON.parse((await one.pqOutgoing(w.ana, w.ana.dms[0], 'uno')).content), JSON.parse((await two.pqOutgoing(w.ana, w.ana.dms[0], 'dos')).content)];
    expect(`${x.epoch}:${x.i}`).not.toBe(`${y.epoch}:${y.i}`);
  });
});

describe('what was sent is read', () => {
  it('a session that stayed on this device goes again with the next message, by whichever conversation', async () => {
    const br = await load(); const w = world(); await on(br, w);
    await send(br, w, 'no sale', w.ana.dms[0], false);
    await send(br, w, 'por la otra', w.ana.dms[1]);
    expect(await texts(br, w.bea, w.history)).toEqual(['por la otra']);
  });

  it('a list from the newest to the oldest opens the same, in its own order', async () => {
    const br = await load(); const w = world(); await on(br, w); await send(br, w, 'uno'); await send(br, w, 'dos');
    for (const d of w.bea.dms) d.messages = async () => []; // nothing further back to look in
    expect(await texts(br, w.bea, [...w.history].reverse())).toEqual(['dos', 'uno']);
  });

  it('only the end of the chat is loaded: what opens it is looked for further back, once a minute whatever arrives', async () => {
    const br = await load(); const w = world(); await on(br, w); await send(br, w, 'uno'); await send(br, w, 'dos');
    const last = w.history.at(-1), asked = vi.fn(async () => [...w.history]);
    for (const d of w.bea.dms) d.messages = asked;
    expect(await texts(br, w.bea, [last])).toEqual(['dos']);
    expect(asked).toHaveBeenCalledTimes(1);
    const fake = (i: number) => ({ ...last, id: `fake-${i}`, content: JSON.stringify({ ...JSON.parse(last.content), epoch: 1000 + i }) });
    for (const m of await br.pqTransformList(w.bea, Array.from({ length: 60 }, (_, i) => fake(i)))) expect(m.content).not.toContain('hl.pq');
    expect(asked).toHaveBeenCalledTimes(1);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    await br.pqTransform(w.bea, fake(99));
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('it is looked for also when the other person used the same number for a session of theirs', async () => {
    const br = await load(); const w = world(); await on(br, w); await send(br, w, 'uno');
    const mine = JSON.parse(w.history.find((m) => m.content.startsWith('{"type":"hl.pq_session"'))!.content);
    // Bea has read a session of her own laptop with that number; Ana's is still further back.
    const { createPqStore } = await import('@/lib/chat/pq-store');
    const store = createPqStore(w.B), st = (await store.load(w.pair))!;
    st.sessions[`${mine.epoch}:${w.B}:laptop:other`] = { at: Date.now(), covers: [] };
    await store.save(w.pair, { ...st, rev: st.rev + 1 });
    const again = await load();
    expect(await texts(again, w.bea, [w.history.at(-1)])).toEqual(['uno']);
  });

  it('a client that was closed does not stop the chat: the one in use answers, and nobody is waited for without end', async () => {
    const br = await load(); const w = world(); await on(br, w); await send(br, w, 'hola');
    br.pqForgetInstallations();
    w.bea.preferences.inboxStateFromInboxIds = () => new Promise(() => {});
    const now = w.client(w.B, w.iB, w.A);
    expect(await texts(br, now, w.history)).toEqual(['hola']);
    const s = await (await br.pqControlFor(now, now.dms[0]))!.status();
    expect(s.state).not.toBe('off');
    // Neither does the one in use.
    vi.useFakeTimers();
    br.pqForgetInstallations();
    now.preferences.inboxStateFromInboxIds = () => new Promise(() => {});
    const waiting = br.pqOutgoing(now, now.dms[0], 'sigue');
    await vi.advanceTimersByTimeAsync(60_000);
    vi.useRealTimers();
    await waiting.catch(() => undefined);
  });
});

describe('the same three things, by other ways', () => {
  it('two pages: the one that read "off" asks again before it sends in clear', async () => {
    const one = await load(); const w = world();
    expect((await one.pqOutgoing(w.ana, w.ana.dms[0], 'x')).content).toBe('x');
    const two = await load(); await on(two, w); await send(two, w, 'sellado');
    expect(sealed((await one.pqOutgoing(w.ana, w.ana.dms[0], 'también')).content)).toBe(true);
  });

  it('the browser becomes another device in a chat where somebody has a silent one: what it needs is in the history, and it goes on sealed', async () => {
    const br = await load(); const w = world(); await on(br, w); await send(br, w, 'uno');
    w.roster[w.B].push('silent00'.repeat(8)); w.roster[w.A] = ['a7'.repeat(32)]; br.pqForgetInstallations();
    const again = w.client(w.A, w.roster[w.A][0], w.B);
    expect(sealed((await br.pqOutgoing(again, again.dms[0], 'dos')).content)).toBe(true);
  });

  it('a damaged state: it seals again with what the history has, and if there is nothing, the message waits', async () => {
    const br = await load(); const w = world(); await on(br, w); await send(br, w, 'uno');
    const { createPqStore } = await import('@/lib/chat/pq-store'); const { emptyState } = await import('@/lib/crypto/pq-envelope/session');
    const store = createPqStore(w.A), damaged = async () => { const { rev } = (await store.load(w.pair))!; await store.save(w.pair, { ...emptyState(), rev: rev + 1, enabled: true, started: true }); };
    await damaged();
    expect(sealed((await (await load()).pqOutgoing(w.ana, w.ana.dms[0], 'dos')).content)).toBe(true);
    await damaged();
    for (const d of w.ana.dms) d.messages = async () => [];
    const last = await load();
    await expect(last.pqOutgoing(w.ana, w.ana.dms[0], 'tres')).rejects.toThrow('cannot be sealed yet');
    // The way out that the person has.
    await (await last.pqControlFor(w.ana, w.ana.dms[0]))!.disable();
    expect((await last.pqOutgoing(w.ana, w.ana.dms[0], 'tres')).content).toBe('tres');
  });

  it('the browser closes the store by itself: the next message opens it again', async () => {
    const seen: IDBDatabase[] = [], real = indexedDB.open.bind(indexedDB);
    vi.spyOn(indexedDB, 'open').mockImplementation((...a) => { const r = real(...a); r.addEventListener('success', () => seen.push(r.result)); return r; });
    const br = await load(); const [w, other] = [world(), world()];
    await br.pqOutgoing(w.ana, w.ana.dms[0], 'hola');
    for (const d of seen) d.close(); // without saying so
    expect((await br.pqOutgoing(other.ana, other.ana.dms[0], 'hola')).content).toBe('hola');
  });

  it('nobody is waited for without end, not even to know who the other person is', async () => {
    const br = await load(); const w = world();
    vi.useFakeTimers();
    w.ana.conversations.getConversationById = () => new Promise(() => {});
    const read = br.pqTransform(w.ana, w.msg(w.B, 'hola'));
    await vi.advanceTimersByTimeAsync(6_000);
    expect((await read)!.content).toBe('hola');
    const send = br.pqOutgoing(w.ana, { id: 'x', peerInboxId: () => new Promise(() => {}) }, 'secreto').catch((e) => e.message);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await send).toContain('not known yet');
  });
});

describe('with the switch off, as today', () => {
  it('whoever sends messages of the layer gets nothing done: nothing is asked, worked out or kept', async () => {
    const w = world(); { const br = await load(); await on(br, w); await send(br, w, 'uno'); }
    const br = await load(false);
    const asked = vi.fn(async () => [...w.history]), opened = vi.spyOn(indexedDB, 'open'), key = vi.spyOn(crypto.subtle, 'importKey');
    for (const d of w.bea.dms) d.messages = asked;
    w.bea.conversations.getConversationById = asked;
    const fakes = Array.from({ length: 200 }, (_, i) => ({ ...w.history.at(-1), id: `f${i}`, content: JSON.stringify({ ...JSON.parse(w.history.at(-1).content), epoch: i + 1 }) }));
    const shown = await br.pqTransformList(w.bea, [...w.history, ...fakes, w.msg(w.A, 'normal')]);
    expect(shown.at(-1)!.content).toBe('normal');
    for (const m of shown.slice(0, -1)) expect(m).toMatchObject({ pqUnavailable: 'no-session' });
    expect(shown).toHaveLength(202); // the prekeys and the session are not shown
    expect([asked.mock.calls.length, opened.mock.calls.length, key.mock.calls.length]).toEqual([0, 0, 0]);
  });
});

describe('what was deleted is gone', () => {
  it('a chat that is cleared, and one\'s own message whose id came late', async () => {
    const br = await load(); const w = world(); await on(br, w); const { sent } = await send(br, w, 'borra esto');
    await br.pqTransformList(w.bea, w.history);
    vi.stubGlobal('window', globalThis);
    const { ChatDatabase } = await import('@/lib/chat/indexeddb');
    const { createPqStore, forgetPqTexts } = await import('@/lib/chat/pq-store');
    const db = new ChatDatabase();
    await db.saveMessages([{ id: sent.id, conversationId: 'dm-0xpeer', content: 'borra esto', sentAtNs: 1 }]);
    await db.clearConversation('dm-0xpeer');
    for (const who of [w.A, w.B]) await vi.waitFor(async () => expect(await createPqStore(who).getPlain(w.pair, sent.id)).toBe(''));
    expect(await texts(br, w.bea, w.history)).toEqual([]);
    // The tab was closed before the message had its id: it is read back from the conversation, and then deleted.
    const out = await br.pqOutgoing(w.ana, w.ana.dms[0], 'sin id');
    const m = w.msg(w.A, out.content);
    expect((await br.pqTransform(w.ana, m))!.content).toBe('sin id');
    await forgetPqTexts([m.id]);
    expect(await br.pqTransform(w.ana, m)).toBeNull();
    // One by one, too.
    await send(br, w, 'otro'); const last = w.history.at(-1);
    await br.pqTransformList(w.bea, w.history);
    await db.deleteMessages([last.id]);
    await vi.waitFor(async () => expect(await createPqStore(w.B).getPlain(w.pair, last.id)).toBe(''));
    vi.unstubAllGlobals();
  });
});

describe('every place that reads messages from XMTP goes through the layer', () => {
  it('in the client and in the chat', () => {
    const client = readFileSync('lib/xmtp/client.ts', 'utf8');
    // The scan of the chat list: hidden chats, the last message, and the ones before it.
    expect(client).toContain('const shown = await pqTransformList(client, msgs);');
    expect(client).toContain('last = await pqTransform(client, candidate);');
    expect(client).toContain('last = (await pqTransformList(client, realMsgs)).at(-1) ?? null;');
    expect(readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).toMatch(/const rawMsgs: any\[\] = typeof d\.messages === 'function' \? await pqTransformList\(client, /);
  });
});
