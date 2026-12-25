#!/usr/bin/env node
/**
 * A person opens the app on a second device: do their chats arrive, does everybody still see one conversation, and is
 * nobody bothered? (25 Dec 2026) The app's own code (lib/xmtp/own-installations.ts and the search for missed messages of
 * lib/xmtp/client.ts) with the SDK it ships, in a real browser, with invented people and a network that is only in this
 * computer (lab/old-network.mjs).
 *
 * From 1 to 25 December the first step never ended: it asked the SDK for each contact with a value it does not know, and
 * the SDK does not answer that, not even with an error. The unit tests had an invented SDK that did. What that step was
 * for turned out not to be needed, and this is the proof: every chat opens by itself, also with the phone closed.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/new-device.mjs
 */
import { join } from 'node:path';
import { build } from 'esbuild';
import { root, startLab, versions } from './lab/browser.mjs';

const inPage = async (contents) => (await build({
  stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', alias: { '@': root }, logLevel: 'error',
  define: { 'process.env': '{}', global: 'window' },
  // The page already has the SDK (lab/browser.mjs): one copy, as in the app.
  plugins: [{ name: 'sdk', setup(b) { b.onResolve({ filter: /^@xmtp\/browser-sdk$/ }, () => ({ path: '/old/index.js', external: true })); b.onResolve({ filter: /\.wasm$/ }, (a) => ({ path: a.path, external: true })); } }],
})).outputFiles[0].text;
const own = await inPage(`import * as own from '@/lib/xmtp/own-installations'; window.own = own;`);
const scan = await inPage(`import { scanDmsForActivity } from '@/lib/xmtp/client'; window.scan = scanDmsForActivity;`);

