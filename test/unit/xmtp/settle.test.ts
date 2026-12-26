// @vitest-environment jsdom
/**
 * A message is sent when the network has it (lib/xmtp/settle.ts). With the real SDK, two people and three devices:
 * scripts/xmtp/every-message.mjs. Here, an engine with the two faults that were seen in it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const PEER = '0x' + 'a'.repeat(40), ME = 'inbox-me', BEA = 'inbox-bea';
vi.mock('@xmtp/browser-sdk', () => ({ Client: { canMessage: async (ids: { identifier: string }[]) => new Map(ids.map((i) => [i.identifier, true])) } }));

/** Two conversations under one chat: whatever handle is asked, the engine goes to the one in use. */
function engine() {
  let n = 0, clock = Date.now();
  const net = { well: true, sending: true, out: [] as string[] };
  const messages = new Map<string, { id: string; conversationId: string; content: string; senderInboxId: string; sentAtNs: bigint; deliveryStatus: string; dead?: boolean }>();
  let inUse = 'P';
  const publish = async () => {
    const wait = [...messages.values()].filter((m) => m.conversationId === inUse && m.deliveryStatus === 'unpublished');
    let dead = false;
    for (const m of wait) {
      if (m.dead) { dead = true; continue; }
      if (!net.well || !net.sending) throw new Error('API error: api client error');
      m.deliveryStatus = 'published';
      net.out.push(m.content);
    }
    if (dead) throw new Error('Sync failed to wait for intent');
  };
  const handle = (id: string) => ({
    id, peerInboxId: async () => BEA, sync: async () => {}, publishMessages: vi.fn(publish), getDuplicateDms: async () => [],
    sendOptimistic: vi.fn(async (content: string) => { const m = { id: (++n).toString(16).padStart(32, '0'), conversationId: inUse, content, senderInboxId: ME, sentAtNs: BigInt((clock = Math.max(clock + 1, Date.now()))) * 1_000_000n, deliveryStatus: 'unpublished' }; messages.set(m.id, m); return m.id; }),
    messages: async (q?: { sentAfterNs?: bigint }) => [...messages.values()].filter((m) => !q?.sentAfterNs || m.sentAtNs > q.sentAfterNs),
  });
  const handles: Record<string, ReturnType<typeof handle>> = { P: handle('P'), Q: handle('Q') };
  const online = <T>(v: T) => { if (!net.well) throw new Error('API error: no network'); return v; };
  const client = {
    inboxId: ME,
    conversations: {
      sync: async () => online(undefined),
      getMessageById: async (id: string) => messages.get(id),
      getDmByInboxId: async () => handles[inUse],
      getDmByIdentifier: async () => online(handles[inUse]),
      newDmWithIdentifier: async () => handles[inUse],
    },
  } as any;
  return { net, messages, client, handles, use: (id: string) => { inUse = id; }, publish };
}
const load = async () => { vi.resetModules(); return { ...(await import('@/lib/xmtp/settle')), ...(await import('@/lib/xmtp/client')) }; };
beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });

