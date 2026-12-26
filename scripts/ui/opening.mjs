#!/usr/bin/env node
/**
 * How long until somebody can do something (block A1, 26 Dec 2026): a new person (from opening the page to its buttons, and from the button to
 * the chat) and a person who is already in, on a 300 kbps link, on a processor six times slower, and on a normal computer. Real app, server
 * and passkey (the test build, which skips the human check); the message network is not there, so «the chat» is the first screen of the chat, not the first message.
 *
 *   JWT_SECRET=… CHROME=… PLAYWRIGHT=… [OUT=dir] node scripts/ui/opening.mjs http://localhost:3100 [slow,cpu,normal]
 */
import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const lib = await import(process.env.PLAYWRIGHT || 'playwright-core');
const { chromium } = lib.chromium ? lib : lib.default;
const server = new URL(process.argv[2] || 'http://localhost:3100'), only = (process.argv[3] || 'normal,cpu,slow').split(',');
const out = process.env.OUT;
if (out) mkdirSync(out, { recursive: true });
// Straight to the server: a page behind a certificate made here keeps no files, and coming back is half of the question. Chrome keeps a
// secure cookie for localhost.
const base = server.origin;
const mac = (k, text) => createHmac('sha256', k).update(text);
const receipt = () => { const body = Buffer.from(JSON.stringify({ id: randomBytes(16).toString('hex'), iat: Date.now(), mode: 'orbit' })).toString('base64url'); return `${body}.${mac(mac(process.env.JWT_SECRET, 'hl/g8/humangate/rcpt/v1').digest(), body).digest('base64url')}`; };
const WAYS = {
  normal: { name: 'normal computer' },
  cpu: { name: 'processor x6 slower, 10 Mbps', cpu: 6, kbps: 10_000, ms: 40 },
  slow: { name: '300 kbps', kbps: 300, ms: 150 },
};
const seconds = (ms) => (ms === null ? '   –  ' : `${(ms / 1000).toFixed(1).padStart(5)} s`);

// Nothing outside is reached. Not by stopping requests one by one: that turns the browser's own cache off.
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] });
for (const id of only) {
  const way = WAYS[id], ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addCookies([{ name: 'hl_human_gate', value: receipt(), url: base, httpOnly: true }]);
  const open = async () => {
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); let bytes = 0;
    await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
    if (way.kbps) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: way.ms, downloadThroughput: way.kbps * 125, uploadThroughput: way.kbps * 125 });
    if (way.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: way.cpu });
    return { page, cdp, bytes: () => `${(bytes / 1e6).toFixed(2)} MB` };
  };
  const shot = (page, n) => (out ? page.screenshot({ path: join(out, `${id}-${n}.png`) }).catch(() => {}) : null);
  const until = async (from, wait) => { try { await wait; return Date.now() - from; } catch { return null; } };

  // Somebody new.
  const a = await open();
  await a.cdp.send('WebAuthn.enable');
  await a.cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const create = a.page.getByRole('button', { name: 'Create my account', exact: true }).first();
  let t = Date.now(); void a.page.goto(`${base}/connect?e2e=connect`, { timeout: 240_000, waitUntil: 'commit' }).catch(() => {});
  const seen = await until(t, create.waitFor({ timeout: 240_000 })); await shot(a.page, 'buttons'); const first = a.bytes();
  // As a person does: press, and press again when nothing happens. A press is lost if the button does not even look pressed.
  t = Date.now(); let lost = 0, over = false;
  const arrived = until(t, a.page.waitForURL((u) => u.pathname === '/chat', { timeout: 280_000 })).then((ms) => { over = true; return ms; });
  while (!over) {
    if (!await create.isVisible().catch(() => false)) break;
    // On a slow processor the driver itself can take longer than this to press: that is no press.
    const did = await create.click({ timeout: 10_000, noWaitAfter: true }).then(() => true, () => false);
    if (!did) continue;
    await a.page.waitForTimeout(1_500).catch(() => {});
    if (over || !await create.isVisible().catch(() => false) || await create.isDisabled().catch(() => true)) break;
    lost += 1;
  }
  const counted = Date.now() - t; await shot(a.page, 'pressed');
  const chat = await arrived, entered = a.bytes();
  // The chat's own first screen (here, without the network, the one that says so or that opens it).
  const drawn = await until(t, a.page.locator('#hl-session-title, section[aria-labelledby="hl-session-title"], [data-testid="chat-list"]').first().waitFor({ timeout: 120_000 })); await shot(a.page, 'chat');
  console.log(`${way.name.padEnd(30)} buttons ${seconds(seen)} (${first})   presses lost ${lost} (${seconds(lost ? counted : 0)}), press to chat page ${seconds(chat)} (${entered}), chat drawn ${seconds(drawn)}`);
  // The same person comes back: the files are kept, the session is open.
  const b = await open(); await a.page.close(); t = Date.now(); void b.page.goto(`${base}/chat`, { timeout: 240_000, waitUntil: 'commit' }).catch(() => {});
  // Both at once: the first of them may be gone when the second is there.
  const chatThere = until(t, b.page.locator('section[aria-labelledby="hl-session-title"], [data-testid="chat-list"]').first().waitFor({ timeout: 240_000 }));
  const mark = await until(t, b.page.locator('.hl-boot:visible, [data-testid="chat-still"]:visible').first().waitFor({ timeout: 60_000 })); await shot(b.page, 'back-first');
  const back = await chatThere; await shot(b.page, 'back-chat');
  console.log(`${''.padEnd(30)} coming back: first paint ${seconds(mark)}, chat drawn ${seconds(back)} (${b.bytes()})`);
  await ctx.close();
}
await browser.close(); process.exit(0);
