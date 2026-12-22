/** LedgerChatGifts.sol on a chain in memory: what it does, and what nobody can make it do (22 Dec 2026). */
import { beforeEach, describe, expect, it } from 'vitest';
import { decodeErrorResult, decodeEventLog, toHex, zeroAddress, type Address, type Hex } from 'viem';
import { BACKDROPS, GIFTS, SYMBOLS, giftId, giftParts, seriesCap } from '@/lib/gifts/catalogue';
import { GIFTS_ABI, buyNonce, giveNonce, passOnOrder, payment, priceOrder, type GiftHand, type GiftView } from '@/lib/gifts/contract';
import { compile, openChain } from './chain';

type Chain = Awaited<ReturnType<typeof openChain>>;
type Account = Chain['ana'];
let c: Chain, gifts: Address, usdc: Address;
const G = () => compile().LedgerChatGifts.abi, U = () => compile().MockUSDC3009.abi;
const salt = (n: number): Hex => toHex(n, { size: 32 });
const FAR = 4_000_000_000n;

const send = async (who: Account, functionName: string, args: unknown[], address = gifts, abi = G()) => {
  const { request } = await c.pub.simulateContract({ account: who, address, abi, functionName, args });
  return c.pub.waitForTransactionReceipt({ hash: await c.as(who).writeContract(request) });
};
const read = <T,>(functionName: string, args: unknown[] = [], address = gifts, abi = G()) => c.pub.readContract({ address, abi, functionName, args }) as Promise<T>;
const money = (a: Address) => read<bigint>('balanceOf', [a], usdc, U());
const fails = async (p: Promise<unknown>, why: string) => {
  const e = await p.then(() => null, (x: Error) => x); expect(e, `should fail with ${why}`).not.toBeNull();
  // The chain in memory gives the custom errors as raw bytes.
  const data = /return data: (0x[0-9a-f]+)/.exec(String(e))?.[1] as Hex | undefined;
  expect(data ? decodeErrorResult({ abi: [...G(), ...U()], data }).errorName : String(e)).toContain(why);
};
const domain = () => ({ name: 'USD Coin', version: '2', chainId: 31337, verifyingContract: usdc });
const pay = (payer: Account, id: bigint, to: Address, price: bigint, n = 1, validBefore = FAR) => payer.signTypedData(payment({ usdc: domain(), gifts, payer: payer.address, price, validBefore, nonce: giveNonce(id, to, salt(n)) }));
const cost = (id: bigint) => { const g = giftParts(id)!; return GIFTS[g.gift].finishes[g.finish].price; };
/** `payer` signs and somebody else, who holds no USDC, sends it. */
const give = async (payer: Account, id: bigint, to: Address, n = 1, price = cost(id)) => send(c.relayer, 'giveWithAuthorization', [id, to, payer.address, salt(n), FAR, await pay(payer, id, to, price, n)]);
/** A finish of the first gift. */
const g = (finish: number, backdrop = 0, symbol = 0, gift = 0) => giftId({ gift, finish, backdrop, symbol });
const view = async (id: bigint) => (await read<GiftView[]>('look', [[id]]))[0];
const hands = async (id: bigint) => (await read<[GiftHand[], bigint]>('history', [id, 0n, 100n]))[0].map((h) => [h.who, h.paid]);

beforeEach(async () => {
  c = await openChain();
  usdc = await c.deploy('MockUSDC3009', []);
  gifts = await c.deploy('LedgerChatGifts', [usdc, c.owner.address, c.treasury.address, 'https://ledgerchat.org/api/gifts/']);
  for (const gift of GIFTS) await send(c.owner, 'openSeries', [BACKDROPS.length, SYMBOLS.length, gift.finishes.map((f) => ({ price: f.price, cap: f.cap }))]);
  for (const who of [c.ana, c.bob, c.eve]) await send(c.owner, 'mint', [who.address, 1_000_000_000n], usdc, U());
}, 60_000);

