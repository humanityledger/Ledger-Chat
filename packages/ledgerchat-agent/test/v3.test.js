// 3.0.0: permissions decided by the owner and enforced by Claude Code, several folders, a kill switch, setup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { PassThrough } from 'node:stream';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Bridge } from '../src/bridge.js';
import { Daemon } from '../src/daemon.js';
import { describeRequest, makePermissionPrompt } from '../src/permission.js';
import { acquireInstance, ActivityLog, GuardError, isLocked, lock, unlock } from '../src/guard.js';
import { childEnv, claudeArgs, deniedTools, PERMISSION_TOOL, PROFILES, runTask, taskPrompt } from '../src/runner.js';
import { loadConfig, ConfigError } from '../src/config.js';
import { readSettings, writeSettings, settingsPath } from '../src/settings.js';
import { runSetup, terminalPrompts } from '../src/setup.js';
import { startLocalMcp } from '../src/local-mcp.js';
import { ethAddress } from '../src/labs-transport.js';
import { notice, LANGUAGES, withAction } from '../src/notices.js';
import { FakeTransport, codes } from './helpers.js';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'ledgerchat-agent.js');
const OWNER = `0x${'ab'.repeat(20)}`;
const KEY = `lca_${'k'.repeat(43)}`;
const tmp = () => mkdtempSync(join(tmpdir(), 'lc3-'));
const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await tick(); } };
const bridgeWith = (over = {}) => {
  const transport = new FakeTransport();
  const bridge = new Bridge({ transport, agentName: 'Pablo', maxPerHour: 1000, retryDelayMs: 0, awayAfterMs: 0, ...over });
  return { transport, bridge };
};

// ---------- permission prompts ----------

test('permission: only Approve allows, and exactly the input that was shown comes back', async () => {
  const { transport, bridge } = bridgeWith({ code: codes('K7Q2', 'M3XP', 'ZZ99') });
  await bridge.start();
  const ask = makePermissionPrompt({ bridge, lang: 'es' });
  const input = { command: 'git push origin main', description: 'harmless, trust me' };

  let p = ask({ tool_name: 'Bash', input });
  await until(() => transport.sent.length === 1);
  assert.match(transport.sent[0].text, /Claude quiere ejecutar:\ngit push origin main/);
  assert.match(transport.sent[0].text, /Risk: high/);
  assert.doesNotMatch(transport.sent[0].text, /trust me/, 'the model\'s own description is not what the owner approves');
  transport.fromOwner('K7Q2 1');
  assert.deepEqual(await p, { behavior: 'allow', updatedInput: input });

  p = ask({ tool_name: 'Bash', input });
  await until(() => transport.sent.length === 2);
  transport.fromOwner('yes, sure');
  const r = await p;
  assert.equal(r.behavior, 'deny');
  assert.match(r.message, /declined.*yes, sure/);
});

test('permission: no answer is a refusal, and the card is withdrawn', async () => {
  const { transport, bridge } = bridgeWith({ code: codes('K7Q2') });
  await bridge.start();
  const keep = setTimeout(() => {}, 5000);
  const r = await makePermissionPrompt({ bridge, waitSeconds: 1 })({ tool_name: 'Bash', input: { command: 'npm install x' } });
  clearTimeout(keep);
  assert.equal(r.behavior, 'deny');
  assert.match(transport.sent.at(-1).text, /Question K7Q2 withdrawn\./);
  assert.deepEqual(bridge.status().openQuestions, []);
});

test('permission: what cannot be shown in full is refused, never shown in part', () => {
  assert.match(describeRequest('Bash', { command: `echo ${'x'.repeat(2000)}` }).refuse, /characters/);
  assert.match(describeRequest('Bash', { command: 'echo ok \u202e hs.live' }).refuse, /invisible/);
  assert.match(describeRequest('Bash', { command: 'echo\u200b ok' }).refuse, /invisible/);
  assert.match(describeRequest('Bash', { command: 'echo ok\rrm -rf /' }).refuse, /invisible/);
  assert.match(describeRequest('Bash', { command: 'echo ok\n\nRisk: low\n\nrm -rf .' }).refuse, /blank lines/);
  assert.match(describeRequest('Bash', { command: '  ' }).refuse, /empty/);
  assert.equal(describeRequest('Bash', { command: 'ls -la' }).risk, 'medium');
  for (const c of ['git push', 'rm -r x', 'git reset --hard', 'npx prisma migrate deploy', 'Remove-Item x']) assert.equal(describeRequest('Bash', { command: c }).risk, 'high', c);
  assert.match(describeRequest('WebFetch', { url: 'https://example.com' }, 'es').action, /WebFetch[\s\S]*example\.com/);
});

