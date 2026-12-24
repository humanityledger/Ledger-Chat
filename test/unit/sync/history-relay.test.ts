/**
 * History relay between a person's own devices (23 Dec 2026, lib/sync/history-relay.ts): the phone
 * showed one message and the computer the whole chat, because a device added to a conversation later
 * cannot decrypt what was sent before (MLS forward secrecy) and SDK 5.2 has no native history sync.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEVHIST_CAP_PREFIX,
  DEVHIST_REQ_PREFIX,
  MAX_CHUNK_BYTES,
  decodeCapsule,
  decodeRequest,
  encodeCapsules,
  encodeRequest,
  isDevHistContent,
  sanitizeRecord,
  selectRecords,
  type RelayRecord,
} from '@/lib/sync/history-relay';
import { ANSWERS_PER_WINDOW, HistoryRelay, MAX_REQUESTS, RESEND_AFTER_MS, RETRY_AFTER_MS, type HistoryRelayDeps, type HistoryRelayedDetail } from '@/lib/sync/history-relay-runtime';
import { SYNC_CODES } from '@/lib/sync/telemetry-codes';

const NOW = Date.UTC(2026, 11, 23, 9, 0, 0);
const ME = '0x' + 'a'.repeat(40);
const PEER = '0x' + 'b'.repeat(40);
const OTHER = '0x' + 'c'.repeat(40);
const SELF_INBOX = '1'.repeat(64);
const PEER_INBOX = '2'.repeat(64);
const GROUP = 'f'.repeat(32);
const RID = '0123456789abcdef0123456789abcdef';
const bytes = (s: string) => new TextEncoder().encode(s).length;

let n = 0;
function rec(over: Partial<RelayRecord> & Record<string, unknown> = {}): Record<string, unknown> {
  n += 1;
  return {
    id: `${'e'.repeat(60)}${String(n).padStart(4, '0')}`,
    conversationId: `dm-${PEER}`,
    senderAddress: PEER,
    senderInboxId: PEER_INBOX,
    content: `hello ${n}`,
    sentAtNs: NOW - 60_000 * (1000 - n),
    status: 'delivered',
    isMe: false,
    ...over,
  };
}

describe('protocol: requests and records', () => {
  it('a request goes and comes back; anything malformed is dropped', () => {
    const t = encodeRequest({ rid: RID, inst: 'ab'.repeat(16), at: NOW });
    expect(t.startsWith(DEVHIST_REQ_PREFIX)).toBe(true);
    expect(isDevHistContent(t)).toBe(true);
    expect(decodeRequest(t)).toEqual({ rid: RID, inst: 'ab'.repeat(16), at: NOW });
    expect(decodeRequest(DEVHIST_REQ_PREFIX + JSON.stringify({ v: 2, rid: RID, inst: 'ab'.repeat(16), at: NOW }))).toBeNull();
    expect(decodeRequest(DEVHIST_REQ_PREFIX + JSON.stringify({ v: 1, rid: 'xyz', inst: 'ab'.repeat(16), at: NOW }))).toBeNull();
    expect(decodeRequest(DEVHIST_REQ_PREFIX + 'not json')).toBeNull();
    expect(decodeRequest(DEVHIST_REQ_PREFIX + 'x'.repeat(2000))).toBeNull();
    expect(isDevHistContent('__HLSYNC1__{}')).toBe(false);
  });

  it('a record travels with known fields only, checked one by one', () => {
    const ok = sanitizeRecord({ ...rec({ sentAtNs: (NOW - 1000) * 1e6 }), draft: 'secret draft', privateKey: '0xdead', reactions: { x: 1 } }, NOW)!;
    expect(ok).toBeTruthy();
    expect(ok.sentAtNs).toBe(NOW - 1000); // nanoseconds become milliseconds
    expect(Object.keys(ok).sort()).toEqual(['content', 'conversationId', 'id', 'isMe', 'senderAddress', 'senderInboxId', 'sentAtNs', 'status']);
    expect(sanitizeRecord(rec({ edited: true }), NOW)!.edited).toBe(true);
  });

  it('never relays temporary, control, disappearing, oversized or impossible records', () => {
    const bad = [
      rec({ id: 'optimistic-123456' }),
      rec({ id: '__calllog_abc123' }),
      rec({ id: 'a b' }),
      rec({ conversationId: 'dm-not-a-peer' }),
      rec({ conversationId: 'group-' + GROUP }),
      rec({ content: '__READ__' + 'e'.repeat(64) }),
      rec({ content: '' }),
      rec({ content: 'x'.repeat(16_001) }),
      rec({ burnAtNs: NOW + 60_000 }),
      rec({ sentAtNs: NOW + 3 * 24 * 3600_000 }),
      rec({ sentAtNs: Date.UTC(2020, 0, 1) }),
      rec({ senderAddress: '0x123' }),
      rec({ senderInboxId: 'zz' }),
      null,
      'text',
    ];
    for (const b of bad) expect(sanitizeRecord(b, NOW), JSON.stringify(b)).toBeNull();
    // A group conversation key (dm-<group id>) is fine.
    expect(sanitizeRecord(rec({ conversationId: `dm-${GROUP}` }), NOW)).toBeTruthy();
  });
});

describe('protocol: what a device sends', () => {
  const base = { now: NOW, account: ME, selfInboxId: SELF_INBOX, listed: new Set<string>() };

  it('only the signed-in account conversations: listed here, or where it wrote', () => {
    const mine = rec({ conversationId: `dm-${PEER}`, isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX });
    const reply = rec({ conversationId: `dm-${PEER}` });
    const foreign = rec({ conversationId: `dm-${OTHER}`, senderAddress: OTHER }); // another wallet's cache on this browser
    const listedOnly = rec({ conversationId: `dm-${GROUP}`, senderAddress: OTHER });
    const out = selectRecords([mine, reply, foreign, listedOnly], { ...base, listed: new Set([`dm-${GROUP}`]) });
    expect(out.map((r) => r.id).sort()).toEqual([mine.id, reply.id, listedOnly.id].sort());
  });

  it('never what the person cleared, deleted or hid; the newest per chat and in total, oldest first', () => {
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    const recs = Array.from({ length: 30 }, () => rec(own));
    const hidden = recs[29].id as string;
    const out = selectRecords(recs, { ...base, perConversation: 10, visible: (r) => r.id !== hidden });
    expect(out).toHaveLength(10);
    expect(out.map((r) => r.id)).not.toContain(hidden);
    expect(out[0].sentAtNs).toBeLessThan(out[9].sentAtNs);
    expect(out[9].id).toBe(recs[28].id); // the newest visible one
    const capped = selectRecords(recs, { ...base, total: 5 });
    expect(capped.map((r) => r.id)).toEqual(recs.slice(25).map((r) => r.id));
  });

  it('capsules stay under the channel limit, with any script, and come back whole', () => {
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    const recs = selectRecords(Array.from({ length: 1200 }, (_, i) => rec({ ...own, content: `${'ñ字🙂'.repeat(40)} ${i}` })), base);
    const caps = encodeCapsules(RID, recs);
    expect(caps.length).toBeGreaterThan(1);
    for (const c of caps) {
      expect(c.startsWith(DEVHIST_CAP_PREFIX)).toBe(true);
      expect(bytes(c)).toBeLessThanOrEqual(MAX_CHUNK_BYTES);
    }
    const back = caps.map((c) => decodeCapsule(c, NOW)!);
    expect(back.every((b, i) => b.i === i && b.n === caps.length && b.rid === RID)).toBe(true);
    const ids = back.flatMap((b) => b.recs.map((r) => r.id));
    expect(ids).toEqual(recs.map((r) => r.id));
    expect(back[0].recs.every((r) => r.relayed === true)).toBe(true);
  });

  it('too many chunks keep the newest messages; a record too big for any chunk is skipped', () => {
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    const recs = selectRecords(Array.from({ length: 60 }, () => rec({ ...own, content: 'x'.repeat(2_000) })), base);
    const caps = encodeCapsules(RID, recs, 5_000, 4);
    expect(caps).toHaveLength(4);
    const last = decodeCapsule(caps[3], NOW)!;
    expect(last.recs[last.recs.length - 1].id).toBe(recs[recs.length - 1].id);
    expect(encodeCapsules(RID, recs, 1_000, 4)).toEqual([]);
  });

  it('a capsule with one bad record, or wrong numbering, is dropped whole', () => {
    const good = sanitizeRecord(rec(), NOW)!;
    const env = (o: unknown) => DEVHIST_CAP_PREFIX + JSON.stringify(o);
    expect(decodeCapsule(env({ v: 1, rid: RID, i: 0, n: 1, recs: [good] }), NOW)).toBeTruthy();
    expect(decodeCapsule(env({ v: 1, rid: RID, i: 0, n: 1, recs: [good, { ...good, id: 'optimistic-1' }] }), NOW)).toBeNull();
    expect(decodeCapsule(env({ v: 1, rid: RID, i: 1, n: 1, recs: [good] }), NOW)).toBeNull();
    expect(decodeCapsule(env({ v: 1, rid: RID, i: 0, n: 0, recs: [] }), NOW)).toBeNull();
    expect(decodeCapsule(env({ v: 1, rid: 'nope', i: 0, n: 1, recs: [good] }), NOW)).toBeNull();
  });
});

/* ── several devices of one person over one fake sync group ── */

