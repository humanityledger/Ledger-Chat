/**
 * lib/calls/seal/stream.ts: one frame in, one sealed frame out, and back. Pure, so it is tested without a
 * browser; lib/calls/seal/frames.worker.ts runs it on the real streams. 26 Dec 2026.
 */
import { clearPart, escapeH264, unescapeH264 } from './codec';
import { openFrame, sealFrame, type StreamKey } from './sframe';

export type StreamKind = 'audio' | 'video' | 'screen';
const KIND: Record<StreamKind, number> = { audio: 1, video: 2, screen: 3 };
const before = (d: Uint8Array, at: number): [number, number] => [at > 1 ? d[at - 2] : 1, at > 0 ? d[at - 1] : 1];
function meta(kind: StreamKind, clear: Uint8Array): Uint8Array {
  const m = new Uint8Array(1 + clear.length); m[0] = KIND[kind]; m.set(clear, 1); return m;
}
const glue = (a: Uint8Array, b: Uint8Array) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

/** Null for a piece shorter than its own tag: no encoder makes one, and it is not sent. */
export async function sealOne(k: StreamKey, ctr: number, kind: StreamKind, frame: Uint8Array): Promise<Uint8Array | null> {
  const c = clearPart(frame, kind === 'audio' ? 'audio' : 'video');
  if (frame.length < c.bytes) return null;
  const head = frame.subarray(0, c.bytes);
  const sealed = await sealFrame(k, ctr, meta(kind, frame.subarray(c.from, c.bytes)), frame.subarray(c.bytes));
  return glue(head, c.escape ? escapeH264(sealed, before(frame, c.bytes)) : sealed);
}

export async function openOne(keyOf: (kid: number) => Promise<StreamKey> | StreamKey, kind: StreamKind, data: Uint8Array): Promise<Uint8Array | null> {
  const c = clearPart(data, kind === 'audio' ? 'audio' : 'video');
  if (data.length < c.bytes) return null;
  const body = data.subarray(c.bytes);
  const sealed = c.escape ? unescapeH264(body, before(data, c.bytes)) : body;
  if (!sealed) return null;
  const plain = await openFrame(keyOf, meta(kind, data.subarray(c.from, c.bytes)), sealed);
  return plain && glue(data.subarray(0, c.bytes), plain);
}