describe('giving', () => {
  it('with one signature: the giver pays, the treasury is paid, the other person has it, and whoever sent it paid only the gas', async () => {
    const id = g(3, 4, 5);
    const r = await give(c.ana, id, c.bob.address);
    expect(await read('ownerOf', [id])).toBe(c.bob.address);
    expect(await money(c.ana.address)).toBe(1_000_000_000n - cost(g(3))); expect(await money(c.treasury.address)).toBe(cost(g(3))); expect(await money(gifts)).toBe(0n);
    const given = r.logs.filter((l) => l.address.toLowerCase() === gifts.toLowerCase()).map((l) => decodeEventLog({ abi: GIFTS_ABI, data: l.data, topics: l.topics, strict: false })).find((e) => e.eventName === 'Given');
    expect(given?.args).toEqual({ id, from: c.ana.address, to: c.bob.address, serial: 1, price: cost(g(3)) });
    expect(r.gasUsed).toBeLessThan(480_000n); expect(await view(id)).toMatchObject({ owner: c.bob.address, giver: c.ana.address, serial: 1, hands: 1, modelIssued: 1, seriesIssued: 1, seriesCap: seriesCap(0) }); expect(await read('paidForGifts')).toBe(cost(id));
    expect(await read('tokenURI', [id])).toBe(`https://ledgerchat.org/api/gifts/${id}`);
  });
  it('with an approval too', async () => {
    await send(c.ana, 'approve', [gifts, cost(g(0))], usdc, U()); await send(c.ana, 'give', [g(0), c.bob.address]);
    expect(await read('ownerOf', [g(0)])).toBe(c.bob.address); expect(await money(c.treasury.address)).toBe(cost(g(0)));
  });
  it('there are never two alike', async () => { await give(c.ana, g(1, 2, 3), c.bob.address); await fails(give(c.eve, g(1, 2, 3), c.eve.address, 2), 'Taken'); });
  it('a finish runs out, and the numbers go one by one', async () => {
    const last = g(5, 0, 0, 4), cap = GIFTS[4].finishes[5].cap; await send(c.owner, 'mint', [c.ana.address, cost(last) * 20n], usdc, U());
    for (let i = 0; i < cap; i++) { const id = g(5, i, 0, 4); await give(c.ana, id, c.bob.address, i); expect((await view(id)).serial).toBe(i + 1); }
    await fails(give(c.ana, g(5, 20, 20, 4), c.bob.address, 99), 'SoldOut'); expect((await view(g(0, 0, 0, 0))).seriesIssued).toBe(0);
  }, 60_000);
  it('what does not exist cannot be given', async () => {
    for (const id of [0n, g(6), g(0, BACKDROPS.length), g(0, 0, SYMBOLS.length), g(0, 0, 0, 5), (1n << 64n) | g(0), 2n ** 256n - 1n])
      await fails(send(c.relayer, 'giveWithAuthorization', [id, c.bob.address, c.ana.address, salt(1), FAR, '0x']), 'NoSuchGift');
  });
  it('a closed series gives no more, for good', async () => {
    await send(c.owner, 'closeSeries', [1]); await fails(give(c.ana, g(0), c.bob.address), 'Closed'); await fails(send(c.owner, 'closeSeries', [1]), 'BadSeries');
  });
});

