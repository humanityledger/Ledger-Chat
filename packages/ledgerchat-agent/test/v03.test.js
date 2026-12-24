// 0.3.0: nothing is lost across restarts and dropped connections, failures say what to do, and the agent
// can wait instead of polling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Bridge, MAX_PENDING, CATCH_UP_MARGIN_MS, CLOCK_SKEW_MS } from '../src/bridge.js';
import { FileStateStore, MemoryStateStore } from '../src/state.js';
import { createServer, INSTRUCTIONS } from '../src/server.js';
import { VERSION } from '../src/version.js';
import { XmtpTransport, storageLabel, CATCH_UP_LIMIT } from '../src/xmtp-transport.js';
import { AgentCredentialSource, CredentialUnavailableError } from '../src/credentials.js';
import { runDoctor, formatDoctor, nodeOk } from '../src/doctor.js';
import { FakeTransport, clock, codes } from './helpers.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OWNER = '0x' + 'ab'.repeat(20);
const KEY = 'lca_' + 'k'.repeat(43);
const tmp = () => mkdtempSync(join(tmpdir(), 'lca3-'));
const make = (over = {}) => {
  const transport = new FakeTransport();
  const now = clock();
  const bridge = new Bridge({ transport, agentName: 'Claude Code', maxPerHour: 20, now, code: codes('K7Q2', 'M3XP', 'ZZ99', 'AB23', 'CD45', 'EF67', 'GH89', 'JK22', 'LM33', 'NP44', 'QR55', 'ST66'), retryDelayMs: 0, ...over });
  return { transport, now, bridge };
};

// ---------- state across restarts ----------

test('restart: an open question survives and is answered by a reply that arrives after the restart', async () => {
  const store = new MemoryStateStore();
  const now = clock();
  const a = make({ store, now });
  await a.bridge.start();
  await a.bridge.requestApproval({ action: 'Run the migration', risk: 'high', waitSeconds: 0 });
  await a.bridge.stop();

  now.advance(60_000);
  const b = make({ store, now });
  assert.deepEqual(b.bridge.status().openQuestions, ['K7Q2']);
  await b.bridge.start();
  b.transport.fromOwner('K7Q2 1', { sentAt: now() });
  const r = b.bridge.check({ questionId: 'K7Q2' });
  assert.equal(r.status, 'approved');
});

test('restart: the hourly budget is not reset by restarting', async () => {
  const store = new MemoryStateStore();
  const now = clock();
  const a = make({ store, now, maxPerHour: 2 });
  await a.bridge.start();
  await a.bridge.notify({ text: 'one' });
  await a.bridge.notify({ text: 'two' });
  const b = make({ store, now, maxPerHour: 2 });
  await b.bridge.start();
  await assert.rejects(b.bridge.notify({ text: 'three' }), { code: 'RATE_LIMIT' });
});

test('restart: unread owner messages survive, and a message handled before is not handled twice', async () => {
  const store = new MemoryStateStore();
  const now = clock();
  const a = make({ store, now });
  await a.bridge.start();
  a.transport.onMessage({ id: 'm-1', fromOwner: true, text: 'also update the docs', sentAt: now() });
  const b = make({ store, now });
  await b.bridge.start();
  b.transport.onMessage({ id: 'm-1', fromOwner: true, text: 'also update the docs', sentAt: now() });
  const r = b.bridge.readMessages();
  assert.deepEqual(r.messages.map((m) => m.text), ['also update the docs']);
});

test('state file: written atomically, private to the user, and a damaged file is set aside, not fatal', async () => {
  const dir = tmp();
  const file = join(dir, 'home', 'state.json');
  const logs = [];
  const store = new FileStateStore(file, { log: (l) => logs.push(l) });
  const { bridge } = make({ store });
  await bridge.start();
  await bridge.ask({ question: 'Ship it?', waitSeconds: 0 });
  const data = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(data.v, 1);
  assert.equal(data.questions[0].code, 'K7Q2');
  assert.ok(!JSON.stringify(data).includes('lca_'), 'no agent key in the state file');
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(dirname(file)).filter((f) => f.endsWith('.tmp')), []);

  writeFileSync(file, '{ not json');
  const fresh = new Bridge({ transport: new FakeTransport(), store: new FileStateStore(file, { log: (l) => logs.push(l) }) });
  assert.deepEqual(fresh.status().openQuestions, []);
  assert.ok(readdirSync(dirname(file)).some((f) => f.startsWith('state.json.corrupt-')));
  assert.ok(logs.some((l) => /unreadable/.test(l)));
});

