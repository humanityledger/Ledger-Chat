#!/usr/bin/env node
/**
 * Not one message lost, and not one twice (P2, 26 Dec 2026). Two people write to each other from three devices, with the app's
 * own message code (lib/xmtp/client.ts, lib/chat/outbox.ts) and the SDK it ships, in a real browser, while the network is cut,
 * loses answers and goes slowly, and the app is killed at any moment and opened again.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/every-message.mjs [messages] [seed] [group]
 *
 * The network is the miniature one of scripts/xmtp/lab. With the same seed the same things happen in the same order, although
 * not to the millisecond: a real browser runs in between.
 *
 * What must hold at the end, once the network is well: every device of both people has every message exactly once, and those of
 * one device in the order it wrote them, except what had to wait for the network or for the app to be opened again.
 *
 * One exception is known and counted apart (C1-015): killed in the very tenth of a second in which a message leaves, the engine
 * can have sent it and not have written it down, so the app sends it again when it opens, and it arrives twice. It does not cover the screen (LedgerChatV2), or the network of XMTP Labs.
 */
import { app, start } from './lab/app.mjs';
import { startLab, versions } from './lab/browser.mjs';

const MESSAGES = Number(process.argv[2] ?? 200), SEED = Number(process.argv[3] ?? 20261226), GROUP = process.argv[4] === 'group';
/** mulberry32: small, and the same everywhere. */
let state = SEED >>> 0;
const random = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const chance = (p) => random() < p;
const pick = (list) => list[Math.floor(random() * list.length)];

/** What the screen does around the message code (executeSend and flushWaiting in components/terminal/LedgerChatV2.tsx), without the screen. */
const CHAT = `
import { getXMTPClient, sendMessage, getMessages, waitsToPublish, outboxPass, installPublishFlushListeners, flushPendingPublishes, streamMessages } from './lib/xmtp/client.ts';
import { flushOutbox, leaveParked, localOutbox, park, unpark } from './lib/chat/outbox.ts';
import { createSendQueue } from './lib/chat/optimistic-send.ts';
import { diagEvents } from './lib/xmtp/diag.ts';
const queue = createSendQueue();
let client, me, store;
const chat = {
  async open(address) {
    me = address; store = localOutbox(address);
    installPublishFlushListeners();
    client = await getXMTPClient(wallet(address));
    (async () => { try { for await (const m of streamMessages(client)) chat.heard.push(m.content); } catch { /* the stream ends with the network */ } })();
    return client.inboxId;
  },
  heard: [],
  /** One group for everybody. The others find it when they look at the network. */
  async group(peer) { return (await client.conversations.newGroupWithIdentifiers([{ identifier: peer, identifierKind: 'Ethereum' }], { name: 'todos' })).id; },
  async join(id) { for (let i = 0; i < 20; i++) { await client.conversations.sync(); if (await client.conversations.getConversationById(id)) return true; await new Promise((r) => setTimeout(r, 500)); } return false; },
  async write(id, peer, text) {
    park(store, { id, peer, content: text, at: Date.now() });
    try {
      const real = await queue.run(() => sendMessage(client, peer, text, me));
      if (real && !waitsToPublish(client, peer)) { unpark(store, id); return 'sent'; }
      leaveParked(store, id);
      return 'waiting';
    } catch (e) { leaveParked(store, id, Date.now()); return String(e?.message ?? e).slice(0, 120); }
  },
  async flush() {
    await flushPendingPublishes().catch(() => {});
    const pass = outboxPass(client, me, (send) => queue.run(send));
    return flushOutbox(store, {
      send: async (peer, text, id) => { await pass.send(peer, text); if (id && waitsToPublish(client, peer)) throw new Error('not published yet'); },
      alreadySent: pass.alreadySent,
      isBlocked: () => false, isStale: () => false,
    });
  },
  waiting: () => store.read().length,
  /** What the SDK of this device says of one message, in every conversation it has. For when something fails. */
  async about(text) {
    const out = [];
    for (const d of await client.conversations.list({ consentStates: [0, 1, 2], includeDuplicateDms: true })) for (const m of await d.messages()) if (m.content === text) out.push({ in: d.id.slice(0, 6), id: m.id.slice(0, 6), status: m.deliveryStatus, at: new Date(Number(m.sentAtNs / 1_000_000n)).toISOString().slice(14, 23) });
    return out;
  },
  log: (t) => diagEvents().filter((e) => e.at >= t - 3000 && e.at <= t + 8000).map((e) => [new Date(e.at).toISOString().slice(14, 23), e.kind, JSON.stringify(e.detail ?? {})].join(' ')),
  read: async (peer) => (await getMessages(client, peer)).filter((m) => typeof m.content === 'string' && m.content.startsWith('#')).map((m) => m.content),
};`;

