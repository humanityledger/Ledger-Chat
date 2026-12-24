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
 *     ciphertext is altered. Two implementations written apart are the check we have instead of a review.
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
    const r = await mlKemAgainstOpenSsl(await import(new URL('../../lib/crypto/ml-kem/ml-kem-768.ts', import.meta.url).href));
    console.log(`device-keys: ML-KEM-768 against OpenSSL, we send ${r.weSend}/${r.rounds}, we receive ${r.weReceive}/${r.rounds}, altered accepted ${r.altered}`);
    if (r.weSend !== r.rounds || r.weReceive !== r.rounds || r.altered) failures.push('device-keys: our ML-KEM-768 no longer agrees with OpenSSL');
  } catch (e) {
    failures.push(`device-keys: ${e.message}`);
  }
  if (failures.length) {
    console.error(failures.join('\n'));
    console.error('A layer marked hybrid in lib/security/post-quantum.ts is no longer verified: correct the inventory.');
    process.exit(1);
  }
  console.log('ok: the three hybrid layers re-verified');
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) main().catch((e) => { console.error(e); process.exit(1); });