test('state file: entries that do not look right are dropped on load', () => {
  const store = new MemoryStateStore({
    v: 1,
    questions: [
      { kind: 'question', code: 'K7Q2', question: 'ok', options: ['a'], askedAt: Date.UTC(2026, 11, 21, 12), status: 'pending' },
      { kind: 'payment', code: 'M3XP', question: 'x', askedAt: Date.UTC(2026, 11, 21, 12), status: 'pending' },
      { kind: 'question', code: 'ab', question: 'x', askedAt: Date.UTC(2026, 11, 21, 12), status: 'pending' },
      { kind: 'approval', code: 'ZZ99', question: 'x', askedAt: Date.UTC(2026, 11, 21, 12), status: 'approved' },
    ],
    inbox: [{ text: 'hi', at: 1 }, { text: 5, at: 1 }],
    sent: [1, 'x'],
  });
  const { bridge } = make({ store });
  assert.deepEqual(bridge.status().openQuestions, ['K7Q2']);
  assert.equal(bridge.status().unreadMessages, 1);
});

test('a broken disk never breaks messaging: the failure is logged once and status says so', async () => {
  const logs = [];
  const store = { load: () => null, save: () => { throw new Error('EROFS'); } };
  const { bridge, transport } = make({ store, log: (l) => logs.push(l) });
  await bridge.start();
  await bridge.notify({ text: 'one' });
  await bridge.notify({ text: 'two' });
  assert.equal(transport.sent.length, 2);
  assert.equal(logs.filter((l) => /could not save state/.test(l)).length, 1);
  assert.equal(bridge.status().savesState, false);
});

// ---------- catching up ----------

test('catch-up point: first start is "now"; after that a little before the newest message, never before the first start', async () => {
  const store = new MemoryStateStore();
  const now = clock();
  const firstStart = now();
  const a = make({ store, now });
  await a.bridge.start();
  assert.equal(a.transport.startOpts.since(), firstStart);
  now.advance(3600_000);
  a.transport.onMessage({ id: 'x', fromOwner: true, text: 'hello', sentAt: now() });
  assert.equal(a.bridge.catchUpFrom(), now() - CATCH_UP_MARGIN_MS);
  const b = make({ store, now });
  await b.bridge.start();
  assert.equal(b.transport.startOpts.since(), now() - CATCH_UP_MARGIN_MS);
});

// ---------- replies ----------

test('a reply naming a closed question goes to the inbox; it never answers the other open question', async () => {
  const { bridge, transport } = make();
  await bridge.start();
  await bridge.ask({ question: 'First?', waitSeconds: 0 });
  transport.fromOwner('yes');
  assert.equal(bridge.check({ questionId: 'K7Q2' }).status, 'answered');
  await bridge.requestApproval({ action: 'Delete the bucket', risk: 'high', waitSeconds: 0 });
  transport.fromOwner('K7Q2 1'); // a second tap on the old card
  assert.equal(bridge.check({ questionId: 'M3XP' }).status, 'pending', 'the approval must not be approved by a reply to another question');
  const r = bridge.readMessages();
  assert.equal(r.messages[0].about, 'K7Q2');
  assert.match(r.messages[0].aboutNote, /answered nothing/);
});

test('a word that only looks like a code (e.g. "SURE") still answers the one open question', async () => {
  const { bridge, transport } = make();
  await bridge.start();
  await bridge.ask({ question: 'Go?', waitSeconds: 0 });
  transport.fromOwner('Sure, go ahead');
  assert.equal(bridge.check({ questionId: 'K7Q2' }).answer, 'Sure, go ahead');
});

test(`at most ${MAX_PENDING} questions wait at once; withdrawing one makes room`, async () => {
  const { bridge } = make();
  await bridge.start();
  for (let i = 0; i < MAX_PENDING; i++) await bridge.ask({ question: `Q${i}?`, waitSeconds: 0 });
  await assert.rejects(bridge.ask({ question: 'One more?', waitSeconds: 0 }), { code: 'TOO_MANY_OPEN' });
  await bridge.withdraw({ questionId: 'K7Q2' });
  await bridge.ask({ question: 'One more?', waitSeconds: 0 });
});

