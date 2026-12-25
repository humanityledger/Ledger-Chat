#!/usr/bin/env node
/**
 * Can people keep their conversations when the app moves to its own message network? (25 Dec 2026)
 *
 * The network of XMTP Labs closes on 1 February 2027. SDK 8 brings a converter for the files of the old SDK, and its
 * guide promises it for browser SDK 7. The app ships 5.2.0. So this asks the real thing: invented people write to each
 * other with 5.2.0 in a real browser (scripts/xmtp/lab), and SDK 8 converts what is left in their files.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/history-migration.mjs [messages of the large history, 20000 by default]
 *
 * With our own network in the lab (lab/new-network.mjs) it also loads the result into an SDK 8 client on it and compares
 * message by message. Without it, it stops at the conversion and says so.
 * Exit code 0 when everything asked holds.
 */
import { startLab, versions } from './lab/browser.mjs';

const LARGE = Number(process.argv[2] ?? 20_000);
const lab = await startLab();
const holds = {};
const check = (name, ok, detail) => { holds[name] = !!ok; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`); };
const part = (r, ...keys) => Object.fromEntries(keys.map((k) => [k, r[k]]));
const defaultPath = (me) => `xmtp-production-${me.inbox}.db3`;

try {
  console.log(`browser-sdk ${versions.old} → ${versions.new}, ${lab.name}${lab.own ? ', with our own network' : ', conversion only'}\n`);
  const [ana, bea, leo] = [await lab.person(), await lab.person(), await lab.person()];
  const A = await ana.open(), B = await bea.open(), L = await leo.open();
  const db = defaultPath(A);
  const made = await ana.run(async ([b, l]) => {
    const c = lab.c.conversations;
    const dm = await c.newDm(b);
    for (const t of ['hola Bea', 'ñ 中文 🙂 ‏עברית', '__BURN_60__::this one disappears', '__REPLY__id__SNIPPET__hola__::and this one answers']) await dm.send(t);
    const group = await c.newGroup([b, l], { name: 'Familia', description: 'the four of us' });
    for (let i = 0; i < 5; i++) await group.send(`grupo ${i}`);
    const blocked = await c.newDm(l);
    await blocked.send('buy this now');
    await blocked.updateConsentState(2); // Denied. This SDK takes numbers, as the app gives it
    return { dm: dm.id, group: group.id, blocked: blocked.id };
  }, [B.inbox, L.inbox]);
  for (const p of [bea, leo]) await p.run(async () => { const c = lab.c.conversations; await c.syncAll([0, 1]); for (const v of await c.list({ consentStates: [0, 1] })) { await v.sync(); await v.send(`respuesta en ${v.id.slice(0, 6)}`); } });
  await ana.run(async () => { const c = lab.c.conversations; const every = [0, 1, 2]; await c.syncAll(every); for (const v of await c.list({ consentStates: every })) await v.sync(); });
  const written = await ana.read();
  check('two people and a group wrote to each other with the old SDK', written.length === 14 && written.some((m) => m.from !== A.inbox), { messages: written.length });

  /* ── The conversion ─────────────────────────────────────────────────────────────────────────────── */
  const open = await ana.convert(db);
  check('with the old SDK still open it asks to close it first', open.error === 'XmtpError.StorageBusy', open.error);
  await ana.close();
  const before = await ana.files();
  lab.net.up = false; // as after 1 February: the old network does not answer any more
  const report = await ana.convert(db);
  check('a history of 5.2.0 is accepted, with the old network gone', !report.error && report.groups === 3 && report.messages === written.length && report.consent === 3, report);
  check('the old files are not changed by it', (await ana.files()).digest === before.digest);
  const twice = await ana.convert(db);
  check('a second time gives the same', twice.messages === report.messages && twice.groups === report.groups, part(twice, 'groups', 'messages'));
  const nobody = await ana.convert('xmtp-production-nobody.db3');
  check('a name that does not exist is refused, and creates nothing', nobody.error === 'XmtpError.InvalidInput' && (await ana.files()).digest === before.digest, nobody.error);
  const bad = await ana.run(async (d) => { const v8 = await import('/v8/entry.js'); try { await v8.prepareMigrationArchive({ databasePath: d, archiveKey: new Uint8Array(16), outputPath: 'short' }); return 'accepted'; } catch (e) { return e.name; } }, db);
  check('a key of another length is refused', bad === 'XmtpError.InvalidInput', bad);
  lab.net.up = true;
  await ana.reload();
  const back = await ana.open();
  check('and the old SDK goes on afterwards: same device, same messages', back.installation === A.installation && JSON.stringify(await ana.read()) === JSON.stringify(written));
  await ana.close();

  /* ── Other people's files ───────────────────────────────────────────────────────────────────────── */
  const quiet = await lab.person();
  const Q = await quiet.open(); await quiet.close();
  const none = await quiet.convert(defaultPath(Q));
  check('an account that never wrote gives an empty history, not an error', none.groups === 0 && none.messages === 0 && !none.error, part(none, 'groups', 'messages'));
  await quiet.leave();
  const again = await lab.person();
  const path = `xmtp-production-${again.address}-g1.db3`; // a device that was started over (dbPathFor)
  await again.open(path); await again.run(async (b) => { const d = await lab.c.conversations.newDm(b); await d.send('x'); }, B.inbox); await again.close();
  const second = await again.convert(path);
  check('a device that was started over has its history under its other name', second.messages === 1, part(second, 'groups', 'messages'));
  await again.leave();

  /* ── Closed while writing: lib/xmtp/db-rollback.ts has to go first ──────────────────────────────── */
  const cut = await lab.person();
  const C = await cut.open();
  await cut.run(async (b) => { const d = await lab.c.conversations.newDm(b); await d.send('the first one'); }, B.inbox); await cut.close();
  let refused, half = 0;
  for (let i = 0; i < 60 && (!refused || !half); i++) {
    await cut.reload(); await cut.repair(); await cut.open();
    await cut.run(async () => { const [d] = await lab.c.conversations.listDms(); const long = 'x'.repeat(200_000); (async () => { for (;;) await Promise.all([0, 1, 2, 3].map((k) => d.sendOptimistic(long + k))); })().catch(() => {}); });
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 250));
    await cut.reload(); await new Promise((r) => setTimeout(r, 250));
    const [journal] = await cut.journals();
    if (!journal) continue;
    if (journal.hot) half++;
    refused = await cut.convert(defaultPath(C));
  }
  check('a file left by an app closed while writing is refused as it is', refused?.error === 'XmtpError.InvalidInput', { error: refused?.error, halfWritten: half });
  lab.net.up = false;
  const did = await cut.repair();
  const mended = await cut.convert(defaultPath(C));
  lab.net.up = true;
  check('and accepted after the repair, without a network', !mended.error && mended.messages >= 1, { did, ...part(mended, 'groups', 'messages', 'error') });
  await cut.leave();

  /* ── A large history, and a conversion that is cut ──────────────────────────────────────────────── */
  const old = await lab.person();
  const O = await old.open();
  await old.run(async ([b, n]) => {
    const d = await lab.c.conversations.newDm(b); await d.send('first');
    const words = 'the quick brown fox jumps over the lazy dog, and then it writes a message about it. ';
    for (let i = 1; i < n; i += 50) await Promise.all(Array.from({ length: Math.min(50, n - i) }, (_, k) => d.sendOptimistic(words.repeat(1 + ((i + k) % 6)) + (i + k))));
  }, [B.inbox, LARGE]);
  await old.close(); await old.reload();
  const size = (await old.files()).bytes;
  await old.run((d) => { void lab.convert(d); }, defaultPath(O));
  await new Promise((r) => setTimeout(r, 900));
  await old.reload(); await new Promise((r) => setTimeout(r, 300)); // the app is closed in the middle of it
  const whole = await old.convert(defaultPath(O));
  check(`${LARGE} messages, after a first try that was cut`, whole.messages === LARGE, { ...part(whole, 'messages', 'ms', 'bytes', 'error', 'readError'), filesMB: Math.round(size / 1e6) });

  /* ── Our own network ────────────────────────────────────────────────────────────────────────────── */
  if (lab.own) await loadIntoOurs({ ana, bea, leo, A, B, L, made, written, old, large: LARGE });
  else console.log('\nNot asked: loading it into our own network (LAB_XMTP_DATABASE and LAB_XMTP_BIN or LAB_XMTP_IMAGE).');
} finally { await lab.stop(); }
const failed = Object.entries(holds).filter(([, ok]) => !ok).map(([n]) => n);
console.log(`\n${Object.keys(holds).length - failed.length} of ${Object.keys(holds).length} hold.${failed.length ? ` Not: ${failed.join('; ')}` : ''}`);
process.exit(failed.length ? 1 : 0);

/** The second half: SDK 8 on our own backend, with the app's own client (lib/xmtp/v8). */
async function loadIntoOurs({ ana, bea, leo, A, B, L, made, written, old, large }) {
  await ana.convert(defaultPath(A));
  const now = await ana.openNew();
  check('the same wallet is the same inbox on our network', now.inbox === A.inbox && now.installation !== A.installation);
  const wrong = await ana.load(Array.from({ length: 32 }, () => 7));
  check('with another key nothing gets in', !!wrong.error && (await ana.readNew()).length === 0, wrong.error);
  const loaded = await ana.load();
  const read = await ana.readNew();
  check('every message is there: same id, conversation, author, moment and text', !loaded.error && JSON.stringify(read) === JSON.stringify(written), { ...loaded, messages: read.length });
  await ana.load();
  check('loading it twice does not repeat anything', (await ana.readNew()).length === written.length);
  const kept = await ana.run(async (m) => {
    const out = {};
    for (const v of await fresh.conversations()) { const state = await v.state(), s = state.common ?? state; out[Object.keys(m).find((k) => m[k] === v.id) ?? 'other'] = { kind: v.kind, active: s.isActive, consent: s.consentState, name: state.name }; }
    return out;
  }, made);
  check('the blocked contact is still blocked, and the accepted ones accepted', kept.blocked?.consent === 'denied' && kept.dm?.consent === 'allowed' && kept.group?.consent === 'allowed' && kept.group.name === 'Familia', kept);
  check('what was imported cannot be written in: it says it is not active', Object.values(kept).every((k) => k.active === false));
  const tried = await ana.run(async (g) => { try { const v = await fresh.c.conversations.getById(g); await v.sendText('from the new network'); return 'sent'; } catch (e) { return e.name; } }, made.group);
  check('and writing in an old group fails, it does not vanish', tried !== 'sent', tried);

  // The other person arrives too, and they go on. Both SDKs keep their files in the same place: one at a time.
  await bea.close(); await leo.close();
  const b = await bea.openNew(), l = await leo.openNew();
  check('the others are themselves as well', b.inbox === B.inbox && l.inbox === L.inbox);
  const next = await ana.run(async ([peer, before]) => {
    const dm = await fresh.c.conversations.createDmWithIdentity?.({ identifier: peer, kind: 'ethereum' }) ?? await fresh.c.conversations.createDm({ identifier: peer, kind: 'ethereum' });
    await dm.sendText('seguimos aquí');
    const list = (await fresh.conversations()).filter((v) => v.kind === 'dm').map((v) => v.id);
    const page = await dm.messageHistoryPage({ limit: 1000 });
    return { id: dm.id, sameAsBefore: dm.id === before, listed: list, texts: page.messages.filter((m) => m.kind === 'application').map((m) => (m.content?.kind === 'text' ? m.content.value : null)) };
  }, [bea.address, made.dm]);
  const inDm = written.filter((m) => m.in === made.dm).length;
  check('writing to the same person again: old and new in one conversation', next.texts.length === inDm + 1 && next.texts.includes('hola Bea') && next.texts.includes('seguimos aquí'), { messages: next.texts.length, sameId: next.sameAsBefore });
  check('and it is in the list once', !next.listed.includes(made.dm) || !next.listed.includes(next.id), next.listed.map((i) => (i === made.dm ? 'the old one' : i === next.id ? 'the new one' : 'another')));
  const group = await ana.run(async (people) => { const g = await fresh.c.conversations.createGroupWithIdentities?.(people.map((identifier) => ({ identifier, kind: 'ethereum' })), { name: 'Familia' }) ?? await fresh.c.conversations.createGroup(people.map((identifier) => ({ identifier, kind: 'ethereum' })), { name: 'Familia' }); await g.sendText('grupo nuevo'); return { id: g.id, groups: (await fresh.conversations()).filter((v) => v.kind === 'group').length }; }, [bea.address, leo.address]);
  check('a group needs a new one: both are in the list, the old one to read', group.id !== made.group && group.groups === 2, group.groups);
  for (const p of [bea, leo]) await p.run(async () => { await fresh.c.conversations.syncAll(['unknown', 'allowed']); });
  const seen = await bea.readNew();
  check('and the other person receives both', seen.some((m) => m.text === 'seguimos aquí') && seen.some((m) => m.text === 'grupo nuevo'), seen.map((m) => m.text));

  // After closing the app.
  await ana.closeNew(); await ana.reload(); await ana.openNew();
  check('it is all there after closing the app', (await ana.readNew()).length >= written.length + 2);
  await ana.closeNew();

  // The large one. While it loads the client answers nothing else, so the app has to say so and let people wait or leave.
  await old.openNew();
  const busy = await old.run(async (peer) => {
    const from = performance.now(); let loaded = 0;
    const loading = fresh.load().then(() => { loaded = performance.now() - from; });
    await new Promise((r) => setTimeout(r, 1500));
    const asked = performance.now();
    void fresh.c.conversations.createDm({ identifier: peer, kind: 'ethereum' }).catch(() => {}).then(() => { window.waited = performance.now() - asked; });
    await Promise.race([loading, new Promise((r) => setTimeout(r, 6_000))]);
    return { answeredIn6s: window.waited !== undefined && !loaded };
  }, bea.address);
  console.log(`     a new conversation asked for while it loads: ${busy.answeredIn6s ? 'answered' : 'waits until it ends'}`);
  await old.reload(); await new Promise((r) => setTimeout(r, 400)); // closed in the middle of it
  const did = await old.repair();
  const again = await old.convert(defaultPath(await old.openNew().then(async (me) => { await old.closeNew(); return me; })));
  await old.openNew();
  const big = await old.run(() => { window.big = fresh.load().then((r) => { window.bigDone = r; }); return true; }).then(async () => { for (;;) { const r = await old.page.evaluate(() => window.bigDone).catch(() => null); if (r) return r; await new Promise((ok) => setTimeout(ok, 1000)); } });
  const count = await old.run(async () => { let n = 0; for (const v of await fresh.conversations()) n += Number(await v.countMessages({ kind: 'application' })); return n; });
  check(`${large} messages, loaded again after a first try that was cut: all of them, once`, !again.error && !big.error && count === large, { did, ...big, perMessageMs: Math.round((big.ms / large) * 10) / 10, count });
  await old.closeNew();
}
