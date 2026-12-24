/** What the device keeps for the agent, on a real (in-memory) IndexedDB. */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addSpend, cleanPrefs, CONSENT, DB_NAME, DEFAULT_PREFS, deleteAllChats, deleteChat, eraseAll, forgetKey, listChats, loadFile, loadKey, loadPrefs, saveChat, saveFile, saveKey, savePrefs, spentIn } from '@/lib/assistant/store';
import type { Chat } from '@/lib/assistant/types';

const KEY = 'sk-ant-api03-SECRETSECRETSECRETSECRET';
const chat = (id: string, at: number, words = 'PRIVATEWORDS'): Chat => ({ id, at, turns: [{ role: 'user', text: words, at, files: [{ id: `f${id}`, kind: 'image', name: 'a.jpg', mime: 'image/jpeg', size: 3, tokens: 9 }] }] });

const raw = async (): Promise<Array<{ id: string; iv: Uint8Array; data: ArrayBuffer }>> => {
  const d = await new Promise<IDBDatabase>((r) => { const q = indexedDB.open(DB_NAME); q.onsuccess = () => r(q.result); });
  const all = await new Promise<never[]>((r) => { const q = d.transaction('sealed').objectStore('sealed').getAll(); q.onsuccess = () => r(q.result as never[]); });
  d.close();
  return all;
};
beforeEach(() => eraseAll());

describe('the store', () => {
  it('gives back the key, the choices, the conversations and the files', async () => {
    expect(await loadKey()).toBeNull();
    await saveKey(KEY); await savePrefs({ ...DEFAULT_PREFS, consent: CONSENT, about: 'My name is Ana' });
    await saveChat(chat('1', 1)); await saveChat(chat('2', 5)); await saveFile('f1', new Uint8Array([1, 2, 3]));
    expect(await loadKey()).toBe(KEY);
    expect((await loadPrefs()).about).toBe('My name is Ana');
    expect((await listChats()).map((c) => c.id)).toEqual(['2', '1']);
    expect([...(await loadFile('f1'))!]).toEqual([1, 2, 3]);
  });
  it('nothing readable reaches the disk', async () => {
    await saveKey(KEY); await saveChat(chat('1', 1)); await saveFile('f1', new TextEncoder().encode('PHOTOPHOTO'));
    const all = await raw();
    expect(all).toHaveLength(3);
    for (const r of all) expect(Buffer.from(r.data).toString('latin1')).not.toMatch(/SECRET|PRIVATEWORDS|PHOTO|sk-ant/);
    expect(new Set(all.map((r) => Buffer.from(r.iv).toString('hex'))).size).toBe(3);
  });
  it('a record moved to another name does not open', async () => {
    await saveKey(KEY); await savePrefs(DEFAULT_PREFS);
    const [k] = (await raw()).filter((r) => r.id === 'key');
    const d = await new Promise<IDBDatabase>((r) => { const q = indexedDB.open(DB_NAME); q.onsuccess = () => r(q.result); });
    await new Promise<void>((r) => { const t = d.transaction('sealed', 'readwrite'); t.objectStore('sealed').put({ ...k, id: 'prefs' }); t.oncomplete = () => r(); });
    d.close();
    expect(await loadPrefs()).toEqual(DEFAULT_PREFS);
  });
  it('the encryption key cannot be taken out', async () => {
    await saveKey(KEY);
    const d = await new Promise<IDBDatabase>((r) => { const q = indexedDB.open(DB_NAME); q.onsuccess = () => r(q.result); });
    const k = await new Promise<CryptoKey>((r) => { const q = d.transaction('keys').objectStore('keys').get('k'); q.onsuccess = () => r(q.result); });
    d.close();
    expect(k.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', k)).rejects.toThrow();
  });
  it('deleting a conversation deletes its photos, and only its own', async () => {
    await saveChat(chat('1', 1)); await saveChat(chat('2', 2)); await saveFile('f1', new Uint8Array([1])); await saveFile('f2', new Uint8Array([2])); await saveKey(KEY);
    await deleteChat(chat('1', 1));
    expect([(await listChats()).length, await loadFile('f1'), (await loadFile('f2'))?.length]).toEqual([1, null, 1]);
    await deleteAllChats();
    expect([(await listChats()).length, await loadFile('f2'), await loadKey()]).toEqual([0, null, KEY]);
  });
  it('costs added at the same time are all counted', async () => {
    await Promise.all(Array.from({ length: 40 }, () => addSpend('2026-12', 25)));
    expect(await spentIn('2026-12')).toBe(1_000);
    expect(await spentIn('2027-01')).toBe(0);
    for (const bad of [-5, NaN, Infinity]) await addSpend('2026-12', bad);
    expect(await spentIn('2026-12')).toBe(1_000);
  });
  it('erasing leaves nothing, and it works again afterwards', async () => {
    await saveKey(KEY); await saveChat(chat('1', 1)); await addSpend('2026-12', 7);
    await eraseAll();
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(DB_NAME);
    expect([await loadKey(), (await listChats()).length, await spentIn('2026-12')]).toEqual([null, 0, 0]);
    await saveKey(KEY); await forgetKey();
    expect(await loadKey()).toBeNull();
  });
  it('odd choices become safe ones: no unlimited spending by a damaged record', () => {
    expect(cleanPrefs({ cap: 1e15, model: 'gpt' as never, consent: 99, search: 'yes' as never, about: 'x'.repeat(5_000) })).toEqual({ ...DEFAULT_PREFS, about: 'x'.repeat(1_000) });
    expect(cleanPrefs(null)).toEqual(DEFAULT_PREFS);
  });
});