test('wait(): returns as soon as the answer comes; times out as pending', async () => {
  const { bridge, transport } = make();
  await bridge.start();
  await bridge.ask({ question: 'Deploy?', options: ['Yes', 'No'], waitSeconds: 0 });
  const p = bridge.wait({ questionId: 'K7Q2', waitSeconds: 30 });
  await new Promise((r) => setImmediate(r));
  transport.fromOwner('2');
  assert.equal((await p).choiceText, 'No');
  await bridge.ask({ question: 'Again?', waitSeconds: 0 });
  const t0 = Date.now();
  const keepAlive = setTimeout(() => {}, 5000); // the bridge's own timers never hold a process open
  const r = await bridge.wait({ questionId: 'M3XP', waitSeconds: 1 });
  clearTimeout(keepAlive);
  assert.equal(r.status, 'pending');
  assert.ok(Date.now() - t0 >= 900);
  assert.ok(r.expiresAt);
});

test('nextMessages(): waits for an owner message when there is none', async () => {
  const { bridge, transport } = make();
  await bridge.start();
  const p = bridge.nextMessages({ waitSeconds: 30 });
  await new Promise((r) => setImmediate(r));
  transport.fromOwner('stop after this task');
  assert.equal((await p).messages[0].text, 'stop after this task');
  assert.deepEqual((await bridge.nextMessages({ waitSeconds: 0 })).messages, []);
});

// ---------- sending ----------

test('a failed send is retried once with the same key and counted once', async () => {
  const { bridge, transport } = make();
  await bridge.start();
  transport.failTimes = 1;
  await bridge.ask({ question: 'Q?', waitSeconds: 0 });
  assert.equal(transport.attempts.length, 2);
  assert.equal(transport.attempts[0].key, transport.attempts[1].key);
  assert.equal(transport.sent.length, 1);
  assert.equal(bridge.status().sentLastHour, 1);
});

test('a failed connection is explained and shown in status', async () => {
  const t = new FakeTransport();
  t.start = async () => { throw new Error('Ledger Chat did not issue an XMTP credential (403 AGENT_REVOKED). This agent was revoked'); };
  const b = new Bridge({ transport: t });
  await assert.rejects(b.start(), (e) => e.code === 'NOT_CONNECTED' && /revoked/.test(e.message));
  assert.match(b.status().lastError, /AGENT_REVOKED/);
  assert.equal(b.status().connected, false);
});

// ---------- credentials ----------

test('credential refusals carry advice a person can act on', async () => {
  const cases = [[401, 'UNAUTHORIZED', /link this agent again/], [403, 'AGENT_REVOKED', /revoked/], [503, 'NOT_CONFIGURED', /not switched on/], [429, 'RATE_LIMITED', /ten minutes/]];
  for (const [status, error, advice] of cases) {
    const src = new AgentCredentialSource({ appUrl: 'https://ledgerchat.org', agentKey: KEY, fetchImpl: async () => ({ ok: false, status, json: async () => ({ error }) }) });
    await assert.rejects(src.credential(), (e) => e instanceof CredentialUnavailableError && advice.test(e.message) && !e.message.includes(KEY));
    assert.equal(src.lastError.code, error);
  }
  const down = new AgentCredentialSource({ appUrl: 'https://ledgerchat.org', agentKey: KEY, fetchImpl: async () => { throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }); } });
  await assert.rejects(down.credential(), (e) => e.code === 'UNREACHABLE' && /ENOTFOUND/.test(e.message));
  const odd = new AgentCredentialSource({ appUrl: 'https://ledgerchat.org', agentKey: KEY, fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({ error: '<script>' }) }) });
  await assert.rejects(odd.credential(), (e) => e.code === 'HTTP_500');
});

// ---------- XMTP transport ----------

