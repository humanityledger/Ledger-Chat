import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadConfig, parseOrigin, ConfigError, redacted } from '../src/config.js';
import { AgentCredentialSource, toCredential, CredentialUnavailableError } from '../src/credentials.js';
import { createKey, loadKey, KeystoreError } from '../src/keystore.js';

const KEY = `lca_${'a'.repeat(40)}`;
const OWNER = '0x' + 'ab'.repeat(20);

test('origins: https only (http on localhost), no path, no credentials', () => {
  assert.equal(parseOrigin('https://xmtp.ledgerchat.org', 'X'), 'https://xmtp.ledgerchat.org');
  assert.equal(parseOrigin('http://localhost:5555', 'X'), 'http://localhost:5555');
  for (const bad of ['http://xmtp.ledgerchat.org', 'https://u:p@x.org', 'https://x.org/path', 'https://x.org/?q=1', 'nope']) {
    assert.throws(() => parseOrigin(bad, 'X'), ConfigError, bad);
  }
});

test('serve config requires a valid owner and agent key; name is sanitised; key is redacted', () => {
  assert.throws(() => loadConfig({ LEDGERCHAT_AGENT_KEY: KEY }), /LEDGERCHAT_OWNER/);
  assert.throws(() => loadConfig({ LEDGERCHAT_OWNER: OWNER, LEDGERCHAT_AGENT_KEY: 'sk-123' }), /AGENT_KEY/);
  const c = loadConfig({ LEDGERCHAT_OWNER: OWNER.toUpperCase().replace('0X', '0x'), LEDGERCHAT_AGENT_KEY: KEY, LEDGERCHAT_AGENT_NAME: 'Claude <script>Code', LEDGERCHAT_HOME: '/tmp/lca-x' });
  assert.equal(c.owner, OWNER);
  assert.equal(c.agentName, 'Claude scriptCode');
  assert.equal(redacted(c).agentKey, 'lca_aaaa…');
  assert.throws(() => loadConfig({ LEDGERCHAT_OWNER: OWNER, LEDGERCHAT_AGENT_KEY: KEY, LEDGERCHAT_MAX_PER_HOUR: '5000' }), /MAX_PER_HOUR/);
});

test('credential source caches, refreshes a minute early, and never runs two requests at once', async () => {
  let calls = 0;
  let now = 1_000_000;
  const token = 'Bearer aaa.bbb.ccc';
  const fetchImpl = async (url, init) => {
    calls++;
    assert.equal(url, 'https://ledgerchat.org/api/agents/xmtp-token');
    assert.equal(init.headers.authorization, `Bearer ${KEY}`);
    assert.equal(init.redirect, 'error');
    await new Promise((r) => setTimeout(r, 5));
    return { ok: true, json: async () => ({ headerValue: token, expiresAt: now + 600 }) };
  };
  const src = new AgentCredentialSource({ appUrl: 'https://ledgerchat.org', agentKey: KEY, fetchImpl, nowSeconds: () => now });
  const [a, b] = await Promise.all([src.credential(), src.credential()]);
  assert.equal(calls, 1);
  assert.equal(a, b);
  assert.equal(a.value, token);
  now += 500;
  await src.credential();
  assert.equal(calls, 1);
  now += 50; // inside the 60 s margin
  await src.credential();
  assert.equal(calls, 2);
});

test('credential errors carry status and code; malformed bodies are refused', async () => {
  const src = new AgentCredentialSource({ appUrl: 'https://ledgerchat.org', agentKey: KEY, fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ error: 'AGENT_REVOKED' }) }) });
  await assert.rejects(src.credential(), (e) => e instanceof CredentialUnavailableError && e.status === 403 && e.code === 'AGENT_REVOKED');
  assert.throws(() => toCredential({ headerValue: 'Bearer not-a-jwt', expiresAt: 1 }), CredentialUnavailableError);
  assert.throws(() => toCredential({ headerValue: 'Bearer a.b.c', expiresAt: '1' }), CredentialUnavailableError);
});

test('keystore: 32-byte key, mode 600, never overwritten, refused when others can read it', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'lca-'));
  const file = join(dir, 'sub', 'agent.key');
  const k = createKey(file);
  assert.equal(k.length, 32);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(loadKey(file), k);
  assert.throws(() => createKey(file), KeystoreError);
  chmodSync(file, 0o644);
  assert.throws(() => loadKey(file), /readable by other users/);
  chmodSync(file, 0o600);
  writeFileSync(file, 'zz\n');
  assert.throws(() => loadKey(file), /not a valid agent key/);
});
