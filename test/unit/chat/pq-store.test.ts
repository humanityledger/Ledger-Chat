/**
 * lib/chat/pq-store.ts: encrypted IndexedDB store of the post-quantum layer.
 */
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createPqStore, wipePqStore } from '@/lib/chat/pq-store';
import { emptyState } from '@/lib/crypto/pq-envelope/session';

function rawRows(store: 'state' | 'plain'): Promise<Array<{ id: string; iv: Uint8Array; ct: Uint8Array }>> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('hl-pq-v1', 1);
    req.onsuccess = () => {
      const db = req.result;
      const r = db.transaction(store, 'readonly').objectStore(store).getAll();
      r.onsuccess = () => {
        db.close();
        resolve(r.result);
      };
      r.onerror = () => reject(r.error);
    };
    req.onerror = () => reject(req.error);
  });
}

describe('pq-store', () => {
  it('round-trips state and plaintext, encrypted at rest', async () => {
    const s = createPqStore('inbox-a');
    const st = { ...emptyState(), enabled: true };
    await s.save('dm-1', st);
    await s.putPlain('dm-1', 'msg-1', 'texto secreto');
    expect(await s.load('dm-1')).toEqual(st);
    expect(await s.getPlain('dm-1', 'msg-1')).toBe('texto secreto');
    expect(await s.load('dm-2')).toBeNull();
    const rows = await rawRows('plain');
    const bytes = rows.map((r) => new TextDecoder().decode(r.ct)).join('');
    expect(bytes).not.toContain('texto secreto');
  });

  it('keeps two accounts in one browser apart', async () => {
    const a = createPqStore('inbox-a');
    const b = createPqStore('inbox-b');
    await a.putPlain('dm-x', 'm', 'de A');
    expect(await b.getPlain('dm-x', 'm')).toBeNull();
  });

  it('treats an altered or moved row as absent', async () => {
    const s = createPqStore('inbox-c');
    await s.putPlain('dm-1', 'm1', 'uno');
    await s.putPlain('dm-1', 'm2', 'dos');
    const rows = await rawRows('plain');
    const r1 = rows.find((r) => r.id.endsWith('|m1'))!;
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('hl-pq-v1', 1);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('plain', 'readwrite');
        const ct = Uint8Array.from(r1.ct);
        ct[0] ^= 1;
        tx.objectStore('plain').put({ ...r1, ct });
        // The same ciphertext under another id must not open either (the id is authenticated).
        tx.objectStore('plain').put({ ...r1, id: r1.id.replace('|m1', '|m3') });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
    expect(await s.getPlain('dm-1', 'm1')).toBeNull();
    expect(await s.getPlain('dm-1', 'm3')).toBeNull();
    expect(await s.getPlain('dm-1', 'm2')).toBe('dos');
  });

  it('wipe deletes everything', async () => {
    const s = createPqStore('inbox-d');
    await s.putPlain('dm-1', 'm', 'x');
    await wipePqStore();
    expect(await createPqStore('inbox-d').getPlain('dm-1', 'm')).toBeNull();
  });
});