function fakeSdk({ history = [] } = {}) {
  const calls = { syncs: 0, listed: [], streams: 0, create: null };
  let queue = [];
  let wake = null;
  let failNext = false;
  class Timestamp { constructor(ns) { this.ns = ns; } }
  const makeStream = (signal) => ({
    async *[Symbol.asyncIterator]() {
      while (!signal?.aborted) {
        if (failNext) { failNext = false; throw new Error('connection reset'); }
        if (queue.length) { yield queue.shift(); continue; }
        await new Promise((r) => { wake = r; signal?.addEventListener('abort', r, { once: true }); });
      }
    },
  });
  const dm = {
    sendText: async () => 'mid',
    sync: async () => { calls.syncs++; },
    messages: async (opts) => { calls.listed.push(opts); return history.filter((m) => m.sentAt.ns > opts.sentAfter.ns); },
    streamMessages: (opts) => { calls.streams++; return makeStream(opts.signal)[Symbol.asyncIterator](); },
  };
  const client = {
    inboxId: 'inbox-agent',
    inboxIdFor: async (id) => (id.identifier === OWNER ? 'inbox-owner' : undefined),
    conversations: { getDmByIdentity: async () => dm, createDm: async () => dm },
    end: async () => {},
  };
  const sdk = {
    Timestamp,
    localSignerFromPrivateKey: async () => ({ identity: async () => ({ identifier: '0x' + 'CD'.repeat(20), kind: 'ethereum' }) }),
    Client: { create: async (_s, options) => { calls.create = options; return client; } },
  };
  return { sdk, calls, deliver: (m) => { queue.push(m); wake?.(); }, breakStream: () => { failNext = true; wake?.(); }, history };
}
const fastSleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, 1); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const at = (ms) => ({ ns: BigInt(ms) * 1_000_000n });
const cfgIn = () => ({ backendUrl: 'https://xmtp.ledgerchat.org', owner: OWNER, dbDir: join(tmp(), 'xmtp') });

test('transport: messages sent while the agent was off are delivered on start, oldest first, from the catch-up point', async () => {
  const T = Date.UTC(2026, 11, 21, 12);
  const { sdk, calls } = fakeSdk({ history: [
    { id: 'old', senderInboxId: 'inbox-owner', sentAt: at(T - 3600_000), content: { kind: 'text', value: 'too old' } },
    { id: 'a', senderInboxId: 'inbox-owner', sentAt: at(T + 1000), content: { kind: 'text', value: 'K7Q2 1' } },
    { id: 'mine', senderInboxId: 'inbox-agent', sentAt: at(T + 2000), content: { kind: 'text', value: '[Claude Code] hi' } },
    { id: 'b', senderInboxId: 'inbox-owner', sentAt: at(T + 3000), content: { kind: 'markdown', value: 'and the docs' } },
  ] });
  const t = new XmtpTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32), credentials: {}, sdk, sleep: fastSleep });
  const got = [];
  await t.start((m) => got.push(m), { since: () => T });
  await tick();
  assert.ok(calls.syncs >= 1);
  assert.equal(calls.listed[0].sentAfter.ns, BigInt(T) * 1_000_000n);
  assert.equal(calls.listed[0].direction, 'ascending');
  assert.equal(calls.listed[0].limit, CATCH_UP_LIMIT);
  assert.deepEqual(got.map((m) => m.id), ['a', 'b']);
  assert.equal(t.health().state, 'live');
  await t.stop();
  assert.equal(t.health().state, 'stopped');
});

test('transport: after the stream drops, messages sent during the gap are fetched again; the bridge handles each once', async () => {
  const fake = fakeSdk();
  const t = new XmtpTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32), credentials: {}, sdk: fake.sdk, sleep: fastSleep });
  const bridge = new Bridge({ transport: t, retryDelayMs: 0 });
  await bridge.start();
  await bridge.ask({ question: 'Merge?', options: ['Yes', 'No'], waitSeconds: 0 });
  const code = bridge.status().openQuestions[0];
  const reply = { id: 'r1', senderInboxId: 'inbox-owner', sentAt: at(Date.now() + 10), content: { kind: 'text', value: `${code} 2` } };
  fake.history.push(reply);   // it reached the network while the stream was down...
  fake.breakStream();
  await tick(40);
  fake.deliver(reply);        // ...and the live stream brings it again
  await tick(40);
  assert.equal(bridge.check({ questionId: code }).choiceText, 'No');
  assert.equal(bridge.readMessages().messages.length, 0, 'the duplicate did not land in the inbox');
  assert.ok(t.health().reconnects >= 1);
  await bridge.stop();
});