describe('what the one who sends it cannot do', () => {
  it('change the gift, the person, the giver, the salt or the date', async () => {
    const id = g(2), sig = await pay(c.ana, id, c.bob.address, cost(g(2)));
    const ok = [id, c.bob.address, c.ana.address, salt(1), FAR, sig];
    for (const [i, v] of [[0, g(2, 1)], [1, c.eve.address], [2, c.bob.address], [3, salt(2)], [4, FAR - 1n]] as const) { const bad = [...ok]; bad[i] = v; await fails(send(c.eve, 'giveWithAuthorization', bad), 'invalid signature'); }
    expect(await money(c.ana.address)).toBe(1_000_000_000n);
    await send(c.eve, 'giveWithAuthorization', ok);
  });
  it('use a signature twice, or late', async () => {
    const id = g(2); await give(c.ana, id, c.bob.address); await fails(give(c.ana, id, c.bob.address), 'Taken');
    const old = 1_000n; await fails(send(c.eve, 'giveWithAuthorization', [g(4), c.bob.address, c.ana.address, salt(5), old, await pay(c.ana, g(4), c.bob.address, cost(g(4)), 5, old)]), 'expired');
  });
  it('pay less: the price is in the contract, not in the message', async () => { await fails(give(c.ana, g(5), c.bob.address, 1, 1n), 'invalid signature'); });
  it('take the payment to USDC directly', async () => {
    const id = g(2), sig = await pay(c.ana, id, c.bob.address, cost(g(2)));
    await fails(send(c.eve, 'receiveWithAuthorization', [c.ana.address, gifts, cost(g(2)), 0n, FAR, giveNonce(id, c.bob.address, salt(1)), sig], usdc, U()), 'caller must be the payee');
  });
  it('give without money: nothing is left half done', async () => {
    const poor = c.relayer; await fails(give(poor, g(0), c.bob.address), 'transfer amount exceeds balance');
    expect(await view(g(0))).toMatchObject({ owner: zeroAddress, giver: zeroAddress, serial: 0, hands: 0, modelIssued: 0 }); expect(await read('totalSupply')).toBe(0n);
  });
});

describe('passing on', () => {
  const order = (id: bigint, to: Address, turn: number, deadline = FAR) => passOnOrder({ chainId: 31337, gifts, id, to, turn, deadline });
  it('with a signature of its owner, whoever sends it', async () => {
    const id = g(1, 7); await give(c.ana, id, c.bob.address);
    const sig = await c.bob.signTypedData(order(id, c.eve.address, 0)); await send(c.relayer, 'passOn', [id, c.eve.address, FAR, sig]);
    expect(await read('ownerOf', [id])).toBe(c.eve.address); expect(await view(id)).toMatchObject({ turn: 1, serial: 1, giver: c.ana.address }); expect(await hands(id)).toEqual([[c.bob.address, cost(id)], [c.eve.address, 0n]]);
  });
  it('not with the signature of somebody else, an old one, a late one or one for another person', async () => {
    const id = g(1, 7); await give(c.ana, id, c.bob.address);
    await fails(send(c.eve, 'passOn', [id, c.eve.address, FAR, await c.eve.signTypedData(order(id, c.eve.address, 0))]), 'BadSignature');
    const sig = await c.bob.signTypedData(order(id, c.ana.address, 0));
    await fails(send(c.eve, 'passOn', [id, c.eve.address, FAR, sig]), 'BadSignature'); await fails(send(c.eve, 'passOn', [id, c.ana.address, 5n, await c.bob.signTypedData(order(id, c.ana.address, 0, 5n))]), 'Expired');
    await send(c.eve, 'passOn', [id, c.ana.address, FAR, sig]); await send(c.ana, 'transferFrom', [c.ana.address, c.bob.address, id]);
    await fails(send(c.eve, 'passOn', [id, c.ana.address, FAR, sig]), 'BadSignature'); // it came back: the old signature is worth nothing
  });
});

