/** The frames of the folding phone are decoded in a worker, and on the page if it cannot: no frame is lost. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { frameDecoder } from '@/lib/landing/frameDecoder';

type Msg = { id: number; blob: Blob; options?: ImageBitmapOptions };
class Fake {
  sent: Msg[] = [];
  ended = false;
  onmessage: ((e: { data: { id: number; bitmap?: ImageBitmap } }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(m: Msg) { this.sent.push(m); }
  terminate() { this.ended = true; }
}
const bitmap = (name: string) => ({ name, close: vi.fn() }) as unknown as ImageBitmap;
const blob = {} as Blob;
let onPage: ReturnType<typeof vi.fn>;

beforeEach(() => { onPage = vi.fn(async () => bitmap('page')); vi.stubGlobal('createImageBitmap', onPage); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('frameDecoder', () => {
  it('asks the worker and never the page while it answers', async () => {
    const w = new Fake();
    const d = frameDecoder(() => w as unknown as Worker);
    const a = d.decode(blob, { resizeWidth: 10 });
    const b = d.decode(blob);
    expect(w.sent.map((m) => m.options)).toEqual([{ resizeWidth: 10 }, undefined]);
    const [one, two] = [bitmap('one'), bitmap('two')];
    w.onmessage!({ data: { id: w.sent[1].id, bitmap: two } });
    w.onmessage!({ data: { id: w.sent[0].id, bitmap: one } });
    expect(await a).toBe(one);
    expect(await b).toBe(two);
    expect(onPage).not.toHaveBeenCalled();
  });

  it('a frame the worker cannot read is read by the page', async () => {
    const w = new Fake();
    const a = frameDecoder(() => w as unknown as Worker).decode(blob);
    w.onmessage!({ data: { id: w.sent[0].id } });
    expect(await a).toMatchObject({ name: 'page' });
  });

  it('a worker that stops hands everything back, and is not asked again', async () => {
    const w = new Fake();
    const start = vi.fn(() => w as unknown as Worker);
    const d = frameDecoder(start);
    const waiting = [d.decode(blob), d.decode(blob)];
    w.onerror!();
    expect((await Promise.all(waiting)).length).toBe(2);
    await d.decode(blob);
    expect(start).toHaveBeenCalledTimes(1);
    expect(onPage).toHaveBeenCalledTimes(3);
    expect(w.ended).toBe(true);
  });

  it('no workers here: the page decodes', async () => {
    const d = frameDecoder(() => { throw new Error('refused'); });
    expect(await d.decode(blob)).toMatchObject({ name: 'page' });
  });

  it('closed in the middle: a late answer is freed', () => {
    const w = new Fake();
    const d = frameDecoder(() => w as unknown as Worker);
    void d.decode(blob);
    const answer = w.onmessage!;
    d.close();
    const late = bitmap('late');
    answer({ data: { id: 1, bitmap: late } });
    expect(late.close).toHaveBeenCalled();
    expect(w.ended).toBe(true);
  });
});

describe('the folding phone', () => {
  const duo = readFileSync('components/landing/site/DuoFold.tsx', 'utf8');
  it('decodes through it, a few at a time, the frame on screen first', () => {
    expect(duo).toContain('decoder.decode(b, opts)');
    expect(duo).not.toContain('createImageBitmap(');
    expect(duo).toContain('if (pending.size >= (now ? 4 : 2)) { skipped = true; return; }');
    expect(duo).toContain('else if (skipped) schedule();');
    expect(duo).toContain('decoder.close();');
  });
});