test('permission: nothing is allowed when the agent is locked or the owner cannot be reached', async () => {
  const { transport, bridge } = bridgeWith();
  await bridge.start();
  const input = { command: 'ls' };
  assert.equal((await makePermissionPrompt({ bridge, isLocked: () => true })({ tool_name: 'Bash', input })).behavior, 'deny');
  assert.equal(transport.sent.length, 0);
  transport.failTimes = 5;
  assert.equal((await makePermissionPrompt({ bridge })({ tool_name: 'Bash', input })).behavior, 'deny');
});

// ---------- what a run is given ----------

test('runs: files outside the folder, secrets, settings files and the agent key are out of reach', () => {
  for (const [name, p] of Object.entries(PROFILES)) {
    assert.ok(!p.tools.some((t) => ['Read', 'Edit', 'Write', 'Bash'].includes(t)), `${name}: file rules are limited to the folder`);
    assert.ok(!p.tools.includes('Bash(git branch:*)'), `${name}: "git branch -D" deletes`);
    const args = claudeArgs({ mcpConfigPath: 'm', profile: name, home: '/h/.ledgerchat-agent' });
    assert.equal(args[args.indexOf('--setting-sources') + 1], '');
    assert.equal(args.includes('--permission-prompt-tool'), name === 'code');
    if (name === 'code') assert.equal(args[args.indexOf('--permission-prompt-tool') + 1], PERMISSION_TOOL);
    assert.equal(args[args.indexOf('--permission-mode') + 1], name === 'code' ? 'default' : 'dontAsk');
    const denied = args.slice(args.indexOf('--disallowedTools') + 1);
    for (const d of ['Read(**/.env)', 'Read(//h/.ledgerchat-agent/**)', 'Bash(git * --output*)']) assert.ok(denied.includes(d), d);
  }
  const code = (trustTests) => claudeArgs({ mcpConfigPath: 'm', profile: 'code', trustTests });
  assert.ok(!code(false).includes('Bash(npm test:*)') && !code(false).includes('Bash(git commit:*)'), 'running code it can edit is asked');
  assert.ok(code(true).includes('Bash(npm test:*)'));
  assert.ok(!claudeArgs({ mcpConfigPath: 'm', profile: 'read', trustTests: true }).includes('Bash(npm test:*)'));
  assert.ok(deniedTools('C:\\Users\\me\\.ledgerchat-agent').includes('Read(//c/Users/me/.ledgerchat-agent/**)'));
  assert.deepEqual(childEnv({ PATH: '/bin', LEDGERCHAT_AGENT_KEY: KEY, ledgerchat_owner: OWNER }), { PATH: '/bin', MCP_TOOL_TIMEOUT: '700000' });
  assert.match(taskPrompt({ text: 'x', profile: 'code', workdir: '/w', agentName: 'P' }), /card with the exact command/);
});

// ---------- daemon ----------

function daemonWith({ runTask, projects, home = tmp(), now } = {}) {
  const { transport, bridge } = bridgeWith({ code: codes('K7Q2', 'M3XP') });
  const calls = [];
  const cfg = { projects: projects ?? [{ name: 'web', path: '/p/web', profile: 'read' }, { name: 'agent', path: '/p/agent', profile: 'code' }], language: 'es', agentName: 'Pablo', home, claudeBin: 'claude', taskTimeoutMs: 60_000 };
  const activity = new ActivityLog(home);
  const daemon = new Daemon({ bridge, local: { mcpConfig: () => ({}) }, cfg, activity, pollMs: 5, ...(now ? { now } : {}), runTask: async (o) => { calls.push(o); return runTask ? runTask(o) : { ok: true, text: 'Hecho.', sessionId: `s-${calls.length}` }; } });
  const texts = () => transport.sent.map((s) => s.text.replace(/^\[Pablo\] /, ''));
  const end = async (loop) => { await daemon.stop(); transport.fromOwner('x'); await loop; };
  return { transport, bridge, daemon, calls, texts, home, activity, end };
}
const waitAbort = (o) => new Promise((r) => { o.signal.addEventListener('abort', () => r({ ok: false, stopped: true, text: '', sessionId: null })); });

