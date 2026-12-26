/// <reference lib="webworker" />
/**
 * lib/calls/seal/frames.worker.ts: seals what leaves and opens what arrives, on the real streams of one
 * call (WebRTC Encoded Transform). One worker for each call; it ends with the call and its keys with it.
 *
 * Sending:   wait   nothing leaves yet: sound is dropped, pictures wait in line (the agreement takes about
 *                   one round trip, lib/calls/seal/session.ts);
 *            clear  the other app cannot seal: frames leave as the browser made them, inside DTLS-SRTP;
 *            seal   every frame leaves sealed.
 * Receiving: without a key, as it comes. With one, what opens is opened. Until both sides have agreed the other may
 *            still be sending in clear, and that is taken as it comes. Once they have (`strict`), only what opens is
 *            taken, after `ON_THE_WAY_MS` for the frames that were on their way.
 */
import { openOne, sealOne, type StreamKind } from './stream';
import { streamKey, type StreamKey } from './sframe';

export type SendMode = 'wait' | 'clear' | 'seal';
export type ToWorker =
  | { op: 'hello' }
  | { op: 'keys'; n: number; send: Uint8Array; recv: Uint8Array }
  | { op: 'mode'; mode: SendMode }
  | { op: 'strict' };
export type FromWorker = { op: 'hello' } | { op: 'keys'; n: number } | { op: 'sealed'; kind: StreamKind } | { op: 'trouble'; what: string };
export type TransformOptions = { side: 'send'; kid: number; kind: StreamKind } | { side: 'recv'; kind: StreamKind };

type Frame = { data: ArrayBuffer };
const post = (m: FromWorker) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

let mode: SendMode = 'wait';
let released: () => void = () => {};
let release = new Promise<void>((r) => { released = r; });
let send: Uint8Array | null = null;
let recv: Uint8Array | null = null;
/** When both sides had agreed; 0 before that. */
let strictAt = 0;
/** Something sealed has opened in this call: streams that start later take nothing else. */
let opened = false;
const ON_THE_WAY_MS = 4_000;
const recvKeys = new Map<number, Promise<StreamKey>>();
const recvKey = (kid: number) => {
  let k = recvKeys.get(kid);
  if (!k) {
    if (recvKeys.size >= 64) recvKeys.delete(recvKeys.keys().next().value!);
    recvKeys.set(kid, (k = streamKey(recv!, kid, ['decrypt'])));
  }
  return k;
};

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.op === 'hello') post({ op: 'hello' });
  else if (m.op === 'keys') { send = m.send; recv = m.recv; recvKeys.clear(); post({ op: 'keys', n: m.n }); }
  else if (m.op === 'strict') strictAt ||= Date.now();
  else if (m.op === 'mode') {
    if (m.mode === 'wait' && mode !== 'wait') release = new Promise<void>((r) => { released = r; });
    mode = m.mode;
    if (mode !== 'wait') released();
  }
};

function sender(kid: number, kind: StreamKind) {
  let ctr = 0; let key: Promise<StreamKey> | null = null;
  return async (frame: Frame, out: TransformStreamDefaultController) => {
    if (mode === 'wait') { if (kind === 'audio') return; await release; }
    if (mode !== 'seal') { out.enqueue(frame); return; }
    if (!send) return; // never in clear because a key is missing
    const sealed = await sealOne(await (key ??= streamKey(send, kid, ['encrypt'])), ctr++, kind, new Uint8Array(frame.data));
    if (!sealed) return;
    frame.data = sealed.buffer as ArrayBuffer;
    out.enqueue(frame);
  };
}

function receiver(kind: StreamKind) {
  let told = false; let lost = 0; const late = opened;
  return async (frame: Frame, out: TransformStreamDefaultController) => {
    if (!recv) { out.enqueue(frame); return; }
    const plain = await openOne(recvKey, kind, new Uint8Array(frame.data));
    if (plain) {
      opened = true;
      if (!told) { told = true; post({ op: 'sealed', kind }); }
      frame.data = plain.buffer as ArrayBuffer;
      out.enqueue(frame);
    } else if (!late && !told && (!strictAt || Date.now() - strictAt < ON_THE_WAY_MS)) out.enqueue(frame);
    else if (++lost === 200) post({ op: 'trouble', what: `${kind}: 200 frames that do not open` });
  };
}

(self as any).onrtctransform = (e: any) => {
  const t = e.transformer; const o = t.options as TransformOptions;
  const work = o.side === 'send' ? sender(o.kid, o.kind) : receiver(o.kind);
  const transform = async (frame: Frame, out: TransformStreamDefaultController) => {
    try { await work(frame, out); } catch (err) { post({ op: 'trouble', what: `${o.side} ${o.kind}: ${String((err as Error)?.message ?? err).slice(0, 80)}` }); }
  };
  t.readable.pipeThrough(new TransformStream({ transform })).pipeTo(t.writable).catch(() => { /* the stream ended with its connection */ });
};
