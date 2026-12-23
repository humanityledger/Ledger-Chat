// 3.2.0: the agent says what it is doing, answers when you write while it works, wakes the moment you
// write, never loses the end of a long answer, and catches up on more than 200 missed messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Bridge } from '../src/bridge.js';
import { Daemon, chunks, STILL_AFTER_MS } from '../src/daemon.js';
import { runTask, describeStep, MAX_LINE } from '../src/runner.js';
import { notice, withAction, ACTIONS } from '../src/notices.js';
import { LabsTransport, LABS_CATCH_UP_LIMIT, LABS_CATCH_UP_PAGES } from '../src/labs-transport.js';
import { XmtpTransport, CATCH_UP_LIMIT, CATCH_UP_PAGES, sentAtNs } from '../src/xmtp-transport.js';
import { FakeTransport, codes } from './helpers.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'lc32-'));
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await tick(5); } };
const skipOnWindows = process.platform === 'win32' ? { skip: 'uses a POSIX shebang script as fake claude' } : {};

// ---------- what a step is ----------

test('describeStep: files relative to the folder, a bare name outside it, commands on one short line', () => {
  assert.deepEqual(describeStep('Read', { file_path: '/w/src/app.ts' }, '/w'), { kind: 'read', target: 'src/app.ts' });
  assert.deepEqual(describeStep('Edit', { file_path: '/w/README.md' }, '/w'), { kind: 'edit', target: 'README.md' });
  assert.deepEqual(describeStep('Write', { file_path: '/elsewhere/secret/plan.md' }, '/w'), { kind: 'edit', target: 'plan.md' });
  assert.deepEqual(describeStep('Grep', { pattern: 'TODO' }), { kind: 'search', target: '"TODO"' });
  assert.deepEqual(describeStep('Glob', { pattern: '**/*.ts' }), { kind: 'search', target: '**/*.ts' });
  assert.deepEqual(describeStep('Bash', { command: 'npm test\nrm -rf /' }), { kind: 'run', target: 'npm test' });
  assert.deepEqual(describeStep('mcp__ledgerchat__ledgerchat_request_approval', {}), { kind: 'ask', target: '' });
  assert.deepEqual(describeStep('mcp__ledgerchat__ledgerchat_notify', {}), { kind: 'notify', target: '' });
  assert.equal(describeStep('mcp__ledgerchat__ledgerchat_read_messages', {}), null);
  assert.deepEqual(describeStep('Task', {}), { kind: 'other', target: 'Task' });
  const long = describeStep('Bash', { command: `echo ${'x'.repeat(200)}` });
  assert.ok(long.target.length <= 60 && long.target.endsWith('…'));
  assert.equal(describeStep('Bash', { command: 'ls\u202e\u200bfdp' }).target, 'ls fdp', 'no hidden or reordering characters reach the phone');
  assert.deepEqual(describeStep('Read', null, '/w'), { kind: 'read', target: '' });
});

// ---------- the runner reads Claude Code's stream ----------

function streamingClaude(dir, { events, sleepMs = 0, exit = 0, trailing = true }) {
  const file = join(dir, 'stream-claude.mjs');
  writeFileSync(file, `#!/usr/bin/env node
process.stdin.on('data', () => {}).on('end', async () => {
  const events = ${JSON.stringify(events)};
  for (const e of events) {
    // Wait for each write: process.exit() would otherwise cut a large output short.
    await new Promise((r) => process.stdout.write(typeof e === 'string' ? e : JSON.stringify(e) + '\\n', r));
    await new Promise((r) => setTimeout(r, 5));
  }
  await new Promise((r) => setTimeout(r, ${sleepMs}));
  ${trailing ? '' : '/* no trailing newline */'}
  process.exit(${exit});
});
`);
  chmodSync(file, 0o755);
  return file;
}
const init = { type: 'system', subtype: 'init', session_id: 'sess-9' };
const use = (...blocks) => ({ type: 'assistant', session_id: 'sess-9', message: { content: blocks.map(([name, input]) => ({ type: 'tool_use', id: name, name, input })) } });
const result = (text, isError = false) => ({ type: 'result', is_error: isError, result: text, session_id: 'sess-9' });

