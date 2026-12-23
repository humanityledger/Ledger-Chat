/**
 * The gifts from end to end, with two people (22 Dec 2026, docs/gifts/README.md):
 *
 *   npx tsx scripts/ui/gifts-e2e.ts [http://localhost:3100] [folder for the pictures]
 *
 * It needs a build with NEXT_PUBLIC_E2E_HARNESS=1 running, and Playwright (PLAYWRIGHT_CORE, CHROMIUM). The contract is
 * the real one, on Hardhat's network in memory; the relay is the server's own code (lib/gifts/orders.ts, relay.ts),
 * called from here because the server has no gifts turned on. Nothing touches a public network.
 */
import fs from 'node:fs';
import type { Address, Hex } from 'viem';
import { BACKDROPS, GIFTS, SYMBOLS } from '../../lib/gifts/catalogue';
import { readDeployment } from '../../lib/gifts/config';
import { GiftError } from '../../lib/gifts/errors';
import { callOf } from '../../lib/gifts/orders';
import { relay } from '../../lib/gifts/relay';
import { KEYS, compile, localChain, openChain } from '../../test/unit/gifts/chain';

const URL_ = process.argv[2] ?? 'http://localhost:3100', OUT = process.argv[3] ?? '/tmp/gifts-e2e';
let failed = 0; const check = (what: string, ok: boolean, extra: unknown = ''): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`, extra); if (!ok) failed++; };

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  const c = await openChain(), G = compile().LedgerChatGifts.abi, U = compile().MockUSDC3009.abi;
  const usdc = await c.deploy('MockUSDC3009', []), gifts = await c.deploy('LedgerChatGifts', [usdc, c.owner.address, c.treasury.address, 'https://ledgerchat.org/api/gifts/meta/']);
  const write = async (address: Address, abi: typeof G, functionName: string, args: unknown[]): Promise<void> => { await c.pub.waitForTransactionReceipt({ hash: await c.as(c.owner).writeContract({ address, abi, functionName, args }) }); };
  const read = (functionName: string, args: unknown[] = []): Promise<unknown> => c.pub.readContract({ address: gifts, abi: G, functionName, args });
  for (const g of GIFTS) await write(gifts, G, 'openSeries', [BACKDROPS.length, SYMBOLS.length, g.finishes.map((f) => ({ price: f.price, cap: f.cap }))]);
  await write(gifts, G, 'setSalesOpen', [true]); await write(usdc, U, 'mint', [c.ana.address, 100_000_000n]);
  process.env.GIFTS_RELAYER_KEY = KEYS[1]; const config = readDeployment({ enabled: true, audit: null, chainId: 31337, contract: gifts, usdc }, true)!;

  const pw = (await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')).default as typeof import('playwright-core'), browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors: string[] = [];
  let lose = false; // the relay sends the order and its answer never arrives
  const person = async (me: string, key: Hex, peer: { name: string; address: Address }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, locale: 'en-US' }), p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${me}: ${e.message}`)); await p.addInitScript((g) => { (window as unknown as { __gifts: unknown }).__gifts = g; }, { me, key, peer, contract: gifts, usdc });
    await p.route('**/api/status/summary**', (r) => r.fulfill({ status: 503, body: '{}' }));
    await p.route('https://gifts-local.test/rpc', async (r) => { const q = JSON.parse(r.request().postData() ?? 'null') as { id: number; method: string; params?: unknown[] } | { id: number; method: string; params?: unknown[] }[]; const one = async (x: { id: number; method: string; params?: unknown[] }) => { try { return { jsonrpc: '2.0', id: x.id, result: await c.provider.request({ method: x.method, params: x.params }) }; } catch (e) { return { jsonrpc: '2.0', id: x.id, error: { code: 3, message: String((e as Error).message) } }; } }; await r.fulfill({ json: Array.isArray(q) ? await Promise.all(q.map(one)) : await one(q) }); });
    await p.route('**/api/gifts/relay', async (r) => { const call = callOf(JSON.parse(r.request().postData() ?? 'null')); if (!call) return r.fulfill({ status: 400, json: { error: 'CHANGED' } }); try { const txHash = await relay(config, call, { chain: localChain, transport: c.transport, maxCost: 10n ** 17n }); if (lose) { lose = false; await c.pub.waitForTransactionReceipt({ hash: txHash }); await r.abort(); } else await r.fulfill({ json: { txHash } }); } catch (e) { await r.fulfill({ status: 409, json: { error: e instanceof GiftError ? e.code : 'NETWORK' } }); } });
    await p.goto(`${URL_}/chat?e2e=gifts`); await p.getByTestId('gifts-harness').waitFor({ timeout: 60_000 });
    return { p, shot: (name: string) => p.screenshot({ path: `${OUT}/${name}.png` }), take: () => p.evaluate(() => window.__giftsApi!.take()), deliver: (t: string) => p.evaluate((x) => window.__giftsApi!.deliver(x), t) };
  };
  const ana = await person('Ana', KEYS[2], { name: 'Bob', address: c.bob.address }), bob = await person('Bob', KEYS[3], { name: 'Ana', address: c.ana.address });

  // Ana gives Bob a heart, with a note
  await ana.p.getByTestId('give').click(); await ana.p.getByTestId('gift-heart').waitFor(); await ana.p.waitForTimeout(900); await ana.shot('1-shop');
  await ana.p.getByTestId('gift-heart').click(); await ana.p.locator('[data-testid=gift-stage][data-state=ready]').waitFor({ timeout: 60_000 }); await ana.p.getByRole('button', { name: 'Sapphire, ' }).click(); await ana.p.getByRole('button', { name: 'Golden hour' }).click(); await ana.p.getByTestId('gift-note').fill('Merry Christmas, Bob'); await ana.p.waitForTimeout(2_500); await ana.shot('2-make');
  const wei = await c.pub.getBalance({ address: c.ana.address });
  await ana.p.getByTestId('gift-give').click(); await ana.p.getByTestId('gift-card').waitFor({ timeout: 60_000 }); const [text] = await ana.take(); check('one message goes to the chat', !!text);
  check('the note is in the message and not on the chain', text.includes('Merry Christmas') && !JSON.stringify(await c.pub.getLogs({ fromBlock: 0n }), (_k, v) => (typeof v === 'bigint' ? v.toString() : v)).includes('4d65727279'));
  check('Ana paid no gas', (await c.pub.getBalance({ address: c.ana.address })) === wei); const [ids] = (await read('giftsOf', [c.bob.address, 0n, 9n])) as [bigint[], bigint]; check('Bob has it on the chain', ids.length === 1, ids[0]);
  await ana.p.getByText('Given', { exact: false }).first().waitFor(); await ana.shot('3-sent');

  // Bob opens it
  await bob.deliver(text); await bob.p.getByText('A gift for you').waitFor(); await bob.p.getByText('Tap to open it').waitFor(); await bob.shot('4-wrapped'); check('Bob cannot see what it is before opening it', !(await bob.p.getByTestId('gift-card').innerText()).includes('heart'));
  await bob.p.getByTestId('gift-card').click(); await bob.p.locator('[data-testid=gift-open] [data-state=ready]').waitFor({ timeout: 60_000 }); await bob.p.waitForTimeout(2_000); check('it says who it is from', await bob.p.getByTestId('gift-open').getByText('From Ana').isVisible()); await bob.shot('5-box'); await bob.p.locator('[data-testid=gift-open] canvas').click(); await bob.p.getByText('Merry Christmas, Bob').waitFor({ timeout: 60_000 }); await bob.p.waitForTimeout(5_000); await bob.shot('6-open');
  await bob.p.getByRole('button', { name: 'See its details' }).click(); await bob.p.getByText('Its history').waitFor(); await bob.p.waitForTimeout(2_500); await bob.shot('7-detail'); await bob.p.getByText('Its history').scrollIntoViewIfNeeded(); await bob.shot('8-history'); await bob.p.getByRole('button', { name: 'Close' }).last().click();

  // Bob sells it, Ana buys it back
  await bob.p.getByTestId('gift-shelf').first().getByTestId('gift-tile').first().click(); await bob.p.getByTestId('gift-sell').click(); await bob.p.getByLabel('Price').fill('20'); await bob.p.getByRole('button', { name: 'Put it on sale' }).click(); await bob.p.getByText('Take it off sale').waitFor({ timeout: 60_000 }); check('it is on sale on the chain', ((await read('forSale', [0n, 9n])) as [bigint[], bigint])[1] === 1n); await bob.p.getByRole('button', { name: 'Close' }).last().click();
  await ana.p.getByTestId('give').click(); await ana.p.getByRole('tab', { name: 'For sale' }).click(); await ana.p.getByRole('dialog').getByTestId('gift-tile').first().click(); await ana.p.getByTestId('gift-buy').click(); await ana.p.getByTestId('gift-pass').waitFor({ timeout: 60_000 }); await ana.p.waitForTimeout(1_500); await ana.p.getByText('Its history').scrollIntoViewIfNeeded(); await ana.shot('9-bought');
  const [hands] = (await read('history', [ids[0], 0n, 9n])) as [{ who: string; paid: bigint }[], bigint]; check('the contract keeps the whole history', hands.length === 2 && hands[1].who === c.ana.address && hands[1].paid === 20_000_000n);
  check('Bob got 98%', ((await c.pub.readContract({ address: usdc, abi: U, functionName: 'balanceOf', args: [c.bob.address] })) as bigint) === 19_600_000n);

  // Ana passes it on for nothing
  await ana.p.getByTestId('gift-pass').click(); await ana.p.getByRole('button', { name: 'Pass it on to Bob' }).click(); for (let i = 0; i < 120 && !(await ana.p.evaluate(() => document.querySelectorAll('[data-testid=message]').length > 1)); i++) await ana.p.waitForTimeout(500); check('it is back with Bob', ((await read('look', [[ids[0]]])) as { owner: string }[])[0].owner === c.bob.address); const again = await ana.take(); check('and it travels in the chat', again.length === 1);

  // The answer of the relay is lost: the gift went out, so the message goes too and nobody pays twice
  const balance = async (who: Address): Promise<bigint> => (await c.pub.readContract({ address: usdc, abi: U, functionName: 'balanceOf', args: [who] })) as bigint, close = async (p: typeof ana.p): Promise<void> => { for (let i = 0; i < 4 && (await p.getByRole('dialog').count()); i++) { await p.getByRole('button', { name: 'Close' }).last().click(); await p.waitForTimeout(300); } };
  await close(ana.p); let before = await balance(c.ana.address); lose = true; await ana.p.getByTestId('give').click(); await ana.p.getByTestId('gift-letter').click(); await ana.p.getByTestId('gift-note').fill('See you in Lisbon'); await ana.p.getByTestId('gift-give').click(); await ana.p.getByTestId('gift-give').waitFor({ state: 'detached', timeout: 90_000 });
  const lost = await ana.take(); check('an answer lost on the way does not lose the gift', lost.length === 1 && lost[0].includes('Lisbon') && !lost[0].includes('txHash')); check('and it was paid once', before - (await balance(c.ana.address)) === 2_990_000n);
  await bob.deliver(lost[0]); await bob.p.getByTestId('gift-card').last().click(); await bob.p.locator('[data-testid=gift-open] [data-state=ready]').waitFor({ timeout: 60_000 }); await bob.p.locator('[data-testid=gift-open] canvas').click(); await bob.p.getByText('See you in Lisbon').waitFor({ timeout: 60_000 }); await bob.p.waitForTimeout(12_000); await bob.shot('11-letter'); await bob.p.getByRole('button', { name: 'Done' }).click();

  // The message does not go out and the page is closed: next time, the chat offers to send it, and does not charge again
  await ana.p.evaluate(() => window.__giftsApi!.refuse(true)); await ana.p.getByTestId('give').click(); await ana.p.getByTestId('gift-owl').click(); await ana.p.getByTestId('gift-give').click(); await ana.p.getByRole('button', { name: 'Send the message again' }).waitFor({ timeout: 90_000 }); before = await balance(c.ana.address);
  await ana.p.reload(); await ana.p.getByTestId('gift-owed').waitFor({ timeout: 60_000 }); await ana.shot('12-owed'); await ana.p.getByRole('button', { name: 'Send it now' }).click(); await ana.p.getByTestId('gift-card').waitFor({ timeout: 30_000 }); const late = await ana.take();
  check('a message that did not go out is sent later', late.length === 1 && late[0].includes('"hl.gift"')); check('without paying again', (await balance(c.ana.address)) === before); check('and nothing is left to send', !(await ana.p.evaluate(() => localStorage.getItem('hl.gifts.outbox'))) && !(await ana.p.getByTestId('gift-owed').count()));

  // The gifts at the foot of the private wallet
  await bob.deliver(late[0]);
  await bob.p.getByTestId('gift-wallet').scrollIntoViewIfNeeded(); await bob.p.getByTestId('gift-wallet').getByText('3').waitFor({ timeout: 30_000 }); check('the wallet counts them', true); await bob.p.getByTestId('gift-wallet').click(); await bob.p.getByText('USDC on Base').waitFor({ timeout: 30_000 }); await bob.p.waitForTimeout(900); await bob.shot('13-wallet'); check('and says they are public', await bob.p.getByText('Your gifts live on Base, a public network', { exact: false }).isVisible()); await close(bob.p);

  // The one that is taken cannot be given again; without money, nothing is asked to sign
  await ana.p.keyboard.press('Escape').catch(() => {}); await ana.p.reload(); await ana.p.getByTestId('give').click(); await ana.p.getByTestId('gift-heart').click(); await ana.p.getByRole('button', { name: 'Sapphire, ' }).click(); await ana.p.getByRole('button', { name: 'Golden hour' }).click(); await ana.p.getByText('Somebody has this one').waitFor({ timeout: 30_000 }); check('a taken one is said to be taken', await ana.p.getByTestId('gift-give').isDisabled());
  await bob.p.reload(); await bob.p.getByTestId('give').click(); await bob.p.getByTestId('gift-crossing').click(); await bob.p.getByText('Send USDC on Base to this address', { exact: false }).waitFor({ timeout: 30_000 }); await bob.p.getByTestId('gift-give').scrollIntoViewIfNeeded(); await bob.p.waitForTimeout(1_200); await bob.shot('10-no-money'); check('without money it says so', await bob.p.getByTestId('gift-give').isDisabled());
  check('no errors in the pages', errors.length === 0, errors.slice(0, 5)); check('the contract keeps no money', ((await c.pub.readContract({ address: usdc, abi: U, functionName: 'balanceOf', args: [gifts] })) as bigint) === 0n);
  await browser.close(); console.log(failed ? `${failed} failed` : 'all good'); process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
