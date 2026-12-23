/** The gifts outside the contract: what may be shown, what is sent, and what the relay accepts (22 Dec 2026). */
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toHex, type Address } from 'viem';
import deployment from '@/deployments/gifts.json';
import { FINISHES } from '@/components/gifts/three/finishes';
import { BACKDROPS, GIFTS, SYMBOLS, giftId, giftParts, readGiftId, seriesCap, share, usdcText } from '@/lib/gifts/catalogue';
import { giftsConfig, giftsOn, giftsShown, readDeployment } from '@/lib/gifts/config';
import { giveNonce, payment, type GiftView } from '@/lib/gifts/contract';
import { readRevert } from '@/lib/gifts/errors';
import { MAX_NOTE, buildGiftMessage, isOurs, parseGiftMessage } from '@/lib/gifts/message';
import { callOf } from '@/lib/gifts/orders';
import { backdropSvg, stillOf } from '@/lib/gifts/picture';
import { relay } from '@/lib/gifts/relay';
import { agreementMessageKind, agreementPreview } from '@/lib/aztec/agreement-message';
import { KEYS, compile, localChain, openChain } from './chain';

const A = '0x1111111111111111111111111111111111111111' as Address, B = '0x2222222222222222222222222222222222222222' as Address, TX = `0x${'ab'.repeat(32)}`, SIG = `0x${'1b'.repeat(65)}`;
const id = giftId({ gift: 2, finish: 1, backdrop: 5, symbol: 9 });

describe('what there is', () => {
  it('five gifts of six finishes, each with its still picture and its 3D', () => {
    expect(GIFTS).toHaveLength(5);
    for (const [i, g] of GIFTS.entries()) { expect(g.finishes.map((f) => f.name)).toEqual(FINISHES[g.kind].map((f) => f.name)); for (let f = 0; f < 6; f++) expect(fs.statSync(`public${stillOf({ gift: i, finish: f })}`).size).toBeLessThan(60_000); }
    expect(fs.existsSync('public/gifts/box.webp')).toBe(true);
  });
  it('the rarer, the dearer, and never more than there are combinations', () => {
    for (const [i, g] of GIFTS.entries()) { g.finishes.forEach((f, k) => { expect(f.cap).toBeLessThanOrEqual(BACKDROPS.length * SYMBOLS.length); expect(f.price).toBeGreaterThan(0n); if (k) { expect(f.price).toBeGreaterThan(g.finishes[k - 1].price); expect(f.cap).toBeLessThan(g.finishes[k - 1].cap); } }); expect(seriesCap(i)).toBeGreaterThan(0); }
    expect(new Set(BACKDROPS.map((b) => b.name)).size).toBe(24); expect(new Set(SYMBOLS.map((s) => s.name)).size).toBe(24);
  });
  it('the number of a gift says exactly what it is', () => {
    expect(giftParts(id)).toEqual({ gift: 2, finish: 1, backdrop: 5, symbol: 9 }); for (const bad of [0n, -1n, giftId({ gift: 5, finish: 0, backdrop: 0, symbol: 0 }), giftId({ gift: 0, finish: 6, backdrop: 0, symbol: 0 }), giftId({ gift: 0, finish: 0, backdrop: 24, symbol: 0 }), id | (1n << 64n)]) expect(giftParts(bad)).toBeNull();
    for (const bad of ['', '0', '01', '1e9', '0x10', ' 5', '<b>', 7, null]) expect(readGiftId(bad)).toBeNull(); expect(readGiftId(id.toString())).toBe(id);
  });
  it('the picture has no code and nothing from outside', () => { const svg = backdropSvg({ backdrop: 3, symbol: 4 }, 'x'); expect(svg).not.toMatch(/<script|https?:|on\w+=/); });
  it('money and shares are written as people write them', () => { expect(usdcText(2_990_000n)).toBe('2.99'); expect(usdcText(40_000n)).toBe('0.04'); expect(share(9, 426)).toBe('2.1%'); expect(share(576, 1848)).toBe('31%'); });
});

