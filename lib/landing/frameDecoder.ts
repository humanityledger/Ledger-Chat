/**
 * Frames to pixels, away from the scroll (23 Dec 2026). Turning the folding phone of the landing decodes several frames
 * between two frames of the scroll; a worker of our own does it, so that work is not the page's. Where there is no worker, or
 * it fails, the page decodes as before, so no frame is ever lost. What it changed, and what it did not:
 * docs/audit/VERIFICATION_2026-12-23_PORTADA.md.
 */
export interface FrameDecoder {
  decode(blob: Blob, options?: ImageBitmapOptions): Promise<ImageBitmap>;
  close(): void;
}

interface Job { blob: Blob; options?: ImageBitmapOptions; done: (b: ImageBitmap) => void; fail: (e: unknown) => void }

const here = (blob: Blob, options?: ImageBitmapOptions) =>
  (options ? createImageBitmap(blob, options).catch(() => createImageBitmap(blob)) : createImageBitmap(blob));

export function frameDecoder(
  start: () => Worker = () => new Worker(new URL('./frameDecoder.worker.ts', import.meta.url), { type: 'module' }),
): FrameDecoder {
  let worker: Worker | null = null;
  let broken = false;
  let last = 0;
  const jobs = new Map<number, Job>();
  const onPage = (j: Job) => { here(j.blob, j.options).then(j.done, j.fail); };

  /** The worker could not start or stopped: the page takes what was waiting and everything after. */
  const giveUp = () => {
    broken = true;
    worker?.terminate();
    worker = null;
    const left = [...jobs.values()];
    jobs.clear();
    left.forEach(onPage);
  };

  const get = (): Worker | null => {
    if (worker || broken) return worker;
    try {
      worker = start();
      worker.onmessage = (e: MessageEvent<{ id: number; bitmap?: ImageBitmap }>) => {
        const j = jobs.get(e.data.id);
        jobs.delete(e.data.id);
        if (!j) { e.data.bitmap?.close(); return; }
        if (e.data.bitmap) j.done(e.data.bitmap); else onPage(j);
      };
      worker.onerror = giveUp;
      worker.onmessageerror = giveUp;
    } catch {
      giveUp();
    }
    return worker;
  };

  return {
    decode: (blob, options) => new Promise((done, fail) => {
      const job: Job = { blob, options, done, fail };
      const w = get();
      if (!w) { onPage(job); return; }
      const id = ++last;
      jobs.set(id, job);
      w.postMessage({ id, blob, options });
    }),
    close: () => {
      broken = true;
      worker?.terminate();
      worker = null;
      jobs.clear();
    },
  };
}
