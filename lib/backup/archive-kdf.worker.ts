/** lib/backup/archive-kdf.worker.ts — one passphrase, one key, and it is closed (archive-kdf.ts). */
import { argon2idHere, type KdfRequest } from './archive-argon2';

self.onmessage = (e: MessageEvent<KdfRequest>) => {
  let key: Uint8Array | null = null;
  try { key = argon2idHere(e.data); } catch { /* no memory for it: the page says so */ }
  self.postMessage(key);
};