describe('when there are gifts', () => {
  const real = { enabled: true, audit: null, chainId: 8453, contract: A, usdc: B };
  it('today there is no contract, and nothing can be paid', () => { expect(readDeployment(deployment as never)).toBeNull(); expect(deployment).toMatchObject({ enabled: false, audit: null, contract: null, treasury: null, owner: null }); });
  it('until then there is the first edition: free, and on no chain', () => { expect(giftsConfig()).toMatchObject({ free: true, chainId: 0 }); expect(deployment.preview).toBe(true); expect(giftsShown()).toBe(true); });
  it('with real money, never without an external audit', () => { expect(readDeployment(real)).toBeNull(); expect(readDeployment({ ...real, audit: 'docs/audit/x.pdf' })?.test).toBe(false); });
  it('on the test network it can be turned on, and it says so', () => { expect(readDeployment({ ...real, chainId: 84532 })?.test).toBe(true); for (const off of [{ enabled: false }, { contract: null }, { usdc: null }, { contract: '0x1' }, { chainId: 1 }, { chainId: 31337 }]) expect(readDeployment({ ...real, chainId: 84532, ...off })).toBeNull(); });
});

describe('the message', () => {
  const config = { chainId: 84532, contract: A };
  it('points at the gift, and carries a clean note', () => {
    const text = buildGiftMessage({ config, gift: id, txHash: TX, note: `  Hi\u202e\u0000 you\n${'x'.repeat(300)}` }), m = parseGiftMessage(text)!; expect(m.giftId).toBe(id); expect(m.note!.length).toBeLessThanOrEqual(MAX_NOTE); expect(m.note).not.toMatch(/[\u0000-\u001f\u202e]/); expect(agreementMessageKind(text)).toBe('gift'); expect(agreementPreview('gift')).toBe('Gift');
  });
  it('anything else is not a gift', () => {
    const good = JSON.parse(buildGiftMessage({ config, gift: id, txHash: TX })) as Record<string, unknown>;
    for (const bad of [{ gift: '1' }, { gift: 5 }, { txHash: '0x1' }, { contract: 'x' }, { version: 2 }, { id: '<b>' }, { chainId: 'a' }]) expect(parseGiftMessage(JSON.stringify({ ...good, ...bad }))).toBeNull(); for (const bad of [null, 'hello', '{"type":"hl.gift"', '{}']) expect(parseGiftMessage(bad)).toBeNull();
  });
  it('a gift of another contract is not shown as ours', () => { const c = readDeployment({ enabled: true, audit: null, chainId: 84532, contract: A, usdc: B }); expect(isOurs({ chainId: 84532, contract: A.toUpperCase().replace('0X', '0x') }, c)).toBe(true); expect(isOurs({ chainId: 84532, contract: B }, c)).toBe(false); expect(isOurs({ chainId: 8453, contract: A }, c)).toBe(false); expect(isOurs({ chainId: 84532, contract: A }, null)).toBe(false); });
});

describe('what the relay accepts', () => {
  const give = { kind: 'give', gift: id.toString(), to: A, payer: B, salt: TX, validBefore: '1800000000', signature: SIG };
  it('the four orders, and builds the call itself', () => {
    expect(callOf(give)).toEqual({ functionName: 'giveWithAuthorization', args: [id, A, B, TX, 1_800_000_000n, SIG] }); expect(callOf({ ...give, kind: 'buy' })?.functionName).toBe('buyWithAuthorization');
    expect(callOf({ kind: 'passOn', gift: id.toString(), to: A, deadline: '1800000000', signature: SIG })?.args).toEqual([id, A, 1_800_000_000n, SIG]); expect(callOf({ kind: 'price', gift: id.toString(), price: '5000000', deadline: '1800000000', signature: SIG })?.args).toEqual([id, 5_000_000n, 1_800_000_000n, SIG]);
  });
  it('nothing else: no other function, address, number or size', () => {
    for (const bad of [null, [], 'x', {}, { ...give, kind: 'setTreasury' }, { ...give, to: `0x${'0'.repeat(40)}` }, { ...give, to: 'x' }, { ...give, gift: '1' }, { ...give, salt: '0x1' }, { ...give, validBefore: '-1' }, { ...give, validBefore: '99999999999' }, { ...give, signature: '0x' }, { ...give, signature: `0x${'a'.repeat(9000)}` }, { kind: 'price', gift: id.toString(), price: (1n << 56n).toString(), deadline: '1', signature: SIG }]) expect(callOf(bad)).toBeNull();
  });
  it('the errors of the chain become ours', () => { expect([['Taken'], ['SoldOut'], ['NotForSale'], ['Closed'], ['EnforcedPause'], ['authorization is expired'], ['ERC20: transfer amount exceeds balance'], ['invalid signature'], ['timeout']].map(([t]) => readRevert(t))).toEqual(['TAKEN', 'SOLD_OUT', 'NOT_FOR_SALE', 'CLOSED', 'CLOSED', 'LATE', 'NO_MONEY', 'CHANGED', 'NETWORK']); });
});

