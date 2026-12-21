import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { XmtpTransport } from '../src/xmtp-transport.js';
import { Bridge } from '../src/bridge.js';
import { createServer } from '../src/server.js';
import { FakeTransport, codes } from './helpers.js';

const OWNER = '0x' + 'ab'.repeat(20);

function fakeSdk({ failInboxLookup = false } = {}) {
  const calls = { create: null, lookups: [], created: [], sent: [], streams: 0, ended: false };
  let queue = [];
  let wake = null;
  let failNext = false;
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
    sendText: async (t, o) => { calls.sent.push([t, o]); return 'mid-1'; },
    streamMessages: (opts) => { calls.streams++; calls.streamOpts = opts; return makeStream(opts.signal)[Symbol.asyncIterator](); },
  };
  const client = {
    inboxId: 'inbox-agent',
    inboxIdFor: async (id) => (failInboxLookup ? undefined : id.identifier === OWNER ? 'inbox-owner' : undefined),
    conversations: {
      getDmByIdentity: async (id) => { calls.lookups.push(id); return undefined; },
      createDm: async (id) => { calls.created.push(id); return dm; },
    },
    end: async () => { calls.ended = true; },
  };
  const sdk = {
    localSignerFromPrivateKey: async () => ({ identity: async () => ({ identifier: '0x' + 'CD'.repeat(20), kind: 'ethereum' }) }),
    Client: { create: async (signer, options) => { calls.create = options; return client; } },
  };
  const deliver = (m) => { queue.push(m); wake?.(); };
  const breakStream = () => { failNext = true; wake?.(); };
  return { sdk, calls, deliver, breakStream };
}

const fastSleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, 1); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
const tick = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const ts = (ms) => ({ ns: BigInt(ms) * 1_000_000n });

test('XMTP transport: right backend, own storage, DM looked up before created, owner recognised by inbox', async () => {
  const { sdk, calls, deliver } = fakeSdk();
  const cfg = { backendUrl: 'https://xmtp.ledgerchat.org', owner: OWNER, dbDir: join(mkdtempSync(join(tmpdir(), 'lca-')), 'xmtp') };
  const credentials = { credential: async () => ({ value: 'Bearer a.b.c', expiresAtSeconds: 1n }) };
  const t = new XmtpTransport({ cfg, keyBytes: new Uint8Array(32), credentials, sdk, sleep: fastSleep });
  const got = [];
  await t.start((m) => got.push(m));
  assert.equal(calls.create.backend.url, 'https://xmtp.ledgerchat.org');
  assert.equal(calls.create.backend.credentials, credentials);
  assert.deepEqual(calls.create.storage.location, { directory: cfg.dbDir });
  assert.equal(calls.create.deviceSync, false);
  assert.deepEqual(calls.lookups, [{ identifier: OWNER, kind: 'ethereum' }]);
  assert.equal(calls.created.length, 1);
  assert.equal(t.address(), '0x' + 'cd'.repeat(20));
  deliver({ id: '1', senderInboxId: 'inbox-agent', content: { kind: 'text', value: 'my own echo' } });
  deliver({ id: '2', senderInboxId: 'inbox-owner', sentAt: ts(1_700_000_000_000), content: { kind: 'text', value: 'yes' } });
  deliver({ id: '3', senderInboxId: 'inbox-other', content: { kind: 'text', value: 'K7Q2 yes' } });
  deliver({ id: '4', senderInboxId: 'inbox-owner', content: { kind: 'reaction' } });
  await tick();
  assert.deepEqual(got.map((m) => [m.id, m.fromOwner, m.text]), [['2', true, 'yes'], ['3', false, 'K7Q2 yes']]);
  assert.equal(got[0].sentAt, 1_700_000_000_000);
  await t.send('[A] hi', 'key-1');
  assert.deepEqual(calls.sent[0], ['[A] hi', { idempotencyKey: 'key-1', shouldPush: true }]);
  const started = Date.now();
  await t.stop();
  assert.ok(Date.now() - started < 1500, 'stop returns promptly');
  assert.equal(calls.ended, true);
});