test('transport: a failing catch-up never stops live messages', async () => {
  const fake = fakeSdk();
  const logs = [];
  const t = new XmtpTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32), credentials: {}, sdk: fake.sdk, sleep: fastSleep, log: (l) => logs.push(l) });
  fake.sdk.Client.create = async () => ({
    inboxId: 'inbox-agent',
    inboxIdFor: async () => 'inbox-owner',
    conversations: { getDmByIdentity: async () => ({ sync: async () => { throw new Error('sync boom'); }, streamMessages: (o) => ({ async *[Symbol.asyncIterator]() { yield { id: 'z', senderInboxId: 'inbox-owner', content: { kind: 'text', value: 'live' } }; await new Promise((r) => o.signal.addEventListener('abort', r)); } })[Symbol.asyncIterator](), sendText: async () => 'm' }) },
    end: async () => {},
  });
  const got = [];
  await t.start((m) => got.push(m.text), { since: () => 0 });
  await tick();
  assert.deepEqual(got, ['live']);
  assert.ok(logs.some((l) => /catch-up failed: sync boom/.test(l)));
  await t.stop();
});

test('transport: the storage label is one folder name the SDK accepts (0.2.0 used a colon and could not start)', async () => {
  const { sdk, calls } = fakeSdk();
  const t = new XmtpTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32), credentials: {}, sdk, sleep: fastSleep });
  await t.start(() => {});
  assert.equal(calls.create.storage.label, 'ledgerchat-agent-0x' + 'cd'.repeat(20));
  assert.match(storageLabel('0xAB:/..\\x'), /^ledgerchat-agent-[0-9a-z]+$/);
  // The same inbox as on the XMTP Labs network (INBOX_NONCE).
  assert.deepEqual(calls.create.registration, { nonce: 1n });
  await t.stop();
});

test('transport: when Ledger Chat refuses the credential, start fails with that reason, not the library\'s', async () => {
  const { sdk } = fakeSdk();
  const refusal = new CredentialUnavailableError(403, 'AGENT_REVOKED');
  sdk.Client.create = async () => { throw new Error('backend auth failed: opaque'); };
  const t = new XmtpTransport({ cfg: cfgIn(), keyBytes: new Uint8Array(32), credentials: { lastError: refusal }, sdk });
  await assert.rejects(t.start(() => {}), (e) => e === refusal);
  assert.match(t.health().lastError, /revoked/);
});

test('transport: the real SDK accepts the storage label (it fails later, at the network, as it should here)', async () => {
  const sdk = await import('@xmtp/node-sdk');
  const cfg = { backendUrl: 'http://localhost:9', owner: OWNER, dbDir: join(tmp(), 'xmtp') };
  const t = new XmtpTransport({ cfg, keyBytes: new Uint8Array(32).fill(9), credentials: { credential: async () => { throw new Error('no'); } }, sdk });
  await assert.rejects(t.start(() => {}), (e) => !/storage label/.test(e.message));
});

// ---------- doctor ----------

const goodEnv = { LEDGERCHAT_OWNER: OWNER, LEDGERCHAT_AGENT_KEY: KEY, LEDGERCHAT_HOME: '/nonexistent-home' };
const credOk = (expiresIn = 600) => async () => ({ ok: true, status: 200, json: async () => ({ headerValue: 'Bearer a.b.c', expiresAt: 1_000_000 + expiresIn }) });
const doctor = (over = {}) => runDoctor({ env: goodEnv, nodeVersion: 'v22.12.0', loadKey: () => new Uint8Array(32), fetchImpl: credOk(), nowSeconds: () => 1_000_000, probe: async () => ({ address: '0x' + 'cd'.repeat(20), ownerHasInbox: true }), ...over });

test('doctor: all good', async () => {
  const r = await doctor();
  assert.equal(r.ok, true, formatDoctor(r));
  assert.ok(!formatDoctor(r).includes(KEY), 'never prints the agent key');
  assert.match(formatDoctor(r), /✔ Owner reachable/);
});