const lab = await startLab();
const say = (...a) => console.log(...a);
let failed = 0;
const check = (name, ok, more = '') => { say(ok ? 'ok  ' : 'FAIL', name, more); if (!ok) failed++; };
/** device → what its connection does now. */
const line = new Map();
lab.trouble = (device) => {
  const l = line.get(device);
  if (!l || l === 'well') return {};
  if (l === 'off') return { how: 'cut' };
  if (l === 'slow') return { wait: 200 + random() * 1500 };
  return { how: chance(0.25) ? 'cut' : chance(0.3) ? 'lost' : undefined, wait: chance(0.2) ? random() * 800 : 0 };
};

try {
  say(`browser-sdk ${versions.old}, ${lab.name}, ${MESSAGES} messages${GROUP ? ' in a group' : ''}, seed ${SEED}\n`);
  const code = await app(CHAT, 'chat');
  const [phone, bea] = [await lab.person(), await lab.person()];
  const laptop = await lab.person(phone.address);
  const devices = [phone, laptop, bea];
  const names = new Map([[phone, 'phone'], [laptop, 'laptop'], [bea, 'bea']]);
  let group = null;
  const peerOf = (d) => group ?? (d === bea ? phone.address : bea.address);
  const open = async (d) => { await start(d.page, code); await d.page.evaluate((a) => app.chat.open(a), d.address); };
  for (const d of [phone, bea, laptop]) await open(d);
  if (GROUP) {
    group = await phone.page.evaluate((a) => app.chat.group(a), bea.address);
    for (const d of [bea, laptop]) if (!(await d.page.evaluate((id) => app.chat.join(id), group))) throw new Error(`${names.get(d)} is not in the group`);
  }

  const troubled = new Set(), events = [], flying = new Map();
  const said = new Map(devices.map((d) => [d, []]));
  const happened = { killed: 0, cut: 0, lossy: 0, slow: 0, refused: 0 };
  let n = 0;
  const from = Date.now();
  while (n < MESSAGES) {
    const d = pick(devices);
    if (chance(0.12)) { const l = pick(['off', 'lossy', 'lossy', 'slow', 'well', 'well']); line.set(d.device, l); if (l === 'off') happened.cut++; else if (l !== 'well') happened[l]++; if (l === 'well') await d.page.evaluate(() => { window.dispatchEvent(new Event('online')); void app.chat.flush(); }); }
    const burst = chance(0.15) ? 4 : 1, texts = [];
    for (let i = 0; i < burst && n < MESSAGES; i++) texts.push(`#${String(++n).padStart(4, '0')} ${names.get(d)} ${'x'.repeat(Math.floor(random() ** 4 * 3000))}`);
    said.get(d).push(...texts);
    const done = d.page.evaluate(([peer, texts]) => Promise.all(texts.map((t) => app.chat.write(`o-${t.slice(0, 5)}`, peer, t))), [peerOf(d), texts]).catch(() => null);
    // What this device is still sending, also from before: a kill catches it as it leaves just the same.
    const going = flying.get(d) ?? new Set(); flying.set(d, going);
    for (const t of texts) going.add(t);
    void done.then(() => { for (const t of texts) going.delete(t); });
    if (chance(0.03)) {
      // Killed at any moment: with the message in the hand, half sent, or already sent.
      await new Promise((ok) => { setTimeout(ok, random() * 400); });
      happened.killed++; events.push({ killed: names.get(d), n, hand: [...going] });
      await d.reload();
      if (['off', 'lossy'].includes(line.get(d.device))) line.set(d.device, 'well');
      await open(d);
      void d.page.evaluate(() => app.chat.flush()).catch(() => {});
      continue;
    }
    const at = Date.now();
    for (const t of texts) void done.then((r) => events.push({ text: t, who: names.get(d), line: line.get(d.device) ?? 'well', result: r?.[texts.indexOf(t)], at }));
    // The person does not wait for a bad connection: writes on.
    const r = await Promise.race([done, new Promise((ok) => { setTimeout(() => ok('later'), 1_500); })]);
    if (Array.isArray(r)) happened.refused += r.filter((x) => x !== 'sent').length;
    if (n % 100 < burst) say(`      ${n} written, ${Math.round((Date.now() - from) / 1000)} s`);
  }

  // The connection comes back, and each device does what the app does then, until nothing waits.
  line.clear();
  const until = Date.now() + 180_000;
  let waiting = [];
  do {
    waiting = [];
    for (const d of devices) { await d.page.evaluate(() => { window.dispatchEvent(new Event('online')); return Promise.race([app.chat.flush(), new Promise((ok) => setTimeout(ok, 30_000))]); }).catch(() => {}); waiting.push(await d.page.evaluate(() => app.chat.waiting())); }
    if (waiting.some(Boolean)) await new Promise((ok) => { setTimeout(ok, 1_000); });
  } while (waiting.some(Boolean) && Date.now() < until);
  check('nothing is left waiting to be sent', waiting.every((w) => w === 0), JSON.stringify(waiting));
  await new Promise((ok) => { setTimeout(ok, 3_000); });
  say('      ', JSON.stringify(happened), `${Math.round((Date.now() - from) / 1000)} s`);

  const all = [...said.values()].flat();
  for (const d of devices) {
    let read = [];
    for (let i = 0; i < 3; i++) read = await d.page.evaluate((p) => app.chat.read(p), peerOf(d));
    const times = new Map();
    for (const t of read) times.set(t, (times.get(t) ?? 0) + 1);
    const lost = all.filter((t) => !times.has(t)), twice = [...times].filter(([, k]) => k > 1).map(([t]) => t), strange = [...times.keys()].filter((t) => !all.includes(t));
    const short = (l) => l.slice(0, 6).map((t) => t.slice(0, 12).trim());
    for (const t of [...lost, ...twice]) troubled.add(t);
    check(`${names.get(d)}: has the ${all.length} messages`, lost.length === 0, lost.length ? `lost ${lost.length}: ${short(lost)}` : '');
    const hand = new Set(events.flatMap((e) => e.hand ?? [])), known = twice.filter((t) => hand.has(t)), bad = twice.filter((t) => !hand.has(t));
    check(`${names.get(d)}: each one once`, bad.length === 0 && strange.length === 0, `${bad.length ? `twice ${bad.length}: ${short(bad)}` : ''}${known.length ? `${known.length} twice, killed as they left (C1-015): ${short(known)}` : ''}`);
    const late = devices.flatMap((w) => { const seen = [...times.keys()].filter((t) => said.get(w).includes(t)); return seen.filter((t, i) => seen.slice(0, i).some((e) => e > t)); });
    // What waited for the network, or for the app to open again, goes after what was written meanwhile. The rest, in order.
    const waited = new Set(events.filter((e) => e.text && (e.line !== 'well' || e.result !== 'sent')).map((e) => e.text));
    for (const e of events) if (e.killed) for (const w of devices) if (names.get(w) === e.killed) for (const t of said.get(w)) if (Math.abs(Number(t.slice(1, 5)) - e.n) <= 25) waited.add(t);
    const wrong = late.filter((t) => !waited.has(t));
    check(`${names.get(d)}: in the order each device wrote them, but for what had to wait`, wrong.length === 0, `${late.length} late${wrong.length ? `, without a reason: ${short(wrong)}` : ''}`);
    for (const t of wrong) troubled.add(t);
  }
  for (const text of [...troubled].slice(0, 6)) {
    const writer = devices.find((d) => said.get(d).includes(text));
    if (!writer) continue;
    say(`\n${text.slice(0, 14)}…`);
    for (const d of devices) say('  on', names.get(d), JSON.stringify((await d.page.evaluate((t) => app.chat.about(t), text)).filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i)));
    for (const e of events.filter((x) => x.text === text || x.n === Number(text.slice(1, 5)))) say('  ', JSON.stringify({ ...e, text: undefined }));
    // What the device that wrote it did then (lib/xmtp/diag.ts: no text, no keys).
    const at = events.find((x) => x.text === text)?.at;
    if (at) for (const l of await writer.page.evaluate((t) => app.chat.log(t), at).catch(() => [])) say('    ', l.slice(0, 200));
  }
} finally { await lab.stop(); }
process.exit(failed ? 1 : 0);
