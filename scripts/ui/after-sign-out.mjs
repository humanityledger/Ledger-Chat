#!/usr/bin/env node
/**
 * What stays in the browser after signing out (K4, 26 Dec 2026): everything a site can keep, before and after, with a real account, a
 * real server and a real passkey (Chromium's virtual one). Prints names and sizes, never values. A key or a value that carries the
 * address of the account, its username, or 32 bytes that look like a key is marked.
 *
 *   JWT_SECRET=… CHROME=/path/to/chrome PLAYWRIGHT=/path/to/playwright-core node scripts/ui/after-sign-out.mjs http://localhost:3100
 * The server, as in .github/workflows/device-keys.yml: Postgres, Redis, a build with the test harness.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const lib = await import(process.env.PLAYWRIGHT || 'playwright-core');
const { chromium } = lib.chromium ? lib : lib.default;
const server = new URL(process.argv[2] || 'http://localhost:3100'), dir = mkdtempSync(join(tmpdir(), 'sign-out-')), [key, cert] = [join(dir, 'k.pem'), join(dir, 'c.pem')];
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' });
const front = https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
  const up = http.request({ hostname: server.hostname, port: server.port, path: req.url, method: req.method, headers: { ...req.headers, 'x-forwarded-proto': 'https' } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(up);
});
const base = 'https://localhost:3444'; await new Promise((ok) => front.listen(3444, ok));
const mac = (k, text) => createHmac('sha256', k).update(text);
const receipt = () => { const body = Buffer.from(JSON.stringify({ id: randomBytes(16).toString('hex'), iat: Date.now(), mode: 'orbit' })).toString('base64url'); return `${body}.${mac(mac(process.env.JWT_SECRET, 'hl/g8/humangate/rcpt/v1').digest(), body).digest('base64url')}`; };

// The driver turns the back/forward cache off, and going back after signing out is one of the questions.
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'], ignoreDefaultArgs: ['--disable-back-forward-cache'] });
const ctx = await browser.newContext({ locale: 'en-US', ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
await cdp.send('WebAuthn.enable');
await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });
await ctx.route((u) => u.hostname !== 'localhost', (r) => r.abort());
await ctx.addCookies([{ name: 'hl_human_gate', value: receipt(), url: base, httpOnly: true }]);
await page.goto(`${base}/connect?e2e=connect`, { waitUntil: 'load' });
await page.getByRole('button', { name: 'Create my account', exact: true }).first().click();
await page.waitForURL((u) => u.pathname === '/chat', { timeout: 40_000 });
const account = await page.evaluate(() => JSON.parse(localStorage.getItem('system_session_v2') || 'null')?.wallet);
await page.waitForTimeout(6_000);

/** Runs in the page. `who` are the words that name the account. */
const inventory = (who) => page.evaluate(async (names) => {
  const enc = (v) => { try { return typeof v === 'string' ? v : v instanceof CryptoKey ? `«CryptoKey ${v.algorithm.name}${v.extractable ? ' EXTRACTABLE' : ''}»` : v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? `«${v.byteLength} bytes»` : JSON.stringify(v, (_, x) => (x instanceof CryptoKey ? `«CryptoKey ${x.algorithm.name}${x.extractable ? ' EXTRACTABLE' : ''}»` : x instanceof ArrayBuffer || ArrayBuffer.isView(x) ? `«${x.byteLength} bytes»` : typeof x === 'bigint' ? String(x) : x)) ?? ''; } catch { return '«?»'; } };
  const mark = (text) => [names.some((n) => n && text.toLowerCase().includes(n)) && 'NAMES THE ACCOUNT', /(?:^|[^0-9a-f])(?:0x)?[0-9a-f]{64}(?:[^0-9a-f]|$)/i.test(text) && 'hex-32', /EXTRACTABLE/.test(text) && 'extractable key'].filter(Boolean).join(', ');
  const out = [], add = (where, name, text) => out.push({ where, name: name.replace(/0x[0-9a-f]{40}/gi, '0x…'), size: text.length, mark: mark(`${name} ${text}`) });
  for (const [where, s] of [['localStorage', localStorage], ['sessionStorage', sessionStorage]]) for (const k of Object.keys(s)) add(where, k, s.getItem(k) ?? '');
  for (const c of document.cookie.split('; ').filter(Boolean)) add('cookie (readable)', c.split('=')[0], c);
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); }).catch(() => null);
    if (!db) { add('indexedDB', name, '«could not be opened»'); continue; }
    if (!db.objectStoreNames.length) add('indexedDB', `${name} (empty)`, '');
    for (const store of db.objectStoreNames) {
      const all = await new Promise((ok) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => ok([]); });
      const keys = await new Promise((ok) => { const r = db.transaction(store).objectStore(store).getAllKeys(); r.onsuccess = () => ok(r.result); r.onerror = () => ok([]); });
      if (all.length) add('indexedDB', `${name} › ${store} (${all.length}: ${keys.slice(0, 4).map((k) => String(k).slice(0, 40)).join(', ')})`, all.map(enc).join('\n') + keys.join('\n'));
    }
    db.close();
  }
  if (window.caches) for (const c of await caches.keys()) { const reqs = await (await caches.open(c)).keys(); add('caches', `${c} (${reqs.length})`, reqs.map((r) => r.url).join('\n')); }
  try { const walk = async (d, p) => { for await (const [n, h] of d.entries()) h.kind === 'directory' ? await walk(h, `${p}${n}/`) : add('files', p + n, `«${(await h.getFile()).size} bytes»`); }; await walk(await navigator.storage.getDirectory(), '/'); } catch { /* none */ }
  for (const r of await navigator.serviceWorker?.getRegistrations?.() ?? []) add('service worker', r.scope, '');
  return out;
}, who);
const show = (title, list) => { console.log(`\n== ${title}: ${list.length}`); for (const x of list.sort((a, b) => (a.where + a.name).localeCompare(b.where + b.name))) console.log(`  ${x.where.padEnd(18)} ${x.name.slice(0, 110).padEnd(60)} ${String(x.size).padStart(6)}  ${x.mark}`); };
const words = [account.toLowerCase(), account.toLowerCase().slice(2)];
const cookies = async () => (await ctx.cookies()).map((c) => ({ where: 'cookie', name: `${c.name}${c.httpOnly ? ' (http only)' : ''}`, size: c.value.length, mark: words.some((w) => c.value.toLowerCase().includes(w)) ? 'NAMES THE ACCOUNT' : '' }));
show('signed in', [...await inventory(words), ...await cookies()]);