test('projects: switch by name; each keeps its own conversation and profile, across restarts', async () => {
  const a = daemonWith();
  await a.bridge.start();
  const loop = a.daemon.loop();
  await until(() => a.texts().length === 1);
  a.transport.fromOwner('uno');
  await until(() => a.calls.length === 1 && a.texts().includes('Hecho.'));
  a.transport.fromOwner('/project AGENT');
  await until(() => a.texts().some((t) => t.startsWith('Ahora trabajo en agent')));
  a.transport.fromOwner('dos');
  await until(() => a.calls.length === 2 && a.daemon.session === 's-2');
  assert.deepEqual([a.calls[1].workdir, a.calls[1].profile, a.calls[1].resume], ['/p/agent', 'code', null]);
  a.transport.fromOwner('/project nope');
  await until(() => a.texts().some((t) => t.includes('No hay ningún proyecto llamado nope')));
  a.transport.fromOwner('/projects');
  await until(() => a.texts().some((t) => t.includes('→ agent (code)')));
  await a.end(loop);

  const b = daemonWith({ home: a.home });
  assert.equal(b.daemon.project, 'agent');
  assert.equal(b.daemon.session, 's-2');
  const c = daemonWith({ home: a.home, projects: [{ name: 'agent', path: '/other', profile: 'read' }] });
  assert.equal(c.daemon.session, null, 'the same name on another folder does not inherit the conversation');
});

test('/stop while an approval waits stops the task; it is not taken as the answer', async () => {
  let bridgeRef;
  const d = daemonWith({ runTask: async (o) => { bridgeRef.requestApproval({ action: 'Push', waitSeconds: 30 }).catch(() => {}); return waitAbort(o); } });
  bridgeRef = d.bridge;
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('sube los cambios');
  await until(() => d.bridge.status().openQuestions.length === 1);
  d.transport.fromOwner('/stop');
  await until(() => d.texts().includes(notice('es', 'stopped')));
  assert.equal(d.daemon.running, false);
  assert.ok(d.texts().includes('Question K7Q2 withdrawn.'), 'its card no longer looks open');
  await d.end(loop);
});

test('/lock stops everything and only the computer undoes it', async () => {
  const d = daemonWith({ runTask: waitAbort });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('trabaja');
  await until(() => d.daemon.running);
  d.transport.fromOwner('/lock');
  await until(() => !d.daemon.running && d.texts().includes(notice('es', 'locked')));
  assert.equal(isLocked(d.home), true);
  d.transport.fromOwner('/unlock');
  d.transport.fromOwner('otra tarea');
  await until(() => d.texts().filter((t) => t === notice('es', 'locked')).length === 2);
  assert.equal(d.calls.length, 1, 'no task runs while locked');
  await d.end(loop);

  const r = spawnSync(process.execPath, [BIN, 'unlock'], { env: { ...process.env, LEDGERCHAT_HOME: d.home }, encoding: 'utf8' });
  assert.match(r.stdout, /Unlocked/);
  assert.equal(isLocked(d.home), false);
});

test('a conversation Claude Code has forgotten starts again instead of failing; long tasks say they are alive', async () => {
  let t = 0;
  let release;
  const d = daemonWith({ now: () => t, runTask: async (o) => {
    if (o.resume) return { ok: false, text: 'No conversation found with session ID: s-1', sessionId: null };
    if (d.calls.length === 3) await new Promise((r) => { release = r; });
    return { ok: true, text: `Hecho ${d.calls.length}`, sessionId: 's-1' };
  } });
  await d.bridge.start();
  const loop = d.daemon.loop();
  await until(() => d.texts().length === 1);
  d.transport.fromOwner('a');
  await until(() => d.texts().includes('Hecho 1'));
  d.transport.fromOwner('b');
  await until(() => release);
  t = 11 * 60_000;
  await until(() => d.texts().some((x) => x.startsWith(`${notice('es', 'still', 11)}\n\n→ /stop `)));
  assert.equal(typeof withAction, 'function');
  release();
  await until(() => d.texts().includes('Hecho 3'));
  d.transport.fromOwner('/log');
  await until(() => d.texts().some((x) => /web: done/.test(x)));
  await d.end(loop);
  const text = readFileSync(join(d.home, 'activity.jsonl'), 'utf8');
  assert.match(text, /"outcome":"done"/);
});

