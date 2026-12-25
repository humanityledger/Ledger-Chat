#!/usr/bin/env node
/**
 * A person opens the app on a second device: do their chats appear, and does everybody still see one conversation?
 * (25 Dec 2026) The app's own code (lib/xmtp/own-installations.ts) with the SDK it ships, in a real browser, with
 * invented people and a network that is only in this computer (lab/old-network.mjs).
 *
 * From 1 to 25 December the first step never ended: it asked the SDK for each contact with a value it does not
 * know, and the SDK does not answer that, not even with an error. The unit tests had an invented SDK that did.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/new-device.mjs
 */
import { join } from 'node:path';
import { build } from 'esbuild';
import { root, startLab, versions } from './lab/browser.mjs';

const own = (await build({ entryPoints: [join(root, 'lib', 'xmtp', 'own-installations.ts')], bundle: true, write: false, format: 'iife', globalName: 'own', alias: { '@': root }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' })).outputFiles[0].text;
const lab = await startLab();
const holds = {};
const check = (name, ok, detail) => { holds[name] = !!ok; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`); };
const chats = (p) => p.run(async () => {
  await lab.c.conversations.syncAll([0, 1]);
  const out = [];
  for (const d of await lab.c.conversations.listDms({ consentStates: [0, 1] })) { await d.sync(); out.push({ with: (await d.peerInboxId()).slice(0, 8), texts: (await d.messages()).filter((m) => m.kind === 'application' && typeof m.content === 'string' && !m.content.startsWith('__')).map((m) => m.content) }); }
  return out;
});
const from = (list, who) => list.filter((c) => c.with === who.inbox.slice(0, 8));
try {
  console.log(`browser-sdk ${versions.old}, ${lab.name}\n`);
  const [phone, bea, leo] = [await lab.person(), await lab.person(), await lab.person()];
  const A = await phone.open(), B = await bea.open(), L = await leo.open();
  await phone.run(async (ids) => { for (const i of ids) { const d = await lab.c.conversations.newDm(i); await d.send('from the phone'); } }, [B.inbox, L.inbox]);
  await bea.run(async () => { await lab.c.conversations.syncAll([0, 1]); });

  const computer = await lab.person(phone.address);
  const C = await computer.open();
  for (const p of [computer, phone]) await p.page.addScriptTag({ content: own });
  check('the same account on another device, with no chats yet', C.inbox === A.inbox && C.installation !== A.installation && (await chats(computer)).length === 0);

  const contacts = [bea.address, leo.address];
  const run = () => computer.run(async (peers) => {
    const t = performance.now();
    const opened = await Promise.race([own.bootstrapNewDevice(lab.c, peers, localStorage), new Promise((ok) => setTimeout(() => ok('it does not end'), 30_000))]);
    return { opened, ms: Math.round(performance.now() - t), done: own.isBootstrapDone(lab.c, localStorage) };
  }, contacts);
  const first = await run();
  check('a chat with every contact is opened, and it ends', first.opened === 2 && first.done, first);
  check('a second time does nothing', (await run()).opened === 0);

  // The phone hears of the new device and adds it to every conversation (cover).
  const cover = await phone.run(() => own.coverOwnInstallations(lab.c, localStorage));
  check('the phone adds the computer to its conversations', cover.checked >= 2 && cover.missing === 0, cover);
  await computer.run(async (id) => { const d = await lab.c.conversations.getDmByInboxId(id); await d.send('from the computer'); }, B.inbox);
  const seen = from(await chats(bea), A);
  check('the other person has one conversation, with both messages', seen.length === 1 && seen[0].texts.includes('from the phone') && seen[0].texts.includes('from the computer'), seen);
  await bea.run(async (id) => { const d = await lab.c.conversations.getDmByInboxId(id); await d.send('an answer'); }, A.inbox);
  for (const [name, p] of [['phone', phone], ['computer', computer]]) {
    const mine = from(await chats(p), B);
    check(`the answer reaches the ${name}, in one conversation`, mine.length === 1 && mine[0].texts.includes('an answer'), mine);
  }
} finally { await lab.stop(); }
const failed = Object.entries(holds).filter(([, ok]) => !ok).map(([n]) => n);
console.log(`\n${Object.keys(holds).length - failed.length} of ${Object.keys(holds).length} hold.`);
process.exit(failed.length ? 1 : 0);
