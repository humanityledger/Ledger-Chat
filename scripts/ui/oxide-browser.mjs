// scripts/ui/oxide-browser.mjs: Oxide in Chromium, with a live enclave and no funds.
//   node scripts/ui/oxide-browser.mjs <baseUrl> <outDir>
// Needs a build with NEXT_PUBLIC_E2E_HARNESS=1 and NEXT_PUBLIC_AZTEC_NETWORK=alpha (it serves
// /chat?e2e=oxide, components/chat/e2e/OxideHarness.tsx). The page makes a payment of zero, has it signed by a
// live enclave, proves it and asks the Aztec node whether it is valid. Nothing is sent. Then OxideCard must
// show a balance read from Aztec.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:3100';
const out = process.argv[3] || 'oxide-browser';
fs.mkdirSync(out, { recursive: true });

const steps = [];
let failed = false;
const check = (name, ok, detail = '') => {
  steps.push({ name, ok, detail });
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

const browser = await chromium.launch();
let state = null, lastPage = null;
try {
  const page = await (await browser.newContext({ viewport: { width: 520, height: 900 } })).newPage();
  lastPage = page;
  const errors = [];
  const toEnclave = [];
  const sent = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => m.type() === 'error' && console.log(`  console: ${m.text().slice(0, 240)}`));
  page.on('request', (r) => {
    if (r.url().includes('oxide.zk.money') && r.method() === 'POST') toEnclave.push(r.url());
    if (/_sendTx"/.test(r.postData() || '')) sent.push(r.url());
  });
  // This server has no database, so a minute after opening the app says that it is under maintenance, over everything, as it should
  // (components/status/MaintenanceGate.tsx). On a slow machine the proof takes longer than that, and the button could not be pressed.
  await page.route('**/api/status/summary*', (r) => r.fulfill({ json: { maintenance: { on: false, reason: null } } }));
  await page.goto(`${base}/chat?e2e=oxide`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('[data-testid="oxide-harness"]', { timeout: 60000 });
  const end = Date.now() + 15 * 60_000;
  let shown = '';
  while (Date.now() < end) {
    state = await page.evaluate(() => window.__oxide ?? null);
    const now = Object.keys(state?.report?.ms ?? {}).join(' ');
    if (now !== shown) console.log(`  ${(shown = now)}`);
    if (state?.done) break;
    await page.waitForTimeout(1000);
  }
  const r = state?.report ?? {};
  check('the page finished', state?.done === true && !state.error, state?.error ?? '');
  check('a live enclave signed both notes, checked in the browser', r.notes === 2 && r.signaturesVerified === 2, r.tee);
  check('the proof was made in the browser', r.proved === true, `${r.ms?.prove} ms, cross-origin isolated: ${state?.isolated}`);
  check('the Aztec node finds the transaction valid', r.nodeVerdict?.result === 'valid', JSON.stringify(r.nodeVerdict));
  check('the browser spoke to the enclaves itself', toEnclave.length >= 2, `${toEnclave.length} requests`);
  check('nothing was sent to Aztec', sent.length === 0, `${sent.length}`);

  const card = page.getByTestId('oxide-card');
  await card.waitFor({ timeout: 30000 });
  await card.getByText('Nothing here yet.', { exact: false }).waitFor({ timeout: 120000 });
  check('the card shows the balance read from Aztec', true);
  check('with nothing to spend there is no Send button', (await card.getByRole('button', { name: 'Send', exact: true }).count()) === 0);
  await page.screenshot({ path: path.join(out, 'oxide-card.png'), fullPage: true });

  // The way in from Ethereum: the consent first, then the form, which asks for an Ethereum wallet.
  check('the card read its deposits on Ethereum without an error', (await card.getByText('could not be read', { exact: false }).count()) === 0);
  await card.getByRole('button', { name: 'Add DAI from Ethereum' }).click();
  await card.getByRole('button', { name: 'Continue', exact: true }).click();
  const form = card.getByTestId('oxide-deposit');
  await form.waitFor({ timeout: 10000 });
  check('the deposit form opens after the consent, and asks for a wallet', (await form.getByRole('button', { name: 'Connect an Ethereum wallet' }).count()) === 1);
  await page.screenshot({ path: path.join(out, 'oxide-deposit.png'), fullPage: true });
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  // The whole of what the driver waited for, and what is under the pointer: with 300 letters it could not be told why (26 Dec 2026).
  check('flow completed', false, String(e?.message || e).slice(0, 3000));
  console.log(await Promise.race([new Promise((ok) => setTimeout(ok, 15000, 'the page does not answer')), lastPage?.evaluate(async () => {
    const b = [...document.querySelectorAll('[data-testid="oxide-card"] button')].find((x) => /Add DAI/.test(x.textContent)), r = b?.getBoundingClientRect(), over = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    let frames = 0; const from = performance.now(); while (performance.now() - from < 2000) { await new Promise((ok) => requestAnimationFrame(ok)); frames += 1; }
    return JSON.stringify({ button: r, disabled: b?.disabled, over: over?.outerHTML?.slice(0, 300), frames, screen: [innerWidth, innerHeight, scrollY] });
  }).catch((x) => String(x))]));
  await lastPage?.screenshot({ path: path.join(out, 'when-it-failed.png') }).catch(() => {});
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ steps, state }, null, 2));
console.log(JSON.stringify(state, null, 2));
if (failed) {
  console.error('oxide in a browser: FAILED');
  process.exit(1);
}
console.log(`oxide in a browser: ${steps.length} checks passed`);