test('doctor: each failure says how to fix it, and stops at the first one that blocks the rest', async () => {
  let r = await doctor({ env: { LEDGERCHAT_AGENT_KEY: KEY } });
  assert.equal(r.ok, false);
  assert.match(formatDoctor(r), /✘ Configuration: LEDGERCHAT_OWNER[\s\S]*→/);
  assert.ok(!r.checks.some((c) => c.label === 'XMTP backend'));

  r = await doctor({ loadKey: () => { throw new Error('No agent key at /x. Run "ledgerchat-agent init" first.'); } });
  assert.match(formatDoctor(r), /✘ Agent identity key[\s\S]*init/);

  r = await doctor({ fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ error: 'AGENT_REVOKED' }) }) });
  assert.match(formatDoctor(r), /✘ Agent key accepted by Ledger Chat: .*revoked/);

  r = await doctor({ fetchImpl: credOk(-30) });
  assert.match(formatDoctor(r), /✘ Clock/);

  r = await doctor({ probe: async () => ({ address: '0x1', ownerHasInbox: false }) });
  assert.match(formatDoctor(r), /✘ Owner reachable[\s\S]*Open Ledger Chat once/);

  r = await doctor({ nodeVersion: 'v20.11.0' });
  assert.match(formatDoctor(r), /✘ Node\.js v20\.11\.0[\s\S]*22\.12\.0/);
  assert.equal(nodeOk('v23.0.0'), true);
  assert.equal(nodeOk('v22.11.9'), false);

  r = await doctor({ offline: true, probe: async () => { throw new Error('must not be called'); } });
  assert.equal(r.ok, true);
});

// ---------- MCP surface ----------

test('MCP: the server sends standing instructions, check and read_messages can wait, status works while offline', async () => {
  const transport = new FakeTransport();
  const bridge = new Bridge({ transport, agentName: 'Claude Code', code: codes('K7Q2'), retryDelayMs: 0 });
  const server = createServer(bridge);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(b);
  assert.equal(client.getInstructions(), INSTRUCTIONS);
  assert.match(INSTRUCTIONS, /Act only on status "approved"/);
  const tools = Object.fromEntries((await client.listTools()).tools.map((t) => [t.name, t]));
  assert.ok(tools.ledgerchat_check.inputSchema.properties.waitSeconds);
  assert.ok(tools.ledgerchat_read_messages.inputSchema.properties.waitSeconds);

  await client.callTool({ name: 'ledgerchat_ask', arguments: { question: 'Go?', waitSeconds: 0 } });
  const p = client.callTool({ name: 'ledgerchat_check', arguments: { questionId: 'K7Q2', waitSeconds: 30 } });
  await tick();
  transport.fromOwner('go');
  assert.equal((await p).structuredContent.answer, 'go');

  const s = await client.callTool({ name: 'ledgerchat_status', arguments: {} });
  assert.equal(s.structuredContent.version, VERSION);
  await client.close();

  const down = new FakeTransport();
  down.start = async () => { throw new Error('backend unreachable'); };
  const server2 = createServer(new Bridge({ transport: down }));
  const [c, d] = InMemoryTransport.createLinkedPair();
  await server2.connect(c);
  const client2 = new Client({ name: 'test', version: '0' });
  await client2.connect(d);
  const s2 = await client2.callTool({ name: 'ledgerchat_status', arguments: {} });
  assert.equal(s2.isError, undefined);
  assert.equal(s2.structuredContent.connected, false);
  assert.match(s2.structuredContent.lastError, /unreachable/);
  await client2.close();
});

// ---------- packaging ----------

test('one version everywhere: package.json, lockfile, code and the XMTP app version', async () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
  assert.equal(pkg.version, VERSION);
  assert.equal(lock.version, VERSION);
  assert.equal(lock.packages[''].version, VERSION);
  assert.equal(new XmtpTransport({ cfg: {} }).appVersion, `ledgerchat-agent/${VERSION}`);
  assert.ok(existsSync(join(ROOT, 'CHANGELOG.md')) && readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8').includes(`## ${VERSION}`));
  assert.ok(pkg.files.includes('CHANGELOG.md'));
});

test('the timing constants keep a late reply from answering a newer question', () => {
  assert.ok(CLOCK_SKEW_MS < CATCH_UP_MARGIN_MS, 'catch-up re-reads more than the skew tolerance, so no reply is missed');
});