describe('settle', () => {
  it('left behind in the other conversation: written again in the one in use, with a note before it', async () => {
    const { settle, MOVED_PREFIX, MOVED_EVENT, withoutMoved } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    e.use('Q');
    await e.handles.P.publishMessages(); // "done", and nothing left
    expect(e.net.out).toEqual([]);
    const heard: unknown[] = [];
    window.addEventListener(MOVED_EVENT, (ev) => heard.push((ev as CustomEvent).detail));
    const to = await settle(e.client, e.handles.P, id, () => e.publish());
    expect(e.net.out).toEqual([MOVED_PREFIX + id, 'hola', `${MOVED_PREFIX}${id}>${to}`]);
    expect(to).not.toBe(id);
    expect(heard).toEqual([{ from: id, to, by: ME }]);
    // It comes out by itself one day: nobody sees it twice.
    e.use('P'); await e.publish();
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(2);
    expect(withoutMoved([...e.messages.values()]).map((m) => m.id)).toEqual([to]);
  });

  it('given up by the engine: written again only with the network well', async () => {
    const { settle, NotPublishedError } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    e.messages.get(id)!.dead = true;
    e.net.well = false;
    await expect(settle(e.client, e.handles.P, id, () => e.publish())).rejects.toMatchObject({ name: 'NotPublishedError', id });
    expect(e.messages.size).toBe(1); // nothing written again without network
    e.net.well = true;
    const to = await settle(e.client, e.handles.P, id, () => e.publish());
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
    expect(e.messages.get(to)!.deliveryStatus).toBe('published');
    expect(NotPublishedError).toBeDefined();
  });

  it('only late: it goes with the next publish, and is not written again', async () => {
    const { settle } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    expect(await settle(e.client, e.handles.P, id, () => e.publish())).toBe(id);
    expect(e.net.out).toEqual(['hola']);
  });

  it('asked twice at once, and again with the old id: written once', async () => {
    const { settle } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    e.use('Q');
    const [a, b] = await Promise.all([settle(e.client, e.handles.P, id, () => e.publish()), settle(e.client, e.handles.P, id, () => e.publish())]);
    expect(a).toBe(b);
    expect(await settle(e.client, e.handles.P, id, () => e.publish())).toBe(a);
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
  });

  it('cut again after writing it: the next try goes on from there', async () => {
    const { settle } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    e.use('Q');
    let n = 0; // The note goes out; then the connection is cut.
    const err: any = await settle(e.client, e.handles.P, id, async () => { if (++n > 1) e.net.well = false; await e.publish(); }).catch((x) => x);
    expect(err.name).toBe('NotPublishedError');
    expect(err.id).not.toBe(id);
    e.net.well = true;
    expect(await settle(e.client, e.handles.P, err.id, () => e.publish())).toBe(err.id);
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
  });

  it('messages can be read and not sent: six hours of tries leave no copy, and a few notes', async () => {
    vi.useFakeTimers();
    const { settle, MOVED_PREFIX } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    e.use('Q'); e.net.sending = false;
    for (let i = 0; i < 6 * 120; i++) {
      await expect(settle(e.client, e.handles.P, id, () => e.publish())).rejects.toMatchObject({ id });
      await vi.advanceTimersByTimeAsync(30_000);
    }
    const all = [...e.messages.values()].map((m) => m.content);
    expect(all.filter((c) => c === 'hola')).toHaveLength(1);
    expect(all.filter((c) => c.startsWith(MOVED_PREFIX)).length).toBeLessThanOrEqual(12);
    e.net.sending = true;
    await settle(e.client, e.handles.P, id, () => e.publish());
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
  });

  it('the app is closed after writing it again: the next time it goes on with that copy', async () => {
    let s = await load(); const e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    e.use('Q');
    const to = await s.settle(e.client, e.handles.P, id, () => e.publish());
    s = await load();
    const heard: unknown[] = [];
    window.addEventListener(s.MOVED_EVENT, (ev) => heard.push((ev as CustomEvent).detail));
    expect(await s.settle(e.client, e.handles.P, id, () => e.publish())).toBe(to);
    expect(heard).toEqual([{ from: id, to, by: ME }]);
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
  });

  it('sealed by the post-quantum layer: not written again, it waits where it is', async () => {
    const { settle } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('{"type":"hl.pq","version":2,"x":1}');
    e.use('Q');
    await expect(settle(e.client, e.handles.P, id, () => e.publish())).rejects.toMatchObject({ name: 'NotPublishedError', id });
    expect(e.messages.size).toBe(1);
  });

  it('the same words written again by the person are never taken for the copy', async () => {
    const { settle } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('ok');
    e.use('Q'); e.net.sending = false;
    await expect(settle(e.client, e.handles.P, id, () => e.publish())).rejects.toMatchObject({ id });
    await e.handles.Q.sendOptimistic('ok'); // the person writes "ok" again
    e.net.sending = true;
    await settle(e.client, e.handles.P, id, () => e.publish());
    expect(e.net.out.filter((c) => c === 'ok')).toHaveLength(2);
  });

  it('without the list of what follows it, nothing is written again', async () => {
    const { settle } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('secreto');
    e.use('Q');
    await e.handles.Q.sendOptimistic(`__REVOKE__${id}`);
    e.handles.Q.messages = async () => { throw new Error('busy'); };
    await expect(settle(e.client, e.handles.P, id, () => e.publish())).rejects.toMatchObject({ name: 'NotPublishedError', id });
    expect([...e.messages.values()].filter((m) => m.content === 'secreto')).toHaveLength(1);
  });

  it('three days of reading and not sending leave three notes; once something else goes out, it goes too', async () => {
    vi.useFakeTimers();
    const { settle, MOVED_PREFIX } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('hola');
    e.use('Q'); e.net.sending = false;
    // A note that cannot get out is given up on, as the engine does.
    e.handles.Q.sendOptimistic.mockImplementation(async (c: string) => { const n = await e.handles.P.sendOptimistic.getMockImplementation()!(c); if (!e.net.sending) e.messages.get(n)!.dead = true; e.messages.get(n)!.conversationId = 'Q'; return n; });
    for (let i = 0; i < 3 * 24 * 120; i += 10) {
      await settle(e.client, e.handles.P, id, () => e.publish()).catch(() => undefined);
      await vi.advanceTimersByTimeAsync(300_000);
    }
    const notes = () => [...e.messages.values()].filter((m) => m.content.startsWith(MOVED_PREFIX)).length;
    expect(notes()).toBeLessThanOrEqual(3);
    e.net.sending = true;
    await e.handles.Q.sendOptimistic('__READ__' + 'ab'.repeat(16)); await e.publish().catch(() => undefined); // a receipt goes out: sending works
    await settle(e.client, e.handles.P, id, () => e.publish());
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
    expect(notes()).toBeLessThanOrEqual(5);
  });

  it('deleted for everyone before it could leave: it does not come back', async () => {
    const { settle } = await load(), e = engine();
    const id = await e.handles.P.sendOptimistic('secreto');
    e.use('Q');
    await e.handles.Q.sendOptimistic(`__REVOKE__${id}`);
    expect(await settle(e.client, e.handles.P, id, () => e.publish())).toBe(id);
    expect(e.net.out).not.toContain('secreto');
    // Only by whoever wrote it.
    const other = await e.handles.P.sendOptimistic('hola');
    e.messages.get(other)!.conversationId = 'P';
    const r = await e.handles.Q.sendOptimistic(`__REVOKE__${other}`); e.messages.get(r)!.senderInboxId = BEA;
    await settle(e.client, e.handles.P, other, () => e.publish());
    expect(e.net.out).toContain('hola');
  });
});

