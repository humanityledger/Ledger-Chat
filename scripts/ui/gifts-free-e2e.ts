/**
 * The first edition of the gifts from end to end, with two people (23 Dec 2026, docs/gifts/README.md):
 *
 *   npx tsx scripts/ui/gifts-free-e2e.ts [http://localhost:3100] [folder for the pictures]
 *
 * The screens are the real ones, and /api/gifts/free is answered with the server's own rules (lib/gifts/free.ts) over
 * tables in memory with the keys of the migration. Simulated: XMTP and the session. The same rules against a real
 * PostgreSQL: scripts/gifts/free-db.ts. Same requirements as gifts-e2e.ts.
 */
import fs from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';
import { FreeGiftError, freeNumbers, freeOf, giveFree, historyOfFree, lookFree, passFree, showFree } from '../../lib/gifts/free';
import { memoryGifts } from '../../test/helpers/gifts-db';

const URL_ = process.argv[2] ?? 'http://localhost:3100', OUT = process.argv[3] ?? '/tmp/gifts-free-e2e', db = memoryGifts(), blocks = new Set<string>();
let failed = 0; const check = (what: string, ok: boolean, extra: unknown = ''): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`, extra); if (!ok) failed++; };
const key = (n: number): Hex => `0x${n.toString(16).padStart(64, '0')}`, at = (n: number) => privateKeyToAccount(key(n)).address;

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  const pw = (await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')).default as typeof import('playwright-core'), browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors: string[] = [], sent: string[] = [];
  let lose = false;
  const person = async (me: string, n: number, peer: { name: string; n: number }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, locale: 'en-US' }), p = await ctx.newPage(), my = at(n).toLowerCase(), blocked = async (): Promise<boolean> => blocks.has(my);
    p.on('pageerror', (e) => errors.push(`${me}: ${e.message}`)); await p.addInitScript((g) => { (window as unknown as { __gifts: unknown }).__gifts = g; }, { me, key: key(n), peer: { name: peer.name, address: at(peer.n) }, contract: '', usdc: '' });
    await p.route('**/api/status/summary**', (r) => r.fulfill({ status: 503, body: '{}' }));
    await p.route('**/api/gifts/free**', async (r) => {
      const q = new URL(r.request().url()).searchParams;
      try {
        if (r.request().method() === 'GET') return await r.fulfill({ json: q.has('ids') ? { gifts: await lookFree(db, my, q.get('ids')!.split(',')) } : q.has('of') ? await freeOf(db, my, q.get('of')!, Number(q.get('from')) || 0, Number(q.get('count')) || 60) : q.has('history') ? { hands: await historyOfFree(db, my, q.get('history')!) } : await freeNumbers(db, my) });
        const raw = r.request().postData() ?? '', b = JSON.parse(raw) as { kind: string; gift: string; to: string; shown: boolean }; sent.push(raw);
        if (b.kind === 'give') await giveFree(db, { me: my, to: b.to.toLowerCase(), gift: b.gift, blocked }); else if (b.kind === 'pass') await passFree(db, { me: my, to: b.to.toLowerCase(), gift: b.gift, blocked }); else await showFree(db, { me: my, gift: b.gift, shown: b.shown });
        if (lose) { lose = false; await r.abort(); } else await r.fulfill({ json: { ok: true } });
      } catch (e) { await r.fulfill({ status: 409, json: { error: e instanceof FreeGiftError ? e.code : 'NETWORK' } }); }
    });
    await p.goto(`${URL_}/chat?e2e=gifts`); await p.getByTestId('gifts-harness').waitFor({ timeout: 60_000 });
    const close = async (): Promise<void> => { for (let i = 0; i < 4 && (await p.getByRole('dialog').count()); i++) { await p.getByRole('button', { name: /^(Close|Done)$/ }).last().click(); await p.waitForTimeout(300); } };
    return { p, close, shot: (name: string) => p.screenshot({ path: `${OUT}/${name}.png` }), take: () => p.evaluate(() => window.__giftsApi!.take()), deliver: (t: string) => p.evaluate((x) => window.__giftsApi!.deliver(x), t) };
  };
  const ana = await person('Ana', 11, { name: 'Bob', n: 12 }), bob = await person('Bob', 12, { name: 'Ana', n: 11 }), eve = await person('Eve', 13, { name: 'Bob', n: 12 });
  const peerShelf = (x: typeof ana) => x.p.getByTestId('peer-shelf');
  const open = async (x: typeof ana, text: string): Promise<void> => { await x.deliver(text); await x.p.getByTestId('gift-card').last().click(); await x.p.locator('[data-testid=gift-open] [data-state=ready]').waitFor({ timeout: 60_000 }); await x.p.waitForTimeout(800); await x.p.locator('[data-testid=gift-open] canvas').click(); await x.p.getByRole('button', { name: 'Done' }).waitFor({ timeout: 60_000 }); };

  // From Bob's profile, Ana gives him a heart with a note
  await peerShelf(ana).getByText('No gifts on their profile yet.').waitFor(); await peerShelf(ana).getByTestId('gift-from-profile').click(); await ana.p.getByTestId('gift-heart').waitFor(); await ana.p.waitForTimeout(900); await ana.shot('1-shop'); check('no prices in the shop', !/USDC|\$/.test(await ana.p.getByRole('dialog').innerText()));
  await ana.p.getByTestId('gift-heart').click(); await ana.p.locator('[data-testid=gift-stage][data-state=ready]').waitFor({ timeout: 60_000 }); await ana.p.getByTestId('gift-note').fill('Merry Christmas, Bob'); await ana.p.waitForTimeout(2_000); await ana.shot('2-make'); await ana.p.getByTestId('gift-give').scrollIntoViewIfNeeded(); await ana.p.waitForTimeout(300); await ana.shot('2b-give'); check('nor when making it', !/USDC|\$/.test(await ana.p.getByRole('dialog').innerText()));
  await ana.p.getByTestId('gift-give').click(); await ana.p.getByTestId('gift-card').waitFor({ timeout: 30_000 }); const [text] = await ana.take(); check('one message goes to the chat', !!text && text.includes('Merry Christmas')); check('the note never goes to the server', sent.length === 1 && !sent[0].includes('Merry')); check('it is Bob\'s', db.rows.length === 1 && db.rows[0].ownerAddress === at(12).toLowerCase());
  await ana.p.getByText('Given', { exact: false }).first().waitFor(); await ana.close(); await ana.p.waitForTimeout(500); await ana.shot('3-sent');

  // Bob opens it, and from then on it is on his profile, for Ana and for a stranger
  await bob.deliver(text); await bob.p.getByText('A gift for you').waitFor(); await bob.p.getByText('Tap to open it').waitFor(); await bob.shot('4-wrapped'); check('nor does his own profile spoil it', !(await bob.p.getByTestId('gifts-harness').innerText()).includes('Secret heart')); check('not on his profile until he opens it', (await peerShelf(eve).getByTestId('gift-tile').count()) === 0);
  await bob.p.getByTestId('gift-card').click(); await bob.p.locator('[data-testid=gift-open] [data-state=ready]').waitFor({ timeout: 60_000 }); await bob.p.waitForTimeout(1_500); check('it says who it is from', await bob.p.getByText('From Ana').first().isVisible()); await bob.p.locator('[data-testid=gift-open] canvas').click(); await bob.p.getByText('Merry Christmas, Bob').waitFor({ timeout: 60_000 }); await bob.p.waitForTimeout(3_000); await bob.shot('5-open'); await bob.p.getByRole('button', { name: 'Done' }).click();
  for (let i = 0; i < 40 && !db.rows[0].shown; i++) await bob.p.waitForTimeout(250); check('opened, it is shown', db.rows[0].shown); await bob.p.getByTestId('gift-shelf').first().getByText('From Ana').waitFor(); await bob.p.waitForTimeout(500); await bob.shot('6-my-profile');
  await eve.p.reload(); const seen = peerShelf(eve).getByTestId('gift-tile'); await seen.waitFor({ timeout: 30_000 }); await peerShelf(eve).getByText('#1').waitFor(); const row = await seen.innerText(); check('a stranger sees what it is, its number, who gave it and when', /#1/.test(row) && /From 0x/.test(row) && /2026|20\d\d/.test(row), row.replace(/\n/g, ' | ')); await eve.shot('7-their-profile');
  await seen.click(); await eve.p.getByText('Its history').waitFor(); await eve.p.waitForTimeout(2_500); await eve.shot('8-details'); await eve.p.getByText('Its history').scrollIntoViewIfNeeded(); await eve.p.waitForTimeout(400); await eve.shot('8b-history'); const all = await eve.p.getByRole('dialog').innerText(); check('its details say all of it', ['Owner', 'First given by', 'Theirs since', 'Finish', 'Backdrop', 'First edition, kept by Ledger Chat'].every((x) => all.includes(x)) && !/USDC/.test(all)); check('a stranger can do nothing with it', !(await eve.p.getByTestId('gift-show').count()) && !(await eve.p.getByTestId('gift-pass').count())); await eve.close();

  // Bob takes it off his profile, and puts it back
  const mine = bob.p.getByTestId('gift-shelf').first().getByTestId('gift-tile').first(), toggle = bob.p.getByTestId('gift-show'); await mine.click(); await toggle.scrollIntoViewIfNeeded(); await bob.p.waitForTimeout(400); await bob.shot('9-toggle'); await toggle.click(); await bob.p.locator('[data-testid=gift-show][aria-checked=false]').waitFor(); await eve.p.reload(); await eve.p.waitForTimeout(2_500); check('taken off, nobody else sees it', (await peerShelf(eve).getByTestId('gift-tile').count()) === 0); await toggle.click(); await bob.p.locator('[data-testid=gift-show][aria-checked=true]').waitFor(); check('and back', db.rows[0].shown); await bob.close();

  // Bob passes it on to Ana
  await bob.p.getByTestId('gift-card').first().click().catch(() => {}); await bob.close();
  await bob.p.getByTestId('give').click(); const mineTab = bob.p.getByRole('tab', { name: /Mine|Yours|You have/ }); check('what he has can be passed on from the shop', (await mineTab.count()) > 0); await mineTab.first().click(); await bob.p.getByRole('dialog').getByTestId('gift-tile').first().click(); await bob.p.getByTestId('gift-pass').click(); await bob.p.getByRole('button', { name: 'Pass it on to Ana' }).click(); for (let i = 0; i < 60 && db.rows[0].turn !== 1; i++) await bob.p.waitForTimeout(250); check('it is Ana\'s now', db.rows[0].ownerAddress === at(11).toLowerCase() && db.rows[0].giverAddress === at(11).toLowerCase()); await bob.p.waitForTimeout(800); const [passed] = await bob.take(); check('and it travels in the chat', !!passed); await bob.close(); await open(ana, passed); await ana.close();

  // The answer is lost on the way: given once, one message
  lose = true; await ana.p.getByTestId('give').click(); await ana.p.getByTestId('gift-letter').click(); await ana.p.getByTestId('gift-note').fill('See you in Lisbon'); await ana.p.getByTestId('gift-give').click(); await ana.p.getByTestId('gift-give').waitFor({ state: 'detached', timeout: 60_000 }); const lost = await ana.take(); check('an answer lost on the way does not lose the gift', lost.length === 1 && lost[0].includes('Lisbon')); check('and it was given once', db.rows.length === 2); await ana.close(); await open(bob, lost[0]); await bob.close();

  // The message does not go out and the page is closed: the chat offers to send it, without giving another one
  await ana.p.evaluate(() => window.__giftsApi!.refuse(true)); await ana.p.getByTestId('give').click(); await ana.p.getByTestId('gift-owl').click(); await ana.p.getByTestId('gift-give').click(); await ana.p.getByRole('button', { name: 'Send the message again' }).waitFor({ timeout: 60_000 }); await ana.p.reload(); await ana.p.getByTestId('gift-owed').waitFor({ timeout: 60_000 }); await ana.shot('10-owed'); await ana.p.getByRole('button', { name: 'Send it now' }).click(); await ana.p.getByTestId('gift-card').waitFor({ timeout: 30_000 }); const late = await ana.take(); check('a message that did not go out is sent later, and nothing is given twice', late.length === 1 && db.rows.length === 3); await open(bob, late[0]); await bob.close();

  // Three a day
  await ana.p.getByTestId('give').click(); await ana.p.getByTestId('gift-crossing').click(); await ana.p.waitForTimeout(1_500); await ana.p.getByTestId('gift-give').scrollIntoViewIfNeeded(); await ana.p.waitForTimeout(500); await ana.shot('11-daily'); check('after three, it waits for tomorrow', await ana.p.getByTestId('gift-give').isDisabled()); await ana.close();
  // A block says no, and nothing is left behind
  // Opened from the profile instead of the chat: the card in the chat is open too
  await bob.p.getByTestId('give').click(); await bob.p.getByRole('tab', { name: 'Yours' }).click(); await bob.p.getByRole('dialog').getByTestId('gift-tile').first().click(); await bob.p.getByTestId('gift-pass').click(); await bob.p.getByRole('button', { name: 'Pass it on to Ana' }).click(); await bob.p.waitForTimeout(1_500); await bob.close(); await ana.deliver((await bob.take())[0]); const wrapped = ana.p.getByTestId('gift-shelf').first().getByText('A gift for you'); await wrapped.waitFor(); await wrapped.click(); await ana.p.locator('[data-testid=gift-open] [data-state=ready]').waitFor({ timeout: 60_000 }); await ana.p.waitForTimeout(800); await ana.p.locator('[data-testid=gift-open] canvas').click(); await ana.p.getByRole('button', { name: 'Done' }).click({ timeout: 60_000 }); await ana.p.waitForTimeout(1_000); check('opened from the profile, it is open in the chat too', (await ana.p.getByTestId('gifts-harness').getByText('Tap to open it').count()) === 0);
  blocks.add(at(12).toLowerCase()); await bob.p.getByTestId('give').click(); await bob.p.getByTestId('gift-crossing').click(); await bob.p.getByTestId('gift-give').click(); await bob.p.getByRole('alert').first().waitFor({ timeout: 60_000 }); await bob.p.getByRole('alert').first().scrollIntoViewIfNeeded(); await bob.shot('12-blocked'); check('with a block, nothing is given and nothing is sent', db.rows.length === 3 && (await bob.take()).length === 0, await bob.p.getByRole('alert').first().innerText()); await bob.close();

  await bob.p.getByTestId('gift-wallet').scrollIntoViewIfNeeded(); await bob.shot('13-wallet'); await bob.p.getByTestId('gift-wallet').click(); await bob.p.waitForTimeout(1_200); await bob.shot('14-my-gifts'); check('the wallet does not speak of money for them', !/USDC/.test(await bob.p.getByRole('dialog').innerText()));
  check('no errors in the pages', errors.length === 0, errors.slice(0, 5)); await browser.close(); console.log(failed ? `${failed} failed` : 'all good'); process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
