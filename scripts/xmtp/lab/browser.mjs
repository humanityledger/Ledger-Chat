/**
 * scripts/xmtp/lab/browser.mjs — the two SDKs in a real browser, on the miniature network (old-network.mjs).
 *
 * `/old/` is @xmtp/browser-sdk 5.2.0, exactly the one the app ships. `/v8/` is SDK 8. Each invented person is a
 * browser profile of their own, so each one has their own private files, as two phones do.
 */
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { credentials, newNetwork } from './new-network.mjs';
import { oldNetwork } from './old-network.mjs';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const modules = join(root, 'node_modules', '@xmtp');
const version = (name) => JSON.parse(readFileSync(join(modules, name, 'package.json'), 'utf8')).version;
export const versions = { old: version('browser-sdk'), oldEngine: version('wasm-bindings'), new: version('browser-sdk-v8') };

/** What runs inside the page. `address` signs through the lab's server: no key ever reaches the browser. */
const PAGE = `
import * as x from '/old/index.js';
const signer = (address) => ({ type: 'EOA', getIdentifier: () => ({ identifier: address, identifierKind: 'Ethereum' }),
  signMessage: async (m) => { const hex = await (await fetch('/sign?a=' + address, { method: 'POST', body: m })).text(); return Uint8Array.from(hex.slice(2).match(/../g), (h) => parseInt(h, 16)); } });
window.lab = {
  x,
  /** The app's own options (lib/xmtp/client.ts), pointed at the lab. Without the third address the SDK would call XMTP's own history server. */
  async open(address, dbPath) {
    this.c = await x.Client.create(signer(address), { env: 'production', apiUrl: location.origin, historySyncUrl: location.origin, codecs: [], loggingLevel: 'off', ...(dbPath ? { dbPath } : {}) });
    return { inbox: this.c.inboxId, installation: this.c.installationId };
  },
  async close() { this.c?.close(); this.c = undefined; await new Promise((r) => setTimeout(r, 400)); },
  /** Every message a person wrote, by conversation, as the old SDK reads it. Its states are numbers: unknown, allowed, denied. */
  async read() {
    const out = [];
    for (const v of await this.c.conversations.list({ consentStates: [0, 1, 2] })) {
      for (const m of await v.messages()) if (m.kind === 'application') out.push({ id: m.id, in: v.id, from: m.senderInboxId, at: String(m.sentAtNs), text: typeof m.content === 'string' ? m.content : null });
    }
    return out.sort((a, b) => (a.id < b.id ? -1 : 1));
  },
  /** The private files of the old SDK: how many, how big, and one digest of them all. */
  async files() {
    const found = [];
    const walk = async (dir, path) => { for await (const [name, h] of dir.entries()) { if (h.kind === 'directory') await walk(h, path + name + '/'); else found.push([path + name, new Uint8Array(await (await h.getFile()).arrayBuffer())]); } };
    try { await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('.opfs-libxmtp-metadata'), ''); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
    found.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const parts = [];
    for (const [name, b] of found) parts.push(name + ':' + Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (n) => n.toString(16).padStart(2, '0')).join(''));
    return { files: found.length, bytes: found.reduce((n, f) => n + f[1].length, 0), digest: parts.join('\\n') };
  },
  /** The old SDK's database as it is on disk, for another SQLite to look at. Close the SDK first. */
  async database(name) {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('.opfs-libxmtp-metadata')).getDirectoryHandle('.opaque');
    for await (const h of dir.values()) {
      const f = await h.getFile(), b = new Uint8Array(await f.slice(0, 512).arrayBuffer());
      if (new TextDecoder().decode(b.subarray(0, Math.max(0, b.indexOf(0)))) !== name) continue;
      return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(f.slice(4096)); });
    }
    return null;
  },
  /** The step this bench is about. Never throws: an error comes back with its name. */
  async convert(databasePath, outputPath = 'history') {
    const v8 = this.v8 ??= await import('/v8/entry.js');
    const archiveKey = crypto.getRandomValues(new Uint8Array(32));
    const from = performance.now();
    try {
      const r = await v8.prepareMigrationArchive({ databasePath, archiveKey, outputPath });
      const report = { groups: Number(r.groupCount), messages: Number(r.messageCount), consent: Number(r.consentCount), ms: Math.round(performance.now() - from) };
      try { this.archive = await v8.readMigrationArchive(r.archivePath); this.archiveKey = archiveKey; report.bytes = this.archive.byteLength; } catch (e) { report.readError = this.error(e); }
      return report;
    } catch (e) { return { ...this.error(e), ms: Math.round(performance.now() - from) }; }
  },
  /** SQLite's journals left in the old SDK's files. 'hot': a change was half written into the database. */
  async journals() {
    const out = [];
    try {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('.opfs-libxmtp-metadata')).getDirectoryHandle('.opaque');
      for await (const h of dir.values()) {
        const b = new Uint8Array(await (await h.getFile()).slice(0, 4104).arrayBuffer());
        const name = new TextDecoder().decode(b.subarray(0, Math.max(0, b.subarray(0, 512).indexOf(0))));
        if (name.endsWith('-journal')) out.push({ name, hot: b[4096] === 0xd9 });
      }
    } catch (e) { if (e.name !== 'NotFoundError') throw e; }
    return out;
  },
  /** What the app does before it starts the engine: its own worker (lib/xmtp/db-probe.worker.ts), bundled as it is. */
  repair() {
    return new Promise((ok) => {
      const w = new Worker('/db-probe.js', { type: 'module' }), said = [];
      w.onmessage = (e) => { said.push(e.data); if (['free', 'busy', 'unfinished', 'unknown'].includes(e.data)) { w.terminate(); setTimeout(() => ok(said.flat().filter((s) => s !== 'here')), 100); } };
      w.onerror = (e) => { w.terminate(); ok(['error: ' + e.message]); };
    });
  },
  error(e) { return { error: e?.tag ?? e?.name ?? 'Error', message: String(e?.message ?? e).slice(0, 300), detail: (() => { try { return JSON.stringify(e?.inner ?? e?.cause ?? null)?.slice(0, 300); } catch { return ''; } })() }; },
};
window.ready = true;`;

