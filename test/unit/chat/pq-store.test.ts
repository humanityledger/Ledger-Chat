/**
 * lib/chat/pq-store.ts: encrypted IndexedDB store of the post-quantum layer.
 */
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { createPqStore, forgetPqTexts, wipePqStore } from '@/lib/chat/pq-store';
import { emptyState } from '@/lib/crypto/pq-envelope/session';

function rawRows(store: 'state' | 'plain'): Promise<Array<{ id: string; iv: Uint8Array; ct: Uint8Array }>> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('hl-pq-v2', 1);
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
    const st = { ...emptyState(), enabled: true, rev: 1 };
    await s.save('dm-1', st);
    await s.putPlain('dm-1', 'msg-1', 'texto secreto');
    expect(await s.load('dm-1')).toEqual(st);
    expect(await s.getPlain('dm-1', 'msg-1')).toBe('texto secreto');
    expect(await s.load('dm-2')).toBeNull();
    const rows = await rawRows('plain');
    const bytes = rows.map((r) => new TextDecoder().decode(r.ct)).join('');
    expect(bytes).not.toContain('texto secreto');
  });

  it('two pages: the one that read an older state is told, and what is there stays', async () => {
    const [one, two] = [createPqStore('inbox-r'), createPqStore('inbox-r')];
    await one.save('dm-1', { ...emptyState(), rev: 1, enabled: true });
    await expect(two.save('dm-1', { ...emptyState(), rev: 1 })).rejects.toMatchObject({ name: 'StaleStateError' });
    await expect(two.save('dm-1', { ...emptyState(), rev: 3 })).rejects.toMatchObject({ name: 'StaleStateError' });
    expect((await two.load('dm-1'))!.enabled).toBe(true);
    await two.save('dm-1', { ...emptyState(), rev: 2 });
    await expect(two.save('dm-9', { ...emptyState(), rev: 7 })).rejects.toMatchObject({ name: 'StaleStateError' }); // wiped meanwhile
  });

  it('an altered state starts over with the layer on; a key that cannot be read now is an error, not an absence', async () => {
    const s = createPqStore('inbox-k');
    await s.save('dm-1', { ...emptyState(), rev: 1, enabled: true, me: 'x' });
    const real = IDBDatabase.prototype.transaction;
    const { createPqStore: fresh } = await (vi.resetModules(), import('@/lib/chat/pq-store'));
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...a: Parameters<typeof real>) { if (a[0] === 'meta') throw new Error('UnknownError: internal error'); return real.apply(this, a); } as typeof real;
    try { await expect(fresh('inbox-k').load('dm-1')).rejects.toThrow('internal error'); } finally { IDBDatabase.prototype.transaction = real; }
    expect((await fresh('inbox-k').load('dm-1'))!.me).toBe('x');
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('hl-pq-v2', 1);
      req.onsuccess = () => {
        const tx = req.result.transaction('state', 'readwrite'), rows = tx.objectStore('state'), get = rows.get('inbox-k|dm-1');
        get.onsuccess = () => { const ct = Uint8Array.from(get.result.ct); ct[3] ^= 1; rows.put({ ...get.result, ct }); };
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
    expect(await s.load('dm-1')).toMatchObject({ enabled: true, me: '', send: null, rev: 1 });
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
      const req = indexedDB.open('hl-pq-v2', 1);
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

  it('the text of a deleted message goes, in every chat it is in, and the others stay', async () => {
    const s = createPqStore('inbox-e');
    await s.putPlain('dm-1', 'm1', 'borrado');
    await s.putPlain('dm-1', 'm11', 'se queda');
    await s.putPlain('dm-1', 'env:abc', 'propio');
    await forgetPqTexts(['m1', 'never-seen']);
    expect(await s.getPlain('dm-1', 'm1')).toBe('');
    expect(await s.getPlain('dm-1', 'm11')).toBe('se queda');
    await s.dropPlain!('dm-1', 'env:abc');
    expect(await s.getPlain('dm-1', 'env:abc')).toBeNull();
  });

  it('wipe deletes everything', async () => {
    const s = createPqStore('inbox-d');
    await s.putPlain('dm-1', 'm', 'x');
    await wipePqStore();
    expect(await createPqStore('inbox-d').getPlain('dm-1', 'm')).toBeNull();
  });
});
