/**
 * One account on three devices, with the real app, the real server and real passkeys (25 Dec 2026). Chromium's virtual
 * authenticator makes and answers the passkeys, PRF included; nothing of ours is played.
 *
 *   computer   creates an account with a passkey, and shows the code to add a phone
 *   phone      opens that code, makes its own passkey and shows the pairing code
 *   computer   shows the same pairing code and confirms: the root of the account travels under P-256 and X-Wing together
 *   phone      opens the SAME account, and opens it again later with its own passkey alone
 *   laptop     shows a QR; the phone's camera is given that picture, reads it and links it: the channel key travels the same way
 *
 * Then the same agreement in Safari's engine (WebKit), which has no virtual passkeys but does all the rest: a computer in it is linked
 * by the phone, and the phone's own session moves to it and links another computer. SAFARI=chromium runs that part without WebKit.
 *
 * It also checks that a stranger's code opens nothing, that "Not me" refuses, and that opening the chat tells no outside server
 * about the account. Everything that is not our server is refused here, so nothing is registered anywhere.
 *
 *   node scripts/ui/device-keys.mjs http://localhost:3100 out     (.github/workflows/device-keys.yml: Postgres, Redis, a build)
 * The server is reached over https, through a certificate made here for the run: WebKit keeps no secure cookie over http.
 * JWT_SECRET is the one of the test server: the script seals the receipt of the human check with it instead of moving a pointer.
 * PLAYWRIGHT=/path/to/playwright-core and CHROME=/path/to/chrome when they are not where Playwright puts them.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { resolve } from 'node:path';
import jsqr from 'jsqr';
import sharp from 'sharp';
const lib = await import(process.env.PLAYWRIGHT || 'playwright');
const { chromium, webkit, devices } = lib.chromium ? lib : lib.default;
const server = new URL(process.argv[2] || 'http://localhost:3100'), out = process.argv[3] || 'device-keys';
mkdirSync(out, { recursive: true });
const [keyFile, certFile] = [`${out}/key.pem`, `${out}/cert.pem`];
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyFile, '-out', certFile, '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' });
const front = https.createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, (req, res) => {
  const up = http.request({ hostname: server.hostname, port: server.port, path: req.url, method: req.method, headers: { ...req.headers, 'x-forwarded-proto': 'https' } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on('error', () => { res.writeHead(502); res.end(); });
  req.pipe(up);
});
const base = `https://localhost:${process.env.HTTPS_PORT || 3443}`;
await new Promise((ok) => front.listen(Number(new URL(base).port), ok));

let failed = 0;
const check = (name, ok, detail = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, detail && !ok ? `(${detail})` : ''); if (!ok) failed++; };
const receipt = () => {
  const mac = (key, text) => createHmac('sha256', key).update(text);
  const body = Buffer.from(JSON.stringify({ id: randomBytes(16).toString('hex'), iat: Date.now(), mode: 'orbit' })).toString('base64url');
  return `${body}.${mac(mac(process.env.JWT_SECRET, 'hl/g8/humangate/rcpt/v1').digest(), body).digest('base64url')}`;
};

const camera = resolve(out, 'camera.y4m');
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`] });
/** What the camera sees from now on: this picture in a hand, nearer and farther, a little turned and a little soft, as any lens gives it. */
async function pointCameraAt(png) {
  const side = 720, frames = [];
  for (let i = 0; i < 16; i++) {
    const size = Math.round(side * (0.62 + 0.02 * i)), seen = await sharp(png).flatten({ background: '#fff' }).resize(size, size).rotate((i % 7) - 3, { background: '#e9e6df' }).toBuffer();
    const card = await sharp({ create: { width: side * 2, height: side * 2, channels: 3, background: '#e9e6df' } }).composite([{ input: seen, gravity: 'centre' }]).png().toBuffer();
    const luma = await sharp(card).extract({ left: side / 2, top: side / 2, width: side, height: side }).blur(0.6 + 0.12 * i).greyscale().raw().toBuffer();
    frames.push(Buffer.from('FRAME\n'), luma, Buffer.alloc((side * side) / 2, 128));
  }
  writeFileSync(camera, Buffer.concat([Buffer.from(`YUV4MPEG2 W${side} H${side} F10:1 Ip A1:1 C420jpeg\n`), ...frames]));
}
const made = [];
async function device(name, options, engine = browser) {
  const ctx = await engine.newContext({ locale: 'en-US', ignoreHTTPSErrors: true, ...options });
  const page = await ctx.newPage(), cdp = engine === browser ? await ctx.newCDPSession(page) : null, outside = [], said = [];
  // For the day it fails: what the page wrote, and what our server refused it.
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) said.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => said.push(`threw ${String(e.message).slice(0, 200)}`));
  page.on('response', (a) => { if (a.status() >= 400 && a.url().startsWith(`${base}/api/auth`)) said.push(`${a.status()} ${new URL(a.url()).pathname}`); });
  page.on('requestfailed', (q) => { if (q.url().startsWith(`${base}/api/auth`)) said.push(`lost ${new URL(q.url()).pathname} ${q.failure()?.errorText ?? ''}`); });
  await cdp?.send('WebAuthn.enable');
  const authenticatorId = (await cdp?.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } }))?.authenticatorId;
  const home = new URL(base).hostname;
  await ctx.route((u) => u.hostname !== home, (r) => { outside.push({ host: new URL(r.request().url()).hostname, body: r.request().postData() || '' }); return r.abort(); });
  const d = {
    ctx, page, outside,
    human: () => ctx.addCookies([{ name: 'hl_human_gate', value: receipt(), url: base, httpOnly: true }]),
    passkeys: async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length,
    account: () => page.evaluate(() => JSON.parse(localStorage.getItem('system_session_v2') || 'null')?.wallet ?? null),
    api: (path, init) => page.evaluate(async ([p, i]) => { const r = await fetch(p, { credentials: 'include', ...(i || {}) }); return { status: r.status, body: await r.json().catch(() => null) }; }, [path, init]),
    tap: (label) => page.getByRole('button', { name: label, exact: true }).first().click(),
    shot: (n) => page.screenshot({ path: `${out}/${name}-${n}.png` }),
    connect: async (hash = '') => { await d.human(); await page.goto(`${base}/connect?e2e=connect${hash}`, { waitUntil: 'load' }); },
    entered: () => page.waitForURL((u) => u.pathname === '/chat', { timeout: 30_000 }),
  };
  made.push({ name, page, said });
  return d;
}
/** The second touch that some browsers ask for, or what comes without it. */
const touch = (d, next) => Promise.race([d.page.getByRole('button', { name: 'One more touch: confirm with Face ID' }).click({ timeout: 30_000 }), next.first().waitFor({ timeout: 30_000 })]).catch(() => {});
const code = (d) => d.page.getByLabel('Pairing code').first().innerText({ timeout: 30_000 });
let safari = null;
const PHONE = { ...devices['iPhone 13'], defaultBrowserType: undefined };

