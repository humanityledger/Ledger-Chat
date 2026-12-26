/**
 * lib/calls/seal/frames.ts: the page's side of frames.worker.ts. It puts the seal on every stream of a
 * connection and tells the worker its keys. 26 Dec 2026.
 */
import type { FromWorker, SendMode, ToWorker, TransformOptions } from './frames.worker';
import type { StreamKind } from './stream';

/**
 * Whether this browser seals calls. The function exists in all current browsers; it is switched on where it
 * has been tested with real calls (Chrome, Edge, Android and others with the same engine). Safari and
 * Firefox still check who is on the other side, and their calls stay on DTLS-SRTP as before.
 */
export function canSealHere(w: any = typeof window === 'undefined' ? null : window): boolean {
  if (!w) return false;
  const has = typeof w.RTCRtpScriptTransform === 'function' && !!w.RTCRtpSender && 'transform' in w.RTCRtpSender.prototype && !!w.RTCRtpReceiver && 'transform' in w.RTCRtpReceiver.prototype && typeof w.Worker === 'function';
  const ua = String(w.navigator?.userAgent ?? '');
  return has && /Chrom(e|ium)\/\d+/.test(ua) && !/(CriOS|FxiOS|EdgiOS)/.test(ua);
}

const HELLO_MS = 3_000;

export class FrameSealer {
  private n = 0;
  private kid = 0;
  private waiting = new Map<number, () => void>();
  private dressed = new WeakSet<object>();
  private closed = false;
  onSealed: (kind: StreamKind) => void = () => {};
  onTrouble: (what: string) => void = () => {};

  private constructor(private worker: Worker) {
    worker.addEventListener('message', (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.op === 'keys') { this.waiting.get(m.n)?.(); this.waiting.delete(m.n); }
      else if (m.op === 'sealed') this.onSealed(m.kind);
      else if (m.op === 'trouble') this.onTrouble(m.what);
    });
  }

  /** A worker that answered, or null: a transform whose worker is dead is a silent call. */
  static async start(make: () => Worker = () => new Worker(new URL('./frames.worker.ts', import.meta.url))): Promise<FrameSealer | null> {
    let worker: Worker;
    try { worker = make(); } catch { return null; }
    const alive = await new Promise<boolean>((ok) => {
      const timer = setTimeout(() => ok(false), HELLO_MS);
      worker.addEventListener('message', () => { clearTimeout(timer); ok(true); }, { once: true });
      worker.addEventListener('error', () => { clearTimeout(timer); ok(false); }, { once: true });
      worker.postMessage({ op: 'hello' } satisfies ToWorker);
    });
    if (!alive) { worker.terminate(); return null; }
    return new FrameSealer(worker);
  }

  private put(x: any, options: TransformOptions): void {
    if (!x || this.closed || this.dressed.has(x)) return;
    x.transform = new (globalThis as any).RTCRtpScriptTransform(this.worker, options);
    this.dressed.add(x);
  }

  /** Every stream of `pc`, the ones it has and the ones it will have. False: this browser refused one of them. */
  attach(pc: RTCPeerConnection | null | undefined, screen = false): boolean {
    if (!pc || this.closed) return false;
    const kind = (k: string): StreamKind => (screen && k === 'video' ? 'screen' : k === 'video' ? 'video' : 'audio');
    const dress = () => {
      for (const t of pc.getTransceivers()) {
        const k = kind(t.receiver.track.kind);
        if (!this.dressed.has(t.sender)) this.put(t.sender, { side: 'send', kid: this.kid++, kind: k });
        this.put(t.receiver, { side: 'recv', kind: k });
      }
    };
    try { dress(); } catch (e) { this.onTrouble(`attach: ${String((e as Error)?.message ?? e).slice(0, 80)}`); return false; }
    if (!this.dressed.has(pc)) {
      this.dressed.add(pc);
      pc.addEventListener('track', () => { try { dress(); } catch (e) { this.onTrouble(`track: ${String((e as Error)?.message ?? e).slice(0, 80)}`); } });
    }
    return true;
  }

  /** Resolves when the worker has them: only then may the other side start sealing. */
  keys(send: Uint8Array, recv: Uint8Array): Promise<void> {
    const n = ++this.n;
    return new Promise((ok) => { this.waiting.set(n, ok); this.worker.postMessage({ op: 'keys', n, send, recv } satisfies ToWorker); });
  }
  mode(mode: SendMode): void { this.worker.postMessage({ op: 'mode', mode } satisfies ToWorker); }
  /** Both sides have agreed: from now on nothing comes in that is not sealed. */
  strict(): void { this.worker.postMessage({ op: 'strict' } satisfies ToWorker); }
  close(): void { this.closed = true; this.worker.terminate(); }
}
