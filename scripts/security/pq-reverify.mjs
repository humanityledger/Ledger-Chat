#!/usr/bin/env node
/**
 * scripts/security/pq-reverify.mjs: re-checks, from outside, the two layers that
 * lib/security/post-quantum.ts calls `hybrid` (4 Dec 2026). Run weekly by
 * .github/workflows/pq-reverify.yml; exit 1 when either can no longer be seen, so the claim is
 * corrected instead of drifting.
 *
 *  1. transport: https://ledgerchat.org/cdn-cgi/trace negotiated with this Node's TLS reads
 *     kex=X25519MLKEM768 (needs Node >= 24, OpenSSL 3.5, which offers that group first).
 *  2. xmtp-welcome: the @xmtp/wasm-bindings installed from the lockfile contains the X-Wing
 *     ciphersuite name (XWING_MLKEM_768).
 */
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';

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
  if (failures.length) {
    console.error(failures.join('\n'));
    console.error('A layer marked hybrid in lib/security/post-quantum.ts is no longer verified: correct the inventory.');
    process.exit(1);
  }
  console.log('ok: both hybrid layers re-verified');
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) main().catch((e) => { console.error(e); process.exit(1); });