test('XMTP transport refuses to start when the owner has no inbox on that backend', async () => {
  const { sdk } = fakeSdk();
  const cfg = { backendUrl: 'https://xmtp.ledgerchat.org', owner: '0x' + '11'.repeat(20), dbDir: join(mkdtempSync(join(tmpdir(), 'lca-')), 'xmtp') };
  const t = new XmtpTransport({ cfg, keyBytes: new Uint8Array(32), credentials: {}, sdk });
  await assert.rejects(t.start(() => {}), /has no inbox/);
});

test('XMTP transport closes the client when start fails half-way', async () => {
  const { sdk, calls } = fakeSdk({ failInboxLookup: true });
  const cfg = { backendUrl: 'https://xmtp.ledgerchat.org', owner: OWNER, dbDir: join(mkdtempSync(join(tmpdir(), 'lca-')), 'xmtp') };
  const t = new XmtpTransport({ cfg, keyBytes: new Uint8Array(32), credentials: {}, sdk });
  await assert.rejects(t.start(() => {}));
  assert.equal(calls.ended, true);
  await assert.rejects(t.send('x', 'k'), /Not connected/);
});

test('XMTP transport reopens the stream after it fails, and keeps delivering', async () => {
  const { sdk, calls, deliver, breakStream } = fakeSdk();
  const cfg = { backendUrl: 'https://xmtp.ledgerchat.org', owner: OWNER, dbDir: join(mkdtempSync(join(tmpdir(), 'lca-')), 'xmtp') };
  const logs = [];
  const t = new XmtpTransport({ cfg, keyBytes: new Uint8Array(32), credentials: {}, sdk, sleep: fastSleep, log: (l) => logs.push(l) });
  const got = [];
  await t.start((m) => got.push(m.text));
  deliver({ id: 'a', senderInboxId: 'inbox-owner', content: { kind: 'text', value: 'before' } });
  await tick();
  breakStream();
  await tick(30);
  deliver({ id: 'b', senderInboxId: 'inbox-owner', content: { kind: 'text', value: 'after' } });
  await tick(30);
  assert.deepEqual(got, ['before', 'after']);
  assert.ok(calls.streams >= 2, `streams opened: ${calls.streams}`);
  assert.ok(logs.some((l) => /connection reset/.test(l)));
  await t.stop();
});

test('real SDK: a fixed key gives the same agent address every time (offline)', async () => {
  const sdk = await import('@xmtp/node-sdk');
  const key = new Uint8Array(32).fill(7);
  const t1 = new XmtpTransport({ cfg: {}, keyBytes: key, sdk });
  const t2 = new XmtpTransport({ cfg: {}, keyBytes: key, sdk });
  const a = (await t1.identity()).identity.identifier.toLowerCase();
  const b = (await t2.identity()).identity.identifier.toLowerCase();
  assert.match(a, /^0x[0-9a-f]{40}$/);
  assert.equal(a, b);
});

test('MCP: tools are listed and work end to end over the protocol', async () => {
  const transport = new FakeTransport();
  const bridge = new Bridge({ transport, agentName: 'Claude Code', maxPerHour: 10, code: codes('K7Q2') });
  const server = createServer(bridge);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(b);
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['ledgerchat_ask', 'ledgerchat_check', 'ledgerchat_notify', 'ledgerchat_read_messages', 'ledgerchat_request_approval', 'ledgerchat_status', 'ledgerchat_withdraw']);

  const n = await client.callTool({ name: 'ledgerchat_notify', arguments: { text: 'Migration done.' } });
  assert.equal(n.isError, undefined);
  assert.equal(transport.sent[0].text, '[Claude Code] Migration done.');

  const q = await client.callTool({ name: 'ledgerchat_ask', arguments: { question: 'Merge PR #12?', options: ['Merge', 'Wait'], waitSeconds: 0 } });
  assert.equal(q.structuredContent.status, 'pending');
  transport.fromOwner('2');
  const c = await client.callTool({ name: 'ledgerchat_check', arguments: { questionId: 'K7Q2' } });
  assert.equal(c.structuredContent.choiceText, 'Wait');

  const bad = await client.callTool({ name: 'ledgerchat_check', arguments: { questionId: 'ZZZZ' } });
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /UNKNOWN_QUESTION/);
  await client.close();
});
