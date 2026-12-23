#!/usr/bin/env node
/**
 * Prints, as PEM, the public key that our XMTP backend checks tokens with (config.toml, [[auth.keys]]).
 *
 *   node scripts/xmtp/jwks-to-pem.mjs [url or file]     default: https://ledgerchat.org/api/xmtp/jwks
 *
 * Only the public half is read and printed. It stops if the JWKS carries a private part, if the key is
 * not ES256 on P-256, or if its kid is not one that config.toml accepts. Steps: docs/xmtp/FLY_IO.md.
 */
import { createPublicKey } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function acceptedKids(toml) {
  return [...toml.matchAll(/^\[\[auth\.keys\]\][^[]*?^kid = "([^"]+)"/gm)].map((m) => m[1]);
}

export function pemFor(jwks, kids) {
  const keys = Array.isArray(jwks?.keys) ? jwks.keys : [];
  if (keys.some((k) => 'd' in k)) throw new Error('The JWKS carries a private key. Rotate it now and do not use it.');
  const key = keys.find((k) => kids.includes(k.kid));
  if (!key) throw new Error(`No key with a kid that config.toml accepts (${kids.join(', ')}). Published: ${keys.map((k) => k.kid).join(', ') || 'none'}.`);
  if (key.kty !== 'EC' || key.crv !== 'P-256') throw new Error('The key is not EC P-256.');
  const { kty, crv, x, y } = key;
  return createPublicKey({ key: { kty, crv, x, y }, format: 'jwk' }).export({ type: 'spki', format: 'pem' }).toString();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const from = process.argv[2] ?? 'https://ledgerchat.org/api/xmtp/jwks';
  try {
    let text;
    if (/^https:\/\//.test(from)) {
      const res = await fetch(from, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`${from} answered ${res.status}.`);
      text = await res.text();
    } else text = readFileSync(from, 'utf8');
    const toml = readFileSync(new URL('../../config.toml', import.meta.url), 'utf8');
    process.stdout.write(pemFor(JSON.parse(text), acceptedKids(toml)));
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