type Device = { name: string; relay: HistoryRelay; store: Map<string, Record<string, unknown>>; events: HistoryRelayedDetail[]; reports: string[]; kv: Map<string, string>; sent: string[] };

function world() {
  let clock = NOW;
  const devices: Device[] = [];
  const queue: Array<() => Promise<void>> = [];
  const deliver = (text: string) => { for (const d of devices) queue.push(() => d.relay.handle(text)); };
  const make = (name: string, inst: string, records: Record<string, unknown>[] = [], opts: { kv?: Map<string, string>; sleep?: (ms: number) => Promise<void>; approve?: (r: { inst: string; at: number }) => Promise<boolean>; nativeFloor?: HistoryRelayDeps['nativeFloor'] } = {}): Device => {
    const store = new Map(records.map((r) => [String(r.id), r]));
    const kv = opts.kv ?? new Map<string, string>();
    const dev: Device = { name, store, events: [], reports: [], kv, sent: [], relay: null as unknown as HistoryRelay };
    let seed = inst.charCodeAt(0);
    const deps: HistoryRelayDeps = {
      send: async (t) => { dev.sent.push(t); deliver(t); },
      installationId: inst,
      account: ME,
      selfInboxId: SELF_INBOX,
      kv: { getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => { kv.set(k, v); } },
      now: () => clock,
      random: (len) => Uint8Array.from({ length: len }, () => (seed = (seed * 131 + 7) % 256)),
      sleep: opts.sleep ?? (async () => {}),
      loadRecords: async () => [...store.values()],
      listed: () => new Set([`dm-${PEER}`]),
      visible: () => true,
      approve: opts.approve ?? (async () => true),
      nativeFloor: opts.nativeFloor ?? (async (convs) => {
        const out = new Map<string, number>();
        for (const c of convs) {
          const t = [...store.values()].filter((r) => r.conversationId === c && !(r as any).relayed).map((r) => Number(r.sentAtNs));
          if (t.length) out.set(c, Math.min(...t));
        }
        return out;
      }),
      saveIfAbsent: async (recs) => recs.filter((r) => !store.has(r.id)).map((r) => { store.set(r.id, r as unknown as Record<string, unknown>); return r.id; }),
      emit: (d) => dev.events.push(d),
      report: (c) => dev.reports.push(c),
    };
    dev.relay = new HistoryRelay(deps);
    devices.push(dev);
    return dev;
  };
  const drain = async () => { for (let guard = 0; queue.length && guard < 10_000; guard++) await queue.shift()!(); };
  return { make, drain, devices, tick: (ms: number) => { clock += ms; }, deliver };
}