test('runner: each tool call is a step the daemon hears about; the result is the last event', skipOnWindows, async () => {
  const dir = tmp();
  const bin = streamingClaude(dir, { events: [
    init,
    use(['Read', { file_path: join(dir, 'src', 'a.js') }]),
    { type: 'user', message: { content: [{ type: 'tool_result', content: 'x'.repeat(10_000) }] } },
    use(['Grep', { pattern: 'todo' }], ['Edit', { file_path: join(dir, 'src', 'a.js') }]),
    'not json, just noise\n',
    result('Hecho: arreglado.'),
  ] });
  const seen = [];
  const r = await runTask({ bin, workdir: dir, prompt: 'x', mcpConfigPath: 'm', profile: 'read', onProgress: (p) => seen.push(p) });
  assert.deepEqual(r, { ok: true, text: 'Hecho: arreglado.', sessionId: 'sess-9', steps: 3 });
  assert.deepEqual(seen, [
    { step: { kind: 'read', target: join('src', 'a.js') }, steps: 1 },
    { step: { kind: 'edit', target: join('src', 'a.js') }, steps: 3 },
  ]);
});

test('runner: a stopped task keeps its session, so the next message continues it', skipOnWindows, async () => {
  const dir = tmp();
  const bin = streamingClaude(dir, { events: [init, use(['Bash', { command: 'npm test' }])], sleepMs: 5000 });
  const ac = new AbortController();
  const p = runTask({ bin, workdir: dir, prompt: 'x', mcpConfigPath: 'm', profile: 'read', signal: ac.signal, onProgress: () => ac.abort() });
  const r = await p;
  assert.equal(r.stopped, true);
  assert.equal(r.sessionId, 'sess-9');
  assert.equal(r.steps, 1);
});

test('runner: an enormous line (a huge file read) is skipped without losing the result; a failing progress callback is harmless', skipOnWindows, async () => {
  const dir = tmp();
  const huge = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'y'.repeat(MAX_LINE + 10) }] } });
  const bin = streamingClaude(dir, { events: [init, use(['Read', { file_path: 'a' }]), `${huge}\n`, result('fin')] });
  const r = await runTask({ bin, workdir: dir, prompt: 'x', mcpConfigPath: 'm', profile: 'read', onProgress: () => { throw new Error('boom'); } });
  assert.deepEqual(r, { ok: true, text: 'fin', sessionId: 'sess-9', steps: 1 });
});

test('runner: an error result, or no result, is a failure in words; the last line without a newline still counts', skipOnWindows, async () => {
  const dir = tmp();
  let r = await runTask({ bin: streamingClaude(dir, { events: [init, result('Claude AI usage limit reached · resets 3am', true)] }), workdir: dir, prompt: 'x', mcpConfigPath: 'm', profile: 'chat' });
  assert.equal(r.ok, false);
  assert.equal(r.limit, true);
  r = await runTask({ bin: streamingClaude(dir, { events: [init, 'Something broke\n'], exit: 1 }), workdir: dir, prompt: 'x', mcpConfigPath: 'm', profile: 'chat' });
  assert.deepEqual([r.ok, r.text, r.sessionId], [false, 'Something broke', 'sess-9']);
  r = await runTask({ bin: streamingClaude(dir, { events: [init, JSON.stringify(result('sin salto'))] }), workdir: dir, prompt: 'x', mcpConfigPath: 'm', profile: 'chat' });
  assert.deepEqual([r.ok, r.text], [true, 'sin salto']);
});

// ---------- the bridge tells the daemon at once ----------

test('bridge.onInbox: told on arrival with whether it is a command; answers to questions are not inbox; no away notice while someone listens', async () => {
  const transport = new FakeTransport();
  const bridge = new Bridge({ transport, agentName: 'P', retryDelayMs: 0, code: codes('K7Q2'), awayAfterMs: 30 });
  await bridge.start();
  const heard = [];
  const off = bridge.onInbox((m) => heard.push([m.text, m.command]));
  transport.fromOwner('hola');
  transport.fromOwner('/stop');
  await bridge.ask({ question: '¿Sí?', options: ['Sí', 'No'], waitSeconds: 0 });
  transport.fromOwner('1');
  assert.deepEqual(heard, [['hola', false], ['/stop', true]]);
  await tick(80);
  assert.equal(transport.sent.filter((s) => s.text.includes(notice('en', 'away'))).length, 0, 'someone is listening');
  off();
  transport.fromOwner('otra');
  assert.equal(heard.length, 2, 'unsubscribed');
  await until(() => transport.sent.some((s) => s.text.includes(notice('en', 'away'))), 1000);
  const bad = bridge.onInbox(() => { throw new Error('listener bug'); });
  assert.doesNotThrow(() => transport.fromOwner('y'));
  bad();
});