describe('selling between people', () => {
  const ask = async (seller: Account, id: bigint, price: bigint, turn: number, deadline = FAR) => send(c.relayer, 'setPrice', [id, price, deadline, await seller.signTypedData(priceOrder({ chainId: 31337, gifts, id, price, turn, deadline }))]);
  const buy = async (payer: Account, id: bigint, price: bigint, seller: Address, turn: number, to = payer.address) => send(c.relayer, 'buyWithAuthorization', [id, to, payer.address, salt(9), FAR, await payer.signTypedData(payment({ usdc: domain(), gifts, payer: payer.address, price, validBefore: FAR, nonce: buyNonce(id, to, seller, turn, salt(9)) }))]);
  const open = async (id: bigint) => { await send(c.owner, 'setSalesOpen', [true]); await give(c.ana, id, c.bob.address); };
  it('starts closed: nobody can ask a price or buy', async () => { const id = g(2, 9); await give(c.ana, id, c.bob.address); await fails(ask(c.bob, id, 5_000_000n, 0), 'Closed'); await fails(buy(c.eve, id, 5_000_000n, c.bob.address, 0), 'Closed'); });
  it('the seller gets 98%, the treasury 2%, the buyer the gift, and it stays written', async () => {
    const id = g(2, 9), price = 50_000_001n; await open(id); const before = await money(c.treasury.address); await ask(c.bob, id, price, 0);
    expect(await view(id)).toMatchObject({ salePrice: price, turn: 1 }); expect(await read('forSale', [0n, 10n])).toEqual([[id], 1n]);
    await buy(c.eve, id, price, c.bob.address, 1);
    expect(await money(c.bob.address)).toBe(1_000_000_000n + 49_000_001n); expect(await money(c.treasury.address)).toBe(before + 1_000_000n); expect(await money(gifts)).toBe(0n);
    expect(await view(id)).toMatchObject({ owner: c.eve.address, giver: c.ana.address, salePrice: 0n, turn: 2, hands: 2 }); expect(await hands(id)).toEqual([[c.bob.address, cost(id)], [c.eve.address, price]]);
    expect(await read('forSale', [0n, 10n])).toEqual([[], 0n]); expect(await read('paidBetweenPeople')).toBe(price); await fails(buy(c.ana, id, price, c.eve.address, 2), 'NotForSale');
  });
  it('one can buy it for somebody else', async () => { const id = g(2, 9); await open(id); await ask(c.bob, id, 7_000_000n, 0); await buy(c.eve, id, 7_000_000n, c.bob.address, 1, c.ana.address); expect((await view(id)).owner).toBe(c.ana.address); });
  it('only its owner sets the price, and a signature is good once', async () => {
    const id = g(2, 9); await open(id); await fails(ask(c.eve, id, 1n, 0), 'BadSignature');
    const cheap = await c.bob.signTypedData(priceOrder({ chainId: 31337, gifts, id, price: 5n, turn: 0, deadline: FAR })); await send(c.eve, 'setPrice', [id, 5n, FAR, cheap]); await ask(c.bob, id, 90_000_000n, 1);
    await fails(send(c.eve, 'setPrice', [id, 5n, FAR, cheap]), 'BadSignature'); expect((await view(id)).salePrice).toBe(90_000_000n); await fails(ask(c.bob, id, 1n, 2, 5n), 'Expired');
  });
  it('the buyer pays what was signed: if the price goes up on the way, nothing happens', async () => {
    const id = g(2, 9); await open(id); await ask(c.bob, id, 5_000_000n, 0); await ask(c.bob, id, 500_000_000n, 1);
    await fails(buy(c.eve, id, 5_000_000n, c.bob.address, 1), 'invalid signature'); await fails(buy(c.eve, id, 5_000_000n, c.bob.address, 2), 'invalid signature'); expect(await money(c.eve.address)).toBe(1_000_000_000n);
  });
  it('taking it off sale or passing it on ends the sale, also when sales are closed', async () => {
    const id = g(2, 9); await open(id); await ask(c.bob, id, 5_000_000n, 0); await ask(c.bob, id, 0n, 1); await fails(buy(c.eve, id, 5_000_000n, c.bob.address, 2), 'NotForSale'); await fails(ask(c.bob, id, 0n, 2), 'NotForSale');
    await ask(c.bob, id, 5_000_000n, 2); await send(c.bob, 'transferFrom', [c.bob.address, c.ana.address, id]); expect(await view(id)).toMatchObject({ owner: c.ana.address, salePrice: 0n }); await fails(buy(c.eve, id, 5_000_000n, c.ana.address, 4), 'NotForSale');
    await ask(c.ana, id, 6_000_000n, 4); await send(c.owner, 'setSalesOpen', [false]); await fails(buy(c.eve, id, 6_000_000n, c.ana.address, 5), 'Closed'); await ask(c.ana, id, 0n, 5); expect((await view(id)).salePrice).toBe(0n);
  });
  it('a signature to give is not good to buy, nor the other way round', async () => {
    const id = g(2, 9), other = g(2, 10); await open(id); await ask(c.bob, id, cost(other), 0); const sig = await pay(c.eve, other, c.eve.address, cost(other), 9);
    await fails(send(c.ana, 'buyWithAuthorization', [id, c.eve.address, c.eve.address, salt(9), FAR, sig]), 'invalid signature');
  });
});

