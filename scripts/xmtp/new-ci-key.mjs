#!/usr/bin/env node
/**
 * Creates the signing key GitHub CI uses to reach the STAGING XMTP backend (M3). Run once, by the
 * operator, on their own computer; the private key never passes through a chat or a log.
 *
 *   node scripts/xmtp/new-ci-key.mjs                       # creates it; prints the PUBLIC key (safe)
 *   node scripts/xmtp/new-ci-key.mjs --private | Set-Clipboard   # PowerShell: private key to the
 *                                                          # clipboard, then the file is deleted
 *
 * Public key  → Railway, service humanity-ledger: XMTP_BACKEND_CI_PUBLIC_JWK
 * Private key → GitHub, Settings → Secrets and variables → Actions: XMTP_CI_PRIVATE_JWK
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const file = path.join(os.tmpdir(), 'hl-xmtp-ci-key.json');

if (process.argv.includes('--private')) {
  if (!fs.existsSync(file)) {
    console.error('No key waiting. Run without --private first.');
    process.exit(1);
  }
  process.stdout.write(fs.readFileSync(file, 'utf8').trim());
  fs.rmSync(file);
  process.exit(0);
}

const { generateKeyPair, exportJWK } = await import('jose');
const { privateKey } = await generateKeyPair('ES256', { extractable: true });
const jwk = await exportJWK(privateKey);
jwk.kid = 'hl-ci-' + Date.now();
fs.writeFileSync(file, JSON.stringify(jwk), { mode: 0o600 });
const { kty, crv, x, y, kid } = jwk;
console.log(JSON.stringify({ kty, crv, x, y, kid }));