// ---------- the daemon ----------

function daemonWith({ runTask, pollMs = 60_000, now, maxPerHour = 1000, home = tmp(), transport = new FakeTransport() } = {}) {
  const bridge = new Bridge({ transport, agentName: 'Pablo', maxPerHour, retryDelayMs: 0, code: codes('K7Q2', 'M3XP'), awayAfterMs: 0 });
  const calls = [];
  const cfg = { projects: [{ name: 'web', path: '/p/web', profile: 'code' }], language: 'es', agentName: 'Pablo', home, claudeBin: 'claude', taskTimeoutMs: 60_000 };
  const daemon = new Daemon({ bridge, local: { mcpConfig: () => ({}) }, cfg, pollMs, makeId: codes('T2A3', 'T2B4', 'T2C5', 'T2D6'), ...(now ? { now } : {}), runTask: async (o) => { calls.push(o); return runTask ? runTask(o) : { ok: true, text: 'Hecho.', sessionId: 's' }; } });
  const texts = () => transport.sent.map((s) => s.text.replace(/^\[Pablo\] /, ''));
  const end = async (loop) => { await daemon.stop(); transport.fromOwner('x'); await loop; };
  return { transport, bridge, daemon, calls, texts, end };
}
const waitAbort = (o) => new Promise((r) => { o.signal.addEventListener('abort', () => r({ ok: false, stopped: true, text: '', sessionId: 's-stopped' })); });

test('daemon: /stop works the moment it arrives, without polling (the heartbeat is a minute here)', async () => {
  const d = daemonWith({ runTask: waitAbort, pollMs: 60_000 });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('trabaja');
  await until(() => d.daemon.running);
  const t0 = Date.now();
  d.transport.fromOwner('/stop');
  await until(() => d.texts().includes(notice('es', 'stopped')), 1000);
  assert.ok(Date.now() - t0 < 1000, 'stopped at once');
  assert.equal(d.daemon.session, 's-stopped', 'the interrupted conversation is kept: the next message continues it');
  await d.end(loop);
});

test('daemon: writing while it works is acknowledged once, and the message is still there for the run or the next task', async () => {
  let release;
  const d = daemonWith({ runTask: async (o) => (o.prompt.includes('primera') ? new Promise((r) => { release = () => r({ ok: true, text: 'Primera hecha.', sessionId: 's' }); }) : { ok: true, text: 'Segunda hecha.', sessionId: 's' }) });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('la primera');
  await until(() => d.daemon.running && release);
  d.transport.fromOwner('y otra cosa');
  await until(() => d.texts().includes(notice('es', 'queued')));
  d.transport.fromOwner('y una más');
  d.transport.fromOwner('/status');
  await until(() => d.texts().some((t) => t.startsWith('Trabajando')));
  assert.equal(d.texts().filter((t) => t === notice('es', 'queued')).length, 1, 'once per task, not once per message');
  assert.equal(d.bridge.status().unreadMessages, 2, 'left for the run to read');
  release();
  await until(() => d.texts().includes('Segunda hecha.'));
  assert.match(d.calls[1].prompt, /y otra cosa[\s\S]*y una más/);
  await d.end(loop);
});

test('daemon: /status and the ten-minute notice say what the task is doing, with a Stop button', async () => {
  let t = 0;
  let release;
  const d = daemonWith({ now: () => t, pollMs: 5, runTask: (o) => new Promise((r) => {
    o.onProgress({ step: { kind: 'edit', target: 'src/app.ts' }, steps: 14 });
    release = () => r({ ok: true, text: 'Listo.', sessionId: 's' });
  }) });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('arregla la app');
  await until(() => release);
  d.transport.fromOwner('/status');
  await until(() => d.texts().some((x) => x.startsWith('Trabajando desde hace 0 min: editando src/app.ts.')));
  t = STILL_AFTER_MS + 60_000;
  const still = withAction(notice('es', 'still', 11, 'editando src/app.ts', 14), '/stop', 'T2A3');
  await until(() => d.texts().includes(still));
  assert.match(still, /Sigo trabajando \(11 min\): editando src\/app\.ts, 14 pasos hasta ahora\. \/stop me para\.\n\n→ \/stop T2A3$/);
  assert.ok(d.texts().includes(withAction(notice('es', 'working'), '/stop', 'T2A3')));
  release();
  await until(() => d.texts().includes('Listo.'));
  await d.end(loop);
});