describe('the relay on the chain', () => {
  beforeEach(() => { process.env.GIFTS_RELAYER_KEY = KEYS[1]; vi.spyOn(console, 'error').mockImplementation(() => {}); }); afterEach(() => { delete process.env.GIFTS_RELAYER_KEY; vi.restoreAllMocks(); });
  it('pays the gas of a signed gift, several at once, and spends nothing on one that would fail', async () => {
    const c = await openChain(), G = compile().LedgerChatGifts.abi, U = compile().MockUSDC3009.abi, usdc = await c.deploy('MockUSDC3009', []), gifts = await c.deploy('LedgerChatGifts', [usdc, c.owner.address, c.treasury.address, 'x']);
    const w = async (address: Address, abi: typeof G, functionName: string, args: unknown[]) => c.pub.waitForTransactionReceipt({ hash: await c.as(c.owner).writeContract({ address, abi, functionName, args }) }); await w(gifts, G, 'openSeries', [24, 24, GIFTS[0].finishes.map((f) => ({ price: f.price, cap: f.cap }))]); await w(usdc, U, 'mint', [c.ana.address, 9_000_000n]);
    const config = readDeployment({ enabled: true, audit: null, chainId: 31337, contract: gifts, usdc }, true)!, on = { chain: localChain, transport: c.transport, maxCost: 10n ** 17n }, price = GIFTS[0].finishes[0].price;
    const order = async (symbol: number, over = {}) => { const gift = giftId({ gift: 0, finish: 0, backdrop: 0, symbol }), salt = toHex(symbol + 1, { size: 32 }); return callOf({ kind: 'give', gift: gift.toString(), to: c.bob.address, payer: c.ana.address, salt, validBefore: '4000000000', signature: await c.ana.signTypedData(payment({ usdc: { name: 'USD Coin', version: '2', chainId: 31337, verifyingContract: usdc }, gifts, payer: c.ana.address, price, validBefore: 4_000_000_000n, nonce: giveNonce(gift, c.bob.address, salt) })), ...over })!; };
    await expect(relay(config, await order(9), { ...on, maxCost: 1n })).rejects.toMatchObject({ code: 'OFF' }); // too dear: it is not sent
    const eth = () => c.pub.getBalance({ address: c.relayer.address }), hashes = await Promise.all([relay(config, await order(0), on), relay(config, await order(1), on), relay(config, await order(2), on)]); await Promise.all(hashes.map((hash) => c.pub.waitForTransactionReceipt({ hash })));
    expect(new Set(hashes).size).toBe(3); expect((await c.pub.readContract({ address: gifts, abi: G, functionName: 'giftsOf', args: [c.bob.address, 0n, 9n] }) as [bigint[], bigint])[1]).toBe(3n);
    const before = await eth(); await expect(relay(config, await order(0), on)).rejects.toMatchObject({ code: 'TAKEN' }); await expect(relay(config, await order(3), on)).rejects.toMatchObject({ code: 'NO_MONEY' }); await expect(relay(config, await order(4, { to: c.eve.address }), on)).rejects.toMatchObject({ code: 'CHANGED' }); expect(await eth()).toBe(before);
    expect((await c.pub.readContract({ address: gifts, abi: G, functionName: 'look', args: [[giftId({ gift: 0, finish: 0, backdrop: 0, symbol: 3 })]] }) as GiftView[])[0].serial).toBe(0);
  }, 60_000);
  it('without its key it does nothing', async () => { delete process.env.GIFTS_RELAYER_KEY; await expect(relay(readDeployment({ enabled: true, audit: null, chainId: 84532, contract: A, usdc: B })!, callOf({ kind: 'passOn', gift: id.toString(), to: A, deadline: '1', signature: SIG })!)).rejects.toMatchObject({ code: 'OFF' }); });
});
