#!/usr/bin/env node
/**
 * The steps that docs/play/README.md §4 gives to whoever reviews the Android app, done to the letter and in English: open the app, create
 * the account with the code, confirm with the screen lock, delete it, and find the way to block, to the optional verification and to delete
 * from Settings. A picture of each, and what the screen says instead when a step is not there.
 *
 *   CODE=the-code OUT=/tmp/steps CHROME=/path/to/chrome PLAYWRIGHT=/path/to/playwright-core node scripts/ui/reviewer-steps.mjs http://localhost:3100
 * The server with HUMAN_GATE_REVIEW set. The screen lock is Chromium's virtual authenticator.
 */
import { mkdirSync } from 'node:fs';

const lib = await import(process.env.PLAYWRIGHT || 'playwright-core');
const { chromium } = lib.chromium ? lib : lib.default;
const base = process.argv[2] || 'http://localhost:3100', out = process.env.OUT || '/tmp/steps', code = process.env.CODE ?? '';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', ...(process.env.ONLY_LOCAL === '0' ? [] : ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'])] });
const ctx = await browser.newContext({
  locale: 'en-US', viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
});
const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
await cdp.send('WebAuthn.enable');
await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });

let n = 0, bad = 0;
const words = async () => (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 260);
async function step(what, act) {
  const id = String(++n).padStart(2, '0'), at = Date.now();
  try { await act(); console.log(`ok   ${id} ${what} (${((Date.now() - at) / 1000).toFixed(1)} s)`); }
  catch (e) { bad += 1; console.log(`FAIL ${id} ${what}: ${String(e?.message ?? e).split('\n')[0].slice(0, 160)}\n       the screen says: ${await words()}`); }
  await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${id}.png` });
}
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).first();

await step('the app opens on two buttons', async () => { await page.goto(`${base}/chat?source=twa`, { waitUntil: 'load' }); await button('Create my account').waitFor({ timeout: 20_000 }); });
await step('«Create my account» brings the check', async () => { await button('Create my account').tap(); await button('I review this app and have a code').waitFor({ timeout: 20_000 }); });
await step('the code goes in the place of the check', async () => {
  await button('I review this app and have a code').tap(); await page.getByRole('textbox', { name: 'Code' }).fill(code); await button('Continue').tap();
  await page.waitForURL((u) => u.pathname === '/chat', { timeout: 60_000 });
});
const signedIn = () => page.evaluate(() => fetch('/api/siwe/session', { credentials: 'include' }).then((r) => r.json()).then((s) => !!s?.address, () => false));
await step('its account can be deleted, and the session ends', async () => {
  if (!await signedIn()) throw new Error('there was no session before deleting it');
  await page.goto(`${base}/account/delete?source=twa`, { waitUntil: 'load' }); await button('Delete my account').tap({ timeout: 20_000 });
  await page.getByRole('dialog').or(page.locator('main')).getByRole('textbox').last().fill('DELETE'); await button('Delete my account').tap();
  await page.getByText('Your account was deleted.').waitFor({ timeout: 30_000 });
  if (await signedIn()) throw new Error('the session still opens');
});
// From here the screens of the test harness: the same components with made-up chats, because this server has no message network. Not here:
// writing to the test account, the communities tab and the menu of a message (their words: test/unit/edition/store-listing.test.ts).
const screen = (id) => page.goto(`${base}/chat?source=twa&e2e=${id}`, { waitUntil: 'load' }).then(() => page.waitForTimeout(3_000));
await step('open the contact: «Block contact»', async () => { await screen('conversation&sheet=contact'); await button('Block contact').scrollIntoViewIfNeeded({ timeout: 8_000 }); });
await step('Settings, «Verified identity»', async () => { await screen('settings'); await button(/Verified identity/).scrollIntoViewIfNeeded({ timeout: 8_000 }); });
await step('Settings, «Profile and devices», «Delete account»', async () => {
  await screen('settings'); await button(/^Profile and devices/).tap({ timeout: 8_000 }); await button(/^Delete account/).scrollIntoViewIfNeeded({ timeout: 8_000 });
});
await browser.close(); console.log(bad ? `${bad} steps are not as the text says` : 'every step is as the text says'); process.exit(bad ? 1 : 0);