test('daemon: /status names the questions waiting for the owner', async () => {
  let release;
  let bridgeRef;
  const d = daemonWith({ runTask: (o) => new Promise((r) => {
    bridgeRef.requestApproval({ action: 'git push', waitSeconds: 30 }).catch(() => {});
    release = () => r({ ok: true, text: 'ok', sessionId: 's' });
    o.signal.addEventListener('abort', () => r({ ok: false, stopped: true, text: '', sessionId: null }));
  }) });
  bridgeRef = d.bridge;
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('sube');
  await until(() => d.bridge.status().openQuestions.length === 1);
  d.transport.fromOwner('/status');
  await until(() => d.texts().some((x) => x.includes('Espero tu respuesta a K7Q2.')));
  release();
  await d.end(loop);
});

test('daemon: a long answer comes four parts at a time; /more brings the rest, then says there is nothing more', async () => {
  const long = Array.from({ length: 9 }, (_, i) => `Parte ${i + 1}. ${'palabra '.repeat(170)}`).join('\n\n');
  const all = chunks(long);
  assert.ok(all.length > 8);
  const d = daemonWith({ runTask: async () => ({ ok: true, text: long, sessionId: 's' }) });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('explícamelo todo');
  await until(() => d.texts().some((x) => x.endsWith('→ /more T2A3')));
  const first = d.texts().filter((x) => x.startsWith('Parte'));
  assert.equal(first.length, 4);
  assert.ok(first[3].includes(notice('es', 'more', all.length - 4)));
  for (const s of d.transport.sent) assert.ok(s.text.length <= 1500 + 10, 'every message fits');
  d.transport.fromOwner('/more');
  await until(() => d.texts().filter((x) => x.startsWith('Parte')).length === 8);
  d.transport.fromOwner('/more');
  await until(() => d.texts().filter((x) => x.startsWith('Parte')).length === all.length);
  const parts = d.texts().filter((x) => x.startsWith('Parte')).map((x) => x.split('\n\n')[0]);
  assert.equal(parts.at(-1), all.at(-1), 'the last part arrives whole, with no "more" line');
  assert.ok(!d.texts().at(-1).includes('→ /more'));
  d.transport.fromOwner('/more T2A3');
  await until(() => d.texts().filter((x) => x === notice('es', 'noMore')).length === 1);
  d.transport.fromOwner('/more');
  await until(() => d.texts().filter((x) => x === notice('es', 'noMore')).length === 2);
  await d.end(loop);
});

test('daemon: a part that could not be sent is not lost; /more sends it again', async () => {
  const long = Array.from({ length: 6 }, (_, i) => `Bloque ${i + 1}. ${'texto '.repeat(220)}`).join('\n\n');
  const d = daemonWith({ runTask: async () => ({ ok: true, text: long, sessionId: 's' }) });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.failTimes = 0;
  const realSend = d.transport.send.bind(d.transport);
  let fail = false;
  d.transport.send = async (text, key) => { if (fail && text.includes('Bloque 2.')) { fail = false; throw new Error('network down'); } return realSend(text, key); };
  fail = true;
  d.transport.fromOwner('dame el informe');
  await until(() => d.texts().some((x) => x.startsWith('Bloque 1.')));
  await tick(1700); // the bridge's one retry with the same key also fails here, then the daemon gives up
  d.transport.fromOwner('/more');
  await until(() => d.texts().some((x) => x.startsWith('Bloque 2.')), 4000);
  await d.end(loop);
});

test('notices: the action line is language-neutral, only for known commands, with a well-formed id', () => {
  assert.deepEqual(ACTIONS, ['/more', '/stop']);
  assert.equal(withAction('Hola', '/stop'), 'Hola\n\n→ /stop');
  assert.equal(withAction('Hola', '/stop', 'T7Q2'), 'Hola\n\n→ /stop T7Q2');
  assert.throws(() => withAction('x', '/rm'));
  assert.throws(() => withAction('x', '/stop', 'T0O1'));
  assert.throws(() => withAction('x', '/stop', 'T7Q2 && rm'));
});

// ---------- after the review: the gaps the instant wake-up opened, and stale buttons ----------

