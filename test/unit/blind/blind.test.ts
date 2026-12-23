/** Blind mailboxes, the laboratory (docs/research/BLIND_MAILBOXES.md): what each piece promises, and what each server can tell. */
import { afterEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { sha256 } from '@noble/hashes/sha2';
import { BOX, BOXES_PER_PERSON, IDLE_ROUNDS } from '@/lib/blind/params';
import { keyLength, makeKeys, openKey } from '@/lib/blind/dpf';
import { Hall, HallError, digestOf } from '@/lib/blind/hall';
import { Chain, Talk, WORDS, cut } from '@/lib/blind/talk';
import { BlindClient, type BlindEvent, type LeadDoor } from '@/lib/blind/client';
import { serve } from '@/lib/blind/serve';
import { doorAt, packHall } from '@/lib/blind/wire';
import { DemoRoom, ServerGame, autoplay } from '@/lib/blind/demo';

const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const bitsOf = (list: Uint8Array) => Array.from({ length: list.length * 8 }, (_, i) => (list[i >> 3] >> (i & 7)) & 1);

describe('the two keys', () => {
  it('open to two lists that differ in the box asked for and nowhere else, in halls of every size', () => {
    for (let bits = 7; bits <= 13; bits++) {
      for (const box of [0, 1, 127, 2 ** bits - 1, Math.floor(Math.random() * 2 ** bits)]) {
        const [a, b] = makeKeys(bits, box);
        expect(a.length).toBe(keyLength(bits));
        const [x, y] = [bitsOf(openKey(bits, a)), bitsOf(openKey(bits, b))];
        expect(x.flatMap((v, i) => (v === y[i] ? [] : [i])), `${bits}/${box}`).toEqual([box]);
      }
    }
  });

  it('one key alone: the box asked for is in the list half of the times, like any other', () => {
    const bits = 9, box = 300, times = 3000;
    const seen = [new Array(512).fill(0), new Array(512).fill(0)];
    for (let i = 0; i < times; i++) makeKeys(bits, box).forEach((k, s) => bitsOf(openKey(bits, k)).forEach((v, b) => { seen[s][b] += v; }));
    for (const s of seen) {
      // Half, give or take five standard deviations: the box asked for and the farthest of the other 511.
      const off = s.map((n: number) => Math.abs(n - times / 2) / Math.sqrt(times / 4));
      expect(off[box]).toBeLessThan(5);
      expect(Math.max(...off)).toBeLessThan(5);
    }
  });

  it('refuses a box outside the hall and a hall of the wrong size', () => {
    expect(() => makeKeys(9, 512)).toThrow(RangeError);
    expect(() => makeKeys(6, 0)).toThrow(RangeError);
    expect(() => openKey(9, new Uint8Array(10))).toThrow(RangeError);
  });
});

describe('the hall', () => {
  const word = rnd(32);
  const full = () => rnd(BOX * BOXES_PER_PERSON);

  it('only the owner writes, all the boxes at once and in the round that is open', () => {
    const h = new Hall(7);
    const [first] = h.join(sha256(word));
    h.begin(10);
    const code = (f: () => void) => { try { f(); return 'ok'; } catch (e) { return (e as HallError).code; } };
    expect(code(() => h.write(10, first, rnd(32), full()))).toBe('not_yours');
    expect(code(() => h.write(10, first + 1, word, full()))).toBe('not_yours');
    expect(code(() => h.write(10, first + 4, word, full()))).toBe('not_yours');
    expect(code(() => h.write(9, first, word, full()))).toBe('late');
    expect(code(() => h.write(10, first, word, rnd(BOX)))).toBe('bad_size');
    expect(code(() => h.write(10, first, word, full()))).toBe('ok');
  });

  it('gives the boxes of someone who left to someone else, and says when it is full', () => {
    const h = new Hall(7);
    h.begin(1);
    for (let i = 0; i < 32; i++) h.join(sha256(rnd(32)));
    expect(() => h.join(sha256(word))).toThrow(/full/);
    h.begin(1 + IDLE_ROUNDS + 1);
    expect(h.join(sha256(word))[0]).toBe(0);
  });

  it('the second takes only the hall its digest names, and never two for one round', () => {
    const h = new Hall(7);
    const boxes = rnd(128 * BOX);
    expect(() => h.accept({ round: 3, boxes, digest: rnd(32) })).toThrow(/differs/);
    h.accept({ round: 3, boxes, digest: digestOf(3, boxes) });
    const other = rnd(128 * BOX);
    expect(() => h.accept({ round: 3, boxes: other, digest: digestOf(3, other) })).toThrow(/differs/);
  });
});

describe('a conversation', () => {
  it('a key opens one round and is gone', () => {
    const root = rnd(32);
    const [a, b] = [new Chain(root, 5000), new Chain(root, 5000)];
    expect(a.take(5000)).toEqual(b.take(5000));
    // One of them away for four epochs.
    for (let r = 5001; r < 9200; r++) a.take(r);
    expect(a.take(9200)).toEqual(b.take(9200));
    expect(() => b.take(9200)).toThrow(/gone/);
    expect(() => b.take(6000)).toThrow(/gone/);
  });

  it('everything arrives once and in order with half of the envelopes lost, and long texts arrive whole', () => {
    const s = rnd(32);
    const [a, b] = [new Talk(s, 'a', 100), new Talk(s, 'b', 100)];
    const long = 'ñ漢字🙂 '.repeat(120);
    const said = ['hola', long, 'adiós'];
    const ids = said.map((t) => a.say(t));
    b.say('respuesta');
    const [atB, atA, ok]: [string[], string[], number[]] = [[], [], []];
    for (let r = 100; r < 400; r++) {
      const [x, y] = [a.seal(r), b.seal(r)];
      expect([x.length, y.length]).toEqual([BOX, BOX]);
      if (Math.random() < 0.5) atB.push(...(b.open(r, x)?.texts ?? []));
      if (Math.random() < 0.5) { const got = a.open(r, y); atA.push(...(got?.texts ?? [])); ok.push(...(got?.confirmed ?? [])); }
    }
    expect(atB).toEqual(said);
    expect(atA).toEqual(['respuesta']);
    expect(ok).toEqual(ids);
    expect(a.waiting).toBe(0);
  });

  it('an envelope opens for nobody else, nor in another round, nor changed', () => {
    const s = rnd(32);
    const [a, b, c] = [new Talk(s, 'a', 1), new Talk(s, 'b', 1), new Talk(rnd(32), 'b', 1)];
    const x = a.seal(1);
    expect(c.open(1, x)).toBeNull();
    const y = x.slice(); y[100] ^= 1;
    expect(new Talk(s, 'b', 1).open(1, y)).toBeNull();
    expect(new Talk(s, 'b', 1).open(2, x)).toBeNull();
    expect(new Talk(s, 'a', 1).open(1, x)).toBeNull(); // its own writer cannot be answered with it
    expect(b.open(1, x)).toEqual({ texts: [], confirmed: [] });
  });

  it('cuts where a letter ends', () => {
    const parts = cut('🙂'.repeat(200));
    expect(parts.every((p) => p.length <= WORDS && p.length % 4 === 0)).toBe(true);
    expect(cut('')).toEqual([]);
    expect(() => cut('x'.repeat(WORDS * 64 + 1))).toThrow(RangeError);
  });
});

/** Two halls in memory, with everything each of them receives written down. */
function room(bits = 8) {
  const [lead, second] = [new Hall(bits), new Hall(bits)];
  const seen: { lead: string[]; second: string[] } = { lead: [], second: [] };
  const door = (h: Hall, log: string[], who: string): LeadDoor => ({
    join: async (x) => h.join(x),
    read: async (r, k) => { log.push(`${who} read ${r} ${k.map((y) => y.length).join('+')}`); return h.read(r, k); },
    write: async (r, f, w, e) => { log.push(`${who} write ${r} ${f} ${e.length}`); h.write(r, f, w, e); },
  });
  const phone = (who: string, tell?: (e: BlindEvent) => void) => new BlindClient(bits, door(lead, seen.lead, who), door(second, seen.second, who), tell);
  const turn = async (r: number, phones: BlindClient[]) => {
    const c = lead.close(); if (c) second.accept(c);
    lead.begin(r);
    for (const p of phones) await p.step(r);
  };
  return { lead, second, seen, phone, turn };
}

describe('phones in the hall', () => {
  const run = async (speak: boolean) => {
    const { seen, phone, turn } = room();
    const got: string[] = [];
    const [a, b, c] = [phone('A'), phone('B', (e) => { if (e.type === 'text') got.push(e.text); }), phone('C')];
    for (const p of [a, b, c]) await p.join();
    const s = rnd(32);
    if (speak) { a.talk(0, s, 'a', b.boxes[2], 1); b.talk(2, s, 'b', a.boxes[0], 1); a.say(0, 'nadie sabe que esto es para ti'); }
    for (let r = 1; r <= 8; r++) await turn(r, [a, b, c]);
    return { seen, got };
  };

  it('a message arrives, and what each server receives is letter for letter the same as with everyone silent', async () => {
    const [talking, silent] = [await run(true), await run(false)];
    expect(talking.got).toEqual(['nadie sabe que esto es para ti']);
    expect(silent.got).toEqual([]);
    expect(talking.seen).toEqual(silent.seen);
  });

  it('everything a phone sends in a round leaves before it has seen an answer', async () => {
    const sent: string[] = [];
    let answer = () => {};
    const later = new Promise<never>((_, no) => { answer = () => no(new Error('late')); });
    const p = new BlindClient(8, { join: async () => [0, 1, 2, 3], read: () => { sent.push('read 1'); return later; }, write: async () => { sent.push('write'); } }, { read: () => { sent.push('read 2'); return later; } });
    await p.join();
    const step = p.step(5);
    expect(sent).toEqual(['read 1', 'read 2', 'write']);
    answer();
    await step;
  });

  it('stops if the two servers do not read from the same hall', async () => {
    const { lead, second, phone } = room();
    const events: BlindEvent[] = [];
    const p = phone('A', (e) => events.push(e));
    await p.join();
    lead.begin(1); lead.close();
    const other = rnd(256 * BOX);
    second.accept({ round: 1, boxes: other, digest: digestOf(1, other) });
    lead.begin(2);
    await p.step(2);
    expect(events).toEqual([{ type: 'differs' }]);
    expect(p.stopped).toBe(true);
  });
});

describe('over a network', () => {
  const open: { stop: () => void }[] = [];
  afterEach(() => { open.splice(0).forEach((s) => s.stop()); });
  const up = async (o: Parameters<typeof serve>[0]) => {
    const s = serve(o); open.push(s);
    await new Promise<void>((go) => s.server.listen(0, '127.0.0.1', go));
    return `http://127.0.0.1:${(s.server.address() as AddressInfo).port}`;
  };

  it('two servers, two phones, a conversation; and the second takes a hall from nobody but the lead', async () => {
    const syncKey = 'k'.repeat(40), roundMs = 150, bits = 8;
    const secondUrl = await up({ role: 'second', bits, syncKey });
    const leadUrl = await up({ role: 'lead', bits, syncKey, secondUrl, roundMs });
    const [lead, second] = [doorAt(leadUrl), doorAt(secondUrl)];
    const forged = rnd(256 * BOX);
    const r = await fetch(`${secondUrl}/v1/hall`, { method: 'POST', body: packHall({ round: 1, boxes: forged, digest: digestOf(1, forged) }), headers: { authorization: 'Bearer nope' } });
    expect(r.status).toBe(401);
    expect((await fetch(`${secondUrl}/v1/join`, { method: 'POST', body: rnd(32) })).status).toBe(404);
    expect((await fetch(`${leadUrl}/v1/read`, { method: 'POST', body: rnd(5) })).status).toBe(400);

    const got: string[] = [];
    const a = new BlindClient(bits, lead, second, (e) => { if (e.type === 'text') got.push(`a:${e.text}`); }, 2);
    const b = new BlindClient(bits, lead, second, (e) => { if (e.type === 'text') got.push(`b:${e.text}`); }, 2);
    await a.join(); await b.join();
    const now = (await lead.clock()).round;
    const s = rnd(32);
    a.talk(0, s, 'a', b.boxes[0], now); b.talk(0, s, 'b', a.boxes[0], now);
    a.say(0, 'hola'); b.say(0, 'qué tal');
    let last = now;
    const until = Date.now() + 8000;
    while (got.length < 2 && Date.now() < until) {
      const c = await lead.clock();
      if (c.round > last) { last = c.round; await Promise.all([a.step(c.round), b.step(c.round)]); }
      await new Promise((go) => setTimeout(go, 20));
    }
    expect(got.sort()).toEqual(['a:qué tal', 'b:hola']);
  });
});

describe('the hall of /lab', () => {
  it('eight phones send the same each round, whoever is writing, and the two lists differ in one box: the other person’s', async () => {
    const got: string[] = [];
    const room = new DemoRoom((who, e) => { if (e.type === 'text') got.push(`${who}:${e.text}`); });
    await room.open();
    room.say(0, 'hola');
    for (let i = 0; i < 6; i++) {
      const g = await room.turn();
      expect(new Set(g.sent).size).toBe(1);
      expect(g.sent).toHaveLength(8);
      const [x, y] = [bitsOf(g.one), bitsOf(g.two)];
      expect(x.flatMap((v, b) => (v === y[b] ? [] : [b]))).toEqual([room.box]);
    }
    expect(got).toEqual(['1:hola']);
  });

  it('whoever plays at being one server guesses one of five, and with both servers always', () => {
    const games = 1500, right = autoplay(games, 12);
    // One in five, give or take five standard deviations.
    expect(Math.abs(right - games / 5)).toBeLessThan(5 * Math.sqrt(games * 0.2 * 0.8));
    const g = new ServerGame();
    const [x, y] = [bitsOf(g.one), bitsOf(g.two)];
    expect(g.guess(g.boxes.indexOf(x.findIndex((v, b) => v !== y[b])))).toBe(true);
  });
});
