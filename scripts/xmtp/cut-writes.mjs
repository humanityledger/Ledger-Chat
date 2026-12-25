#!/usr/bin/env node
/**
 * The app is closed while it writes a message: does the message database open again? (25 Dec 2026)
 *
 * A phone does this to every app. Here: the SDK this app ships, in a real browser, with invented people and a
 * network that is only in this computer (lab/old-network.mjs). One of them writes without stopping, the page is
 * closed at a random moment, and the next start is watched. Twice: as the engine does it alone, and with what the
 * app does before it starts (lib/xmtp/db-probe.worker.ts, lib/xmtp/db-rollback.ts).
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/cut-writes.mjs [cuts, 40 by default]
 *   BROWSER=webkit: Safari's engine (needs `playwright`; .github/workflows/message-db.yml)
 *
 * A database that opens can still be damaged inside, and nobody would notice: after each cut another SQLite checks it.
 * Exit code 0 when, with the app's repair, every database opens, whole, with every message that was there.
 */
import { startLab, versions } from './lab/browser.mjs';

const cuts = Number(process.argv[2] ?? 40);
const lab = await startLab();
let code = 1;
try {
  const friend = await lab.person();
  const { inbox } = await friend.open();
  await friend.close();

  const fresh = async () => {
    const p = await lab.person();
    const me = await p.open();
    await p.run(async (b) => { const dm = await lab.c.conversations.newDm(b); await dm.send('the first one'); }, inbox);
    await p.close();
    return Object.assign(p, { me, messages: 1 });
  };
  const round = async (repair) => {
    const seen = { cuts: 0, halfWritten: 0, unused: 0, clean: 0, wouldNotOpen: 0, damagedInside: 0, otherDevice: 0, lostMessages: 0 };
    let p = await fresh();
    while (seen.cuts < cuts) {
      seen.cuts++;
      await p.reload();
      if (repair) await p.repair();
      await p.open();
      await p.run(async () => {
        const [dm] = await lab.c.conversations.listDms();
        const long = 'x'.repeat(200_000);
        (async () => { for (let n = 0; ; n++) await Promise.all([0, 1, 2, 3].map((k) => dm.sendOptimistic(long + n + k))); })().catch(() => {});
      });
      await new Promise((r) => setTimeout(r, 40 + Math.random() * 300));
      await p.reload();
      await new Promise((r) => setTimeout(r, 250));
      const [journal] = await p.journals();
      seen[journal ? (journal.hot ? 'halfWritten' : 'unused') : 'clean']++;
      if (repair) await p.repair();
      const again = await p.open().catch((e) => ({ error: String(e.message) }));
      if (again.error) { seen.wouldNotOpen++; seen.error ??= again.error.match(/database[^\n]*/)?.[0] ?? again.error.slice(0, 120); await p.leave(); p = await fresh(); continue; }
      if (again.installation !== p.me.installation) seen.otherDevice++;
      const now = (await p.read()).length;
      if (now < p.messages) seen.lostMessages++;
      p.messages = now;
      await p.close();
      if (!await p.whole(`xmtp-production-${p.me.inbox}.db3`)) { seen.damagedInside++; await p.leave(); p = await fresh(); continue; }
      // Long enough: a new person, so that the database does not grow without end.
      if (now > 120) { await p.leave(); p = await fresh(); }
    }
    await p.leave();
    return seen;
  };
  const alone = await round(false), repaired = await round(true);
  console.log(JSON.stringify({ sdk: versions.old, engine: versions.oldEngine, browser: lab.name, 'the engine alone': alone, 'with our repair before it': repaired }, null, 2));
  const holds = repaired.wouldNotOpen === 0 && repaired.damagedInside === 0 && repaired.otherDevice === 0 && repaired.lostMessages === 0;
  if (!repaired.halfWritten) console.log('\nNo cut fell in the middle of a write: run it again with more cuts.');
  else console.log(holds ? '\nWith the repair every database opened, whole, on the same device, with all its messages.' : '\nTHE REPAIR DID NOT HOLD.');
  code = holds && repaired.halfWritten ? 0 : 1;
} finally { await lab.stop(); }
process.exit(code);
