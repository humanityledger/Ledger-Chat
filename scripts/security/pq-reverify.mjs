#!/usr/bin/env node
/**
 * scripts/security/pq-reverify.mjs: re-checks the three layers that
 * lib/security/post-quantum.ts calls `hybrid` (4 Dec 2026; the third, 24 Dec 2026). Run weekly by
 * .github/workflows/pq-reverify.yml; exit 1 when any can no longer be seen, so the claim is
 * corrected instead of drifting.
 *
 *  1. transport: https://ledgerchat.org/cdn-cgi/trace negotiated with this Node's TLS reads
 *     kex=X25519MLKEM768 (needs Node >= 24, OpenSSL 3.5, which offers that group first).
 *  2. xmtp-welcome: the @xmtp/wasm-bindings installed from the lockfile contains the X-Wing
 *     ciphersuite name (XWING_MLKEM_768).
 *  3. device-keys: our own ML-KEM-768 (lib/crypto/ml-kem), under X-Wing when a device is added or a
 *     computer is linked, still agrees with OpenSSL's in both directions, and still disagrees when a
 *     ciphertext is altered; and with @noble/post-quantum's, byte by byte, on 2,000 new keys. Three implementations
 *     written apart are the check we have instead of a review (docs/ADR/010-una-sola-ml-kem.md).
 *
 * And, before anybody depends on them, the signatures of ADR 009 (24 Dec 2026, off): ML-DSA-65 and 87 and
 * SLH-DSA-SHA2-256s of @noble/post-quantum against OpenSSL's, both ways, altered and for another purpose.
 */
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import crypto from 'node:crypto';

export function kexOf(trace) {
  const m = /^kex=([^\r\n]+)$/m.exec(String(trace));
  return m ? m[1].trim() : null;
}

export function wasmHasXwing(buf) {
  return Buffer.from(buf).includes(Buffer.from('XWING_MLKEM_768'));
}

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { timeout: 15000 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve(body));
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}

function wasmFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, n.name);
    if (n.isDirectory()) out.push(...wasmFiles(p));
    else if (n.name.endsWith('.wasm')) out.push(p);
  }
  return out;
}

/** Our ML-KEM-768 against OpenSSL's: how many of `rounds` agreements each way match, and how many altered ones do. */
export async function mlKemAgainstOpenSsl(ours, rounds = 25) {
  const PK = 1184;
  const native = crypto.generateKeyPairSync('ml-kem-768');
  const spki = native.publicKey.export({ format: 'der', type: 'spki' });
  const head = spki.subarray(0, spki.length - PK);
  const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  const out = { weSend: 0, weReceive: 0, altered: 0, rounds };
  for (let i = 0; i < rounds; i++) {
    const kp = crypto.generateKeyPairSync('ml-kem-768');
    const pk = new Uint8Array(kp.publicKey.export({ format: 'der', type: 'spki' }).subarray(-PK));
    const sent = ours.encapsulateInternal(pk, new Uint8Array(crypto.randomBytes(32)));
    if (same(crypto.decapsulate(kp.privateKey, sent.cipherText), sent.sharedSecret)) out.weSend++;
    const mine = ours.keygenInternal(new Uint8Array(crypto.randomBytes(32)), new Uint8Array(crypto.randomBytes(32)));
    const key = crypto.createPublicKey({ key: Buffer.concat([head, Buffer.from(mine.publicKey)]), format: 'der', type: 'spki' });
    const { sharedKey, ciphertext } = crypto.encapsulate(key);
    if (same(ours.mlKem768.decapsulate(new Uint8Array(ciphertext), mine.secretKey), sharedKey)) out.weReceive++;
    const bad = new Uint8Array(ciphertext);
    bad[i * 40] ^= 1;
    if (same(ours.mlKem768.decapsulate(bad, mine.secretKey), sharedKey)) out.altered++;
  }
  return out;
}

/** Our ML-KEM-768 against another library's (`theirs`: noble's ml_kem768). Counts the rounds where anything differs, or an altered ciphertext is accepted. */
export function mlKemAgainstNoble(ours, theirs, rounds = 2000) {
  const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  let different = 0;
  for (let i = 0; i < rounds; i++) {
    const seed = new Uint8Array(crypto.randomBytes(64)), m = new Uint8Array(crypto.randomBytes(32));
    const a = ours.keygenInternal(seed.subarray(0, 32), seed.subarray(32)), b = theirs.keygen(seed);
    const ea = ours.encapsulateInternal(a.publicKey, m), eb = theirs.encapsulate(b.publicKey, m);
    const bad = Uint8Array.from(ea.cipherText);
    bad[crypto.randomInt(bad.length)] ^= 1 << crypto.randomInt(8);
    const x = ours.mlKem768.decapsulate(bad, a.secretKey);
    if (!same(a.publicKey, b.publicKey) || !same(a.secretKey, b.secretKey) || !same(ea.cipherText, eb.cipherText) || !same(ea.sharedSecret, eb.sharedSecret)
      || !same(ours.mlKem768.decapsulate(ea.cipherText, a.secretKey), eb.sharedSecret) || !same(x, theirs.decapsulate(bad, b.secretKey)) || same(x, ea.sharedSecret)) different++;
  }
  return { different, rounds };
}

