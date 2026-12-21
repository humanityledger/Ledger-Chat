// The XMTP Labs network transport (what Ledger Chat's chat uses today), against a fake SDK 4.5.1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';
import { LabsTransport, ethAddress, personalSign } from '../src/labs-transport.js';
import { makeTransport } from '../src/transports.js';
import { XmtpTransport } from '../src/xmtp-transport.js';
import { Bridge } from '../src/bridge.js';
import { loadConfig, ConfigError } from '../src/config.js';
import { CredentialUnavailableError } from '../src/credentials.js';

const OWNER = '0x' + 'ab'.repeat(20);
const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'ledgerchat-agent.js');
const hexToBytes = (h) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ''), 'hex'));
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

test('signing: the well-known web3 vector (address and personal_sign of "Some data")', () => {
  const key = hexToBytes('0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318');
  assert.equal(ethAddress(key), '0x2c7536e3605d9c16a7a3d7b1898e529396a65c23');
  const sig = personalSign(key, 'Some data');
  assert.equal(Buffer.from(sig).toString('hex'), 'b91467e570a6466aa9e9876cbcd013baba02900b8979d43fe208a4a4f339f5fd6007e74cd82e037b800186422fc2da167c747ef045e5d18a5f5d4300f8e1a0291c');
});

test('signing: a signature recovers to the signer for any message', () => {
  const key = new Uint8Array(32).fill(3);
  for (const msg of ['XMTP : Authenticate to inbox\n\nInbox ID: abc', 'ñ ✓ 🙂', '']) {
    const sig = personalSign(key, msg);
    const m = new TextEncoder().encode(msg);
    const digest = keccak_256(new Uint8Array([...new TextEncoder().encode(`\x19Ethereum Signed Message:\n${m.length}`), ...m]));
    const pub = secp256k1.Signature.fromCompact(sig.slice(0, 64)).addRecoveryBit(sig[64] - 27).recoverPublicKey(digest).toRawBytes(false);
    assert.equal(`0x${Buffer.from(keccak_256(pub.slice(1)).slice(-20)).toString('hex')}`, ethAddress(key));
  }
});

test('one identity on both networks: the Labs address equals the self-hosted SDK 8 address for the same key', async () => {
  const sdk = await import('@xmtp/node-sdk');
  for (const fill of [1, 7, 200]) {
    const key = new Uint8Array(32).fill(fill);
    const a = (await new XmtpTransport({ cfg: {}, keyBytes: key, sdk }).identity()).identity.identifier.toLowerCase();
    assert.equal(ethAddress(key), a);
  }
});

test('the real SDK 4.5.1 exposes what the transport uses', async () => {
  const sdk = await import('@xmtp/node-sdk-labs');
  assert.equal(typeof sdk.Client.create, 'function');
  assert.equal(sdk.IdentifierKind.Ethereum, 0);
  assert.equal(sdk.SortDirection.Ascending, 0);
});

function fakeLabsSdk({ existingDm = false, history = [], ownerInbox = 'inbox-owner' } = {}) {
  const calls = { create: null, synced: 0, dmSynced: 0, newDm: [], sent: [], listed: [], streams: 0, signed: [] };
  let queue = [];
  let wake = null;
  let failNext = false;
  const stream = () => {
    calls.streams++;
    let done = false;
    return {
      async *[Symbol.asyncIterator]() {
        while (!done) {
          if (failNext) { failNext = false; throw new Error('stream reset'); }
          if (queue.length) { yield queue.shift(); continue; }
          await new Promise((r) => { wake = r; });
        }
      },
      return: async () => { done = true; wake?.(); return { done: true }; },
    };
  };
  const dm = {
    sync: async () => { calls.dmSynced++; },
    messages: async (o) => { calls.listed.push(o); return history.filter((m) => m.sentAtNs > o.sentAfterNs); },
    stream: async () => stream(),
    send: async (t) => { calls.sent.push(t); return `mid-${calls.sent.length}`; },
  };
  const client = {
    inboxId: 'inbox-agent',
    getInboxIdByIdentifier: async (id) => (id.identifier === OWNER ? ownerInbox : null),
    conversations: {
      sync: async () => { calls.synced++; },
      getDmByInboxId: (id) => (existingDm && id === 'inbox-owner' ? dm : undefined),
      newDm: async (id) => { calls.newDm.push(id); return dm; },
    },
  };
  const sdk = {
    IdentifierKind: { Ethereum: 0 },
    SortDirection: { Ascending: 0 },
    Client: { create: async (signer, opts) => { calls.create = opts; calls.signer = signer; return client; } },
  };
  return { sdk, calls, deliver: (m) => { queue.push(m); wake?.(); }, breakStream: () => { failNext = true; wake?.(); }, history };
}
const cfgIn = () => ({ owner: OWNER, dbDir: join(mkdtempSync(join(tmpdir(), 'lcl-')), 'xmtp'), labsEnv: 'production' });
const linked = () => ({ calls: 0, credential: async function () { this.calls++; return { value: 'Bearer a.b.c', expiresAtSeconds: 1n }; } });
const fastSleep = () => new Promise((r) => setTimeout(r, 1));
const msg = (id, sender, value, ms, type = 'text') => ({ id, senderInboxId: sender, content: value, contentType: { typeId: type }, sentAtNs: ms * 1e6, sentAt: new Date(ms) });

