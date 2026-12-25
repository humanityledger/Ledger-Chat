// 3.3.0: `start`, what the Ledger Chat Agent icon opens. Nothing here touches the network, Claude Code or the real home folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLAUDE_INSTALL, pickLanguage, runStart, StartError, updateCommand } from '../src/start.js';
import { readSettings, writeSettings } from '../src/settings.js';
import { VERSION } from '../src/version.js';

const OWNER = `0x${'ab'.repeat(20)}`;
const KEY = `lca_${'k'.repeat(43)}`;
const json = (status, body) => new Response(JSON.stringify(body), { status });
const token = () => json(200, { headerValue: 'Bearer a.b.c', expiresAt: Math.floor(Date.now() / 1000) + 600 });

function scene({ answers = [], claude = {}, credential = token, latest = VERSION, ...over } = {}) {
  const userHome = mkdtempSync(join(tmpdir(), 'lcs-'));
  const home = join(userHome, '.ledgerchat-agent');
  const out = [], asked = [], ran = [], links = [];
  const state = { there: true, signedIn: true, native: false, ...claude };
  const p = {
    home, keyFile: join(home, 'agent.key'), appUrl: 'https://ledgerchat.org', computer: 'PC', userHome, platform: 'linux', locale: 'es-ES',
    print: (s) => out.push(s), ask: async (q) => { asked.push(q); if (!answers.length) throw new Error(`unexpected question: ${q}`); return answers.shift(); },
    link: async (o) => { links.push(o); writeSettings(home, { ...(readSettings(home) ?? {}), owner: OWNER, agentKey: KEY, agentName: 'Claude Code' }); },
    claude: (bin, args, o = {}) => {
      ran.push([bin, ...args]);
      if (bin === 'claude' ? !state.there : !state.native) return null;
      if (args[0] === 'auth' && args[1] === 'status') return state.signedIn ? 0 : 1;
      if (args[1] === 'login') { assert.equal(o.show, true); state.signedIn = state.logsIn ?? true; }
      return 0;
    },
    install: () => { state.native = true; mkdirSync(join(userHome, '.local/bin'), { recursive: true }); writeFileSync(join(userHome, '.local/bin/claude'), ''); return true; },
    fetchImpl: async (u) => (u.endsWith('/agent/version.json') ? json(200, { version: latest }) : credential()),
    ...over,
  };
  return { go: () => runStart(p), home, userHome, out, asked, ran, links };
}

test('the first time: links, Enter takes a new empty folder that it may only look at, and it is ready', async () => {
  const s = scene({ answers: ['', '', ''] });
  await s.go();
  assert.equal(s.links.length, 1);
  assert.equal(s.links[0].language, 'es');
  const saved = readSettings(s.home);
  assert.deepEqual(saved.projects, [{ name: 'Ledger-Chat-Agent', path: join(s.userHome, 'Ledger Chat Agent'), profile: 'read', trustTests: false }]);
  assert.ok(existsSync(saved.projects[0].path));
  assert.equal(saved.agentKey, KEY, 'the folders do not overwrite what the link saved');
  assert.match(s.out.at(-1), /Listo/);
});

test('after that it asks nothing', async () => {
  const s = scene({ answers: ['', '', ''] });
  await s.go();
  const n = s.asked.length;
  await s.go();
  assert.equal(s.asked.length, n);
  assert.equal(s.links.length, 1);
});

test('revoked in Ledger Chat: it links again; a server that does not answer is not a revocation', async () => {
  let answer = token;
  const s = scene({ answers: ['', '', ''], credential: () => answer() });
  await s.go();
  answer = () => json(503, { error: 'UNAVAILABLE' });
  await s.go();
  answer = () => { throw new Error('offline'); };
  await s.go();
  answer = () => json(403, { error: 'FORBIDDEN' }); // a proxy in between, not our answer about this key
  await s.go();
  assert.equal(s.links.length, 1);
  answer = () => json(403, { error: 'AGENT_REVOKED' });
  await s.go();
  assert.equal(s.links.length, 2);
  assert.equal(readSettings(s.home).projects.length, 1, 'the folders stay');
});

test('a saved folder that is gone is asked for again', async () => {
  const s = scene({ answers: ['', '', '', '', '', ''] });
  await s.go();
  rmSync(join(s.userHome, 'Ledger Chat Agent'), { recursive: true });
  await s.go();
  assert.equal(s.asked.length, 6);
});

test('Claude Code missing: shows the exact command, installs only after a yes, and remembers where it is', async () => {
  const no = scene({ answers: ['', '', '', 'n'], claude: { there: false }, install: () => assert.fail('installed without a yes') });
  await assert.rejects(no.go(), StartError);
  assert.ok(no.asked.at(-1).includes(CLAUDE_INSTALL.other.shown));
  const empty = scene({ answers: ['', '', '', ''], claude: { there: false }, install: () => assert.fail('Enter is not a yes') });
  await assert.rejects(empty.go(), StartError);
  const yes = scene({ answers: ['', '', '', 's'], claude: { there: false } });
  await yes.go();
  assert.equal(readSettings(yes.home).claudeBin, join(yes.userHome, '.local/bin/claude'));
});

test('Claude Code without an account: opens its own sign-in, and stops if nobody signed in', async () => {
  const ok = scene({ answers: ['', '', ''], claude: { signedIn: false } });
  await ok.go();
  assert.ok(ok.ran.some((r) => r.join(' ') === 'claude auth login'));
  await assert.rejects(scene({ answers: ['', '', ''], claude: { signedIn: false, logsIn: false } }).go(), StartError);
});

test('a newer version is announced with the command; an older one, or nonsense, is not', async () => {
  const said = async (latest) => { const s = scene({ answers: ['', '', ''], latest }); await s.go(); return s.out.join('\n').includes('install.sh'); };
  assert.equal(await said('99.0.0'), true);
  for (const v of [VERSION, '1.0.0', '99.0', '99.0.0; rm', null]) assert.equal(await said(v), false, String(v));
  assert.equal(updateCommand('https://ledgerchat.org', 'win32'), 'irm https://ledgerchat.org/agent/install.ps1 | iex');
});

test('language: what was saved, then the computer, then English', () => {
  assert.equal(pickLanguage('ro', 'es-ES'), 'ro');
  assert.equal(pickLanguage(undefined, 'es-MX'), 'es');
  assert.equal(pickLanguage(undefined, 'zh-CN'), 'en');
});

test('a folder dropped on the window is understood', { skip: process.platform === 'win32' }, async () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'lcs-')), 'Mis cosas');
  mkdirSync(dir);
  for (const typed of [`${dir.replace(/ /g, '\\ ')} `, `'${dir}'`, `"${dir}"`]) {
    const s = scene({ answers: [typed, 'code', '', ''] });
    await s.go();
    assert.deepEqual(readSettings(s.home).projects.map((p) => [p.path, p.profile, p.trustTests]), [[dir, 'code', false]]);
  }
});