describe('runtime: the person\'s devices hand each other the history', () => {
  it('the phone that missed messages gets them from the computer; its own copies win', async () => {
    const w = world();
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    const history = [rec(own), rec(), rec(own), rec()];
    const computer = w.make('computer', 'a'.repeat(32), history);
    const phoneOwn = { ...history[3], content: 'decrypted natively here' };
    const phone = w.make('phone', 'b'.repeat(32), [phoneOwn]);

    expect(await phone.relay.maybeRequest()).toBe('sent');
    await w.drain();

    expect(computer.reports).toContain('devhist_answered');
    expect(phone.store.size).toBe(4);
    expect(phone.store.get(String(history[3].id))!.content).toBe('decrypted natively here'); // never replaced
    expect((phone.store.get(String(history[0].id)) as any).relayed).toBe(true);
    expect(phone.events.at(-1)).toMatchObject({ count: 3, done: true, conversationIds: [`dm-${PEER}`] });
    expect(phone.relay.isDone()).toBe(true);
    expect(await phone.relay.maybeRequest()).toBe('done');
    expect(phone.reports).toEqual(expect.arrayContaining(['devhist_requested', 'devhist_restored', 'devhist_complete']));
    // The computer never applies an answer it did not ask for.
    expect(computer.store.size).toBe(4);
    expect(computer.events).toHaveLength(0);
  });

  it('asks again only after a while, a few times, and never once done', async () => {
    const w = world();
    const phone = w.make('phone', 'b'.repeat(32));
    expect(await phone.relay.maybeRequest()).toBe('sent');
    expect(await phone.relay.maybeRequest()).toBe('waiting');
    for (let i = 1; i < MAX_REQUESTS; i++) {
      w.tick(RESEND_AFTER_MS + 1);
      expect(await phone.relay.maybeRequest()).toBe('sent');
    }
    w.tick(RESEND_AFTER_MS + 1);
    expect(await phone.relay.maybeRequest()).toBe('gave-up');
    // Not for ever (24 Dec 2026): a day later a device still without history asks again.
    w.tick(RETRY_AFTER_MS);
    expect(await phone.relay.maybeRequest()).toBe('sent');
    expect(await phone.relay.maybeRequest()).toBe('waiting');
  });

  it('a device answers a request once, also after a reload, never its own, and at most a few per window', async () => {
    const w = world();
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    const kv = new Map<string, string>();
    const computer = w.make('computer', 'a'.repeat(32), [rec(own)], { kv });
    const req = (rid: string, inst = 'b'.repeat(32)) => encodeRequest({ rid, inst, at: NOW });

    await computer.relay.handle(req(RID));
    await computer.relay.handle(req(RID));
    expect(computer.sent).toHaveLength(1);
    // A reload: a new relay on the same storage still knows it answered.
    const reloaded = w.make('computer-again', 'a'.repeat(32), [rec(own)], { kv });
    await reloaded.relay.handle(req(RID));
    expect(reloaded.sent).toHaveLength(0);
    // Its own request is never answered.
    await computer.relay.handle(req('1'.repeat(32), 'a'.repeat(32)));
    expect(computer.sent).toHaveLength(1);
    // A day-old request is too old.
    await computer.relay.handle(encodeRequest({ rid: '2'.repeat(32), inst: 'b'.repeat(32), at: NOW - 25 * 3600_000 }));
    expect(computer.sent).toHaveLength(1);
    // The same installation is served once, even with a new request id.
    await computer.relay.handle(req('9'.repeat(32)));
    expect(computer.sent).toHaveLength(1);
    // At most ANSWERS_PER_WINDOW answers per window (one per new installation).
    for (let i = 0; i < ANSWERS_PER_WINDOW + 2; i++) await computer.relay.handle(req(String(i + 3).repeat(32).slice(0, 32), `${i + 3}`.repeat(32).slice(0, 32)));
    expect(computer.sent).toHaveLength(ANSWERS_PER_WINDOW);
  });

  it('an app closed with the question open asks it again; an answered one is not asked twice', async () => {
    const w = world();
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    const kv = new Map<string, string>();
    const request = encodeRequest({ rid: RID, inst: 'b'.repeat(32), at: NOW });
    const closed = w.make('phone', 'a'.repeat(32), [rec(own)], { kv, approve: () => new Promise<boolean>(() => {}) });
    void closed.relay.handle(request);
    await Promise.resolve();
    let asked = 0;
    const again = w.make('phone-again', 'a'.repeat(32), [rec(own)], { kv, approve: async () => { asked++; return false; } });
    await again.relay.handle(request);
    expect(asked).toBe(1);
    const third = w.make('phone-third', 'a'.repeat(32), [rec(own)], { kv, approve: async () => { asked++; return true; } });
    await third.relay.handle(request);
    expect(asked).toBe(1);
    expect(third.sent).toHaveLength(0);
  });

  it('a second open device stays quiet when another one is already answering', async () => {
    const w = world();
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    let release: () => void = () => {};
    const tablet = w.make('tablet', 'c'.repeat(32), [rec(own)], { sleep: () => new Promise<void>((r) => { release = r; }) });
    const computer = w.make('computer', 'a'.repeat(32), [rec(own)]);
    const phone = w.make('phone', 'b'.repeat(32));
    await phone.relay.maybeRequest();
    const request = phone.sent[0];
    const waiting = tablet.relay.handle(request); // the tablet waits its random time
    await computer.relay.handle(request); // the computer answers first
    for (const cap of computer.sent) await tablet.relay.handle(cap);
    release();
    await waiting;
    expect(computer.sent.length).toBeGreaterThan(0);
    expect(tablet.sent).toHaveLength(0);
  });

  it('nothing is read or sent without the person saying yes on the answering device', async () => {
    const w = world();
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    let loads = 0;
    const asked: Array<{ inst: string }> = [];
    const computer = w.make('computer', 'a'.repeat(32), [rec(own)], { approve: async (r) => { asked.push(r); return false; } });
    const origLoad = (computer.relay as any).d.loadRecords;
    (computer.relay as any).d.loadRecords = async () => { loads++; return origLoad(); };
    const phone = w.make('phone', 'b'.repeat(32));
    await phone.relay.maybeRequest();
    await w.drain();
    expect(asked).toEqual([{ inst: 'b'.repeat(32), at: NOW }]);
    expect(loads).toBe(0);
    expect(computer.sent).toHaveLength(0);
    expect(phone.store.size).toBe(0);
    // A failing question counts as a no.
    const tablet = w.make('tablet', 'c'.repeat(32), [rec(own)], { approve: async () => { throw new Error('no screen'); } });
    await tablet.relay.handle(encodeRequest({ rid: 'd'.repeat(32), inst: 'e'.repeat(32), at: NOW }));
    expect(tablet.sent).toHaveLength(0);
  });

  it('a relayed copy newer than the first message this device decrypted itself is refused (a forgery)', async () => {
    const w = world();
    const own = { isMe: true, senderAddress: ME, senderInboxId: SELF_INBOX };
    const older = rec(own);
    const nativeHere = rec({ content: 'decrypted on the phone' });
    const newerFake = rec({ content: 'I never wrote this', sentAtNs: Number(nativeHere.sentAtNs) + 60_000 });
    const computer = w.make('computer', 'a'.repeat(32), [older, newerFake]);
    const phone = w.make('phone', 'b'.repeat(32), [nativeHere]);
    await phone.relay.maybeRequest();
    await w.drain();
    expect(computer.sent.length).toBeGreaterThan(0);
    expect(phone.store.has(String(older.id))).toBe(true);
    expect(phone.store.has(String(newerFake.id))).toBe(false);
    // With no way to check, nothing is applied.
    const w2 = world();
    w2.make('computer', 'a'.repeat(32), [older]);
    const blind = w2.make('phone', 'b'.repeat(32), [], { nativeFloor: async () => { throw new Error('db closed'); } });
    await blind.relay.maybeRequest();
    await w2.drain();
    expect(blind.store.size).toBe(0);
    expect(blind.relay.isDone()).toBe(false);
  });

  it('a capsule for a request this device did not send is ignored', async () => {
    const w = world();
    const phone = w.make('phone', 'b'.repeat(32));
    const caps = encodeCapsules(RID, [sanitizeRecord(rec(), NOW)!]);
    await phone.relay.handle(caps[0]);
    expect(phone.store.size).toBe(0);
    expect(phone.events).toHaveLength(0);
  });
});