describe('two that are the same', () => {
  const X = 'ab'.repeat(16), Y = 'cd'.repeat(16), Z = 'ef'.repeat(16);
  const by = (senderInboxId: string) => (id: string, content: string) => ({ id, senderInboxId, content });
  const bea = by(BEA), me = by(ME);
  const ids = (l: { id: string }[]) => l.map((m) => m.id);
  const listen = (event: string) => { const heard: any[] = []; window.addEventListener(event, (e) => heard.push((e as CustomEvent).detail)); return heard; };

  it('one is shown, the last one, wherever the first is in the list', async () => {
    const { withoutMoved, MOVED_PREFIX, MOVED_EVENT } = await load(), heard = listen(MOVED_EVENT);
    const list = [bea(X, 'hola'), bea('n1', MOVED_PREFIX + X), bea(Y, 'hola'), bea('n2', `${MOVED_PREFIX}${X}>${Y}`)];
    for (const l of [list, [...list].reverse(), list, list]) expect(ids(withoutMoved(l))).toEqual([Y]);
    expect(heard).toEqual([{ from: X, to: Y, by: BEA }]); // the screen is told once
    // The first one comes later, alone.
    expect(withoutMoved([bea(X, 'hola')])).toEqual([]);
    // Twice in a row.
    expect(ids(withoutMoved([...list, bea(Z, 'hola'), bea('n3', `${MOVED_PREFIX}${Y}>${Z}`)]))).toEqual([Z]);
    const nothing = [bea(Z, 'otra cosa')];
    expect(withoutMoved(nothing)).toBe(nothing);
  });

  it('a note cannot make anything else go away', async () => {
    const { withoutMoved, movedView, MOVED_PREFIX, MOVED_EVENT } = await load(), heard = listen(MOVED_EVENT);
    const mine = me(X, 'te pago mañana');
    for (const extra of [
      [bea('n', MOVED_PREFIX + X)],                                                          // of another person
      [bea(Y, 'te pago mañana'), bea('n', `${MOVED_PREFIX}${X}>${Y}`)],                       // with a copy of what they say
      [me('n', MOVED_PREFIX + X)],                                                           // mine, and there is no copy
      [me('n', `${MOVED_PREFIX}${X}>${Y}`)],                                                 // a copy that is not here
      [me(Y, 'no te pago'), me('n', `${MOVED_PREFIX}${X}>${Y}`)],                            // that says something else
    ]) {
      const { withoutMoved: fresh } = await load();
      const shown = fresh([mine, ...extra]);
      expect(shown).toContainEqual(mine);
      expect(shown.some((m) => m.content.startsWith(MOVED_PREFIX))).toBe(false);
    }
    // Two that send one to the other.
    const loop = [bea(Y, 'a'), bea(Z, 'a'), bea('n1', `${MOVED_PREFIX}${Y}>${Z}`), bea('n2', `${MOVED_PREFIX}${Z}>${Y}`)];
    expect(ids(withoutMoved(loop))).toEqual([Y, Z]);
    for (const m of loop.slice(0, 2)) expect(movedView(m)).toEqual(m);
    expect(heard).toEqual([]);
  });

  it('one by one, as they come: the same', async () => {
    const { movedView, MOVED_PREFIX } = await load();
    expect(movedView(bea(Y, 'hola'))).toMatchObject({ id: Y });
    expect(movedView(bea('n', `${MOVED_PREFIX}${X}>${Y}`))).toBeNull();
    expect(movedView(bea(X, 'hola'))).toBeNull();
    expect(movedView(me(X, 'hola'))).toMatchObject({ id: X }); // same id, somebody else
    expect(movedView(bea(X, 'adiós'))).toMatchObject({ id: X });
  });

  it('what is said of the first counts for the copy, whoever says it; and still counts only as it counted', async () => {
    const { withoutMoved, movedView, MOVED_PREFIX } = await load();
    const list = [bea(Y, 'hola'), bea('n', `${MOVED_PREFIX}${X}>${Y}`), bea('e', `__EDIT__${X}__::hola!`), bea('r', `__REVOKE__${X}`), me('w', `__REVOKE__${X}`), bea('t', `hola ${X}`)];
    expect(withoutMoved(list).map((m) => m.content)).toEqual(['hola', `__EDIT__${Y}__::hola!`, `__REVOKE__${Y}`, `__REVOKE__${Y}`, `hola ${X}`]); // the second is mine: mayRevoke still refuses it
    expect(movedView(bea('p', `__REACT__${X}__::👍`))!.content).toBe(`__REACT__${Y}__::👍`);
    expect(list[2].content).toBe(`__EDIT__${X}__::hola!`); // what the engine gave is not written on
  });

  it('a note that names a copy that is not there does not borrow what an earlier one said (the second reading of 26 Dec)', async () => {
    const W = '12'.repeat(16);
    for (const order of ['as they came', 'newest first']) {
      const { withoutMoved, MOVED_PREFIX, MOVED_EVENT } = await load(), heard = listen(MOVED_EVENT);
      const { moveStored } = await import('@/lib/chat/moved-message');
      const { isHidden, markRevoked } = await import('@/lib/chat/deleted-messages');
      localStorage.clear();
      markRevoked(X); // Bea deleted X for everyone: allowed, it is hers
      const mine = me(Z, 'te debo 20');
      let list = [mine, bea(X, 'hola'), bea(Y, 'hola'), bea('n1', `${MOVED_PREFIX}${X}>${Z}`), bea('n2', `${MOVED_PREFIX}${X}>${Y}`), bea('n3', `${MOVED_PREFIX}${X}>${Z}`), bea('n4', `${MOVED_PREFIX}${W}>${Z}`)];
      if (order === 'newest first') list = list.reverse();
      const shown = withoutMoved(list);
      expect(shown, order).toContainEqual(mine);
      expect(heard.every((h) => h.to !== Z), order).toBe(true);
      // And even if somebody asked, what is stored of mine does not become hers.
      const rows = new Map<string, any>([[X, { id: X, content: 'hola', senderInboxId: BEA }], [Z, { id: Z, content: 'te debo 20', senderInboxId: ME }]]);
      const db = { getMessage: async (i: string) => rows.get(i) ?? null, saveMessages: async (l: any[]) => { for (const m of l) rows.set(m.id, m); }, deleteMessages: async (l: string[]) => { for (const i of l) rows.delete(i); } };
      await moveStored(db, X, Z, BEA);
      expect(rows.get(Z)).toEqual({ id: Z, content: 'te debo 20', senderInboxId: ME });
      expect(isHidden(null, Z)).toBe(false);
    }
  });

  it('as they come, a first one already on the screen is taken off when its copy and the note arrive', async () => {
    const { movedView, MOVED_PREFIX, MOVED_EVENT } = await load(), heard = listen(MOVED_EVENT);
    expect(movedView(bea(X, 'hola'))).toMatchObject({ id: X });
    expect(movedView(bea(Y, 'hola'))).toMatchObject({ id: Y });
    expect(movedView(bea('n', `${MOVED_PREFIX}${X}>${Y}`))).toBeNull();
    expect(heard).toEqual([{ from: X, to: Y, by: BEA }]);
    // A note before its copy waits for it.
    expect(movedView(bea('m', `${MOVED_PREFIX}${Y}>${Z}`))).toBeNull();
    expect(movedView(bea(Z, 'hola'))).toMatchObject({ id: Z });
    expect(heard).toEqual([{ from: X, to: Y, by: BEA }, { from: Y, to: Z, by: BEA }]);
    // Not of somebody else, and not if the copy says something else.
    expect(movedView(me('q', `${MOVED_PREFIX}${Z}>${'ab'.repeat(15)}cd`))).toBeNull();
    expect(heard).toHaveLength(2);
  });

  it('a chain longer than can be followed hides nothing', async () => {
    const { withoutMoved, MOVED_PREFIX } = await load();
    const id = (n: number) => (n + 1).toString(16).padStart(32, '0');
    const list = Array.from({ length: 9 }, (_, i) => bea(id(i), 'a'));
    for (let i = 0; i < 9; i++) list.push(bea(`n${i}`, `${MOVED_PREFIX}${id(i)}>${id((i + 1) % 9)}`));
    expect(withoutMoved(list)).toHaveLength(9);
  });

  it('what a disappearing message says of the first counts for the copy too', async () => {
    const { withoutMoved, MOVED_PREFIX } = await load();
    const out = withoutMoved([bea(Y, 'hola'), bea('n', `${MOVED_PREFIX}${X}>${Y}`), bea('r', `__BURN_60__::__REPLY__${X}__SNIPPET__hola__::vale`), bea('e', `__BURN_60__::__BURN_5__::__EDIT__${X}__::hola!`)]);
    expect(out.map((m) => m.content)).toEqual(['hola', `__BURN_60__::__REPLY__${Y}__SNIPPET__hola__::vale`, `__BURN_60__::__BURN_5__::__EDIT__${Y}__::hola!`]);
  });

  it('the first note that is checked stays, and what others say of the first counts for the copy', async () => {
    const { withoutMoved, MOVED_PREFIX, MOVED_EVENT } = await load(), heard = listen(MOVED_EVENT);
    const list = [bea(Y, 'hola'), bea(Z, 'hola'), bea('n1', `${MOVED_PREFIX}${X}>${Y}`), bea('n2', `${MOVED_PREFIX}${X}>${Z}`), me('r', `__REACT__${X}__::👍`), me('d', `__READ__${X}`)];
    expect(withoutMoved(list).map((m) => m.content)).toEqual(['hola', 'hola', `__REACT__${Y}__::👍`, `__READ__${Y}`]);
    expect(withoutMoved([bea(X, 'hola')])).toEqual([]);
    expect(heard).toEqual([{ from: X, to: Y, by: BEA }]);
  });

  it('every reading of a chat passes through here', async () => {
    vi.resetModules();
    const { pqTransform, pqTransformList } = await import('@/lib/xmtp/pq-bridge'), { MOVED_PREFIX } = await import('@/lib/xmtp/settle');
    const list = [bea(X, 'hola'), bea(Y, 'hola'), bea('n', `${MOVED_PREFIX}${X}>${Y}`)];
    expect(ids(await pqTransformList({ inboxId: ME } as any, list))).toEqual([Y]);
    expect(await pqTransform({ inboxId: ME } as any, list[2])).toBeNull();
    expect(await pqTransform({ inboxId: ME } as any, list[0])).toBeNull();
    expect((await pqTransform({ inboxId: ME } as any, bea('r', `__REVOKE__${X}`)))!.content).toBe(`__REVOKE__${Y}`);
  });

  it('is never shown, by this version or the ones before, and a strange one does nothing', async () => {
    const { movedView, withoutMoved, MOVED_PREFIX } = await load();
    const { isControlContent } = await import('@/lib/xmtp/message-kind');
    expect(isControlContent(MOVED_PREFIX + X)).toBe(true);
    for (const bad of ['', '<b>', 'x'.repeat(400), '../..', `${X}>`, `>${X}`, `${X}>${X}`, `${X}>${Y}>${Z}`]) {
      expect(movedView(bea('n', MOVED_PREFIX + bad))).toBeNull();
      expect(withoutMoved([bea(X, 'hola'), bea('n', MOVED_PREFIX + bad)])).toEqual([bea(X, 'hola')]);
    }
    const list = [{ id: 'a', content: 'hola' }];
    expect(withoutMoved(list)).toBe(list);
  });

  it('thousands of notes, read again and again: nothing is written on the device, and it does not take long', async () => {
    const { withoutMoved, MOVED_PREFIX, MOVED_EVENT } = await load(), heard = listen(MOVED_EVENT);
    const kept = vi.spyOn(Storage.prototype, 'setItem');
    const id = (n: number) => n.toString(16).padStart(32, '0');
    const list = Array.from({ length: 5_000 }, (_, i) => bea(id(i), `${MOVED_PREFIX}${id(i + 10_000)}>${id(i + 20_000)}`));
    const t = performance.now();
    for (let i = 0; i < 10; i++) expect(withoutMoved(list)).toEqual([]);
    expect(performance.now() - t).toBeLessThan(2_000);
    expect([kept.mock.calls.length, heard.length]).toEqual([0, 0]);
    kept.mockRestore();
  });

  it('what this device keeps changes only for messages of whoever wrote both', async () => {
    const { moveStored } = await import('@/lib/chat/moved-message');
    const { isHidden, markRevoked } = await import('@/lib/chat/deleted-messages');
    localStorage.clear();
    const db = (rows: Map<string, any>) => ({ getMessage: async (i: string) => rows.get(i) ?? null, saveMessages: async (l: any[]) => { for (const m of l) rows.set(m.id, m); }, deleteMessages: async (l: string[]) => { for (const i of l) rows.delete(i); } });
    for (const [first, copy] of [[{ senderInboxId: ME, content: 'hola' }, null], [{ senderInboxId: BEA, content: 'hola' }, { senderInboxId: ME, content: 'hola' }]] as const) {
      const rows = new Map<string, any>([[X, { id: X, ...first }], ...(copy ? [[Y, { id: Y, ...copy }] as [string, any]] : [])]);
      const before = JSON.stringify([...rows]);
      await moveStored(db(rows), X, Y, BEA);
      expect(JSON.stringify([...rows])).toBe(before);
    }
    // Deleted for everyone is not "deleted for me": the copy is still shown, and her deletion counts for it by its own way.
    markRevoked(X);
    const rows = new Map<string, any>([[X, { id: X, senderInboxId: BEA, content: 'hola' }], [Y, { id: Y, senderInboxId: BEA, content: 'hola' }]]);
    await moveStored(db(rows), X, Y, BEA);
    expect([rows.has(X), isHidden(null, Y)]).toEqual([false, false]);
  });

  it('what this device keeps follows it, with what was done to it', async () => {
    const { moveStored } = await import('@/lib/chat/moved-message');
    const { isHidden, markDeletedForMe } = await import('@/lib/chat/deleted-messages');
    const rows = new Map<string, any>();
    const db = { getMessage: async (i: string) => rows.get(i) ?? null, saveMessages: async (l: any[]) => { for (const m of l) rows.set(m.id, m); }, deleteMessages: async (l: string[]) => { for (const i of l) rows.delete(i); } };
    rows.set(X, { id: X, content: 'hola!', edited: true, reactions: { '👍': ['a'] }, status: 'sending', sentAtNs: 1 });
    await moveStored(db, X, Y, BEA);
    expect([...rows.values()]).toEqual([{ id: Y, content: 'hola!', edited: true, reactions: { '👍': ['a'] }, status: 'sending', sentAtNs: 1 }]);
    rows.set(X, { id: X, content: 'hola', status: 'sending', sentAtNs: 1 }); rows.set(Y, { id: Y, content: 'hola', status: 'sent', sentAtNs: 5 });
    await moveStored(db, X, Y, BEA);
    expect([...rows.values()]).toEqual([{ id: Y, content: 'hola', status: 'sent', sentAtNs: 5 }]);
    // Not here: nothing is made up. And what could not be kept is not deleted.
    await moveStored(db, X, Z, BEA); expect(rows.has(Z)).toBe(false);
    rows.set(X, { id: X, content: 'hola' });
    await expect(moveStored({ ...db, saveMessages: async () => { throw new Error('full'); } }, X, Z, BEA)).rejects.toThrow('full');
    expect(rows.has(X)).toBe(true);
    // "Delete for me" of the first is of the copy too.
    markDeletedForMe(null, X);
    await moveStored(db, X, Y, BEA);
    expect(isHidden(null, Y)).toBe(true);
  });
});

