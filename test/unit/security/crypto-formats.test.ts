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
  it('no curve is used for our own keys or signatures outside the register (24 Dec 2026)', () => {
    // Until then the transfer of the account root to a new device, on P-256 alone, was in no inventory.
    const registered = new Set(CRYPTO_FORMATS.map((f) => f.file));
    const elsewhere: Record<string, string> = {
      'lib/crypto/hybrid-seal.ts': 'device-add and link-computer',
      'lib/crypto/pq-envelope/xwing.ts': 'X-Wing itself',
      'lib/calls/seal/identity.ts': 'the certificate of WebRTC, which the browser asks to be of a curve; call-seal checks whose it is',
      'lib/onion/OnionRouter.ts': 'onion',
      'lib/aztec/oxide/operation.ts': 'the Ethereum signature an Oxide withdrawal needs',
      'lib/aztec/oxide/nitro.ts': 'checks what AWS and Aztec Labs sign',
      'lib/aztec/oxide/x509.ts': 'checks what AWS signs',
      'lib/document/policy.ts': 'which curves a country may sign with',
      'lib/document/legacy-id.ts': 'reads the signature of a country',
      'lib/document/seal-key.ts': 'document-reading',
      'lib/aztec/wallet/passkey.ts': 'asks the browser for a passkey; its signature is not used',
      'lib/g8/passkeyAccount.ts': 'the account key, layer account-key of the post-quantum inventory',
    };
    const uses = /namedCurve:|createECDH\(|generateKeyPairSync\(|name: 'X25519'|@noble\/curves|importJWK\(.*ES256|prime256v1/;
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (!/artifacts|node_modules/.test(p)) walk(p); }
        else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) && uses.test(fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))) found.push(p);
      }
    };
    ['lib', 'app', 'components', 'hooks'].forEach(walk);
    expect(found.filter((f) => !registered.has(f) && !elsewhere[f])).toEqual([]);
  });
  it('a reader refuses an unknown version instead of guessing', async () => {
    let msg = '';
    try { await openArchive({ format: 'ledger-chat-archive', v: 3, kdf: 'Argon2id', m: 65536, t: 3, p: 1, salt: 'AA', iv: 'AA', ciphertext: 'AA' }, 'x'); } catch (e) { msg = (e as Error).message; }
    expect(msg).toBe('This is not a Ledger Chat archive.');
  });
});