describe('wiring', () => {
  it('the runtime routes history messages from the own sync group and never shows them as chat', () => {
    const rt = fs.readFileSync('lib/sync/runtime.ts', 'utf8');
    expect(rt).toContain('if (!isSyncContent(msg.content) && !isDevHistContent(msg.content)) return false;');
    expect(rt).toContain('void this.history.handle(msg.content)');
    // Only after the sender was checked: the own sync group and the own inbox.
    expect(rt.indexOf('if (!this.channel.accepts(msg))')).toBeLessThan(rt.indexOf('if (isDevHistContent(msg.content))'));
    expect(rt).toContain('void this.history.maybeRequest()');
    expect(rt).toContain('saveIfAbsent: async (recs) => (await db()).saveMessagesIfAbsent(recs)');
    expect(rt).toContain('const timer = setTimeout(() => done(false), HISTORY_APPROVAL_TIMEOUT_MS);');
    expect(rt).toContain('const t = await d.earliestNativeAt(c);');
  });

  it('the open chat shows relayed messages at once, and the person is told once', () => {
    const ui = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(ui).toContain("if (d?.count && d.conversationIds.includes(openKey)) fetchHistorical(false);");
    expect(ui).toContain('window.removeEventListener(HISTORY_RELAYED_EVENT, onRelayed);');
    expect(ui).toContain('tr("{count} earlier messages arrived from your other device.", { count: restored })');
  });

  it('the person is asked before any history leaves this device, and silence is a no', () => {
    // The sheet itself, and the choice made while approving a computer: test/unit/link/link-flow.dom.test.ts.
    expect(fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).toContain('<HistoryRequestSheet />');
    const rt = fs.readFileSync('lib/sync/runtime.ts', 'utf8');
    expect(rt).toContain('const said = historyConsent(account, req.inst);');
    expect(rt).toContain('if (said !== null) { resolve(said); return; }');
  });

  it('the local store never lets a relayed copy replace a message it already has', () => {
    const db = fs.readFileSync('lib/chat/indexeddb.ts', 'utf8');
    const fn = db.slice(db.indexOf('async saveMessagesIfAbsent('), db.indexOf('async deleteMessages('));
    expect(fn).toContain('const req = store.get(msg.id);');
    expect(fn).toContain('if (req.result) return;');
  });

  it('telemetry has its four codes, free of anything personal', () => {
    for (const c of ['devhist_requested', 'devhist_answered', 'devhist_restored', 'devhist_complete']) expect(SYNC_CODES).toContain(c);
  });
});
