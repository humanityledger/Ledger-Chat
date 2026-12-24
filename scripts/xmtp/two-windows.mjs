#!/usr/bin/env node
/**
 * Two windows of one browser and one message database: what the real engine does, and what our lock
 * (lib/xmtp/db-lock.ts) changes. Same setting as local-db-encryption.mjs: the engine this app ships, an
 * invented account, and a stand-in for the network on 127.0.0.1. No XMTP server is reached.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/two-windows.mjs
 *
 * 1. Window A writes a message and stays open. Window B starts the engine: a NEW device, no messages.
 * 2. With the lock, B waits; when A closes, B opens the same device and reads the message.
 * 3. While A stays open, B gives up with XmtpDbBusyError and starts nothing.
 * Exit code 0 when all three hold.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lock = await build({ entryPoints: [join(root, 'lib/xmtp/db-lock.ts')], bundle: true, write: false, format: 'iife', globalName: 'dbLock', define: { 'import.meta.url': 'location.href' } });
const probe = await build({ entryPoints: [join(root, 'lib/xmtp/db-probe.worker.ts')], bundle: true, write: false, format: 'esm' });
const base = readFileSync(join(root, 'scripts/xmtp/local-db-encryption.mjs'), 'utf8');
// The stand-in network, the account and the worker are the ones of that script; only the steps differ.
const head = base.slice(0, base.indexOf("  const page = await browser.newPage();"))
  .replace(/const root = .*;/, `const root = ${JSON.stringify(root)};`)
  .replace("const serve = {", `const serve = {\n  '/db-probe.worker.ts': ['text/javascript', ${JSON.stringify(probe.outputFiles[0].text)}],\n  '/lock.js': ['text/javascript', ${JSON.stringify(lock.outputFiles[0].text)}],`)
  .replace("'<!doctype html><title>local copy</title>'", "'<!doctype html><title>two windows</title><script src=\"/lock.js\"></script>'");
const steps = `
  const ctx = await browser.newContext();
  const open = async () => { const p = await ctx.newPage(); await p.goto(\`http://127.0.0.1:\${server.address().port}/\`); return p; };
  const step = (p, data, keep = false) => p.evaluate(([d, keep]) => new Promise((ok) => {
    const w = new Worker('/worker.js', { type: 'module' });
    const t = setTimeout(() => { w.terminate(); ok({ error: 'no answer in 60 s' }); }, 60_000);
    w.onmessage = (e) => { clearTimeout(t); if (keep) (window.kept ??= []).push(w); else w.terminate(); ok(e.data); };
    w.postMessage(d);
  }), [{ ...data, phrase: PHRASE, address: account.address.toLowerCase() }, keep]);
  const take = (p, waitMs) => p.evaluate((waitMs) => dbLock.takeMessageDb({ waitMs }).then(() => 'ok', (e) => e.name), waitMs);

  const a = await open(), b = await open();
  const takenByA = await take(a, 5_000);
  const written = await step(a, { step: 'write' }, true);
  const withoutLock = await step(b, { step: 'open', key: null });
  const whileOpen = await take(b, 1_500);
  const waiting = take(b, 20_000);
  await new Promise((r) => setTimeout(r, 700));
  await a.close();
  const afterClose = await waiting;
  const withLock = await step(b, { step: 'open', key: null });
  // A page of an older version holds the files and knows nothing of the lock.
  const old = await open(); await step(old, { step: 'open', key: null }, true);
  const olderVersion = await take(await open(), 1_500);
  const holds = {
    'without the lock the second window is another, empty device': withoutLock.installation !== written.installation && withoutLock.groups === 0,
    'with the lock it refuses to start while the first is open': takenByA === 'ok' && whileOpen === 'XmtpDbBusyError',
    'and when the first closes it is the same device, with the message': afterClose === 'ok' && withLock.installation === written.installation && withLock.readsPhrase === true,
    'a window of an older version is noticed too': olderVersion === 'XmtpDbBusyError',
  };
  console.log(JSON.stringify({ browser: browser.version(), ...holds }, null, 2));
  code = Object.values(holds).every(Boolean) ? 0 : 1;
  if (code) console.log({ written, withoutLock, whileOpen, afterClose, withLock, olderVersion });
} finally { await browser.close(); server.close(); }
process.exit(code);`;
const file = join(mkdtempSync(join(tmpdir(), 'two-windows-')), 'run.mjs');
writeFileSync(file, (head + steps).replace(/from '(viem\/accounts)'/, (_, m) => `from ${JSON.stringify(import.meta.resolve(m))}`));
process.exit(spawnSync(process.execPath, [file], { stdio: 'inherit' }).status ?? 1);