const slowTransport = (ms) => {
  const t = new FakeTransport();
  const send = t.send.bind(t);
  t.send = async (text, key) => { await tick(ms); return send(text, key); };
  return t;
};

test('runner: a task stopped before it started is never started', async () => {
  const ac = new AbortController();
  ac.abort();
  let spawned = false;
  const r = await runTask({ bin: 'claude', workdir: tmp(), prompt: 'x', mcpConfigPath: 'm', profile: 'read', signal: ac.signal, spawn: () => { spawned = true; throw new Error('must not spawn'); } });
  assert.deepEqual(r, { ok: false, stopped: true, text: '', sessionId: null, steps: 0 });
  assert.equal(spawned, false);
});

test('daemon: /stop or /lock sent while "On it" is still being sent stops the task before it starts', async () => {
  for (const cmd of ['/stop', '/lock']) {
    const transport = slowTransport(150);
    let started = 0;
    const d = daemonWith({ transport, runTask: (o) => { if (!o.signal.aborted) started++; return runTask({ ...o, spawn: () => { throw new Error('spawned'); } }); } });
    await d.bridge.start();
    const loop = d.daemon.loop();
    await until(() => d.texts().length === 1);
    d.transport.fromOwner('trabaja');
    await until(() => d.daemon.running);
    d.transport.fromOwner(cmd);
    await until(() => !d.daemon.running && d.texts().includes(notice('es', cmd === '/stop' ? 'stopped' : 'locked')), 3000);
    assert.equal(started, 0, `${cmd}: the run never started`);
    await d.end(loop);
  }
});

test('daemon: /new while a task is being stopped wins; the stopped conversation is not kept', async () => {
  const d = daemonWith({ runTask: (o) => new Promise((r) => { o.signal.addEventListener('abort', () => setTimeout(() => r({ ok: false, stopped: true, text: '', sessionId: 's-old' }), 60)); }) });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('trabaja');
  await until(() => d.daemon.running);
  d.transport.fromOwner('/stop');
  d.transport.fromOwner('/new');
  await until(() => d.texts().includes(notice('es', 'stopped')));
  assert.ok(d.texts().includes(notice('es', 'newSession')));
  assert.equal(d.daemon.session, null, '/new is not undone by the run that ended after it');
  await d.end(loop);
});

test('daemon: after a stopped task, the next one continues the conversation and is told it was stopped', async () => {
  const home = tmp();
  const a = daemonWith({ home, runTask: (o) => (o.prompt.includes('uno') ? waitAbort(o) : { ok: true, text: 'Vale.', sessionId: 's-stopped' }) });
  await a.bridge.start();
  const loop = a.daemon.loop();
  await until(() => a.texts().length === 1);
  a.transport.fromOwner('tarea uno');
  await until(() => a.daemon.running);
  a.transport.fromOwner('/stop');
  await until(() => a.texts().includes(notice('es', 'stopped')));
  await a.end(loop);
  // A restart in between: the conversation and the fact that it was stopped are kept.
  const b = daemonWith({ home, runTask: async (o) => ({ ok: true, text: 'Vale.', sessionId: 's-stopped' }) });
  await b.bridge.start();
  const loop2 = b.daemon.loop();
  await until(() => b.texts().length === 1);
  b.transport.fromOwner('hazlo de otra forma');
  await until(() => b.texts().includes('Vale.'));
  assert.equal(b.calls[0].resume, 's-stopped');
  assert.match(b.calls[0].prompt, /previous task here was stopped by your owner before it finished\. Do not continue it unless/);
  b.transport.fromOwner('y ahora otra');
  await until(() => b.calls.length === 2);
  assert.doesNotMatch(b.calls[1].prompt, /previous task/, 'only the task right after an interrupted one is told');
  await b.end(loop2);
});