/** The new network in the page: the app's own client, signer and credentials for SDK 8 (lib/xmtp/v8), as they are. */
const NEW = (root) => `
import { createV8Client } from ${JSON.stringify(join(root, 'lib/xmtp/v8/client.ts'))};
import { buildV8Signer } from ${JSON.stringify(join(root, 'lib/xmtp/v8/signer.ts'))};
const wallet = (address) => ({ getAddress: async () => address, signMessage: async (m) => (await fetch('/sign?a=' + address, { method: 'POST', body: m })).text() });
window.fresh = {
  async open(address, network) {
    const sdk = this.sdk ??= await import('/v8/' + 'entry.js');
    const { client } = await createV8Client({ sdk, signer: buildV8Signer(wallet(address), { type: 'EOA' }), address, network });
    this.c = client;
    return { inbox: client.inboxId, installation: client.installationId };
  },
  async close() { await this.c?.end(); this.c = undefined; },
  /** Loads what lab.convert() left ready. Never throws: an error comes back with its name. */
  async load(key) {
    const from = performance.now();
    try { await this.c.archives.importFromBytes(lab.archive, key ?? lab.archiveKey); return { ms: Math.round(performance.now() - from) }; }
    catch (e) { return { error: e?.name ?? 'Error', message: String(e?.message ?? e).slice(0, 300) }; }
  },
  /** Every conversation, whatever its state, a page at a time: the lists stop at 100 without saying so. */
  async conversations(more = {}) {
    const out = [];
    for (;;) {
      const page = await this.c.conversations.list({ consentStates: ['allowed', 'unknown', 'denied'], limit: 1000, ...more, ...(out.length ? { beforeId: out.at(-1).id } : {}) });
      out.push(...page);
      if (page.length < 1000) return out;
    }
  },
  /**
   * The same shape as lab.read(), so that the two can be compared. These pages leave out, without saying so, what was
   * never sent: only messages() with deliveryStatus 'unpublished' gives it.
   */
  async read(id) {
    const out = [];
    for (const v of await this.conversations()) {
      if (id && v.id !== id) continue;
      let before;
      for (;;) {
        const page = await v.messageHistoryPage({ limit: 1000 }, before);
        for (const m of page.messages) if (m.kind === 'application') out.push({ id: m.id, in: v.id, from: m.senderInboxId, at: String(m.sentAt.ns), text: m.content?.kind === 'text' ? m.content.value : null });
        if (!page.hasMore) break;
        before = page.firstPosition;
      }
    }
    return out.sort((a, b) => (a.id < b.id ? -1 : 1));
  },
};`;

