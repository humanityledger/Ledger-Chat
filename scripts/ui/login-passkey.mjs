/**
 * The first sign-in screen with a real passkey (22 Dec 2026, prompt v8 phase C): Chromium's virtual
 * authenticator makes and answers it, PRF included; only the server is played.
 *
 *   NEXT_PUBLIC_E2E_HARNESS=1 NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on NEXT_PUBLIC_HUMAN_GATE=1 npx next build
 *   npx next start -p 3100 &   node scripts/ui/login-passkey.mjs http://localhost:3100
 *
 * Checks: two buttons and the rest closed; no passkey here says what to do; an account made while the
 * connection fails keeps its one passkey when tried again; coming back opens the same account.
 * Playwright is not a dependency of the app: PLAYWRIGHT=/path/to/playwright-core, CHROME=/path/to/chrome.
 */
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const base = process.argv[2] || 'http://localhost:3100', url = `${base}/connect?e2e=connect`;
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
const page = await context.newPage(), cdp = await context.newCDPSession(page);
await cdp.send('WebAuthn.enable');
const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });
const passkeys = async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length;
let up = false, failed = 0;
const signed = [];
await page.route('**/api/siwe/nonce', (r) => (up ? r.fulfill({ body: 'abcdefgh12345678' }) : r.abort()));
await page.route('**/api/siwe/verify', (r) => { signed.push(JSON.parse(r.request().postData()).message.match(/0x[0-9a-fA-F]{40}/)[0]); return r.fulfill({ json: { ok: true } }); });
await page.route('**/api/auth/device-key/record**', (r) => r.fulfill({ status: 404, json: {} }));
await page.route('**/api/personhood/claim', (r) => r.fulfill({ status: 404, json: {} }));
const check = (name, ok) => { console.log(ok ? 'ok  ' : 'FAIL', name); if (!ok) failed++; };
const open = async () => { await page.goto(url, { waitUntil: 'load' }); await page.locator('[data-testid=chat-first] button').first().waitFor(); await page.waitForTimeout(1500); };
const buttons = () => page.locator('[data-testid=chat-first] button').allInnerTexts();
const tap = async (name) => { await page.getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(2500); };

await open();
check('a first visit: two buttons', (await buttons()).join('|') === 'Create my account|I already have an account');
check('everything else is closed', await page.locator('[data-testid=other-ways]').evaluate((d) => !d.open));
await tap('I already have an account');
check('no passkey here: it says what to do', await page.locator('[data-testid=signin-miss]').isVisible());
await tap('Create my account');
check('without a connection the passkey is kept', (await passkeys()) === 1 && signed.length === 0);
up = true;
await page.locator('[data-testid=chat-first] button').first().click(); await page.waitForTimeout(3000);
check('trying again uses that same passkey and enters', (await passkeys()) === 1 && signed.length === 1 && page.url().endsWith('/chat'));
await page.evaluate(() => localStorage.removeItem('system_session_v2'));
await open();
check('on return, opening the account comes first', (await buttons()).join('|') === 'Open my account|Create another account');
await tap('Open my account');
check('and it is the same account', signed.length === 2 && signed[0] === signed[1]);
await browser.close();
process.exit(failed ? 1 : 0);