test('daemon: an old card\'s buttons act on their own task and answer only', async () => {
  let release;
  const d = daemonWith({ runTask: (o) => (o.prompt.includes('larga') ? { ok: true, text: `${'Uno. '.repeat(300)}\n\n${'Dos. '.repeat(300)}\n\n${'Tres. '.repeat(300)}\n\n${'Cuatro. '.repeat(300)}\n\n${'Cinco. '.repeat(300)}`, sessionId: 's' } : new Promise((r) => { release = () => r({ ok: true, text: 'Segunda.', sessionId: 's' }); o.signal.addEventListener('abort', () => r({ ok: false, stopped: true, text: '', sessionId: 's' })); })) });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('respuesta larga');
  await until(() => d.texts().some((x) => x.endsWith('→ /more T2A3')));
  d.transport.fromOwner('otra tarea');
  await until(() => d.daemon.running && release);
  d.transport.fromOwner('/stop T2A3');
  await until(() => d.texts().includes(notice('es', 'staleStop')));
  assert.equal(d.daemon.running, true, 'the old card did not stop the new task');
  d.transport.fromOwner('/more T2A3');
  await until(() => d.texts().some((x) => x.startsWith('Cinco.')));
  release();
  await until(() => d.texts().includes('Segunda.'));
  d.transport.fromOwner('/more T2A3');
  await until(() => d.texts().includes(notice('es', 'staleMore')));
  d.transport.fromOwner('/stop T2B4');
  await until(() => d.texts().filter((x) => x === notice('es', 'staleStop')).length === 2);
  await d.end(loop);
});

test('daemon: what is left of a long answer survives a restart', async () => {
  const home = tmp();
  const long = Array.from({ length: 7 }, (_, i) => `Trozo ${i + 1}. ${'frase corta. '.repeat(100)}`).join('\n\n');
  const a = daemonWith({ home, runTask: async () => ({ ok: true, text: long, sessionId: 's' }) });
  await a.bridge.start();
  const loop = a.daemon.loop();
  await until(() => a.texts().length === 1);
  a.transport.fromOwner('dame todo');
  await until(() => a.texts().some((x) => x.endsWith('→ /more T2A3')));
  await a.end(loop);
  const b = daemonWith({ home });
  await b.bridge.start();
  const loop2 = b.daemon.loop();
  await until(() => b.texts().length === 1);
  b.transport.fromOwner('/more T2A3');
  await until(() => b.texts().some((x) => x.startsWith('Trozo 5.')));
  await b.end(loop2);
});

test('bridge: while the daemon listens, a task reading the owner\'s messages never gets /stop, and its wait does not end on one', async () => {
  const transport = new FakeTransport();
  const bridge = new Bridge({ transport, agentName: 'P', retryDelayMs: 0, awayAfterMs: 0 });
  await bridge.start();
  transport.fromOwner('/status');
  assert.deepEqual(bridge.readMessages().messages.map((m) => m.text), ['/status'], 'serve (no daemon): the model sees everything');
  const off = bridge.onInbox(() => {});
  transport.fromOwner('/stop');
  transport.fromOwner('también los docs');
  assert.deepEqual(bridge.readMessages().messages.map((m) => m.text), ['también los docs']);
  assert.deepEqual(bridge.takeCommands(), ['/stop'], 'the command is still there for the daemon');
  const wait = bridge.nextMessages({ waitSeconds: 2 });
  transport.fromOwner('/status');
  await tick(50);
  transport.fromOwner('y los tests');
  assert.deepEqual((await wait).messages.map((m) => m.text), ['y los tests']);
  assert.deepEqual((await bridge.nextMessages({ waitSeconds: 1, includeCommands: true })).messages.map((m) => m.text), ['/status']);
  off();
});

// ---------- catching up on many missed messages ----------

const OWNER = '0x' + 'ab'.repeat(20);
/** A live stream with nothing new on it, which ends when the transport stops. */
function idle() {
  let end;
  const ended = new Promise((r) => { end = r; });
  return {
    [Symbol.asyncIterator]() { return { next: async () => { await ended; return { done: true }; }, return: async () => { end(); return { done: true }; } }; },
    return: async () => { end(); return { done: true }; },
  };
}

