#!/usr/bin/env node
/**
 * scripts/transparency/new-key.mjs: a key for the log of names (docs/security/NAME_TRANSPARENCY.md).
 * Run it on your own computer. The first line is a secret of the server; the second is part of the app.
 */
import { randomBytes } from 'node:crypto';
import { ed25519 } from '@noble/curves/ed25519';

const secret = randomBytes(32);
console.log(`NAMES_LOG_KEY=${secret.toString('hex')}`);
console.log(`NEXT_PUBLIC_NAMES_LOG_KEY=${Buffer.from(ed25519.getPublicKey(secret)).toString('hex')}`);
