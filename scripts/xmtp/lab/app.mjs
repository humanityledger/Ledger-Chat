/**
 * scripts/xmtp/lab/app.mjs — the app's own message code in a page of the lab, as it is: lib/xmtp/client.ts with its lock, its
 * retries and its queue, and the outbox. Only the addresses change (the network of the lab, the file of the probe).
 */
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { root } from './browser.mjs';

/** One script for the page: window.app has what `names` asks for. */
export async function app(imports, names) {
  const plugins = [{ name: 'lab', setup(b) {
    b.onResolve({ filter: /^@xmtp\/browser-sdk$/ }, () => ({ path: 'sdk', namespace: 'lab' }));
    b.onLoad({ filter: /.*/, namespace: 'lab' }, () => ({ loader: 'js', contents: `import * as x from '/old/index.js'; export * from '/old/index.js';
      const net = { apiUrl: location.origin, historySyncUrl: location.origin, loggingLevel: 'off' };
      // The two questions that the SDK can answer without a client go to a network by name: here, to the client that is open.
      export const Client = { create: async (s, o) => (window.sdk = await x.Client.create(s, { ...o, ...net })), canMessage: (i) => window.sdk.canMessage(i) };
      export class Utils { async init() {} close() {} getInboxIdForIdentifier(i) { return window.sdk.findInboxIdByIdentifier(i); } inboxStateFromInboxIds(ids) { return window.sdk.preferences.inboxStateFromInboxIds(ids, true); } }` }));
    b.onResolve({ filter: /^\/old\// }, (a) => ({ path: a.path, external: true }));
    b.onLoad({ filter: /db-lock\.ts$/ }, (a) => ({ loader: 'ts', contents: readFileSync(a.path, 'utf8').replace("new URL('./db-probe.worker.ts', import.meta.url)", "'/db-probe.js'") }));
  } }];
  const define = { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_XMTP_ENV': '"production"', 'process.env': '{}', process: '{"env":{}}', global: 'window' };
  const contents = `${imports}\nwindow.app = { ${names} };`;
  return (await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'browser', alias: { '@': root }, define, plugins, logLevel: 'error' })).outputFiles[0].text;
}

/** In the page: window.app, and wallets that sign, or that wait until they are declined. */
export async function start(page, code) {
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
