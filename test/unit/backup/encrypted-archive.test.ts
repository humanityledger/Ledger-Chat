/** The file with a copy of the chats: what it is sealed with, that older ones open, and what a hostile one cannot do. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { argon2id } from '@noble/hashes/argon2';
import { ARGON2_COST, openArchive, passphraseProblem, sealArchive } from '@/lib/backup/encrypted-archive';
import { argon2idKey } from '@/lib/backup/archive-kdf';

const PASS = 'correct horse battery staple';
const DATA = { kind: 'chat-history', messages: [{ id: 'm1', content: 'hola' }], conversations: [] };
/** The least that is accepted, so that the tests do not take minutes. */
const LIGHT = { m: 19_456, t: 1, p: 1 };
const hex = (u: Uint8Array) => Buffer.from(u).toString('hex');

/** Made on 26 Dec 2026 by the code that people had until then. It must open for ever. */
const V1 = {"format":"ledger-chat-archive","v":1,"kdf":"PBKDF2-SHA256","iterations":600000,"salt":"pPwtLPkcCkLeTetEsYTnvg==","iv":"y/0mQagSs2uXFh+z","ciphertext":"MegcIlH22aYIukSfYU9IdyFc1Km97xMQowgnv4V/Qgb4A6cI8Zk+JXpIAIuC6l4GwUoSXhjmN5zyyLHu5jX7XgbRCuByNW2F57hQ3WRHWY7vki5uce18Ot7bA/whfCbEKd+wvRcyTb2RECxSpw=="};
const V1_PASS = 'contraseña larga de 2026';
const V1_DATA = { kind: 'chat-history', messages: [{ id: 'm1', content: 'hola, señora' }], conversations: [] };

describe('encrypted archive', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('round-trips with the right passphrase and hides the content', async () => {
    const sealed = await sealArchive(DATA, PASS, LIGHT);
    expect(JSON.stringify(sealed)).not.toContain('hola');
    expect(await openArchive(JSON.parse(JSON.stringify(sealed)), PASS)).toEqual(DATA);
  });

  it('refuses a wrong passphrase, and any change: in the body, or in what the header says', async () => {
    const sealed = await sealArchive(DATA, PASS, LIGHT);
    await expect(openArchive(sealed, PASS + '!')).rejects.toThrow('Wrong passphrase or damaged file.');
    const other = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
    for (const change of [{ ciphertext: other(sealed.ciphertext) }, { iv: other(sealed.iv) }, { salt: other(sealed.salt) }, { t: 2 }, { p: 2 }, { m: 19_464 }]) {
      await expect(openArchive({ ...sealed, ...change }, PASS), JSON.stringify(change)).rejects.toThrow('Wrong passphrase or damaged file.');
    }
  });

  it('rejects weak passphrases and foreign files', async () => {
    expect(passphraseProblem('short')).toMatch(/at least/);
    expect(passphraseProblem('aaaaaaaaaaaaaa')).toMatch(/repeated/);
    await expect(sealArchive(DATA, 'short')).rejects.toThrow();
    for (const what of [{ hello: 1 }, null, undefined, 'text', 7, []]) await expect(openArchive(what, PASS)).rejects.toThrow('not a Ledger Chat archive');
  });

  it('is written with Argon2id at 64 MiB and three passes, and says so', async () => {
    expect(ARGON2_COST).toEqual({ m: 65_536, t: 3, p: 1 });
    // As the two screens call it, without saying the cost.
    expect(await sealArchive(DATA, PASS)).toMatchObject({ format: 'ledger-chat-archive', v: 2, kdf: 'Argon2id', m: 65_536, t: 3, p: 1 });
    const sealed = await sealArchive(DATA, PASS, LIGHT);
    const again = await sealArchive(DATA, PASS, LIGHT);
    expect(again.salt).not.toBe(sealed.salt);
    expect(again.iv).not.toBe(sealed.iv);
  }, 60_000);

  it('Argon2id is the one of the standard: RFC 9106, and the reference code in C at our cost', async () => {
    const f = (n: number, b: number) => new Uint8Array(n).fill(b);
    expect(hex(argon2id(f(32, 1), f(16, 2), { t: 3, m: 32, p: 4, dkLen: 32, key: f(8, 3), personalization: f(12, 4) }))).toBe('0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659');
    // argon2-cffi 25 (the C library), 26 Dec 2026: same passphrase, salt 00…0f.
    expect(hex(await argon2idKey(new TextEncoder().encode(V1_PASS), Uint8Array.from({ length: 16 }, (_, i) => i), ARGON2_COST))).toBe('29cb82d521d72224c21c3ba97c7d0ce026b4e4e2c302fac328f0009806ef4ab0');
  }, 60_000);

  it('a file made before still opens, however the keyboard writes the accents', async () => {
    expect(await openArchive(V1, V1_PASS)).toEqual(V1_DATA);
    expect(await openArchive(V1, V1_PASS.normalize('NFD'))).toEqual(V1_DATA);
    await expect(openArchive(V1, 'contrasena larga de 2026')).rejects.toThrow('Wrong passphrase or damaged file.');
    // The new ones too, sealed on one keyboard and opened on another.
    const sealed = await sealArchive(DATA, V1_PASS.normalize('NFD'), LIGHT);
    expect(await openArchive(sealed, V1_PASS.normalize('NFC'))).toEqual(DATA);
  });

  it('a file cannot ask for a cost that hangs the phone, nor for one that protects nothing', async () => {
    const sealed = await sealArchive(DATA, PASS, LIGHT);
    for (const cost of [{ m: 131_073 }, { m: 19_455 }, { t: 5 }, { t: 0 }, { p: 5 }, { p: 0 }, { m: '65536' }, { m: 65_536.5 }, { m: undefined }]) {
      await expect(openArchive({ ...sealed, ...cost }, PASS), JSON.stringify(cost)).rejects.toThrow('not a Ledger Chat archive');
    }
    for (const iterations of [99_999, 2_000_001, '600000']) await expect(openArchive({ ...V1, iterations }, V1_PASS)).rejects.toThrow('not a Ledger Chat archive');
    // One version cannot be dressed as the other.
    await expect(openArchive({ ...sealed, v: 1 }, PASS)).rejects.toThrow('not a Ledger Chat archive');
    await expect(openArchive({ ...V1, v: 2 }, V1_PASS)).rejects.toThrow('not a Ledger Chat archive');
  });

  it('the key is made in a worker, which is closed; if it does not load, it is made here, and if it had no memory, it says so', async () => {
    const salt = new Uint8Array(16), pass = new TextEncoder().encode(PASS), here = argon2id(pass, salt, { ...LIGHT, dkLen: 32 });
    const ended = vi.fn();
    let answer: Uint8Array | null | 'broken' = new Uint8Array(32).fill(7);
    vi.stubGlobal('Worker', class {
      onmessage: ((e: unknown) => void) | null = null; onerror: (() => void) | null = null;
      postMessage() { queueMicrotask(() => (answer === 'broken' ? this.onerror?.() : this.onmessage?.({ data: answer }))); }
      terminate() { ended(); }
    });
    expect(hex(await argon2idKey(pass, salt, LIGHT))).toBe('07'.repeat(32));
    answer = 'broken';
    expect(await argon2idKey(pass, salt, LIGHT)).toEqual(here);
    answer = null;
    await expect(argon2idKey(pass, salt, LIGHT)).rejects.toThrow('not enough memory');
    expect(ended).toHaveBeenCalledTimes(3);
  });
});
