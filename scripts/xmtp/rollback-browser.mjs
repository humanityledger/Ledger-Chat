#!/usr/bin/env node
/**
 * The repair of a half-written message database (lib/xmtp/db-probe.worker.ts), in a real browser and without the
 * message engine: Node's own SQLite makes a database and is stopped in the middle of a change, the two files are put
 * where the engine keeps them, the app's worker runs, and the result is compared with what SQLite itself recovers.
 *
 *   BROWSER=webkit PLAYWRIGHT_CORE=/path/to/playwright/index.js node scripts/xmtp/rollback-browser.mjs   (.github/workflows/message-db.yml)
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = mkdtempSync(join(tmpdir(), 'rollback-browser-'));
const sha = (b) => createHash('sha256').update(b).digest('hex');

function cut(name, pageSize) {
  const file = join(dir, name), copy = `${file}.cut`;
  // psow=0: the journal goes in steps of 4096 bytes, as the engine writes it in a browser.
  const db = new DatabaseSync(`file:${file}?psow=0`);
  db.exec(`PRAGMA page_size=${pageSize}; PRAGMA journal_mode=DELETE; PRAGMA cache_size=8; CREATE TABLE m(id INTEGER PRIMARY KEY, body BLOB); BEGIN;`);
  const put = db.prepare('INSERT INTO m(body) VALUES (?)');
  for (let i = 0; i < 300; i++) put.run(Buffer.alloc(3000 + i, i % 251));
  db.exec('COMMIT; BEGIN; UPDATE m SET body = randomblob(4000) WHERE id % 3 = 0; DELETE FROM m WHERE id % 7 = 0;');
  for (const end of ['', '-journal']) copyFileSync(file + end, copy + end);
  db.close();
  const files = { db: readFileSync(copy), journal: readFileSync(`${copy}-journal`) };
  const judge = new DatabaseSync(`file:${copy}?psow=0`);
  const rows = judge.prepare('SELECT count(*) n FROM m').get().n;
  judge.close();
  if (existsSync(`${copy}-journal`) || rows !== 300 || files.journal.readUInt32BE(20) !== 4096) throw new Error('SQLite did not find a change to undo: the test proves nothing.');
  return { ...files, expected: sha(readFileSync(copy)), different: sha(files.db) !== sha(readFileSync(copy)) };
}
const cases = { 'one.db3': cut('one.db3', 4096), 'two.db3': cut('two.db3', 8192) };

const worker = (await build({ entryPoints: [join(root, 'lib', 'xmtp', 'db-probe.worker.ts')], bundle: true, write: false, format: 'esm' })).outputFiles[0].text;
/** Puts the files in the engine's pool, or reads one back, with the same handles the engine uses. */
const FILES = `
const pool = async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('.opfs-libxmtp-metadata', { create: true })).getDirectoryHandle('.opaque', { create: true });
onmessage = async ({ data }) => {
  try {
    const dir = await pool();
    if (data.put) {
      let n = 0;
      for (const name of data.put) {
        const bytes = new Uint8Array(await (await fetch('/file/' + name)).arrayBuffer());
        const h = await (await dir.getFileHandle('f' + n++, { create: true })).createSyncAccessHandle();
        const head = new Uint8Array(4096); head.set(new TextEncoder().encode(name)); new DataView(head.buffer).setUint32(512, name.endsWith('-journal') ? 0x806 : 0x106);
        h.write(head, { at: 0 }); h.write(bytes, { at: 4096 }); h.flush(); h.close();
      }
      postMessage('put');
    } else {
      const out = {};
      for await (const [, f] of dir.entries()) {
        const b = new Uint8Array(await (await f.getFile()).arrayBuffer()), name = new TextDecoder().decode(b.subarray(0, b.indexOf(0)));
        out[name || 'free ' + f.name] = { size: b.length - 4096, sha: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b.slice(4096))), (x) => x.toString(16).padStart(2, '0')).join('') };
      }
      postMessage(out);
    }
  } catch (e) { postMessage({ error: e.name + ': ' + e.message }); }
};`;
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  // The same worker on a device that refuses every write after the first ones: no space left.
  if (pathname === '/full.js') { res.writeHead(200, { 'content-type': 'text/javascript' }).end(`{ const write = FileSystemSyncAccessHandle.prototype.write; let left = 5; FileSystemSyncAccessHandle.prototype.write = function (...a) { if (left-- <= 0) throw new DOMException('no space', 'QuotaExceededError'); return write.apply(this, a); }; }\n${worker}`); return; }
  if (pathname === '/probe.js' || pathname === '/files.js') { res.writeHead(200, { 'content-type': 'text/javascript' }).end(pathname === '/probe.js' ? worker : FILES); return; }
  const f = pathname.match(/^\/file\/(\w+\.db3)(-journal)?$/);
  if (f) { res.writeHead(200).end(cases[f[1]][f[2] ? 'journal' : 'db']); return; }
  res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>repair</title>');
});
await new Promise((ok) => server.listen(0, 'localhost', ok));

const playwright = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core').then((m) => m.default ?? m);
const kind = process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium';
const browser = await playwright[kind].launchPersistentContext(join(dir, 'profile'), { executablePath: (kind === 'chromium' && process.env.CHROMIUM) || undefined });
let code = 1;
try {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  const files = (data) => page.evaluate((d) => new Promise((ok) => { const w = new Worker('/files.js'); w.onmessage = (e) => { w.terminate(); ok(e.data); }; w.onerror = (e) => ok({ error: e.message }); setTimeout(() => ok({ error: 'no answer in 30 s' }), 30_000); w.postMessage(d); }), data);
  const probe = (script = '/probe.js') => page.evaluate((script) => new Promise((ok) => { const said = []; const w = new Worker(script, { type: 'module' }); w.onmessage = (e) => { said.push(e.data); if (['free', 'busy', 'unfinished', 'unknown'].includes(e.data)) { w.terminate(); ok(said); } }; w.onerror = (e) => ok(['error', e.message]); setTimeout(() => ok([...said, 'no answer in 30 s']), 30_000); }), script);
  const put = await files({ put: Object.keys(cases).flatMap((n) => [n, `${n}-journal`]) });
  const full = await probe('/full.js');
  const said = await probe(), after = await files({}), again = await probe();
  const holds = {
    'the files are where the engine keeps them': put === 'put',
    'they were really half written': Object.values(cases).every((c) => c.different),
    'with no space it does not say the database is free': JSON.stringify(full) === JSON.stringify(['here', 'undoing', ['failed', 'failed'], 'unfinished']),
    'and with space again both are undone before it says so': JSON.stringify(said) === JSON.stringify(['here', 'undoing', ['undone', 'undone'], 'free']),
    'each one is, byte by byte, what SQLite recovers': Object.entries(cases).every(([n, c]) => after[n]?.sha === c.expected),
    'the journals are back in the pool, empty': Object.entries(after).filter(([n]) => n.startsWith('free ')).length === 2 && !Object.keys(after).some((n) => n.endsWith('-journal')),
    'the next start finds nothing to do': JSON.stringify(again) === JSON.stringify(['here', 'free']),
  };
  console.log(JSON.stringify({ browser: `${kind} ${browser.browser()?.version() ?? ''}`.trim(), ...holds }, null, 2));
  code = Object.values(holds).every(Boolean) ? 0 : 1;
  if (code) console.log({ put, full, said, after, again, page: await page.evaluate(() => ({ secure: isSecureContext, storage: typeof navigator.storage, locks: typeof navigator.locks })) });
} finally { await browser.close(); server.close(); rmSync(dir, { recursive: true, force: true }); }
process.exit(code);
