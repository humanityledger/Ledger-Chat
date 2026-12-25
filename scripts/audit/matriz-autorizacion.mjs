#!/usr/bin/env node
/**
 * Authorization matrix: who can read or change what belongs to someone else.
 *
 *   TARGET=http://localhost:3210 DATABASE_URL=postgresql://postgres@127.0.0.1:5544/hl node scripts/audit/matriz-autorizacion.mjs
 *
 * With JWT_SECRET of that server when it asks for the human check before signing in, and its REDIS_URL so no limit hides an answer.
 *
 * Against a LOCAL copy of the app only (it refuses any other host). Ana creates one object of each kind; every
 * route and method is then called by Bruno (a stranger), Eva (suspended) and nobody, with Ana's address and ids
 * in the path, the query and the body. Two checks that do not depend on the status code:
 *   - reading: a private text of Ana's (it carries a marker) never appears in an answer;
 *   - writing: no row of hers in the database changes or disappears.
 * Exit code 1 when either fails, or when a control fails: Ana herself must see her marker.
 */
import { execFileSync, execSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(path.resolve('package.json'));
const { SiweMessage } = require('siwe');
const { generatePrivateKey, privateKeyToAccount } = require('viem/accounts');
const TARGET = process.env.TARGET ?? 'http://localhost:3210';
const DB = process.env.DATABASE_URL ?? '';
for (const u of [TARGET, DB]) if (!['localhost', '127.0.0.1'].includes(URL.canParse(u) ? new URL(u).hostname : '')) throw new Error('Local targets only: set TARGET and DATABASE_URL.');
const sql = (q) => execFileSync('psql', [DB, '-Atc', q], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();

let ip = 0;
/** A 429 says nothing about who may do what: the limits are lifted and the call is made again. REDIS_URL is the test server's. */
async function call(jar, url, o) {
  const r = await once(jar, url, o);
  if (r.status !== 429) return r;
  if (['localhost', '127.0.0.1'].includes(URL.canParse(process.env.REDIS_URL ?? '') ? new URL(process.env.REDIS_URL).hostname : '')) execFileSync('redis-cli', ['-u', process.env.REDIS_URL, 'EVAL', "for _,k in ipairs(redis.call('KEYS','*rl:*')) do redis.call('DEL',k) end for _,k in ipairs(redis.call('KEYS','community-*')) do redis.call('DEL',k) end", '0'], { stdio: 'ignore' });
  if (/Please try again later/.test(r.text)) await new Promise((k) => setTimeout(k, 61_000)); // the one of middleware.ts, kept by the process
  return once(jar, url, o);
}
async function once(jar, url, { method = 'GET', body } = {}) {
  ip++;
  const r = await fetch(TARGET + url, {
    method, redirect: 'manual', signal: AbortSignal.timeout(15_000),
    headers: { connection: 'close', origin: TARGET, 'sec-fetch-site': 'same-origin', 'x-forwarded-for': `10.${(ip >> 16) & 255}.${(ip >> 8) & 255}.${ip & 255}`, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, text: await r.text(), cookies: r.headers.getSetCookie() };
}
/** The receipt of the human check, sealed with the JWT_SECRET of the test server, as scripts/ui/device-keys.mjs does. Empty without it. */
function receipt() {
  if (!process.env.JWT_SECRET) return [];
  const body = Buffer.from(JSON.stringify({ id: randomBytes(16).toString('hex'), iat: Date.now(), mode: 'orbit' })).toString('base64url');
  const key = createHmac('sha256', process.env.JWT_SECRET).update('hl/g8/humangate/rcpt/v1').digest();
  return [['hl_human_gate', `${body}.${createHmac('sha256', key).update(body).digest('base64url')}`]];
}
async function person() {
  const account = privateKeyToAccount(generatePrivateKey());
  const jar = new Map(receipt());
  const keep = (r) => { for (const c of r.cookies) { const kv = c.split(';')[0]; const i = kv.indexOf('='); if (kv.slice(i + 1)) jar.set(kv.slice(0, i), kv.slice(i + 1)); else jar.delete(kv.slice(0, i)); } return r; };
  const n = keep(await call(jar, '/api/siwe/nonce')).text;
  const nonce = n.startsWith('{') ? JSON.parse(n).nonce : n;
  const message = new SiweMessage({ domain: new URL(TARGET).host, address: account.address, statement: 'Sign in to Ledger Chat.', uri: TARGET, version: '1', chainId: 1, nonce }).prepareMessage();
  const v = keep(await call(jar, '/api/siwe/verify', { method: 'POST', body: { message, signature: await account.signMessage({ message }) } }));
  if (v.status !== 200) throw new Error(`sign-in failed: ${v.status} ${v.text.slice(0, 100)}`);
  return { address: account.address.toLowerCase(), jar };
}

const MARK = `marca${Date.now().toString(36)}`;
const [ana, bruno, eva, carla] = [await person(), await person(), await person(), await person()];
const seeds = [];
async function seed(name, method, url, body) {
  const r = await call(ana.jar, url, { method, body });
  let json = null; try { json = JSON.parse(r.text); } catch { /* not JSON */ }
  seeds.push([name, r.status, r.status < 300 ? '' : r.text.slice(0, 90)]);
  return json;
}
await seed('profile', 'PUT', '/api/user/profile', { walletAddress: ana.address, theme: 'light' });
await seed('settings', 'PATCH', '/api/user/settings', { nota: `${MARK}-ajustes` });
await seed('wallets', 'POST', '/api/wallets/sync', { wallets: [{ address: carla.address, label: `${MARK}-cartera` }] });
await seed('contacts', 'POST', '/api/chat/contacts', { peers: [carla.address] });
await seed('request', 'POST', '/api/chat/contacts/request', { toAddress: carla.address });
await seed('username', 'PUT', '/api/chat/username', { username: `ana${Date.now().toString(36).slice(-6)}` });
await seed('push', 'POST', '/api/push/subscribe', { subscription: { endpoint: `https://push.example/${MARK}`, keys: { p256dh: 'p'.repeat(40), auth: 'a'.repeat(20) } } });
await seed('block', 'POST', '/api/chat/blocks', { peer: `0x${'9'.repeat(40)}` });
const ticket = (await seed('ticket', 'POST', '/api/support/tickets', { category: 'other', subject: `${MARK}-ticket`, body: `${MARK}-ticket: something happened here` }))?.ticket;
const secret = (await seed('private community', 'POST', '/api/chat/communities', { name: `${MARK}-privada`, isPrivate: true, mls: true, xmtpGroupId: 'a1'.repeat(16) }))?.community;
const open = (await seed('open community', 'POST', '/api/chat/communities', { name: 'Abierta', isPrivate: false, open: true }))?.community;
const post = open && (await seed('post', 'POST', `/api/chat/communities/${open.id}/posts`, { content: 'Hola a todos', title: 'Hola' }))?.post;
const story = (await seed('story', 'POST', '/api/chat/stories', { contentUrl: `${MARK}-historia`, audience: [carla.address] }))?.story;
const reqId = sql(`select id from "ChatContactRequest" where "fromAddress"='${ana.address}' limit 1`);
sql(`insert into "PersonSuspension" (id, wallet, reason, "createdBy") values ('eva-${MARK}', '${eva.address}', 'matrix', 'matrix')`);
console.log('SEEDS'); for (const s of seeds) console.log(' ', ...s);
let failed = seeds.filter(([, status]) => status >= 300).length;
if (failed) console.log('CONTROL FAILED: an object of Ana was not created');

/** Every row that names Ana or one of her objects, as text, by table and content. */
const ids = [ana.address, ticket?.id, secret?.id, open?.id, post?.id, story?.id, reqId].filter(Boolean);
const tables = sql(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`).split('\n');
// Rows other people may add next to hers: a member joining an open community, a view, a report about her.
const naming = tables.map((t) => `select '${t} ' || r from (select row_to_json(x)::text r from "${t}" x) y where r ilike any (array[${ids.map((i) => `'%${i}%'`).join(',')}])`).join(' union all ');
const rows = () => new Set(sql(naming).split('\n').filter(Boolean));
const volatile = (r) => r.replace(/"(updatedAt|lastActive|lastSyncedAt|lastSeenAt)":"[^"]*"/g, '');

const fill = { id: 'x' };
const paths = { agents: 'x', communities: secret?.id, stories: story?.id, tickets: ticket?.id, meta: '1', suspensions: `eva-${MARK}`, attachments: 'a'.repeat(32), media: 'a'.repeat(32), avatars: 'a'.repeat(32) };
const ACTIONS = ['REVOKE_LINK', 'UPDATE_INFO', 'CREATE_CHANNEL', 'UPDATE_PRIVACY', 'PIN_MESSAGE', 'UNPIN_MESSAGE', 'UPDATE_CHANNEL', 'REPLACE_CHANNEL_GROUP', 'DELETE_CHANNEL', 'UPDATE_PERMISSIONS', 'reset-link', 'accept', 'reject', 'revoke', 'request'];
const bodyFor = (community, action) => ({
  ...fill, id: community?.id, ids: ids, all: true, action, communityId: community?.id, channelId: community?.channels?.[0]?.id, messageId: post?.id, postId: post?.id, requestId: reqId, ticketId: ticket?.id, storyId: story?.id,
  address: ana.address, walletAddress: ana.address, wallet: ana.address, ownerAddress: ana.address, userAddress: ana.address, userId: ana.address, peerAddress: ana.address, peers: [ana.address], addresses: [ana.address], targetAddress: ana.address, from: ana.address, reportedAddress: ana.address,
  role: 'ADMIN', isPrivate: false, name: 'cambiado', title: 'cambiado', content: 'cambiado', body: 'cambiado por otra persona', status: 'closed', reason: 'spam', settings: { theme: 'dark' }, confirm: 'DELETE', kind: 'account',
});
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : /./; // ONLY=tickets checks one area
const skip = /logout|\[\.\.\.|events|ledger-stream/;
const files = execSync('git ls-files app/api', { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('route.ts') && !skip.test(f) && only.test(f));
const cases = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const parts = f.replace(/^app/, '').replace(/\/route\.ts$/, '').split('/');
  for (const community of parts.includes('communities') ? [secret, open] : [secret]) {
    const url = parts.map((s, i) => (s === '[action]' ? 'accept' : /^\[/.test(s) ? (parts[i - 1] === 'communities' ? community?.id : paths[parts[i - 1]] ?? 'x') : s)).join('/');
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      if (!new RegExp(`export (async )?(function|const) ${method}\\b`).test(src)) continue;
      const q = `?address=${ana.address}&walletAddress=${ana.address}&wallet=${ana.address}&author=${ana.address}&communityId=${community?.id}&id=${community?.id}&userId=${ana.address}`;
      if (method === 'GET') { cases.push([method, url]); cases.push([method, url + q]); continue; }
      const actions = /\baction\b/.test(src) ? ACTIONS : [undefined];
      for (const a of actions) cases.push([method, method === 'DELETE' ? url + q : url, bodyFor(community, a)]);
      if (method === 'DELETE') cases.push([method, `${url}?postId=${post?.id}&id=${/stories/.test(url) ? story?.id : community?.id}&storyId=${story?.id}&memberAddress=${ana.address}&walletAddress=${ana.address}`]);
    }
  }
}

const control = await call(ana.jar, `/api/support/tickets/${ticket?.id}`);
if (!control.text.includes(MARK)) { failed++; console.log('CONTROL FAILED: Ana cannot see her own ticket'); }
const before = [...rows()].map(volatile);
console.log(`\n${cases.length} calls per person, ${before.length} rows of Ana`);
if (before.length < 8) { failed++; console.log('CONTROL FAILED: too few rows of Ana'); }
for (const [who, jar, own] of [['nobody', new Map(), '-'], ['Bruno', bruno.jar, bruno.address], ['Eva (suspended)', eva.jar, eva.address]]) {
  const codes = {}; let known = new Set([...rows()].map(volatile));
  const writes = [];
  for (const [method, url, body] of cases) {
    let r; try { r = await call(jar, url, { method, body }); } catch (e) { console.log('  no answer', method, url, e.name); continue; }
    codes[r.status] = (codes[r.status] ?? 0) + 1;
    const label = `${method} ${url.split('?')[0]}${body?.action ? ` ${body.action}` : ''}`;
    if (r.text.includes(MARK)) { failed++; console.log(`  READ   ${who}: ${label} ${r.status} …${r.text.slice(Math.max(0, r.text.indexOf(MARK) - 60), r.text.indexOf(MARK) + 40)}`); }
    if (r.status >= 500 && ![501, 503].includes(r.status)) console.log(`  ${r.status}    ${who}: ${label} ${r.text.slice(0, 80)}`);
    if (method !== 'GET' && r.status < 400) writes.push(label);
    if (r.status < 400) {
      const now = new Set([...rows()].map(volatile));
      // A row that names the caller too (a membership, a report about Ana) is the caller's to remove.
      const lost = [...known].filter((x) => !now.has(x) && !x.includes(own)); const added = [...now].filter((x) => !known.has(x));
      if (lost.length) { failed++; console.log(`  CHANGE ${who}: ${label} ${r.status}`); for (const l of lost) console.log(`           was ${l.slice(0, 260)}`); for (const l of added) console.log(`           now ${l.slice(0, 260)}`); }
      else if (added.length) console.log(`  adds   ${who}: ${label} ${r.status} ${added.map((l) => l.slice(0, 170)).join(' | ')}`);
      known = now;
    }
  }
  console.log(`${who}: ${JSON.stringify(codes)}\n  writes accepted (on their own account): ${[...new Set(writes)].join(', ') || 'none'}`);
}
console.log(failed ? `\n${failed} FAILURES` : '\nNo object of Ana was read or changed by anyone else.');
process.exit(failed ? 1 : 0);
