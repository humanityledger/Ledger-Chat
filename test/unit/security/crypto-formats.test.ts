/** Every format we define names its algorithms and version, so a primitive can be replaced (4 Dec 2026). */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CRYPTO_FORMATS } from '@/lib/security/crypto-formats';
import { openArchive } from '@/lib/backup/encrypted-archive';

describe('crypto format register', () => {
  for (const f of CRYPTO_FORMATS) {
    it(`${f.id}: its identifiers are in ${f.file}`, () => {
      const src = fs.readFileSync(f.file, 'utf8');
      for (const id of f.identifiers) expect(src, id).toContain(id);
    });
  }
  it('every id is unique and every file exists', () => {
    expect(new Set(CRYPTO_FORMATS.map((f) => f.id)).size).toBe(CRYPTO_FORMATS.length);
    for (const f of CRYPTO_FORMATS) expect(fs.existsSync(f.file), f.file).toBe(true);
  });
  it('a reader refuses an unknown version instead of guessing', async () => {
    let msg = '';
    try { await openArchive({ format: 'ledger-chat-archive', v: 2, kdf: 'PBKDF2-SHA256', iterations: 600000, salt: 'AA', iv: 'AA', ciphertext: 'AA' }, 'x'); } catch (e) { msg = (e as Error).message; }
    expect(msg).not.toBe('');
  });
});
