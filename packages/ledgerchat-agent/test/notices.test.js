// The bridge tells the owner itself when it runs out of budget, when nobody is reading, and when it closes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bridge } from '../src/bridge.js';
import { notice, clockTime } from '../src/notices.js';
import { loadConfig, ConfigError } from '../src/config.js';
import { FakeTransport, clock, codes } from './helpers.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const make = (over = {}) => {
  const transport = new FakeTransport();
  const now = clock();
  const bridge = new Bridge({ transport, agentName: 'Pablo', maxPerHour: 20, now, code: codes('K7Q2', 'M3XP'), retryDelayMs: 0, language: 'es', awayAfterMs: 0, ...over });
  return { transport, now, bridge };
};

test('budget: when it runs out the owner is told once, with the time it frees up, in their language', async () => {
  const { bridge, transport, now } = make({ maxPerHour: 2 });
  await bridge.start();
  await bridge.notify({ text: 'uno' });
  now.advance(60_000);
  await bridge.notify({ text: 'dos' });
  await assert.rejects(bridge.notify({ text: 'tres' }), (e) => e.code === 'RATE_LIMIT' && /owner has been told/.test(e.message));
  assert.equal(transport.sent.length, 3);
  const freeAt = clockTime(clock()() + 3600_000);
  assert.equal(transport.sent[2].text, `[Pablo] ${notice('es', 'limit', 2, freeAt)}`);
  assert.match(transport.sent[2].text, /límite de 2 mensajes por hora/);
  await assert.rejects(bridge.notify({ text: 'cuatro' }), { code: 'RATE_LIMIT' });
  assert.equal(transport.sent.length, 3, 'told once, not on every refused send');
  now.advance(3600_000);
  await bridge.notify({ text: 'cinco' });
  await bridge.notify({ text: 'seis' });
  await assert.rejects(bridge.notify({ text: 'siete' }), { code: 'RATE_LIMIT' });
  assert.match(transport.sent.at(-1).text, /límite/, 'a new window gets a new notice');
});

test('away: the owner writes, nobody reads within the delay: told once, until the next tool call', async () => {
  const { bridge, transport, now } = make({ awayAfterMs: 30 });
  await bridge.start();
  transport.fromOwner('¿sigues ahí?');
  await sleep(60);
  assert.equal(transport.sent.length, 1);
  assert.equal(transport.sent[0].text, `[Pablo] ${notice('es', 'away')}`);
  transport.fromOwner('¿hola?');
  await sleep(60);
  assert.equal(transport.sent.length, 1, 'not repeated while still nobody reads');
  now.advance(1000);
  bridge.activity();
  assert.equal(bridge.readMessages().messages.length, 2, 'both messages are kept for when it is back');
  now.advance(1000);
  transport.fromOwner('otra vez');
  await sleep(60);
  assert.equal(transport.sent.length, 2, 'after a tool call, a new silence is told again');
});

test('away: no notice when the agent is waiting for messages, or reads them in time', async () => {
  const { bridge, transport, now } = make({ awayAfterMs: 30 });
  await bridge.start();
  const p = bridge.nextMessages({ waitSeconds: 5 });
  await sleep(5);
  transport.fromOwner('hola');
  assert.equal((await p).messages[0].text, 'hola');
  await sleep(60);
  assert.equal(transport.sent.length, 0);

  transport.fromOwner('segundo');
  now.advance(10);
  bridge.activity(); // a tool call within the delay
  await sleep(60);
  assert.equal(transport.sent.length, 0);
});

test('away: a reply to an open question is not "unread", so no notice', async () => {
  const { bridge, transport } = make({ awayAfterMs: 30 });
  await bridge.start();
  await bridge.ask({ question: '¿Sigo?', waitSeconds: 0 });
  transport.fromOwner('sí');
  await sleep(60);
  assert.equal(transport.sent.length, 1, 'only the question itself');
});

test('goodbye: tells the owner on shutdown, and never holds the exit for long', async () => {
  const { bridge, transport } = make();
  assert.equal(await bridge.goodbye(), false, 'not connected: nothing to say');
  await bridge.start();
  assert.equal(await bridge.goodbye(), true);
  assert.equal(transport.sent.at(-1).text, `[Pablo] ${notice('es', 'bye')}`);
  transport.send = () => new Promise(() => {}); // a hung network
  const t0 = Date.now();
  assert.equal(await bridge.goodbye({ timeoutMs: 50 }), false);
  assert.ok(Date.now() - t0 < 1000);
});

test('notices exist in every language and fall back to English', () => {
  for (const l of ['en', 'es', 'ro']) for (const k of ['away', 'bye']) assert.ok(notice(l, k).length > 20);
  assert.match(notice('ro', 'limit', 5, '22:30'), /5 mesaje pe oră.*22:30/);
  assert.equal(notice('xx', 'bye'), notice('en', 'bye'));
});

test('config: language, away delay and a budget up to 1000 per hour', () => {
  const base = { LEDGERCHAT_OWNER: '0x' + 'ab'.repeat(20), LEDGERCHAT_AGENT_KEY: 'lca_' + 'k'.repeat(43) };
  const c = loadConfig(base);
  assert.deepEqual([c.language, c.awayAfterMs, c.maxPerHour], ['en', 90_000, 20]);
  const d = loadConfig({ ...base, LEDGERCHAT_LANGUAGE: 'ES', LEDGERCHAT_AWAY_NOTICE_S: '0', LEDGERCHAT_MAX_PER_HOUR: '1000' });
  assert.deepEqual([d.language, d.awayAfterMs, d.maxPerHour], ['es', 0, 1000]);
  assert.throws(() => loadConfig({ ...base, LEDGERCHAT_MAX_PER_HOUR: '1001' }), ConfigError);
  assert.throws(() => loadConfig({ ...base, LEDGERCHAT_LANGUAGE: 'klingon' }), ConfigError);
});