// The same settings screen and the same button, without the message network: the test harness mounts them for the account that is in.
await page.goto(`${base}/chat?e2e=settings`, { waitUntil: 'load' });
await page.waitForTimeout(3_000);
// What a used account has and a new one does not: every database the app opens, with a connection left open as the app leaves it, and a
// tab of the chat that is still there when the other one signs out.
await page.evaluate(async (who) => {
  window.__held = [];
  for (const name of ['HumanityLedgerChatDB', 'HumanityLedgerMediaDB', 'hl_community_history_v1', 'hl-record-keys', 'hl-pq-v2', 'ledger-agent-v1', `hl_identity_v1_${who}`, `hl_private_notes_v1_${who}`, 'hl_xmtp_inbox_cache_v1', 'pxe_data_0xabc', 'keyval-store'])
    window.__held.push(await new Promise((ok) => { const r = indexedDB.open(`${name}`); r.onupgradeneeded = () => { r.result.createObjectStore('planted').put({ who, secret: 'planted' }, 'k'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null); }));
}, account.toLowerCase());
if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/before.png` });
// Two more tabs: one with the account open, one that reads.
const [other, reader] = [await ctx.newPage(), await ctx.newPage()];
await other.goto(`${base}/chat?e2e=settings`, { waitUntil: 'load' }); await reader.goto(`${base}/docs/calls`, { waitUntil: 'load' });
await other.waitForTimeout(3_000);
await page.getByRole('button', { name: /^Sign out/ }).last().click({ timeout: 30_000 });
await page.getByRole('button', { name: 'Sign out', exact: true }).last().click({ timeout: 10_000 });
await page.waitForURL((u) => u.pathname === '/connect', { timeout: 60_000 });
await page.waitForTimeout(3_000);
const left = [...await inventory(words), ...await cookies()];
show('signed out', left);
console.log(`\nThe other tab with the account is now at ${new URL(other.url()).pathname}; the one that was reading, at ${new URL(reader.url()).pathname}.`);
await page.goBack({ waitUntil: 'load', timeout: 15_000 }).catch(() => {});
await page.waitForTimeout(3_000);
console.log(`\nGoing back shows ${new URL(page.url()).pathname}${new URL(page.url()).search}, ${await page.evaluate(() => (window.__held ? 'THE OLD PAGE, with its memory' : 'a new page'))}: ${(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 160)}`);
if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/back.png` });
const named = left.filter((x) => /NAMES|hex-32|extractable/.test(x.mark));
console.log(`\n${named.length} of them carry the account or something like a key.`);
await browser.close(); front.close(); process.exit(0);