/** noble's signatures against OpenSSL's. `sizes`: length of the public key. Counts what each accepts of the other. */
export async function signaturesAgainstOpenSsl(alg, name, publicKeyBytes, rounds) {
  const context = Buffer.from('hl/pq-reverify/v1');
  const spki = crypto.generateKeyPairSync(name).publicKey.export({ format: 'der', type: 'spki' });
  const head = spki.subarray(0, spki.length - publicKeyBytes);
  const out = { theyAccept: 0, weAccept: 0, wrong: 0, rounds };
  const says = (f) => { try { return f() === true; } catch { return false; } };
  for (let i = 0; i < rounds; i++) {
    const message = crypto.randomBytes(40 + i), other = Buffer.from('hl/other/v1');
    const mine = alg.keygen(new Uint8Array(crypto.randomBytes(alg.lengths.seed)));
    const key = crypto.createPublicKey({ key: Buffer.concat([head, Buffer.from(mine.publicKey)]), format: 'der', type: 'spki' });
    const sig = alg.sign(new Uint8Array(message), mine.secretKey, { context: new Uint8Array(context) });
    if (says(() => crypto.verify(null, message, { key, context }, sig))) out.theyAccept++;
    const kp = crypto.generateKeyPairSync(name);
    const pk = new Uint8Array(kp.publicKey.export({ format: 'der', type: 'spki' }).subarray(-publicKeyBytes));
    const theirs = new Uint8Array(crypto.sign(null, message, { key: kp.privateKey, context }));
    const we = (s, m, c) => says(() => alg.verify(s, new Uint8Array(m), pk, { context: new Uint8Array(c) }));
    if (we(theirs, message, context)) out.weAccept++;
    const bad = Uint8Array.from(theirs);
    bad[(i * 997) % bad.length] ^= 1;
    if (we(bad, message, context) || we(theirs, Buffer.concat([message, Buffer.from('x')]), context) || we(theirs, message, other) || says(() => crypto.verify(null, message, { key, context: other }, sig))) out.wrong++;
  }
  return out;
}

async function main() {
  const failures = [];
  const url = process.env.PQ_TRACE_URL || 'https://ledgerchat.org/cdn-cgi/trace';
  try {
    const kex = kexOf(await get(url));
    console.log(`transport: ${url} kex=${kex} (node ${process.version}, openssl ${process.versions.openssl})`);
    if (kex !== 'X25519MLKEM768') failures.push(`transport: kex is ${kex}, not X25519MLKEM768`);
  } catch (e) {
    failures.push(`transport: ${e.message}`);
  }
  const dir = path.join('node_modules', '@xmtp', 'wasm-bindings');
  const pkg = fs.existsSync(path.join(dir, 'package.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version : null;
  const hit = wasmFiles(dir).some((f) => wasmHasXwing(fs.readFileSync(f)));
  console.log(`xmtp-welcome: @xmtp/wasm-bindings ${pkg} X-Wing ${hit ? 'present' : 'ABSENT'}`);
  if (!hit) failures.push('xmtp-welcome: XWING_MLKEM_768 not found in @xmtp/wasm-bindings');
  try {
    const ours = await import(new URL('../../lib/crypto/ml-kem/ml-kem-768.ts', import.meta.url).href);
    const r = await mlKemAgainstOpenSsl(ours);
    console.log(`device-keys: ML-KEM-768 against OpenSSL, we send ${r.weSend}/${r.rounds}, we receive ${r.weReceive}/${r.rounds}, altered accepted ${r.altered}`);
    if (r.weSend !== r.rounds || r.weReceive !== r.rounds || r.altered) failures.push('device-keys: our ML-KEM-768 no longer agrees with OpenSSL');
    const n = mlKemAgainstNoble(ours, (await import('@noble/post-quantum/ml-kem.js')).ml_kem768);
    console.log(`device-keys: ML-KEM-768 against @noble/post-quantum, ${n.different} different in ${n.rounds}`);
    if (n.different) failures.push('device-keys: our ML-KEM-768 no longer agrees with @noble/post-quantum');
  } catch (e) {
    failures.push(`device-keys: ${e.message}`);
  }
  try {
    const { ml_dsa65, ml_dsa87 } = await import('@noble/post-quantum/ml-dsa.js');
    const { slh_dsa_sha2_256s } = await import('@noble/post-quantum/slh-dsa.js');
    for (const [name, alg, size, rounds] of [['ml-dsa-65', ml_dsa65, 1952, 25], ['ml-dsa-87', ml_dsa87, 2592, 10], ['slh-dsa-sha2-256s', slh_dsa_sha2_256s, 64, 1]]) {
      const r = await signaturesAgainstOpenSsl(alg, name, size, rounds);
      console.log(`signatures (off): ${name} against OpenSSL, it accepts ours ${r.theyAccept}/${rounds}, we accept its ${r.weAccept}/${rounds}, wrong ones accepted ${r.wrong}`);
      if (r.theyAccept !== rounds || r.weAccept !== rounds || r.wrong) failures.push(`signatures: ${name} no longer agrees with OpenSSL (docs/ADR/009: do not turn PQ_SIGNIN on)`);
    }
  } catch (e) {
    failures.push(`signatures: ${e.message}`);
  }
  if (failures.length) {
    console.error(failures.join('\n'));
    console.error('What failed is no longer verified: correct lib/security/post-quantum.ts, or keep it off if it is off.');
    process.exit(1);
  }
  console.log('ok: the three hybrid layers re-verified, and the signatures that are still off');
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) main().catch((e) => { console.error(e); process.exit(1); });
