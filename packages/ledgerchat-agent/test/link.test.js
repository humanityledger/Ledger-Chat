// 3.1.0: linking by QR or code. The server side is played by a small fake here; test/unit/agents/pairing.test.ts
// in the app runs this same client against the real server code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { cleanName, clientHelp, LinkError, runLink } from '../src/link.js';
import { QR_MAX_BYTES, qrMatrix, qrText } from '../src/qr.js';
import { readSettings, writeSettings } from '../src/settings.js';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'ledgerchat-agent.js');
const tmp = () => mkdtempSync(join(tmpdir(), 'lcl-'));
const json = (status, body) => new Response(JSON.stringify(body), { status });
const START = { id: `ap1-${'a'.repeat(32)}`, secret: 's'.repeat(43), code: 'ABCD2345', expiresIn: 600 };

function run(answers, over = {}) {
  const home = over.home ?? tmp();
  const seen = [], out = [];
  let clock = 0;
  const fetchImpl = async (url, init) => { seen.push([url, JSON.parse(init.body)]); const a = answers.length > 1 ? answers.shift() : answers[0]; if (a instanceof Error) throw a; return a.clone(); };
  const p = runLink({ home, keyFile: join(home, 'agent.key'), appUrl: 'https://ledgerchat.org', agentName: 'Claude Code', computer: 'PC', print: (s) => out.push(s), fetchImpl, now: () => clock, sleep: async (ms) => { clock += ms; }, ...over });
  return { p, seen, out, home };
}

test('link: refusal, expiry and a server without the feature are said in words, and save nothing', async () => {
  let r = run([json(201, START), json(200, { status: 'pending' }), json(200, { status: 'denied' })]);
  await assert.rejects(r.p, (e) => e instanceof LinkError && /refused/.test(e.message));
  assert.equal(readSettings(r.home), null);
  assert.ok(r.out.join('\n').includes('ABCD-2345'));

  r = run([json(201, START), json(200, { status: 'pending' })]);
  await assert.rejects(r.p, /expired/);
  assert.ok(r.seen.length <= 202, 'one request every 3 s for 10 minutes, no more');

  r = run([json(201, START), json(410, { error: 'EXPIRED' })]);
  await assert.rejects(r.p, /expired/);
  await assert.rejects(run([json(404, null)]).p, /setup/);
  await assert.rejects(run([json(503, { error: 'NOT_CONFIGURED' })]).p, /not switched on/);
  await assert.rejects(run([new Error('offline')]).p, /did not answer/);
});

test('link: a dropped connection or a busy server while waiting does not end it', async () => {
  const r = run([json(201, START), new Error('reset'), json(502, null), json(429, { error: 'RATE_LIMITED' }), json(200, { status: 'denied' })], { language: 'es' });
  await assert.rejects(r.p, /rechazado/);
  assert.equal(r.seen.length, 5);
});

test('link: an answer sealed for someone else is not accepted, and what was saved stays', async () => {
  const home = tmp();
  writeSettings(home, { owner: `0x${'ab'.repeat(20)}`, agentKey: `lca_${'k'.repeat(43)}` });
  const before = JSON.stringify(readSettings(home));
  const { createECDH } = await import('node:crypto');
  const e = createECDH('prime256v1'); e.generateKeys();
  const sealed = { status: 'approved', epk: e.getPublicKey().toString('base64url'), iv: 'AAAAAAAAAAAAAAAA', ct: 'A'.repeat(200) };
  await assert.rejects(run([json(201, START), json(200, sealed)], { home }).p);
  assert.equal(JSON.stringify(readSettings(home)), before);
});

test('link: names are cleaned the way the server checks them', () => {
  assert.equal(cleanName('  Ana’s   <b>PC</b>\n', 'x'), 'Anas bPCb');
  assert.equal(cleanName('🙂', 'Computer'), 'Computer');
  assert.ok(cleanName('a'.repeat(39) + ' bcd', 'x').length <= 40);
});

test('qr: the matrix that an independent decoder (OpenCV 4) read back on 22 Dec 2026, and nothing too long', () => {
  const m = qrMatrix('https://ledgerchat.org/agent#ABCD2345');
  assert.equal(m.length, 29);
  assert.equal(createHash('sha256').update(m.map((r) => r.map(Number).join('')).join('\n')).digest('hex'), '6d94b13fe679c26f8635b25b78915c04c3496a74b3f39272aac772921cc91ebc');
  assert.ok(qrText('x'.repeat(QR_MAX_BYTES)));
  assert.equal(qrMatrix('x'.repeat(QR_MAX_BYTES + 1)), null);
  assert.equal(qrText(''), null);
});

test('mcp: the instructions hold no secret', () => {
  assert.match(clientHelp('claude-code'), /claude mcp add --scope user ledgerchat -- ledgerchat-agent serve/);
  assert.doesNotMatch(clientHelp('claude-code') + clientHelp(), /lca_|LEDGERCHAT_AGENT_KEY/);
  const r = spawnSync(process.execPath, [BIN, 'mcp'], { encoding: 'utf8', env: { ...process.env, LEDGERCHAT_HOME: tmp() } });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /mcpServers/);
  assert.ok(readFileSync(BIN, 'utf8').includes("cmd === 'link'"));
});