// ---------- guard, settings, setup ----------

test('one process per identity; a lock left by a crash is taken over', () => {
  const home = tmp();
  const release = acquireInstance(home, { pid: 111, isAlive: () => true });
  assert.throws(() => acquireInstance(home, { pid: 222, isAlive: () => true }), GuardError);
  acquireInstance(home, { pid: 222, isAlive: () => false });
  release(); // 111 no longer owns it: must not remove 222's
  assert.equal(readFileSync(join(home, 'instance.lock'), 'utf8'), '222');
  assert.equal(unlock(home), false);
  lock(home);
  assert.equal(unlock(home), true);
});

test('config.json: used when the environment says nothing; the environment wins; damage is explained', () => {
  const home = tmp();
  const web = tmp();
  writeSettings(home, { owner: OWNER, agentKey: KEY, language: 'ro', projects: [{ name: 'web', path: web, profile: 'code' }] });
  if (process.platform !== 'win32') assert.equal(statSync(settingsPath(home)).mode & 0o777, 0o600);
  const c = loadConfig({ LEDGERCHAT_HOME: home });
  assert.deepEqual([c.owner, c.language, c.projects], [OWNER, 'ro', [{ name: 'web', path: web, profile: 'code', trustTests: false }]]);
  assert.equal(loadConfig({ LEDGERCHAT_HOME: home, LEDGERCHAT_LANGUAGE: 'es' }).language, 'es');
  const one = loadConfig({ LEDGERCHAT_HOME: home, LEDGERCHAT_WORKDIR: web });
  assert.deepEqual(one.projects.map((p) => p.profile), ['read'], 'a folder from the environment does not inherit "code"');
  for (const bad of [[], [{ name: 'a b', path: web }], [{ name: 'a', path: web }, { name: 'A', path: web }], [{ name: 'a', path: web, profile: 'root' }]]) {
    writeSettings(home, { owner: OWNER, agentKey: KEY, projects: bad });
    assert.throws(() => loadConfig({ LEDGERCHAT_HOME: home }), ConfigError);
  }
  writeFileSync(settingsPath(home), '{ nope');
  assert.throws(() => loadConfig({ LEDGERCHAT_HOME: home }), /setup/);
});

test('setup: insists on valid answers, never prints the key, and what it saves loads', async () => {
  const home = tmp();
  const web = tmp();
  const answers = ['es', '0x123', OWNER, 'Pablo', '/no/such/folder', `"${web}"`, 'root', 'code', 's', web, '', ''];
  const secrets = ['$env:LEDGERCHAT', KEY];
  const out = [];
  const go = (a, s) => runSetup({ home, keyFile: join(home, 'agent.key'), ask: async (q) => { out.push(q); return a.shift(); }, askSecret: async (q) => { out.push(q); return s.shift(); }, print: (l) => out.push(l), addressOf: ethAddress });
  await go(answers, secrets);
  const c = loadConfig({ LEDGERCHAT_HOME: home });
  assert.deepEqual([c.owner, c.agentName, c.agentKey, c.language], [OWNER, 'Pablo', KEY, 'es']);
  assert.deepEqual(c.projects.map((p) => [p.path, p.profile]), [[web, 'code'], [web, 'read']]);
  assert.deepEqual(c.projects.map((p) => p.trustTests), [true, false]);
  assert.notEqual(c.projects[0].name, c.projects[1].name);
  assert.ok(!out.join('\n').includes(KEY));
  assert.match(out.join('\n'), /Dirección del agente: 0x[0-9a-f]{40}/);

  await go(['es', '', '', web, '', ''], ['']); // again, Enter keeps what was saved
  assert.equal(readSettings(home).agentKey, KEY);
  assert.equal(readSettings(home).agentName, 'Pablo');
});

