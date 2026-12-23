/** The bytes between a phone and a server, both ways. Every message of a kind has one size. */
import { BOX, BOXES_PER_PERSON } from './params';
import { keyLength } from './dpf';
import type { Door, LeadDoor } from './client';
import type { ClosedHall } from './hall';

const u64 = (n: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
const readU64 = (b: Uint8Array) => Number(new DataView(b.buffer, b.byteOffset).getBigUint64(0));
const join = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { o.set(x, at); at += x.length; } return o; };

export const WRITE_SIZE = 8 + 4 + 32 + BOX * BOXES_PER_PERSON;
export const readSize = (bits: number) => 8 + keyLength(bits) * BOXES_PER_PERSON;
export const ANSWER_SIZE = 32 + BOX * BOXES_PER_PERSON;
export const hallSize = (bits: number) => 8 + 32 + 2 ** bits * BOX;

export const packWrite = (round: number, first: number, word: Uint8Array, envelopes: Uint8Array) => {
  const f = new Uint8Array(4); new DataView(f.buffer).setUint32(0, first); return join(u64(round), f, word, envelopes);
};
export const unpackWrite = (b: Uint8Array) => ({ round: readU64(b), first: new DataView(b.buffer, b.byteOffset).getUint32(8), word: b.subarray(12, 44), envelopes: b.subarray(44) });
export const packRead = (round: number, keys: Uint8Array[]) => join(u64(round), ...keys);
export const unpackRead = (bits: number, b: Uint8Array) => ({ round: readU64(b), keys: Array.from({ length: BOXES_PER_PERSON }, (_, i) => b.subarray(8 + i * keyLength(bits), 8 + (i + 1) * keyLength(bits))) });
export const packAnswer = (digest: Uint8Array, answers: Uint8Array[]) => join(digest, ...answers);
export const unpackAnswer = (b: Uint8Array) => ({ digest: b.subarray(0, 32), answers: Array.from({ length: BOXES_PER_PERSON }, (_, i) => b.subarray(32 + i * BOX, 32 + (i + 1) * BOX)) });
export const packHall = (h: ClosedHall) => join(u64(h.round), h.digest, h.boxes);
export const unpackHall = (b: Uint8Array): ClosedHall => ({ round: readU64(b), digest: b.subarray(8, 40), boxes: b.subarray(40) });

export interface Clock { bits: number; roundMs: number; round: number; /** Milliseconds since the round began. */ into: number; role: 'lead' | 'second' }

/** A server at an address. No cookies, no referrer: nothing that says who is asking goes along. */
export function doorAt(url: string, fetcher: typeof fetch = fetch): LeadDoor & { clock(): Promise<Clock> } {
  const base = url.replace(/\/+$/, '');
  const post = async (path: string, body: Uint8Array): Promise<Uint8Array> => {
    const r = await fetcher(base + path, { method: 'POST', body: body as unknown as BodyInit, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { 'content-type': 'application/octet-stream' } });
    if (!r.ok) throw new Error(`${path} ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const door: Door = {
    read: async (round, keys) => {
      const b = await post('/v1/read', packRead(round, keys));
      if (b.length !== ANSWER_SIZE) throw new Error('bad answer');
      return unpackAnswer(b);
    },
  };
  return {
    ...door,
    join: async (hash) => { const b = await post('/v1/join', hash); const first = new DataView(b.buffer, b.byteOffset).getUint32(0); return Array.from({ length: BOXES_PER_PERSON }, (_, i) => first + i); },
    write: async (round, first, word, envelopes) => { await post('/v1/write', packWrite(round, first, word, envelopes)); },
    clock: async () => {
      const r = await fetcher(base + '/v1/clock', { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      if (!r.ok) throw new Error(`clock ${r.status}`);
      return (await r.json()) as Clock;
    },
  };
}
