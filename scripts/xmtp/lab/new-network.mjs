/**
 * scripts/xmtp/lab/new-network.mjs — our own message network, whole, inside the computer (25 Dec 2026).
 *
 * The real XMTP backend with OUR configuration file (infra/xmtp-backend/config.toml) and credentials signed by the
 * app's own code (lib/xmtp/backend-token.ts) with a key made for the run. The door stays closed as in production:
 * without a credential nobody gets in. Nothing of the deployed servers is used or touched.
 *
 * It needs PostgreSQL 17 (LAB_XMTP_DATABASE, an empty database) and the backend, one of:
 *   LAB_XMTP_BIN=/path/to/xmtp-backend      built from github.com/xmtp/libxmtp
 *   LAB_XMTP_IMAGE=ghcr.io/xmtp/backend:…   run with docker, on the host's network
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { exportJWK, generateKeyPair } from 'jose';

export const SERVER_ID = 'org.ledgerchat.xmtp';
const PORT = 5050;

/** The app's signing code with a key of this run. */
export async function credentials(root) {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  const keys = { privateJwk: { ...(await exportJWK(privateKey)), kid: 'lab-key-1', alg: 'ES256' }, pepper: 'a pepper for the laboratory only, 32+' };
  const dir = mkdtempSync(join(tmpdir(), 'lab-token-'));
  await build({ entryPoints: [join(root, 'lib', 'xmtp', 'backend-token.ts')], bundle: true, platform: 'node', format: 'esm', outfile: join(dir, 'token.mjs'), logLevel: 'error' });
  const code = await import(pathToFileURL(join(dir, 'token.mjs')).href);
  return { issue: (wallet) => code.issueBackendCredential(wallet, keys), jwks: () => code.publicJwks(keys) };
}

/** Starts the backend; resolves with its address once it answers. Null when this run has no backend. */
export async function newNetwork({ root, jwksUrl }) {
  const { LAB_XMTP_BIN: bin, LAB_XMTP_IMAGE: image, LAB_XMTP_DATABASE: database } = process.env;
  if (!database || (!bin && !image)) return null;
  const config = join(mkdtempSync(join(tmpdir(), 'lab-xmtp-')), 'config.toml');
  writeFileSync(config, readFileSync(join(root, 'infra', 'xmtp-backend', 'config.toml'), 'utf8'), { mode: 0o644 });
  // The chain is only asked for the signatures of contract wallets; the invented people have none.
  const env = { XMTP_DATABASE_URL: database, XMTP_JWKS_URL: jwksUrl, XMTP_RPC_MAINNET: 'http://127.0.0.1:9/' };
  const child = bin
    ? spawn(bin, ['--config-file', config], { env: { ...process.env, ...env } })
    : spawn('docker', ['run', '--rm', '--network', 'host', '--name', 'lab-xmtp', ...Object.keys(env).flatMap((k) => ['-e', k]), '-v', `${config}:/config.toml:ro`, image, '--config-file', '/config.toml'], { env: { ...process.env, ...env } });
  let log = '', ended = false;
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { log = (log + d).slice(-6000); });
  child.on('exit', () => { ended = true; });
  const url = `http://127.0.0.1:${PORT}`;
  for (let i = 0; ; i++) {
    const up = await fetch(url).then(() => true, () => false);
    if (up) break;
    if (ended || i > 120) { child.kill(); throw new Error(`The backend did not start.\n${log}`); }
    await new Promise((r) => setTimeout(r, 500));
  }
  return { url, serverId: SERVER_ID, log: () => log, stop: () => { child.kill('SIGTERM'); if (image) spawn('docker', ['rm', '-f', 'lab-xmtp']); } };
}
