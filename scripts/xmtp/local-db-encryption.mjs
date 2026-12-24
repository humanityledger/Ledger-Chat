#!/usr/bin/env node
/**
 * Is the copy of the messages kept in the browser encrypted? Asked of the real engine, in a real
 * browser, instead of the documentation (24 Dec 2026).
 *
 * It opens the XMTP engine this app ships (@xmtp/wasm-bindings) in a page on 127.0.0.1, with an
 * invented account and a stand-in for the network that knows nobody (no XMTP server is reached), and:
 *   1. creates a database with key A and writes a message with a phrase nobody else would write;
 *   2. opens the same database with key B, and with no key: an encrypted database would refuse both;
 *   3. reads the raw files of the browser's private storage and looks for the phrase.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/local-db-encryption.mjs
 *
 * Exit code 0 when the answer is the one written in docs/security/XMTP_DB_KEY.md ("not encrypted"),
 * 1 when it is any other: then that page, and what the app tells people, must change.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const engine = join(root, 'node_modules', '@xmtp', 'wasm-bindings');
const version = JSON.parse(readFileSync(join(engine, 'package.json'), 'utf8')).version;
const PHRASE = `ledger-chat-local-copy-${Date.now()}`;

const WORKER = `
import init, * as x from '/engine.js';
const files = async (dir, path = '') => {
  const out = [];
  for await (const [name, h] of dir.entries()) {
    if (h.kind === 'directory') out.push(...await files(h, path + name + '/'));
    else out.push({ path: path + name, bytes: new Uint8Array(await (await h.getFile()).arrayBuffer()) });
  }
  return out;
};
const has = (b, text) => {
  const n = new TextEncoder().encode(text);
  outer: for (let i = 0; i <= b.length - n.length; i++) { for (let j = 0; j < n.length; j++) if (b[i + j] !== n[j]) continue outer; return true; }
  return false;
};
const HOST = location.origin;
let ACCOUNT;
const open = (key) => x.createClient(HOST, x.generateInboxId(ACCOUNT), ACCOUNT, 'proof.db3', key, null, null, null, true);
onmessage = async (e) => {
  const { step, phrase, address } = e.data;
  ACCOUNT = { identifier: address, identifierKind: 'Ethereum' };
  try {
    await init({ module_or_path: '/engine.wasm' });
    if (step === 'write') {
      const c = await open(new Uint8Array(32).fill(0xA1));
      const ask = c.createInboxSignatureRequest();
      const signature = await (await fetch('/sign', { method: 'POST', body: await ask.signatureText() })).json();
      await ask.addEcdsaSignature(new Uint8Array(signature));
      await c.registerIdentity(ask);
      const g = c.conversations().createGroupOptimistic();
      g.sendOptimistic(new x.EncodedContent(new x.ContentTypeId('xmtp.org', 'text', 1, 0), new Map([['encoding', 'UTF-8']]), undefined, undefined, new TextEncoder().encode(phrase)), new x.SendMessageOpts(false));
      postMessage({ installation: c.installationId, messages: (await g.findMessages()).length });
    } else if (step === 'open') {
      const c = await open(e.data.key === null ? undefined : new Uint8Array(32).fill(e.data.key));
      const groups = c.conversations().list().map((i) => i.conversation);
      let found = false;
      for (const g of groups) for (const m of await g.findMessages()) found ||= has(m.content?.content ?? new Uint8Array(), phrase);
      postMessage({ installation: c.installationId, groups: groups.length, readsPhrase: found });
    } else {
      const all = await files(await navigator.storage.getDirectory());
      postMessage({ files: all.length, bytes: all.reduce((n, f) => n + f.bytes.length, 0), plainHeader: all.some((f) => has(f.bytes, 'SQLite format 3')), phraseInFiles: all.some((f) => has(f.bytes, phrase)) });
    }
  } catch (err) { postMessage({ error: String(err?.message ?? err).slice(0, 300) }); }
};`;

const serve = {
  '/': ['text/html', '<!doctype html><title>local copy</title>'],
  '/worker.js': ['text/javascript', WORKER],
  '/engine.js': ['text/javascript', readFileSync(join(engine, 'dist', 'bindings_wasm.js'))],
  '/engine.wasm': ['application/wasm', readFileSync(join(engine, 'dist', 'bindings_wasm_bg.wasm'))],
};
/** gRPC-Web: one message, then "all well". Enough for an engine that only needs to start. */
const grpc = (message) => {
  const frame = (flag, b) => { const h = Buffer.alloc(5); h[0] = flag; h.writeUInt32BE(b.length, 1); return Buffer.concat([h, b]); };
  return Buffer.concat([frame(0, message), frame(0x80, Buffer.from('grpc-status:0\r\n'))]);
};
/** Just enough protobuf: length-delimited fields and small numbers. */
const field = (n, b) => { const len = []; let l = b.length; do { len.push((l & 0x7f) | (l > 0x7f ? 0x80 : 0)); l >>>= 7; } while (l); return Buffer.concat([Buffer.from([(n << 3) | 2, ...len]), b]); };
const number = (n, v) => Buffer.from([n << 3, v]);
/** The invented account, and what it published: read back, as from the real network. */
const account = privateKeyToAccount(generatePrivateKey());
const published = [];
let inbox = '';
const answer = (method, body) => {
  if (method === 'GetInboxIds') return field(1, Buffer.concat([field(1, Buffer.from(account.address.toLowerCase())), ...(inbox ? [field(2, Buffer.from(inbox))] : [])]));
  if (method === 'PublishIdentityUpdate') {
    // PublishIdentityUpdateRequest { identity_update = 1 }: kept whole, without its own header.
    let i = 1; while (body[i] & 0x80) i++;
    published.push(body.subarray(i + 1));
    inbox = body.toString('latin1').match(/[0-9a-f]{64}/)?.[0] ?? '';
    return Buffer.alloc(0);
  }
  if (method === 'GetIdentityUpdates') return field(1, Buffer.concat([field(1, Buffer.from(inbox)), ...published.map((u, i) => field(2, Buffer.concat([number(1, i + 1), number(2, 1), field(3, u)])))]));
  return Buffer.alloc(0);
};
const asked = [];
const server = createServer((req, res) => {
  if (req.method === 'POST') {
    const parts = [];
    req.on('data', (c) => parts.push(c)).on('end', async () => {
      const body = Buffer.concat(parts);
      if (req.url === '/sign') {
        const hex = await account.signMessage({ message: body.toString('utf8') });
        res.writeHead(200).end(JSON.stringify([...Buffer.from(hex.slice(2), 'hex')]));
        return;
      }
      const method = req.url.split('/').pop();
      asked.push(method);
      res.writeHead(200, { 'content-type': 'application/grpc-web+proto' }).end(grpc(answer(method, body.subarray(5))));
    });
    return;
  }
  const hit = serve[new URL(req.url, 'http://x').pathname];
  if (!hit) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': hit[0] }).end(hit[1]);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core').then((m) => m.default ?? m);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
let code = 1;
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  // Each step in its own worker, ended afterwards: the database is closed as when the app closes.
  const step = (data) => page.evaluate((d) => new Promise((ok) => {
    const w = new Worker('/worker.js', { type: 'module' });
    const t = setTimeout(() => { w.terminate(); ok({ error: 'no answer in 60 s' }); }, 60_000);
    w.onmessage = (e) => { clearTimeout(t); w.terminate(); setTimeout(() => ok(e.data), 300); };
    w.onerror = (e) => { clearTimeout(t); w.terminate(); ok({ error: e.message }); };
    w.postMessage(d);
  }), { ...data, phrase: PHRASE, address: account.address.toLowerCase() });

  const written = await step({ step: 'write' });
  const otherKey = await step({ step: 'open', key: 0xB2 });
  const noKey = await step({ step: 'open', key: null });
  const raw = await step({ step: 'files' });
  console.log(JSON.stringify({ engine: `@xmtp/wasm-bindings ${version}`, browser: browser.version(), written, otherKey, noKey, raw }, null, 2));
  if (process.env.DEBUG) console.log(asked);
  const same = !!written.installation && [otherKey, noKey].every((r) => r.installation === written.installation && r.readsPhrase === true);
  const plain = raw.plainHeader === true && raw.phraseInFiles === true;
  if (same && plain) { console.log('\nNOT ENCRYPTED: any key, or none, opens it, and the message is readable in the files.'); code = 0; }
  else console.log('\nThe answer changed or the proof did not run. Update docs/security/XMTP_DB_KEY.md and what the app says.');
} finally { await browser.close(); server.close(); }
process.exit(code);
