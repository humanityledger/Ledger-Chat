/**
 * lib/backup/archive-kdf.ts — Argon2id away from the screen. It takes a few seconds, and done on the page itself the chat
 * would not move until it ends. Where a worker cannot be loaded it is done here all the same. When the worker did load and
 * could not do it (no memory), doing it here would only freeze the page before failing too.
 */
import type { Argon2Cost, KdfRequest } from './archive-argon2';

export type { Argon2Cost };

export async function argon2idKey(passphrase: Uint8Array, salt: Uint8Array, cost: Argon2Cost): Promise<Uint8Array> {
  const request: KdfRequest = { passphrase, salt, cost };
  const here = async () => (await import('./archive-argon2')).argon2idHere(request);
  if (typeof Worker === 'undefined') return here();
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL('./archive-kdf.worker.ts', import.meta.url), { type: 'module' });
    const w = worker;
    const key = await new Promise<Uint8Array | null | 'not loaded'>((done) => {
      w.onmessage = (e: MessageEvent<Uint8Array | null>) => done(e.data);
      w.onerror = () => done('not loaded');
      w.postMessage(request);
    });
    if (key === 'not loaded') return await here();
    if (!key) throw new Error('Argon2id: not enough memory.');
    return key;
  } finally {
    worker?.terminate();
  }
}