describe('the owner of the contract', () => {
  it('cannot move, take or stop a gift; pausing stops only new ones', async () => {
    const id = g(3, 3); await give(c.ana, id, c.bob.address);
    await fails(send(c.owner, 'transferFrom', [c.bob.address, c.owner.address, id]), 'ERC721InsufficientApproval');
    await send(c.owner, 'pause', []); await fails(give(c.ana, g(0), c.bob.address), 'EnforcedPause'); await send(c.bob, 'transferFrom', [c.bob.address, c.eve.address, id]); expect(await read('ownerOf', [id])).toBe(c.eve.address);
    await send(c.owner, 'unpause', []); await give(c.ana, g(0), c.bob.address);
  });
  it('has no function to change a price or a quantity, mint for free, burn or upgrade', () => {
    const writes = (G() as readonly { type: string; name?: string; stateMutability?: string }[]).filter((f) => f.type === 'function' && !['view', 'pure'].includes(f.stateMutability ?? '')).map((f) => f.name).sort();
    expect([...new Set(writes)]).toEqual(['acceptOwnership', 'approve', 'buyWithAuthorization', 'closeSeries', 'give', 'giveWithAuthorization', 'openSeries', 'passOn', 'pause', 'renounceOwnership', 'safeTransferFrom', 'setApprovalForAll', 'setBaseURI', 'setPrice', 'setSalesOpen', 'setTreasury', 'transferFrom', 'transferOwnership', 'unpause']);
  });
  it('only the owner: nobody else opens, closes, pauses or moves the treasury', async () => {
    for (const [f, a] of [['openSeries', [1, 1, [{ price: 1n, cap: 1 }]]], ['closeSeries', [1]], ['pause', []], ['setTreasury', [c.eve.address]], ['setSalesOpen', [true]], ['setBaseURI', ['x', false]]] as const) await fails(send(c.eve, f, [...a]), 'OwnableUnauthorizedAccount');
  });
  it('a series must make sense: a price, a quantity, and no more than there are combinations', async () => {
    for (const m of [[], [{ price: 0n, cap: 1 }], [{ price: 1n, cap: 0 }], [{ price: 1n, cap: 5 }]]) await fails(send(c.owner, 'openSeries', [2, 2, m]), 'BadSeries');
    await send(c.owner, 'openSeries', [2, 2, [{ price: 1n, cap: 4 }]]); expect(await read('seriesCount')).toBe(6);
  });
  it('the address of the pictures can be frozen, and changes hands in two steps', async () => {
    await send(c.owner, 'setBaseURI', ['ipfs://x/', true]); await fails(send(c.owner, 'setBaseURI', ['y', false]), 'Frozen');
    await send(c.owner, 'transferOwnership', [c.ana.address]); expect(await read('owner')).toBe(c.owner.address); await send(c.ana, 'acceptOwnership', []); expect(await read('owner')).toBe(c.ana.address);
  });
});