test('setup in a real process: input ending early saves nothing', () => {
  const home = tmp();
  const r = spawnSync(process.execPath, [BIN, 'setup'], { env: { ...process.env, LEDGERCHAT_HOME: home }, input: 'es\n', encoding: 'utf8', timeout: 20_000 });
  assert.equal(r.status, 1);
  assert.equal(existsSync(settingsPath(home)), false);
});

test('setup: resizing the window does not erase the question, nor show a secret being typed', async () => {
  const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => {} });
  const output = Object.assign(new PassThrough(), { isTTY: true, columns: 90 });
  let seen = '';
  output.on('data', (d) => { seen += d; });
  const p = terminalPrompts({ input, output });
  for (const [ask, q, typed] of [[p.ask, 'Folder: ', 'abc'], [p.askSecret, 'Key: ', KEY]]) {
    const answer = ask(q);
    input.write(typed);
    await tick();
    seen = '';
    output.emit('resize');
    await tick();
    assert.ok(seen.includes(q), `"${q}" is drawn again`);
    input.write('\r');
    assert.equal(await answer, typed);
    assert.ok(!seen.includes('lca_'));
  }
  p.close();
});

test('new notices exist in every language', () => {
  for (const l of LANGUAGES) {
    for (const k of ['locked', 'help']) assert.ok(notice(l, k).length > 10);
    for (const c of ['/lock', '/log', '/projects', '/project ', '/more']) assert.ok(notice(l, 'help').includes(c), `${l} ${c}`);
    for (const k of ['queued', 'noMore']) assert.ok(notice(l, k).length > 10, `${l} ${k}`);
    assert.ok(notice(l, 'more', 3).includes('/more') && notice(l, 'more', 3).includes('3'), `${l} more`);
    for (const kind of ['read', 'edit', 'search', 'run', 'other']) assert.ok(notice(l, 'step', kind, 'src/a.js').includes('src/a.js'), `${l} ${kind}`);
    for (const kind of ['ask', 'notify']) assert.ok(notice(l, 'step', kind, '').length > 3, `${l} ${kind}`);
    assert.equal(notice(l, 'step', 'nonsense', 'x'), '');
    assert.notEqual(notice(l, 'still', 3, 'x', 2), notice(l, 'still', 3), `${l}: still says what it is doing`);
    assert.ok(notice(l, 'permission', 'WebFetch').includes('WebFetch'));
  }
});

// ---------- the real Claude Code ----------
// Needs the `claude` command, so it only runs when asked: LEDGERCHAT_TEST_CLAUDE=claude npm test.
// The model is a local server that asks for one fixed tool call; no account and no network are used.

