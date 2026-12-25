/**
 * The root that appoints the server's post-quantum keys (lib/crypto/server-keys.ts). For a computer that is off line:
 * install the project there, disconnect it, run this, and take away only the public files.
 *
 *   node scripts/security/server-root.mjs root <new secret file>
 *       makes the root. Prints its public half, for deployments/server-signing-roots.json. Keep two copies of the secret file
 *       in two places, never on a connected machine.
 *   node scripts/security/server-root.mjs key <root secret file> <use> <from> <to> <new secret file>
 *       makes an ML-DSA-87 key for the server and prints its certificate. Days are YYYY-MM-DD, at most 100 apart.
 *
 * No secret is ever printed, and no file is overwritten. Node 22.18 or later (it reads the TypeScript of lib by itself; with
 * tsx the signature of the root takes a minute instead of four seconds).
 */
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { slh_dsa_sha2_256s } from '@noble/post-quantum/slh-dsa.js';
import { certificateText, certifiedKey, MAX_DAYS, SERVER_CERT_SCHEME } from '../../lib/crypto/server-keys.ts';

const b64u = (b) => Buffer.from(b).toString('base64url');
const keep = (file, kind, b) => writeFileSync(file, `${kind}.${b64u(b)}\n`, { flag: 'wx', mode: 0o600 });

async function main() {
  const [what, ...a] = process.argv.slice(2);
  if (what === 'root' && a.length === 1) {
    const k = slh_dsa_sha2_256s.keygen(new Uint8Array(randomBytes(slh_dsa_sha2_256s.lengths.seed)));
    keep(a[0], 'slh-dsa-sha2-256s', k.secretKey);
    console.log(JSON.stringify({ key: b64u(k.publicKey), added: new Date().toISOString().slice(0, 10) }));
  } else if (what === 'key' && a.length === 5) {
    const [rootFile, use, from, to, out] = a;
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    if (!(days >= 0 && days <= MAX_DAYS)) throw new Error(`The days are YYYY-MM-DD, in order, at most ${MAX_DAYS} apart.`);
    const [kind, secret] = readFileSync(rootFile, 'utf8').trim().split('.');
    if (kind !== 'slh-dsa-sha2-256s') throw new Error('That is not a root.');
    const root = new Uint8Array(Buffer.from(secret, 'base64url'));
    const k = ml_dsa87.keygen(new Uint8Array(randomBytes(32)));
    const c = { v: 1, use, from, to, key: b64u(k.publicKey) };
    const enc = (s) => new TextEncoder().encode(s);
    const cert = { ...c, sig: b64u(slh_dsa_sha2_256s.sign(enc(certificateText(c)), root, { context: enc(SERVER_CERT_SCHEME) })) };
    const pub = b64u(slh_dsa_sha2_256s.getPublicKey(root));
    if (!(await certifiedKey(cert, c.use, { version: 1, roots: [{ key: pub, added: from }] }, new Date(from)))) throw new Error('The certificate does not verify: look at the use and the days.');
    keep(out, 'ml-dsa-87', k.secretKey);
    console.log(JSON.stringify(cert));
  } else {
    console.error('server-root.mjs root <new secret file> | key <root secret file> <use> <from> <to> <new secret file>');
    process.exit(2);
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