describe('whatever people do', () => {
  it('400 random acts: the accounts always add up and the contract never keeps a cent', async () => {
    let seed = 20261222; const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
    const people = [c.ana, c.bob, c.eve], has = new Map<bigint, { who: Address; turn: number; price: bigint; hands: number }>(), issued = GIFTS.map((x) => x.finishes.map(() => 0)); let given = 0n, sold = 0n, fees = 0n;
    await send(c.owner, 'setSalesOpen', [true]); for (const p of people) await send(c.owner, 'mint', [p.address, 1_000_000_000_000n], usdc, U()); const start = (await Promise.all(people.map((p) => money(p.address)))).reduce((a, b) => a + b, 0n);
    for (let i = 0; i < 400; i++) {
      const a = people[rnd(3)], b = people[rnd(3)], act = rnd(6);
      if (act < 2 || !has.size) {
        const id = g(rnd(6), rnd(4), rnd(3), rnd(5)), p = giftParts(id)!;
        if (has.has(id)) { await fails(give(a, id, b.address, i), 'Taken'); continue; }
        if (issued[p.gift][p.finish] === GIFTS[p.gift].finishes[p.finish].cap) { await fails(give(a, id, b.address, i), 'SoldOut'); continue; }
        await give(a, id, b.address, i); has.set(id, { who: b.address, turn: 0, price: 0n, hands: 1 }); issued[p.gift][p.finish]++; given += cost(id); continue;
      }
      const [id, q] = [...has][rnd(has.size)], owner = people.find((p) => p.address === q.who)!;
      if (act === 2) { await send(owner, 'transferFrom', [q.who, b.address, id]); Object.assign(q, { who: b.address, turn: q.turn + 1, price: 0n, hands: q.hands + 1 }); }
      else if (act === 3) { if (a !== owner) await fails(send(a, 'transferFrom', [q.who, a.address, id]), 'ERC721InsufficientApproval'); }
      else if (act === 4) { const price = BigInt(rnd(90_000_000)); await send(c.relayer, 'setPrice', [id, price, FAR, await owner.signTypedData(priceOrder({ chainId: 31337, gifts, id, price, turn: q.turn, deadline: FAR }))]); q.turn++; q.price = price; }
      else {
        const args = async (price: bigint) => [id, b.address, a.address, salt(10_000 + i), FAR, await a.signTypedData(payment({ usdc: domain(), gifts, payer: a.address, price, validBefore: FAR, nonce: buyNonce(id, b.address, q.who, q.turn, salt(10_000 + i)) }))];
        if (!q.price) { await fails(send(c.relayer, 'buyWithAuthorization', await args(1n)), 'NotForSale'); continue; }
        await send(c.relayer, 'buyWithAuthorization', await args(q.price)); sold += q.price; fees += (q.price * 200n) / 10_000n; Object.assign(q, { who: b.address, turn: q.turn + 1, price: 0n, hands: q.hands + 1 });
      }
    }
    expect(await money(gifts)).toBe(0n); expect(await money(c.treasury.address)).toBe(given + fees); expect((await Promise.all(people.map((p) => money(p.address)))).reduce((a, b) => a + b, 0n)).toBe(start - given - fees);
    expect(await read('totalSupply')).toBe(BigInt(has.size)); expect(await read('paidForGifts')).toBe(given); expect(await read('paidBetweenPeople')).toBe(sold);
    for (const p of people) { const [ids, total] = await read<[bigint[], bigint]>('giftsOf', [p.address, 0n, 1000n]); const mine = [...has].filter(([, q]) => q.who === p.address).map(([id]) => id); expect(total).toBe(BigInt(mine.length)); expect(new Set(ids)).toEqual(new Set(mine)); }
    expect(new Set((await read<[bigint[], bigint]>('forSale', [0n, 1000n]))[0])).toEqual(new Set([...has].filter(([, q]) => q.price).map(([id]) => id)));
    const views = await read<GiftView[]>('look', [[...has.keys()]]); [...has.values()].forEach((q, i) => expect(views[i]).toMatchObject({ owner: q.who, turn: q.turn, salePrice: q.price, hands: q.hands }));
    for (const [x, gift] of issued.entries()) expect((await read<GiftView[]>('look', [gift.map((_, m) => g(m, 23, 23, x))])).map((v) => v.modelIssued)).toEqual(gift);
  }, 180_000);
});