try {
  const computer = await device('computer', { viewport: { width: 1280, height: 900 } });
  await computer.connect();
  await computer.tap('Create my account');
  await computer.entered();
  const account = await computer.account();
  check('a computer creates an account with a passkey', /^0x[0-9a-f]{40}$/.test(account || '') && (await computer.passkeys()) === 1);
  computer.outside.length = 0;
  await computer.page.reload({ waitUntil: 'load' });
  await computer.page.waitForTimeout(9_000);
  const told = computer.outside.filter((r) => r.body.toLowerCase().includes(account.slice(2)) && !/(^|\.)xmtp\.network$/.test(r.host));
  check('opening the chat gives its address to nobody but the message network', told.length === 0, [...new Set(told.map((r) => r.host))].join(' '));
  const reown = computer.outside.filter((r) => /walletconnect|web3modal|reown/.test(r.host));
  check('and does not start the wallet library', reown.length === 0, [...new Set(reown.map((r) => r.host))].join(' '));
  check('and never says that a wallet was lost', !/wallet connection lost/i.test(await computer.page.locator('body').innerText()));

  const invite = async () => { const r = await computer.api('/api/auth/device-key/invite', { method: 'POST' }); return `#link=${r.body.id}.${r.body.secret}`; };
  const phone = await device('phone', PHONE);
  await phone.connect(await invite());
  // The connection fails right after Face ID: trying again must use the passkey just made, not make a second one.
  const cut = '**/api/auth/device-key/request';
  await phone.page.route(cut, (r) => r.abort());
  await phone.tap('Create a passkey with Face ID');
  await touch(phone, phone.page.getByRole('button', { name: 'Try again' }));
  await phone.page.unroute(cut);
  await phone.tap('Try again');
  const onPhone = await code(phone);
  check('a lost connection does not cost a second passkey', (await phone.passkeys()) === 1);
  await phone.shot('1-code');
  await computer.page.getByTestId('devkey-approve').waitFor({ timeout: 40_000 });
  const onComputer = await code(computer);
  await computer.shot('1-approve');
  check('both screens show the same pairing code', /^[0-9A-Z]{5}-[0-9A-Z]{5}$/.test(onPhone) && onPhone === onComputer, `${onPhone} ${onComputer}`);
  const [answer] = await Promise.all([computer.page.waitForRequest((r) => r.url().endsWith('/api/auth/device-key/approve'), { timeout: 30_000 }), computer.tap('Confirm with your passkey')]);
  const sent = JSON.parse(answer.postData());
  check('the answer is sealed under both agreements, and only that', sent.v === 2 && sent.enc.length === 1580 && !('epk' in sent));
  await phone.entered();
  check('the phone opens the same account', (await phone.account()) === account, String(await phone.account()));
  await phone.page.waitForTimeout(1_500);

  await phone.page.evaluate(() => localStorage.removeItem('system_session_v2'));
  await phone.ctx.clearCookies();
  await phone.connect();
  await phone.page.getByRole('button', { name: 'Open my account', exact: true }).first().click();
  await phone.entered();
  check('later the phone opens it alone, with its own passkey', (await phone.account()) === account && (await phone.passkeys()) === 1);

  const stranger = await device('stranger', PHONE);
  await stranger.connect(await invite());
  await stranger.tap('Create a passkey with Face ID');
  await touch(stranger, stranger.page.getByLabel('Pairing code'));
  await code(stranger);
  await computer.page.getByTestId('devkey-approve').waitFor({ timeout: 40_000 });
  await computer.page.getByRole('button', { name: 'Not me' }).last().click();
  await stranger.page.getByText('The request was declined on your other device.').waitFor({ timeout: 20_000 });
  check('"Not me" refuses, and the other phone opens nothing', (await stranger.account()) === null);
  const used = await device('late', PHONE);
  await used.connect('#link=dki-' + '0'.repeat(32) + '.' + 'A'.repeat(43));
  await used.tap('Create a passkey with Face ID');
  await touch(used, used.page.getByTestId('link-code-spent'));
  await used.page.getByTestId('link-code-spent').waitFor({ timeout: 20_000 });
  check('a code that nobody made says so', true);

  /** A computer showing its QR, in this engine. */
  const showsQr = async (name, engine) => {
    const d = await device(name, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }, engine);
    await d.human();
    const [made] = await Promise.all([d.page.waitForResponse((r) => r.url().endsWith('/api/auth/qr-init'), { timeout: 60_000 }), d.page.goto(`${base}/connect?link=1&e2e=connect`, { waitUntil: 'load' })]);
    check(`${name}: its one-time key is accepted (P-256 and X-Wing, ${JSON.parse(made.request().postData()).pub.length} characters)`, made.ok(), String(made.status()));
    await d.page.waitForTimeout(1_500);
    return Object.assign(d, { qr: await d.page.screenshot({ path: `${out}/${name}-qr.png`, clip: { x: 140, y: 205, width: 320, height: 320 } }) });
  };
  /** The phone, in this engine, says yes to the computer it has just read. */
  const linksIt = async (from, to, name) => {
    await from.page.getByRole('heading', { name: 'Link this computer?' }).waitFor({ timeout: 40_000 });
    const [asked] = await Promise.all([from.page.waitForRequest((r) => r.url().endsWith('/api/auth/qr-mobile-link'), { timeout: 30_000 }), from.tap('Link this computer')]);
    const link = JSON.parse(asked.postData());
    check(`${name}: the answer is sealed under both agreements`, link.v === 2 && link.enc.length === 1580 && link.commit.length === 43);
    await to.entered();
    check(`${name}: the computer opens the same account`, (await to.account()) === account);
    check(`${name}: and has the channel of the phone, which only the two know`, await to.page.evaluate(() => Object.values(localStorage).some((v) => /"key":"[A-Za-z0-9+/=_-]{40,}"/.test(v))));
  };
  const laptop = await showsQr('laptop', browser);
  await pointCameraAt(laptop.qr);
  await phone.ctx.grantPermissions(['camera'], { origin: base });
  await phone.page.goto(`${base}/scan`, { waitUntil: 'load' });
  await linksIt(phone, laptop, 'the camera reads the QR');

  safari = process.env.SAFARI === 'chromium' ? await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] }) : await webkit.launch();
  {
    const read = async (png) => { for (const [w, soft] of [[480, 1.2], [640, 1.2], [720, 1.4], [900, 0.6], [560, 1]]) { const { data, info } = await sharp(png).resize(w, w).flatten({ background: '#fff' }).blur(soft).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const c = (jsqr.default ?? jsqr)(new Uint8ClampedArray(data), info.width, info.height); if (c?.data) return new URL(c.data).search; } throw new Error('the QR cannot be read'); };
    // From here the phones open the link of the code, as when the phone's own camera reads it.
    const mac = await showsQr('a Mac with Safari', safari);
    // The phone is not signed in when it reads the code: it opens its account and goes on with that code.
    await phone.page.evaluate(() => localStorage.removeItem('system_session_v2'));
    await phone.ctx.clearCookies();
    await phone.human();
    await phone.page.goto(`${base}/connect${await read(mac.qr)}`, { waitUntil: 'load' });
    await phone.page.waitForURL((u) => u.pathname === '/connect' && u.searchParams.has('returnUrl'), { timeout: 40_000 });
    await phone.page.goto(`${phone.page.url()}&e2e=connect`, { waitUntil: 'load' });
    await phone.page.getByRole('button', { name: 'Open my account', exact: true }).first().click({ timeout: 30_000 });
    await linksIt(phone, mac, 'Safari opens what Chrome sealed');
    const iphone = await device('iphone', { ...PHONE, storageState: await phone.ctx.storageState() }, safari);
    const pc = await showsQr('another PC', browser);
    // The server signs the PC in, and its answer is lost on the way back.
    let lost = false;
    await pc.page.route('**/api/auth/qr-hydrate', async (q) => { if (lost) return q.continue(); lost = true; await q.fetch(); return q.abort(); });
    await iphone.page.goto(`${base}/connect${await read(pc.qr)}`, { waitUntil: 'load' });
    await linksIt(iphone, pc, 'Chrome opens what Safari sealed');
    check('and a lost answer did not turn that into a failure', lost);
  }
  const list = await phone.api('/api/auth/link?devices=1');
  check('the phone lists the three, to unlink them whenever it wants', list.body?.devices?.length === 3, JSON.stringify(list.body));
} catch (e) {
  check(String(e?.message || e).split('\n')[0], false);
  for (const { name, page, said } of made) {
    console.log(`   ${name}:`, page.url(), '|', (await page.locator('body').innerText({ timeout: 3_000 }).catch(() => '')).replace(/\s+/g, ' ').slice(0, 260));
    for (const line of said.slice(-14)) console.log('      ', line);
    await page.screenshot({ path: `${out}/end-${name}.png` }).catch(() => {});
  }
}
await safari?.close();
await browser.close();
front.close();
process.exit(failed ? 1 : 0);