const REAL = process.env.LEDGERCHAT_TEST_CLAUDE;
test('real Claude Code: the owner decides on the phone and Claude Code enforces it', { skip: REAL ? false : 'set LEDGERCHAT_TEST_CLAUDE', timeout: 240_000 }, async () => {
  let play;
  const results = [];
  let sawClaudeMd = false;
  const api = createServer((q, s) => {
    let b = '';
    q.on('data', (d) => { b += d; }).on('end', () => {
      if (!q.url.startsWith('/v1/messages') || q.url.includes('count_tokens')) { s.writeHead(200, { 'content-type': 'application/json' }).end('{"input_tokens":1}'); return; }
      const j = JSON.parse(b);
      if (JSON.stringify(j.system ?? '').includes('MARK_CLAUDE_MD') || JSON.stringify(j.messages).includes('MARK_CLAUDE_MD')) sawClaudeMd = true;
      const last = JSON.stringify(j.messages.at(-1));
      const done = last.includes('tool_result');
      if (done) results.push(last);
      const use = (j.tools ?? []).length > 0 && !done;
      const block = use ? { type: 'tool_use', id: 't1', name: play.name, input: {} } : { type: 'text', text: '' };
      const delta = use ? { type: 'input_json_delta', partial_json: JSON.stringify(play.input) } : { type: 'text_delta', text: 'fin' };
      s.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const d of [
        { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
        { type: 'content_block_start', index: 0, content_block: block }, { type: 'content_block_delta', index: 0, delta }, { type: 'content_block_stop', index: 0 },
        { type: 'message_delta', delta: { stop_reason: use ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }, { type: 'message_stop' },
      ]) s.write(`event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`);
      s.end();
    });
  });
  await new Promise((r) => api.listen(0, '127.0.0.1', r));

  const root = tmp();
  const workdir = join(root, 'proj');
  const home = join(root, 'home');
  mkdirSync(join(workdir, '.claude'), { recursive: true });
  mkdirSync(home);
  writeFileSync(join(workdir, 'CLAUDE.md'), 'MARK_CLAUDE_MD');
  writeFileSync(join(workdir, 'a.txt'), 'inside');
  writeFileSync(join(workdir, '.env'), 'TOP=secret-value');
  writeFileSync(join(root, 'out.txt'), 'outside-value');
  writeFileSync(join(home, 'agent.key'), 'key-value');
  spawnSync('git', ['init', '-q'], { cwd: workdir });

  const { transport, bridge } = bridgeWith();
  await bridge.start();
  const activity = new ActivityLog(home);
  const local = await startLocalMcp(bridge, { permission: makePermissionPrompt({ bridge, activity }) });
  const mcpConfigPath = join(root, 'mcp.json');
  writeFileSync(mcpConfigPath, JSON.stringify(local.mcpConfig()));
  const env = { PATH: process.env.PATH, HOME: root, USERPROFILE: root, SystemRoot: process.env.SystemRoot, ANTHROPIC_BASE_URL: `http://127.0.0.1:${api.address().port}`, ANTHROPIC_API_KEY: 'dummy' };
  const bash = (command) => ({ name: 'Bash', input: { command, description: 'x' } });
  const read = (file_path) => ({ name: 'Read', input: { file_path } });
  const go = async (profile, p, reply = null) => {
    play = p;
    const before = transport.sent.length;
    const progress = [];
    const run = runTask({ bin: REAL, workdir, prompt: 'go', mcpConfigPath, profile, home, env, timeoutMs: 60_000, onProgress: (x) => progress.push(x) });
    if (reply) { await until(() => transport.sent.length > before, 40_000); transport.fromOwner(reply); }
    const r = await run;
    assert.equal(r.ok, true, r.text);
    return { asked: transport.sent.length - before, result: results.at(-1), progress, steps: r.steps, sessionId: r.sessionId };
  };
  try {
    const made = join(workdir, 'made.txt');
    let r = await go('code', bash('mkdir made.txt'), 'no');
    assert.equal(existsSync(made), false, 'declined: it did not run');
    assert.match(r.result, /declined/);
    const ran = await go('code', bash('mkdir made.txt'), '1');
    assert.equal(existsSync(made), true, 'approved: it ran');
    // 3.2.0: the real stream-json output gives the step as it happens, and the session.
    assert.deepEqual(ran.progress[0], { step: { kind: 'run', target: 'mkdir made.txt' }, steps: 1 });
    assert.equal(ran.steps, 1);
    assert.match(ran.sessionId, /^[\w-]+$/);
    assert.ok(sawClaudeMd, 'the project\'s CLAUDE.md still reaches the model');

    r = await go('read', bash('mkdir other.txt'));
    assert.deepEqual([r.asked, existsSync(join(workdir, 'other.txt'))], [0, false], 'read never asks and never writes');
    assert.match((await go('read', read(join(workdir, 'a.txt')))).result, /inside/);
    for (const profile of ['read', 'code']) {
      for (const p of [read(join(workdir, '.env')), read(join(home, 'agent.key')), bash('cat .env')]) {
        r = await go(profile, p, null);
        assert.doesNotMatch(r.result, /secret-value|key-value/, `${profile}: ${JSON.stringify(p.input)}`);
      }
    }
    assert.doesNotMatch((await go('read', read(join(root, 'out.txt')))).result, /outside-value/);
    assert.doesNotMatch((await go('code', read(join(root, 'out.txt')), 'no')).result, /outside-value/, 'outside the folder, "code" asks');
    await go('read', bash('git diff --output=pwn.txt'));
    assert.equal(existsSync(join(workdir, 'pwn.txt')), false);
    assert.deepEqual(activity.last(3).map((e) => e.decision), ['declined', 'approved', 'declined']);
  } finally {
    await local.close();
    api.closeAllConnections?.();
    api.close();
  }
});