test('labs: checks the link first, uses production, an encrypted per-agent database, no device sync; finds the existing DM after syncing', async () => {
  const { sdk, calls } = fakeLabsSdk({ existingDm: true });
  const credentials = linked();
  const key = new Uint8Array(32).fill(9);
  const t = new LabsTransport({ cfg: cfgIn(), keyBytes: key, credentials, sdk, sleep: fastSleep });
  await t.start(() => {});
  assert.equal(credentials.calls, 1);
  assert.equal(calls.create.env, 'production');
  assert.equal(calls.create.disableDeviceSync, true);
  assert.match(calls.create.dbPath, new RegExp(`labs-production-${ethAddress(key)}\\.db3$`));
  assert.equal(calls.create.dbEncryptionKey.length, 32);
  assert.equal(calls.synced, 1);
  assert.deepEqual(calls.newDm, [], 'no second DM when one exists');
  assert.equal(calls.signer.type, 'EOA');
  assert.deepEqual(await calls.signer.getIdentifier(), { identifier: ethAddress(key), identifierKind: 0 });
  assert.equal((await calls.signer.signMessage('hello')).length, 65);
  assert.equal(t.idempotentSends, false);
  await t.stop();
});

test('labs: a revoked or unlinked agent does not connect, and the reason is Ledger Chat\'s', async () => {
  const { sdk, calls } = fakeLabsSdk();
  const refusal = new CredentialUnavailableError(403, 'AGENT_REVOKED');
  const t = new LabsTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32).fill(9), credentials: { credential: async () => { throw refusal; } }, sdk });
  await assert.rejects(t.start(() => {}), (e) => e === refusal);
  assert.equal(calls.create, null, 'never reached the network');
  assert.match(t.health().lastError, /revoked/);
});

test('labs: owner without an inbox on the Labs network is refused with a clear message', async () => {
  const { sdk } = fakeLabsSdk({ ownerInbox: null });
  const t = new LabsTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32).fill(9), credentials: linked(), sdk });
  await assert.rejects(t.start(() => {}), /has no XMTP inbox on the Labs production network/);
});

test('labs: catch-up then live; own messages and non-text ignored; owner recognised by inbox', async () => {
  const T = Date.UTC(2026, 11, 21, 20);
  const fake = fakeLabsSdk({ history: [
    msg('old', 'inbox-owner', 'too old', T - 3600_000),
    msg('a', 'inbox-owner', 'K7Q2 1', T + 1000),
    msg('mine', 'inbox-agent', '[Pablo] hi', T + 2000),
    msg('r', 'inbox-owner', '{"emoji":"👍"}', T + 2500, 'reaction'),
  ] });
  const t = new LabsTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32).fill(9), credentials: linked(), sdk: fake.sdk, sleep: fastSleep });
  const got = [];
  await t.start((m) => got.push(m), { since: () => T });
  await tick();
  assert.equal(fake.calls.listed[0].sentAfterNs, T * 1e6);
  assert.equal(fake.calls.listed[0].direction, 0);
  fake.deliver(msg('b', 'inbox-owner', 'live one', T + 5000));
  fake.deliver(msg('s', 'inbox-stranger', 'K7Q2 1', T + 6000));
  await tick();
  assert.deepEqual(got.map((m) => [m.id, m.fromOwner, m.text, m.sentAt]), [['a', true, 'K7Q2 1', T + 1000], ['b', true, 'live one', T + 5000], ['s', false, 'K7Q2 1', T + 6000]]);
  assert.equal(t.health().state, 'live');
  assert.equal(t.health().network, 'labs:production');
  await t.stop();
});