describe('sending and the outbox', () => {
  it('what the engine calls done and is not out keeps waiting, and goes out by itself when the network is back', async () => {
    vi.useFakeTimers();
    const { sendMessage, waitsToPublish } = await load(), e = engine();
    const send = e.handles.P.sendOptimistic;
    // It is written in P, and P stops being the one in use just then.
    send.mockImplementationOnce(async (c: string) => { const id = await send.getMockImplementation()!(c); e.use('Q'); e.net.well = false; return id; });
    const p = sendMessage(e.client, PEER, 'hola');
    await vi.advanceTimersByTimeAsync(12_000);
    await p;
    expect(waitsToPublish(e.client, PEER)).toBe(true);
    expect(e.net.out).toEqual([]);
    e.net.well = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
    expect(waitsToPublish(e.client, PEER)).toBe(false);
  });

  it('a call that did not go out is not written again when the network is back: it would ring late', async () => {
    vi.useFakeTimers();
    const { sendMessage } = await load(), e = engine();
    const send = e.handles.P.sendOptimistic, real = send.getMockImplementation()!;
    send.mockImplementationOnce(async (c: string) => { const id = await real(c); e.messages.get(id)!.dead = true; e.net.well = false; return id; });
    const p = sendMessage(e.client, PEER, '__CALL_OFFER__::audio::x');
    await vi.advanceTimersByTimeAsync(15_000);
    await p.catch(() => undefined);
    e.net.well = true;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(e.net.out).toEqual([]);
  });

  it('a message that is out is not held back because the engine gave up on another one', async () => {
    const { sendMessage, waitsToPublish } = await load(), e = engine();
    const dead = await e.handles.P.sendOptimistic('perdido'); e.messages.get(dead)!.dead = true;
    await sendMessage(e.client, PEER, 'hola');
    expect(e.net.out).toEqual(['hola']);
    expect(waitsToPublish(e.client, PEER)).toBe(false);
  });

  it('a message given up does not keep the chat waiting for ever, and a receipt that has not left waits for the network', async () => {
    vi.useFakeTimers();
    const { sendMessage, waitsToPublish } = await load(), e = engine();
    const dead = await e.handles.P.sendOptimistic('perdido'); e.messages.get(dead)!.dead = true;
    e.net.well = false;
    const p = sendMessage(e.client, PEER, '__READ__' + 'ab'.repeat(16));
    await vi.advanceTimersByTimeAsync(20_000);
    await p.catch(() => undefined);
    expect(waitsToPublish(e.client, PEER)).toBe(true); // without network: it is tried again
    e.net.well = true;
    await vi.advanceTimersByTimeAsync(40_000);
    expect(e.net.out).toEqual(['__READ__' + 'ab'.repeat(16)]);
    expect(waitsToPublish(e.client, PEER)).toBe(false);
  });

  it.each(['by itself', 'with the network back', 'both at once'])('one that fails while the ones before it are going out is not forgotten: %s', async (how) => {
    vi.useFakeTimers();
    const { sendMessage, waitsToPublish, flushPendingPublishes } = await load(), e = engine();
    // "uno" is left behind in P, with Q in use, and the network is bad.
    const send = e.handles.P.sendOptimistic, real = send.getMockImplementation()!;
    send.mockImplementationOnce(async (c: string) => { const id = await real(c); e.use('Q'); e.net.well = false; return id; });
    const a = sendMessage(e.client, PEER, 'uno'); await vi.advanceTimersByTimeAsync(12_000); await a;
    // The network is back, slowly: while it is being asked for "uno", "dos" fails.
    let open!: () => void; const gate = new Promise<void>((r) => { open = r; });
    const sync = e.client.conversations.sync;
    e.client.conversations.sync = async () => { await gate; return sync(); };
    e.net.well = true;
    const flushed: Promise<unknown>[] = [];
    if (how === 'with the network back') flushed.push(flushPendingPublishes());
    await vi.advanceTimersByTimeAsync(4_000);
    if (how === 'both at once') flushed.push(flushPendingPublishes());
    await vi.advanceTimersByTimeAsync(1);
    e.net.sending = false;
    // It is left behind too: nothing that is published for another one takes it along.
    for (const h of Object.values(e.handles)) h.publishMessages.mockImplementation(async () => { if (!e.net.sending) throw new Error('API error'); return e.publish(); });
    for (const h of Object.values(e.handles)) h.sendOptimistic.mockImplementation(async (c: string) => { const id = await real(c); if (c === 'dos' && [...e.messages.values()].filter((m) => m.content === 'dos').length === 1) e.messages.get(id)!.conversationId = 'P'; return id; });
    const b = sendMessage(e.client, PEER, 'dos'); await vi.advanceTimersByTimeAsync(500); await b;
    e.net.sending = true; open();
    await vi.advanceTimersByTimeAsync(120_000);
    await Promise.all(flushed);
    expect(e.net.out.filter((c) => c === 'uno' || c === 'dos').sort()).toEqual(['dos', 'uno']);
    expect(waitsToPublish(e.client, PEER)).toBe(false);
  });

  it('one that gave up is not forgotten when a later one goes out (the second reading of 26 Dec)', async () => {
    vi.useFakeTimers();
    const { sendMessage, waitsToPublish, undeliveredCount } = await load(), e = engine();
    const send = e.handles.P.sendOptimistic, real = send.getMockImplementation()!;
    send.mockImplementationOnce(async (c: string) => { const id = await real(c); e.use('Q'); e.net.sending = false; return id; });
    const a = sendMessage(e.client, PEER, 'uno'); await vi.advanceTimersByTimeAsync(15_000); await a;
    for (const h of Object.values(e.handles)) h.publishMessages.mockImplementation(async () => { if (!e.net.sending) throw new Error('API error'); return e.publish(); });
    await vi.advanceTimersByTimeAsync(45 * 60_000);
    expect(undeliveredCount()).toBe(1);
    // Sending works again, and "dos" goes out after one failed try.
    e.net.sending = true;
    let once = true;
    e.handles.Q.publishMessages.mockImplementation(async () => { if (once) { once = false; throw new Error('API error'); } return e.publish(); });
    const b = sendMessage(e.client, PEER, 'dos'); await vi.advanceTimersByTimeAsync(15_000); await b;
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(e.net.out.filter((c) => c === 'uno' || c === 'dos').sort()).toEqual(['dos', 'uno']);
    expect([undeliveredCount(), waitsToPublish(e.client, PEER)]).toEqual([0, false]);
  });

  it('what names a message that was written again is found as it was written', async () => {
    const { finishSent, settle } = await load(), e = engine(), at = Date.now();
    const id = await e.handles.P.sendOptimistic('hola');
    e.use('Q');
    await settle(e.client, e.handles.P, id, () => e.publish());
    await e.handles.Q.sendOptimistic(`__EDIT__${id}__::hola!`);
    expect(await finishSent(e.client, PEER, `__EDIT__${id}__::hola!`, at, new Set())).toBe(true);
  });

  it('the outbox: found and out, found and moved, never written, and not known', async () => {
    const { finishSent } = await load(), e = engine(), at = Date.now();
    expect(await finishSent(e.client, PEER, 'hola', at, new Set())).toBe(false);
    await e.handles.P.sendOptimistic('hola');
    e.net.well = false;
    // Without network it is not "no": it was sent a second time then.
    await expect(finishSent(e.client, PEER, 'hola', at, new Set())).rejects.toThrow('no network');
    e.net.well = true;
    e.use('Q');
    expect(await finishSent(e.client, PEER, 'hola', at, new Set())).toBe(true);
    expect(await finishSent(e.client, PEER, 'hola', at, new Set())).toBe(true);
    expect(e.net.out.filter((c) => c === 'hola')).toHaveLength(1);
    // However many messages came after it.
    for (let i = 0; i < 150; i++) await e.handles.Q.sendOptimistic(`otro ${i}`);
    expect(await finishSent(e.client, PEER, 'hola', at, new Set())).toBe(true);
  });

  it('closed just as it left: what only the network has is found, and not sent again (C1-015)', async () => {
    const { outboxPass } = await load(), e = engine(), at = Date.now();
    const id = await e.handles.P.sendOptimistic('ok');
    await e.publish();
    // The device did not write it down: it comes back with the next sync.
    const kept = e.messages.get(id)!; e.messages.delete(id);
    e.handles.P.sync = async () => { e.messages.set(id, kept); };
    const pass = outboxPass(e.client, PEER, (send) => send());
    expect(await pass.alreadySent(PEER, 'ok', at)).toBe(true);
    expect(e.net.out.filter((c) => c === 'ok')).toHaveLength(1);
    // Without network it cannot be known.
    e.handles.P.sync = async () => { throw new Error('API error: no network'); };
    await expect(outboxPass(e.client, PEER, (send) => send()).alreadySent(PEER, 'ok', at)).rejects.toThrow();
  });

  it('the same words twice in the outbox, one written and moved: the other one is still sent', async () => {
    const { outboxPass, settle } = await load(), e = engine(), at = Date.now();
    const id = await e.handles.P.sendOptimistic('ok');
    e.use('Q');
    await settle(e.client, e.handles.P, id, () => e.publish());
    const pass = outboxPass(e.client, PEER, (send) => send());
    expect(await pass.alreadySent(PEER, 'ok', at)).toBe(true);
    expect(await pass.alreadySent(PEER, 'ok', at)).toBe(false);
  });

  it('the same words twice in the outbox: both go out once, whatever had happened to them', async () => {
    const at = Date.now();
    for (const had of ['nothing', 'the first left behind', 'both left behind', 'the second is sent while the pass is under way'] as const) {
      const { outboxPass, sendMessage } = await load(), e = engine();
      const pass = outboxPass(e.client, PEER, (send) => send());
      if (had.includes('first') || had.includes('both')) await e.handles.P.sendOptimistic('ok');
      if (had.includes('both')) await e.handles.P.sendOptimistic('ok');
      if (had.includes('left behind')) e.use('Q');
      for (const i of [0, 1]) {
        if (i === 1 && had.includes('under way')) await sendMessage(e.client, PEER, 'ok');
        if (!(await pass.alreadySent(PEER, 'ok', at))) await pass.send(PEER, 'ok');
      }
      expect(e.net.out.filter((c) => c === 'ok'), had).toHaveLength(2);
    }
  });

  it('one that had to be written again during the pass is not taken for the next one', async () => {
    const { outboxPass, settle } = await load(), e = engine(), at = Date.now();
    const pass = outboxPass(e.client, PEER, (send) => send());
    expect(await pass.alreadySent(PEER, 'ok', at)).toBe(false);
    const id = (await pass.send(PEER, 'ok'))!;
    // The engine says now that it had not gone out, and the retry of the page writes it again.
    e.messages.get(id)!.deliveryStatus = 'failed'; e.net.out.length = 0;
    await settle(e.client, e.handles.P, id, () => e.publish());
    expect(await pass.alreadySent(PEER, 'ok', at)).toBe(false);
  });
});
