#!/usr/bin/env node
/**
 * A start of the chat that fails must let go of the message files at once (C1-007, lib/xmtp/start-client.ts). The SDK this app
 * ships, in a real browser and on the miniature network of scripts/xmtp/lab, with the app's own check of the files.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/refused-start.mjs
 *
 * Two ways to fail: the person declines the signature, and the network goes away once the files are open (with none at all
 * the engine fails before it opens them). Each one without our wrapper, to see the fault, and with it. "Works" is more than
 * having a client: without its files the engine goes on in memory, so the files have to be in use and the device the same.
 *
 * Then lib/xmtp/client.ts whole, with two windows: one account waits for its signature, another starts, and the first is
 * declined. The window must go on holding the database: if not, the other window starts empty, as a new device.
 *
 * Exit code 0 when all of it holds.
 */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, startLab } from './lab/browser.mjs';

/** lib/xmtp/client.ts and db-lock.ts as they are, with the SDK of the page and the network of the lab. */
async function app() {
  const plugins = [{ name: 'lab', setup(b) {
    b.onResolve({ filter: /^@xmtp\/browser-sdk$/ }, () => ({ path: 'sdk', namespace: 'lab' }));
    b.onLoad({ filter: /.*/, namespace: 'lab' }, () => ({ loader: 'js', contents: `import * as x from '/old/index.js'; export * from '/old/index.js';
      const net = { apiUrl: location.origin, historySyncUrl: location.origin, loggingLevel: 'off' };
      export const Client = { create: (s, o) => x.Client.create(s, { ...o, ...net }), canMessage: (i) => x.Client.canMessage(i, 'production') };` }));
    b.onResolve({ filter: /^\/old\// }, (a) => ({ path: a.path, external: true }));
    b.onLoad({ filter: /db-lock\.ts$/ }, (a) => ({ loader: 'ts', contents: readFileSync(a.path, 'utf8').replace("new URL('./db-probe.worker.ts', import.meta.url)", "'/db-probe.js'") }));
  } }];
  const define = { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_XMTP_ENV': '"production"', 'process.env': '{}', process: '{"env":{}}', global: 'window' };
  const contents = "import { getXMTPClient, destroyXMTPClient } from './lib/xmtp/client.ts'; import { holdsMessageDb } from './lib/xmtp/db-lock.ts'; window.app = { getXMTPClient, destroyXMTPClient, holdsMessageDb };";
  return (await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'browser', alias: { '@': root }, define, plugins, logLevel: 'error' })).outputFiles[0].text;
}
/** In the page: window.app, and wallets that sign, or that wait until they are declined. */
async function start(page, code) {
  await page.addScriptTag({ type: 'module', content: code });
  await page.waitForFunction(() => window.app);
  await page.evaluate(() => {
    window.wallet = (address, waits = false) => {
      localStorage.setItem(`ledger_xmtp_wallet_kind_${address}`, JSON.stringify({ type: 'EOA' }));
      const w = { asked: 0, getAddress: async () => address, getChainId: () => undefined, signMessage: (m) => {
        w.asked++;
        if (waits) return new Promise((_, no) => { w.decline = () => no(new Error('User rejected the request.')); });
        return fetch(`/sign?a=${address}`, { method: 'POST', body: m }).then((r) => r.text());
      } };
      return w;
    };
  });
}

const ours = (await build({ entryPoints: [join(root, 'lib/xmtp/start-client.ts')], bundle: true, write: false, format: 'iife', globalName: 'start' })).outputFiles[0].text;
const lab = await startLab();
let failed = 0;
const check = (name, ok, more = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, more); if (!ok) failed++; };
try {
  for (const why of ['declined', 'cut off']) for (const wrapped of [false, true]) {
    const p = await lab.person();
    // Somebody who comes back: this browser already has their messages.
    const before = why === 'cut off' ? (await p.open()).installation : null;
    if (before) await p.reload();
    await p.page.addScriptTag({ content: `${ours}\nwindow.start = start;` });
    let through = 1;
    if (why === 'cut off') await p.page.route('**/xmtp.**', (r) => (through-- > 0 ? r.continue() : r.abort()));
    const seen = await p.run(async ([address, why, wrapped]) => {
      const signer = { type: 'EOA', getIdentifier: () => ({ identifier: address, identifierKind: 'Ethereum' }), signMessage: async () => { throw new Error('User rejected the request.'); } };
      const create = () => lab.x.Client.create(signer, { env: 'production', apiUrl: location.origin, historySyncUrl: location.origin, codecs: [], loggingLevel: 'off' });
      let error = '';
      try { await (wrapped ? start.startClient(create).done : create()); } catch (e) { error = String(e?.message ?? e).slice(0, 80); }
      const from = performance.now();
      const first = (await lab.repair()).at(-1);
      let state = first;
      while (state === 'busy' && performance.now() - from < (wrapped ? 10_000 : 1_000)) { await new Promise((r) => setTimeout(r, 250)); state = (await lab.repair()).at(-1); }
      return { error, first, state, ms: Math.round(performance.now() - from) };
    }, [p.address, why, wrapped]);
    const name = `${why}, ${wrapped ? 'with start-client.ts' : 'the SDK alone'}`;
    if (!wrapped) { check(`${name}: the fault is there to be seen`, seen.first === 'busy', JSON.stringify(seen)); await p.leave(); continue; }
    check(`${name}: the files are free at once`, seen.error !== '' && seen.state === 'free' && seen.ms < 1_000, JSON.stringify(seen));
    await p.page.unrouteAll();
    const again = await p.open();
    const files = await p.run(async () => (await lab.repair()).at(-1));
    check(`${name}: and the next start works in the same page, with its files`, files === 'busy' && (!before || again.installation === before), JSON.stringify({ files }));
    await p.leave();
  }

  const code = await app();
  const p = await lab.person(), q = await lab.person();
  const one = p.page, two = await one.context().newPage();
  // The same address as the first: in WebKit each person of the lab has their own, and another address has other files.
  await two.goto(one.url()); await two.waitForFunction(() => window.ready);
  for (const page of [one, two]) await start(page, code);
  // The second account already has its messages in this browser.
  const had = await one.evaluate(async (b) => { const c = await app.getXMTPClient(wallet(b)); app.destroyXMTPClient(b); await new Promise((r) => setTimeout(r, 500)); return c.installationId; }, q.address);
  await one.evaluate(async ([a, b]) => { window.first = wallet(a, true); void app.getXMTPClient(first).catch(() => {}); while (!first.asked) await new Promise((r) => setTimeout(r, 20)); window.mine = app.getXMTPClient(wallet(b)).then((c) => c.installationId, (e) => e.name); }, [p.address, q.address]);
  await two.evaluate((b) => { window.mine = app.getXMTPClient(wallet(b)).then((c) => c.installationId, (e) => e.name); }, q.address);
  await one.waitForTimeout(1_200);
  await one.evaluate(() => first.decline());
  const [here, there, held] = [await one.evaluate(() => mine), await two.evaluate(() => mine), await one.evaluate(() => app.holdsMessageDb())];
  check('declined while another account starts: that one starts, on the same device, and holds the database', here === had && held, JSON.stringify({ same: here === had, held }));
  check('and a second window waits instead of starting empty', there === 'XmtpDbBusyError', JSON.stringify({ there: there === had ? 'the same device' : there }));
} finally { await lab.stop(); }
process.exit(failed ? 1 : 0);