test('labs: a dropped stream reopens, fetches the gap, and the bridge answers once', async () => {
  const fake = fakeLabsSdk();
  const t = new LabsTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32).fill(9), credentials: linked(), sdk: fake.sdk, sleep: fastSleep });
  const bridge = new Bridge({ transport: t, agentName: 'Pablo', retryDelayMs: 0 });
  await bridge.start();
  await bridge.ask({ question: 'Merge?', options: ['Yes', 'No'], waitSeconds: 0 });
  assert.match(fake.calls.sent[0], /^\[Pablo\] Question [A-HJ-NP-Z2-9]{4}\nMerge\?/);
  const code = bridge.status().openQuestions[0];
  const reply = msg('r1', 'inbox-owner', `${code} 1`, Date.now() + 10);
  fake.history.push(reply);
  fake.breakStream();
  await tick(40);
  fake.deliver(reply);
  await tick(40);
  assert.equal(bridge.check({ questionId: code }).choiceText, 'Yes');
  assert.equal(bridge.readMessages().messages.length, 0);
  assert.ok(t.health().reconnects >= 1);
  await bridge.stop();
});

test('labs: sends re-check the link, so a revoked agent stops sending; the bridge never retries a labs send', async () => {
  const fake = fakeLabsSdk();
  let revoked = false;
  const credentials = { credential: async () => { if (revoked) throw new CredentialUnavailableError(403, 'AGENT_REVOKED'); return { value: 'Bearer a.b.c', expiresAtSeconds: 1n }; } };
  const t = new LabsTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32).fill(9), credentials, sdk: fake.sdk, sleep: fastSleep });
  const bridge = new Bridge({ transport: t, agentName: 'Pablo', retryDelayMs: 0 });
  await bridge.start();
  await bridge.notify({ text: 'one' });
  revoked = true;
  await assert.rejects(bridge.notify({ text: 'two' }), (e) => e.code === 'SEND_FAILED' && /revoked/.test(e.message));
  assert.deepEqual(fake.calls.sent, ['[Pablo] one']);
  await bridge.stop();
});

test('config: labs is the default network; unknown networks are refused; whoami ignores app and backend URLs', () => {
  const env = { LEDGERCHAT_OWNER: OWNER, LEDGERCHAT_AGENT_KEY: 'lca_' + 'k'.repeat(43) };
  assert.equal(loadConfig(env).network, 'labs');
  assert.equal(loadConfig(env).labsEnv, 'production');
  assert.equal(loadConfig({ ...env, LEDGERCHAT_NETWORK: 'self-hosted' }).network, 'self-hosted');
  assert.throws(() => loadConfig({ ...env, LEDGERCHAT_NETWORK: 'mainnet' }), ConfigError);
  assert.throws(() => loadConfig({ ...env, LEDGERCHAT_LABS_ENV: 'local' }), ConfigError);
  assert.doesNotThrow(() => loadConfig({ LEDGERCHAT_APP_URL: 'https://ledgerchat.org/settings' }, { requireOwner: false, urls: false }));

  const home = join(mkdtempSync(join(tmpdir(), 'lcl-')), 'home');
  const run = (args, extra = {}) => spawnSync(process.execPath, [BIN, ...args], { env: { ...process.env, LEDGERCHAT_HOME: home, ...extra }, encoding: 'utf8' });
  const init = run(['init'], { LEDGERCHAT_APP_URL: 'https://ledgerchat.org/settings/agents' });
  assert.equal(init.status, 0, init.stderr);
  const address = init.stdout.match(/Agent address: (0x[0-9a-f]{40})/)[1];
  assert.equal(run(['whoami'], { LEDGERCHAT_APP_URL: 'https://ledgerchat.org/settings/agents' }).stdout.trim(), address);
});

test('the transport follows LEDGERCHAT_NETWORK', async () => {
  const cfg = { ...cfgIn(), network: 'labs' };
  assert.ok((await makeTransport({ cfg, keyBytes: new Uint8Array(32).fill(1) })) instanceof LabsTransport);
  assert.ok((await makeTransport({ cfg: { ...cfg, network: 'self-hosted' }, keyBytes: new Uint8Array(32).fill(1) })) instanceof XmtpTransport);
});