const lab = await startLab();
const holds = {};
const check = (name, ok, detail) => { holds[name] = !!ok; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`); };
const add = async (p, code, name) => { await p.page.addScriptTag({ content: code, type: 'module' }); await p.page.waitForFunction((n) => !!window[n], name); };
/** What each conversation says, without the app's hidden signals. */
const chats = (p) => p.run(async () => {
  await lab.c.conversations.syncAll([0, 1]);
  const out = [];
  for (const d of await lab.c.conversations.listDms({ consentStates: [0, 1] })) { await d.sync(); out.push({ with: await d.peerInboxId(), texts: (await d.messages()).filter((m) => m.kind === 'application' && typeof m.content === 'string' && !m.content.startsWith('__')).map((m) => m.content) }); }
  return out;
});
const say = (p, to, text) => p.run(async ([id, t]) => { const d = await lab.c.conversations.getDmByInboxId(id); await d.send(t); }, [to.inbox, text]);
const texts = async (p, who) => (await chats(p)).filter((c) => c.with === who.inbox).map((c) => c.texts);
const one = (list, ...wanted) => list.length === 1 && wanted.every((t) => list[0].includes(t));
/** The SDK looks for new devices of the people in a chat before it sends, at most once every 5 seconds. */
const noticed = () => new Promise((r) => setTimeout(r, 5_500));
let asked = null;
const answer = lab.net.handle;
lab.net.handle = (url, body) => { if (asked !== null) asked++; return answer.call(lab.net, url, body); };

try {
  console.log(`browser-sdk ${versions.old}, ${lab.name}\n`);
  const [phone, bea, leo, sam] = [await lab.person(), await lab.person(), await lab.person(), await lab.person()];
  const A = await phone.open(), B = await bea.open(), L = await leo.open(), S = await sam.open();
  await phone.run(async (ids) => { for (const i of ids) { const d = await lab.c.conversations.newDm(i); await d.send('from the phone'); } }, [B.inbox, L.inbox, S.inbox]);
  // Sam is blocked, as the app does it (setPeerConsent in lib/xmtp/client.ts).
  await phone.run(async (id) => { await lab.c.preferences.setConsentStates([{ entity: id, entityType: 1, state: 2 }]); const d = await lab.c.conversations.getDmByInboxId(id); await d.updateConsentState(2); }, S.inbox);
  for (const p of [bea, leo, sam]) await chats(p);
  await phone.close();

  const computer = await lab.person(phone.address);
  const C = await computer.open();
  await add(computer, own, 'own');
  check('the same account on another device, with the phone closed', C.inbox === A.inbox && C.installation !== A.installation && (await chats(computer)).length === 0);
  asked = 0;
  const first = await computer.run(async (peers) => {
    const t = performance.now();
    await Promise.race([own.bootstrapNewDevice(lab.c, peers, localStorage), new Promise((_, no) => setTimeout(() => no(new Error('it does not end')), 30_000))]).catch(() => {});
    return { ms: Math.round(performance.now() - t), done: own.isBootstrapDone(lab.c, localStorage) };
  }, [bea.address, leo.address, sam.address]);
  const cost = asked; asked = null;
  check('its first step ends', first.done, { ms: first.ms, requests: cost });
  check('and bothers nobody: no chat was opened', (await computer.run(async () => (await lab.c.conversations.listDms({ consentStates: [0, 1, 2], includeDuplicateDms: true })).length)) === 0);

  await noticed();
  await say(bea, A, 'hello, is the phone off?');
  check('somebody writes: it arrives, with the phone closed', one(await texts(computer, B), 'hello, is the phone off?'));
  await computer.run(async (a) => { const d = await lab.c.conversations.newDmWithIdentifier({ identifier: a, identifierKind: 'Ethereum' }); await d.send('from the computer'); }, leo.address);
  check('it writes first: the other person sees one conversation, with both devices', one(await texts(leo, A), 'from the phone', 'from the computer'));

  // Leo goes away. The phone writes to him, and then hears of the computer and adds it to every chat.
  await phone.reload(); await phone.open(); await add(phone, own, 'own');
  await chats(phone);
  await say(phone, L, 'an important question');
  const other = await lab.person(phone.address); await other.open(); // one more device, so that there is something to add
  await noticed();
  const cover = await phone.run(() => own.coverOwnInstallations(lab.c, localStorage));
  check('the phone adds the new devices to its chats', cover.checked === 2 && cover.missing === 0, cover);
  await add(leo, scan, 'scan');
  const missed = await leo.run(async ([self, from]) => (await window.scan(lab.c, self, { visiblePeers: new Set([from]), fullSync: true })).map((e) => e.lastMessage?.content), [leo.address, phone.address]);
  // Two conversations underneath, one with each device: the app joins them (groupDmEntriesByPeer).
  check('and a message he had not read is still announced to him', missed.length > 0 && missed.every((t) => t === 'an important question'), missed);

  await noticed();
  await say(leo, A, 'an answer');
  for (const [name, p] of [['phone', phone], ['computer', computer], ['third device', other]]) check(`an answer reaches the ${name}, in one conversation`, one(await texts(p, L), 'an answer'));
  // Sam does not know: he writes to the account, and his SDK adds the new devices. Nobody answers him, not even a machine.
  await say(sam, A, 'why do you not answer?');
  await noticed();
  await chats(computer);
  await computer.run((id) => lab.c.preferences.setConsentStates([{ entity: id, entityType: 1, state: 2 }]), S.inbox); // the app carries the block to each device
  const last = await lab.person(phone.address); await last.open();
  await noticed();
  await computer.run(() => own.coverOwnInstallations(lab.c, localStorage));
  check('the blocked person heard nothing of all this', JSON.stringify(await texts(sam, A)) === '[["from the phone","why do you not answer?"]]' && (await sam.run(async () => { let n = 0; for (const d of await lab.c.conversations.listDms({ includeDuplicateDms: true })) n += (await d.messages()).filter((m) => m.kind === 'application').length; return n; })) === 2);
} finally { await lab.stop(); }
const failed = Object.entries(holds).filter(([, ok]) => !ok).map(([n]) => n);
console.log(`\n${Object.keys(holds).length - failed.length} of ${Object.keys(holds).length} hold.`);
process.exit(failed.length ? 1 : 0);