export async function startLab() {
  const out = mkdtempSync(join(tmpdir(), 'xmtp-lab-'));
  const sdk = join(modules, 'browser-sdk', 'dist');
  await build({ entryPoints: { index: join(sdk, 'index.js'), 'workers/client': join(sdk, 'workers', 'client.js'), 'workers/utils': join(sdk, 'workers', 'utils.js') }, bundle: true, format: 'esm', outdir: out, logLevel: 'error' });
  const probe = (await build({ entryPoints: [join(root, 'lib', 'xmtp', 'db-probe.worker.ts')], bundle: true, write: false, format: 'esm' })).outputFiles[0].text;
  const fresh = (await build({ stdin: { contents: NEW(root), resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', external: ['/v8/*'], define: { 'process.env.NODE_ENV': '"test"' }, alias: { '@': root }, logLevel: 'error' })).outputFiles[0].text;
  const tokens = await credentials(root);
  const net = oldNetwork();
  const accounts = new Map();
  const types = { '.js': 'text/javascript', '.wasm': 'application/wasm' };
  const file = (path) => {
    if (path.startsWith('/old/') && path.endsWith('.wasm')) return join(modules, 'wasm-bindings', 'dist', 'bindings_wasm_bg.wasm');
    // The SDK asks for its workers without the extension, as its bundler would resolve it.
    if (path.startsWith('/old/')) { const f = join(out, path.slice(5)); return existsSync(f) ? f : `${f}.js`; }
    if (path.startsWith('/v8/')) return join(modules, 'browser-sdk-v8', path.slice(4));
    return '';
  };
  const serve = (req, res) => {
    const url = new URL(req.url, 'http://lab');
    if (req.method === 'POST') {
      const parts = [];
      req.on('data', (c) => parts.push(c)).on('end', async () => {
        const body = Buffer.concat(parts);
        if (url.pathname === '/sign') { res.end(await accounts.get(url.searchParams.get('a')).signMessage({ message: body.toString('utf8') })); return; }
        // What app/api/xmtp/token does for a signed-in person.
        if (url.pathname === '/api/xmtp/token') { const who = (req.headers.cookie ?? '').match(/lab=(0x[0-9a-f]{40})/)?.[1]; res.writeHead(who ? 200 : 401, { 'content-type': 'application/json' }).end(JSON.stringify(who ? await tokens.issue(who) : { error: 'NOT_SIGNED_IN' })); return; }
        // What a bad connection does to one device: 'cut', the request does not arrive; 'lost', it arrives and its answer does not.
        const trouble = lab.trouble?.((req.headers.cookie ?? '').match(/device=(\d+)/)?.[1], url.pathname.split('/').pop()) ?? {};
        if (trouble.wait) await new Promise((ok) => { setTimeout(ok, trouble.wait); });
        if (trouble.how === 'cut') { res.destroy(); return; }
        const answer = net.handle(url.pathname, body);
        if (trouble.how === 'lost') { res.destroy(); return; }
        if (!answer) { res.writeHead(503).end(); return; }
        res.writeHead(200, { 'content-type': 'application/grpc-web+proto' }).end(answer);
      });
      return;
    }
    if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>lab</title><link rel="icon" href="data:,"><script type="module" src="/new.js"></script><script type="module" src="/page.js"></script>'); return; }
    if (url.pathname === '/page.js') { res.writeHead(200, { 'content-type': 'text/javascript' }).end(PAGE); return; }
    if (url.pathname === '/jwks') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(tokens.jwks())); return; }
    if (url.pathname === '/new.js') { res.writeHead(200, { 'content-type': 'text/javascript' }).end(fresh); return; }
    if (url.pathname === '/db-probe.js') { res.writeHead(200, { 'content-type': 'text/javascript' }).end(probe); return; }
    const path = file(normalize(url.pathname));
    if (!path || !existsSync(path)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
  };
  const servers = [];
  const newAddress = async () => { const server = createServer(serve); servers.push(server); await new Promise((ok) => server.listen(0, 'localhost', ok)); return `http://localhost:${server.address().port}`; };
  const origin = await newAddress();
  const own = await newNetwork({ root, jwksUrl: `${origin}/jwks` });
  const playwright = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core').then((m) => m.default ?? m);
  // BROWSER=webkit: the engine of Safari. It gives private files only to a profile kept on disk, not to a passing one.
  const kind = process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium';
  const browser = await playwright[kind].launch({ executablePath: (kind === 'chromium' && process.env.CHROMIUM) || undefined });
  const newProfile = () => (kind === 'webkit' ? playwright.webkit.launchPersistentContext(mkdtempSync(join(out, 'profile-'))) : browser.newContext());

  let devices = 0;
  const lab = {
    /** (device, method) → { how?: 'cut' | 'lost', wait?: ms }. Nothing: all is well. */
    trouble: null,
    net, own, origin, browser, name: `${kind} ${browser.version()}`,
    /** A new invented person: an account and an empty browser profile. With the address of another: a second device of theirs. */
    async person(same) {
      const account = accounts.get(same) ?? privateKeyToAccount(generatePrivateKey());
      const address = account.address.toLowerCase();
      accounts.set(address, account);
      const profile = await newProfile();
      // On a Mac the profiles of WebKit share their private files. There, each person has an address of their own, and so files of their own.
      const home = kind === 'webkit' ? await newAddress() : origin;
      // Nothing leaves this computer: a page that asks for anything else is refused, and the run says so.
      await profile.route((url) => !['localhost', '127.0.0.1'].includes(url.hostname) && /^https?:$/.test(url.protocol), (route) => { console.error(`  refused: ${route.request().url()}`); return route.abort(); });
      const device = String(++devices);
      await profile.addCookies([{ name: 'lab', value: address, url: home }, { name: 'device', value: device, url: home }]);
      // A page that stops answering is an answer too: it says at which step, instead of waiting for ever.
      const ask = (step, fn, arg) => Promise.race([p.page.evaluate(fn, arg), new Promise((_, no) => { setTimeout(() => no(new Error(`${kind}: no answer in 90 s to "${step}"`)), 90_000).unref(); })]);
      const p = {
        address, device, page: null,
        /** Opens the page again, as after closing the app. */
        async reload() { await p.page?.close(); p.page = await profile.newPage(); if (process.env.LAB_DEBUG) { p.page.on('console', (m) => console.error('  page:', m.text().slice(0, 300))); p.page.on('pageerror', (e) => console.error('  page error:', e.message)); } await p.page.goto(home); await p.page.waitForFunction(() => window.ready, null, { timeout: 60_000 }); return p; },
        open: (dbPath) => ask('open the old SDK', ([a, d]) => lab.open(a, d), [address, dbPath]),
        close: () => ask('close it', () => lab.close()),
        read: () => ask('read the messages', () => lab.read()),
        files: () => ask('look at the files', () => lab.files()),
        convert: (db, outputPath) => ask('convert', ([d, o]) => lab.convert(d, o), [db, outputPath]),
        journals: () => ask('look for journals', () => lab.journals()),
        /** Is the database whole, asked of Node's own SQLite. */
        whole: async (name) => {
          const { DatabaseSync } = await import('node:sqlite');
          const file = join(out, 'whole.db3');
          rmSync(file, { force: true });
          writeFileSync(file, Buffer.from(await ask('take the database out', (n) => lab.database(n), name), 'base64'));
          const db = new DatabaseSync(file);
          try { return db.prepare('PRAGMA integrity_check(1)').get().integrity_check === 'ok'; } catch { return false; } finally { db.close(); }
        },
        repair: () => ask('repair', () => lab.repair()),
        /** The same person on our own network. */
        openNew: () => ask('open the new SDK', ([a, n]) => fresh.open(a, n), [address, { kind: 'self-hosted', url: own.url, serverId: own.serverId }]),
        closeNew: () => ask('close the new one', () => fresh.close()),
        load: (key) => ask('load the history', (k) => fresh.load(k && new Uint8Array(k)), key),
        readNew: () => ask('read the new network', () => fresh.read()),
        run: (fn, arg) => ask('a step of the test', fn, arg),
        leave: () => profile.close(),
      };
      return p.reload();
    },
    async stop() { await browser.close(); own?.stop(); for (const server of servers) server.close(); rmSync(out, { recursive: true, force: true }); },
  };
  return lab;
}
