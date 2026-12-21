// The agent's own XMTP signing key: 32 random bytes in a file only this user can read.
// It is the agent's identity, never the owner's: the owner's Ledger Chat keys stay on the owner's devices.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

export class KeystoreError extends Error {}

export function createKey(file) {
  if (existsSync(file)) throw new KeystoreError(`A key already exists at ${file}. Delete it only if you mean to give the agent a new identity.`);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const key = randomBytes(32);
  writeFileSync(file, `${key.toString('hex')}\n`, { mode: 0o600, flag: 'wx' });
  try { chmodSync(file, 0o600); } catch { /* not supported on this filesystem (e.g. Windows): ACLs of the user folder apply */ }
  return new Uint8Array(key);
}

export function loadKey(file) {
  if (!existsSync(file)) throw new KeystoreError(`No agent key at ${file}. Run "ledgerchat-agent init" first.`);
  if (process.platform !== 'win32') {
    const mode = statSync(file).mode & 0o777;
    if (mode & 0o077) throw new KeystoreError(`${file} is readable by other users (mode ${mode.toString(8)}). Run: chmod 600 "${file}"`);
  }
  const hex = readFileSync(file, 'utf8').trim();
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new KeystoreError(`${file} is not a valid agent key.`);
  return new Uint8Array(Buffer.from(hex, 'hex'));
}
