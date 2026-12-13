// scripts/ui/ethereum-access.mjs: entering with an Ethereum wallet, without ZKPassport, in Chromium.
//   node scripts/ui/ethereum-access.mjs <baseUrl> <outDir>
// Needs a production build for Aztec Alpha and a database (.github/workflows/ethereum-access.yml). The browser gets a
// MetaMask-like provider backed by an Ethereum key made here for this run: no extension, no funds, nothing sent.
//
// Flow (since 8 Dec 2026, chat open until 31 Dec): /connect offers "Enter with an Ethereum wallet" -> /wallet signed out ->
// /connect?wallet=1&redirect=/wallet -> MetaMask -> the sign-in message -> /wallet, not verified -> the chat opens without
// asking for ZKPassport while the access is open -> back to /wallet -> confirm the cUSDC notice -> open the private wallet.
// 13 Dec 2026: updated from the pre-8-Dec flow (landing on /wallet, chat refused), which failed on every branch.
// A new account has no Fee Juice, so the wallet stops at that step: its keys, storage and node connection worked.
import { chromium } from 'playwright';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:3100';
const out = process.argv[3] || 'ethereum-access';
fs.mkdirSync(out, { recursive: true });

const steps = [];
let failed = false;
const check = (name, ok, detail = '') => {
  steps.push({ name, ok, detail });
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

const account = privateKeyToAccount(generatePrivateKey());
const asked = [];
const signed = { messages: [], typed: [] };
// Like MetaMask: no account until the person approves the connection.
let granted = false;
async function walletRequest({ method, params = [] }) {
  asked.push(method);
  switch (method) {
    case 'eth_chainId': return '0x1';
    case 'net_version': return '1';
    case 'eth_accounts': return granted ? [account.address] : [];
    case 'eth_requestAccounts': granted = true; return [account.address];
    case 'wallet_requestPermissions': granted = true; // falls through
    case 'wallet_getPermissions': return !granted ? [] : [{ parentCapability: 'eth_accounts', caveats: [{ type: 'restrictReturnedAccounts', value: [account.address] }] }];
    case 'wallet_revokePermissions':
    case 'wallet_switchEthereumChain': return null;
    case 'personal_sign': {
      const text = Buffer.from(String(params[0]).slice(2), 'hex').toString('utf8');
      signed.messages.push(text);
      return account.signMessage({ message: text });
    }
    case 'eth_signTypedData_v4': {
      const td = JSON.parse(params[1]);
      signed.typed.push(td);
      const { EIP712Domain: _d, ...types } = td.types;
      return account.signTypedData({ ...td, types });
    }
    default: return { __error: { code: 4200, message: `Not supported in this test: ${method}` } };
  }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, locale: 'en-US' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
const sent = [];
page.on('request', (r) => { if (/_sendTx"|eth_sendRawTransaction/.test(r.postData() || '')) sent.push(r.url()); });

try {
  await page.exposeFunction('__testWallet', walletRequest);
  await page.addInitScript(() => {
    const listeners = {};
    const provider = {
      isMetaMask: true,
      request: async (a) => {
        const r = await window.__testWallet(a);
        if (r && r.__error) throw Object.assign(new Error(r.__error.message), { code: r.__error.code });
        return r;
      },
      on: (e, f) => { (listeners[e] ??= []).push(f); return provider; },
      removeListener: (e, f) => { listeners[e] = (listeners[e] ?? []).filter((x) => x !== f); return provider; },
    };
    window.ethereum = provider;
    const info = Object.freeze({ uuid: '8e7c0a52-3c0b-4f0c-9d53-0d9b0a5e7c11', name: 'MetaMask', icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', rdns: 'io.metamask' });
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }));
    window.addEventListener('eip6963:requestProvider', announce);
    announce();
  });

  // The account is a cUSDC beta member that has not confirmed the notice, as an old account may be.
  execFileSync('psql', [process.env.DATABASE_URL, '-c', `INSERT INTO "CusdcBetaMember" ("walletAddress","inviteId") VALUES ('${account.address.toLowerCase()}','e2e-${Date.now()}')`], { stdio: 'inherit' });

  await page.goto(`${base}/connect`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const entry = page.getByRole('button', { name: /Enter with an Ethereum wallet/ });
  await entry.waitFor({ timeout: 60000 });
  await page.screenshot({ path: path.join(out, '1-connect.png') });
  check('/connect offers the Ethereum wallet and asks the wallet for nothing yet', signed.messages.length === 0);
  // The entry itself now lands where everyone lands; the private wallet is reached through /wallet.
  await page.goto(`${base}/wallet`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForURL(/\/connect\?.*wallet=1/, { timeout: 30000 });
  await page.getByRole('heading', { name: 'Enter with your Ethereum wallet' }).waitFor({ timeout: 30000 });
  await page.screenshot({ path: path.join(out, '2-wallets.png') });
  await page.getByRole('button', { name: /^MetaMask/ }).click();
  await page.waitForURL((u) => u.pathname === '/wallet', { timeout: 60000 });
  check('MetaMask signs in and the account lands on /wallet', signed.messages.length === 1 && signed.messages[0].includes(account.address), `${signed.messages.length} message`);

  const wallet = page.getByTestId('ethereum-wallet-page');
  await wallet.waitFor({ timeout: 60000 });
  await wallet.getByText('Not verified').waitFor({ timeout: 30000 });
  check('it says that the account is not verified', true);
  check('it shows the account of the session', (await wallet.innerText()).toLowerCase().includes(account.address.slice(0, 8).toLowerCase()));

  const chat = await ctx.request.get(`${base}/chat`, { maxRedirects: 0 });
  check('while the access is open the chat does not ask for ZKPassport', !/verify=1/.test(chat.headers().location || ''), `${chat.status()} ${chat.headers().location}`);
  const api = await ctx.request.get(`${base}/api/aztec/passkeys?network=mainnet`, { maxRedirects: 0 });
  check('nor do the APIs', api.status() !== 403, String(api.status()));

  await page.goto(`${base}/chat`, { waitUntil: 'domcontentloaded' });
  await page.screenshot({ path: path.join(out, '3-chat.png') });
  await page.goto(`${base}/wallet`, { waitUntil: 'domcontentloaded' });
  await page.waitForURL((u) => u.pathname === '/wallet', { timeout: 30000 });
  await wallet.waitFor({ timeout: 60000 });
  check('the private wallet opens again from the chat', true);

  const box = wallet.getByRole('checkbox');
  await box.waitFor({ timeout: 30000 });
  await box.check();
  await wallet.getByRole('button', { name: 'Confirm', exact: true }).click();
  await box.waitFor({ state: 'detached', timeout: 30000 });
  const status = await (await ctx.request.get(`${base}/api/beta/cusdc/status`)).json();
  check('the member confirms the cUSDC notice here and may send cUSDC', status.access === true && status.visibility === 'send', JSON.stringify({ access: status.access, visibility: status.visibility, reasons: status.accessReasons }));

  const openButton = wallet.getByRole('button', { name: 'Open private wallet', exact: true });
  await openButton.waitFor({ timeout: 60000 });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Open private wallet' && !b.disabled), null, { timeout: 60000 });
  await openButton.click();
  const fee = wallet.getByText('AZTEC to add as Fee Juice');
  await fee.waitFor({ timeout: 300000 });
  await page.screenshot({ path: path.join(out, '4-private-wallet.png') });
  const td = signed.typed.at(-1);

  // The fee link of another account, opened by this unverified one: it must reach the payment, with this wallet ready.
  const to = `0x${'0'.repeat(62)}0a`;
  await page.goto(`${base}/fees?to=${to}&h=0x${'0'.repeat(62)}0b`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: "Pay a contact's network fees" }).waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: /^Pay 10 AZTEC of fees/ }).waitFor({ timeout: 60000 });
  await page.waitForTimeout(4000); // the page gates run 1.5 s after load: it must still be here after them
  check('it can open a fee link and pay for another account', new URL(page.url()).pathname === '/fees' && (await page.getByText(to).count()) === 1, page.url().slice(0, 60));
  await page.screenshot({ path: path.join(out, '5-fees.png') });
  check('the private wallet opens with MetaMask, on Aztec Alpha, up to the Fee Juice step', signed.typed.length === 1 && td?.message?.network === 'Aztec Alpha (Ethereum mainnet). Real funds.', `${signed.typed.length} signature`);
  check('nothing was sent to Aztec or Ethereum', sent.length === 0, String(sent.length));
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('flow completed', false, String(e?.message || e).slice(0, 400));
  console.log('url', page.url(), 'asked', [...new Set(asked)].join(' '));
  console.log((await page.locator('body').innerText().catch(() => '')).slice(0, 2500));
  await page.screenshot({ path: path.join(out, 'failed.png') }).catch(() => {});
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(steps, null, 2));
if (failed) {
  console.error('ethereum access: FAILED');
  process.exit(1);
}
console.log(`ethereum access: ${steps.length} checks passed`);