test('labs transport: more than 200 missed messages are all read, page by page', async () => {
  const T = Date.UTC(2026, 11, 23, 12);
  const history = Array.from({ length: 450 }, (_, i) => ({ id: `m${i}`, senderInboxId: 'inbox-owner', content: `n${i}`, contentType: { typeId: 'text' }, sentAtNs: (T + i * 1000) * 1e6 }));
  const listed = [];
  const dm = {
    sync: async () => {},
    messages: async (o) => { listed.push(o); return history.filter((m) => m.sentAtNs > o.sentAfterNs).slice(0, o.limit); },
    stream: async () => idle(),
  };
  const client = { inboxId: 'inbox-agent', getInboxIdByIdentifier: async () => 'inbox-owner', conversations: { sync: async () => {}, getDmByInboxId: () => dm }, close: async () => {} };
  const sdk = { IdentifierKind: { Ethereum: 0 }, SortDirection: { Ascending: 0 }, Client: { create: async () => client } };
  const t = new LabsTransport({ cfg: { owner: OWNER, dbDir: join(tmp(), 'x'), labsEnv: 'production' }, keyBytes: new Uint8Array(32).fill(9), credentials: null, sdk });
  const got = new Set();
  await t.start((m) => got.add(m.id), { since: () => T - 1 });
  await until(() => got.size === 450);
  assert.equal(listed.length, 3);
  assert.ok(listed.every((o) => o.limit === LABS_CATCH_UP_LIMIT));
  assert.ok(LABS_CATCH_UP_PAGES * LABS_CATCH_UP_LIMIT >= 2000);
  await t.stop();
});

test('labs transport: a full page that does not move forward stops instead of looping', async () => {
  const T = Date.UTC(2026, 11, 23, 12);
  const same = Array.from({ length: LABS_CATCH_UP_LIMIT }, (_, i) => ({ id: `s${i}`, senderInboxId: 'inbox-owner', content: 'x', contentType: { typeId: 'text' }, sentAtNs: T * 1e6 + 1 }));
  let calls = 0;
  const dm = {
    sync: async () => {},
    messages: async () => { calls++; return same; },
    stream: async () => idle(),
  };
  const client = { inboxId: 'a', getInboxIdByIdentifier: async () => 'inbox-owner', conversations: { sync: async () => {}, getDmByInboxId: () => dm }, close: async () => {} };
  const sdk = { IdentifierKind: { Ethereum: 0 }, SortDirection: { Ascending: 0 }, Client: { create: async () => client } };
  const logs = [];
  const t = new LabsTransport({ cfg: { owner: OWNER, dbDir: join(tmp(), 'x'), labsEnv: 'production' }, keyBytes: new Uint8Array(32).fill(9), sdk, log: (l) => logs.push(l) });
  await t.start(() => {}, { since: () => T });
  await until(() => logs.some((l) => l.includes('were not read')));
  assert.equal(calls, 1);
  await t.stop();
});

test('self-hosted transport: more than 200 missed messages are all read, page by page', async () => {
  const T = Date.UTC(2026, 11, 23, 12);
  const at = (ms) => ({ ns: BigInt(ms) * 1_000_000n });
  const history = Array.from({ length: 430 }, (_, i) => ({ id: `m${i}`, senderInboxId: 'inbox-owner', sentAt: at(T + i * 1000), content: { kind: 'text', value: `n${i}` } }));
  const listed = [];
  class Timestamp { constructor(ns) { this.ns = ns; } }
  const dm = {
    sync: async () => {},
    messages: async (o) => { listed.push(o); return history.filter((m) => m.sentAt.ns > o.sentAfter.ns).slice(0, o.limit); },
    streamMessages: ({ signal }) => ({ async next() { await new Promise((r) => signal.addEventListener('abort', r, { once: true })); return { done: true }; }, [Symbol.asyncIterator]() { return this; } }),
  };
  const client = { inboxId: 'inbox-agent', inboxIdFor: async () => 'inbox-owner', conversations: { getDmByIdentity: async () => dm }, end: async () => {} };
  const sdk = { Timestamp, localSignerFromPrivateKey: async () => ({ identity: async () => ({ identifier: '0x' + 'cd'.repeat(20), kind: 'ethereum' }) }), Client: { create: async () => client } };
  const t = new XmtpTransport({ cfg: { backendUrl: 'https://x', owner: OWNER, dbDir: join(tmp(), 'x') }, keyBytes: new Uint8Array(32), credentials: {}, sdk });
  const got = new Set();
  await t.start((m) => got.add(m.id), { since: () => T - 1 });
  await until(() => got.size === 430);
  assert.equal(listed.length, 3);
  assert.ok(listed.every((o) => o.limit === CATCH_UP_LIMIT));
  assert.ok(CATCH_UP_PAGES * CATCH_UP_LIMIT >= 2000);
  assert.equal(sentAtNs(history[5]), BigInt(T + 5000) * 1_000_000n);
  assert.equal(sentAtNs({ sentAt: new Date(T) }), BigInt(T) * 1_000_000n);
  assert.equal(sentAtNs({}), null);
  await t.stop();
});
