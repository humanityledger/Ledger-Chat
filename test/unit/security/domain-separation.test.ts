/**
 * K2 (26 Dec 2026): nothing signed or committed for one use is good for another. The table for people is docs/security/DOMAINS.md; this
 * reads the numbers from the sources, and puts every signature where it does not belong. SolvencyVault had taken the separator of
 * PaymentStream: the network keeps the nullifiers of two contracts apart, so nothing could be done with it, and it is not deployed.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SiweMessage } from 'siwe';
import { hashMessage, hashTypedData, recoverAddress, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { DomainSeparator } from '@aztec-labs/constants';
import { pairStatement } from '@/lib/agents/pairing';
import { WALLET_TYPED_DATA, WALLET_TYPED_DATA_ALPHA } from '@/lib/aztec/wallet/keys';
import { inviteMessage, verifyInvite, type InvitePayload } from '@/lib/g8/invite';
import { DOM_SEP } from '@/lib/g8/constants';
import { buyNonce, giveNonce, passOnOrder, payment, priceOrder } from '@/lib/gifts/contract';

const read = (f: string) => readFileSync(f, 'utf8');
const crates = readdirSync('contracts/aztec').map((c) => `contracts/aztec/${c}/src/main.nr`);

describe('the separators of the hashes', () => {
  const noir = [...crates, 'circuits/g8_admission/src/main.nr'].flatMap((f) => [...read(f).matchAll(/global (DOM_SEP__\w+): u32\s*= (\d+);/g)].map((m) => ({ name: m[1], value: Number(m[2]), where: f })));
  const ts = ['lib/aztec/agreements.ts', 'lib/aztec/credential-tree.ts', 'lib/aztec/private-fees.ts'].flatMap((f) => [...read(f).matchAll(/export const (DOM_SEP__\w+) = ([\d_]+);/g)].map((m) => ({ name: m[1], value: Number(m[2].replace(/_/g, '')), where: f })));
  const g8 = Object.entries(DOM_SEP).map(([k, value]) => ({ name: `DOM_SEP__G8_${k}`, value, where: 'lib/g8/constants.ts' }));
  const all = [...noir, ...ts, ...g8];

  it('one name has one number, in Noir and in TypeScript', () => {
    expect(noir.length).toBeGreaterThanOrEqual(15);
    const byName = new Map<string, Set<number>>();
    for (const s of all) byName.set(s.name, (byName.get(s.name) ?? new Set()).add(s.value));
    expect([...byName].filter(([, v]) => v.size > 1)).toEqual([]);
    for (const name of ['DOM_SEP__CLAIM_SECRET', 'DOM_SEP__IDENTITY_COMMITMENT', 'DOM_SEP__IDENTITY_LEAF', 'DOM_SEP__MERKLE_NODE', 'DOM_SEP__G8_LEAF']) expect(all.filter((s) => s.name === name).length, name).toBeGreaterThan(1);
  });
  it('one number has one name, ours and those of the protocol together', () => {
    const protocol = Object.entries(DomainSeparator).filter(([, v]) => typeof v === 'number').map(([k, v]) => ({ name: `aztec ${k}`, value: v as number, where: '@aztec-labs/constants' }));
    expect(protocol.length).toBeGreaterThan(30);
    const byNumber = new Map<number, Set<string>>();
    for (const s of [...all, ...protocol]) byNumber.set(s.value, (byNumber.get(s.value) ?? new Set()).add(s.name));
    expect([...byNumber].filter(([, names]) => names.size > 1).map(([n, names]) => `${n}: ${[...names].join(', ')}`)).toEqual([]);
    for (const s of all) expect(s.value, s.name).toBeLessThan(2 ** 32);
  });
  it('no contract hashes with a number written in place, where this would not see it', () => {
    for (const f of [...crates, 'circuits/g8_admission/src/main.nr']) expect(read(f).match(/poseidon2_hash_with_separator\([\s\S]{0,200}?\],\s*\d+/g) ?? [], f).toEqual([]);
  });
});

describe('the labels of the keys', () => {
  it('no two keys of the account come out of the same label', () => {
    const files = ['lib/aztec/wallet/keys.ts', 'lib/aztec/wallet/root-v2.ts', 'lib/aztec/wallet/passkey.ts', 'lib/g8/passkeyAccount.ts', 'lib/g8/signInKey.ts', 'lib/g8/deviceKey.ts', 'lib/portal/receivers.ts'];
    const labels = files.flatMap((f) => [...new Set([...read(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').matchAll(/['"`](hl\/[a-z0-9/-]+\/v\d+(?:\/[a-z-]+)?)/g)].map((m) => m[1]))].map((label) => ({ label, f })));
    expect(labels.length).toBeGreaterThan(10);
    const seen = new Map<string, string[]>();
    for (const { label, f } of labels) seen.set(label, [...(seen.get(label) ?? []), f]);
    expect([...seen].filter(([, f]) => f.length > 1)).toEqual([]);
  });
});

/* ── What the key of the account signs ── */
const ana = privateKeyToAccount(`0x${'a1'.repeat(32)}`), bob = `0x${'b0'.repeat(20)}` as const, contract = `0x${'c0'.repeat(20)}` as const, other = `0x${'c1'.repeat(20)}` as const;
const usdc = (chainId: number) => ({ name: 'USD Coin', version: '2', chainId, verifyingContract: `0x${'50'.repeat(20)}` as Hex }), salt = `0x${'5a'.repeat(32)}` as Hex;
const invite: InvitePayload = { v: 'hl-invite-v1', issuer: ana.address.toLowerCase(), jti: 'd'.repeat(32), exp: 4_000_000_000 };
const login = (over = {}) => new SiweMessage({ domain: 'ledgerchat.org', uri: 'https://ledgerchat.org', address: ana.address, statement: 'Sign in to Ledger Chat.', version: '1', chainId: 1, nonce: 'abcdefgh12345678', issuedAt: '2026-12-26T10:00:00.000Z', ...over }).prepareMessage();
const text = (message: string) => ({ digest: hashMessage(message), sign: () => ana.signMessage({ message }) });
const typed = (t: object) => ({ digest: hashTypedData(t as never), sign: () => ana.signTypedData(t as never) });
const order = { chainId: 1, gifts: contract, id: 7n, turn: 3, deadline: 4_000_000_000n };
const pay = (o: object = {}) => typed(payment({ usdc: usdc(1), gifts: contract, payer: ana.address, price: 1_000_000n, validBefore: 4_000_000_000n, nonce: giveNonce(7n, bob, salt), ...o }));
const SIGNED: Record<string, { digest: Hex; sign: () => Promise<Hex> }> = {
  'sign in': text(login()),
  'sign in to another website': text(login({ domain: 'example.org', uri: 'https://example.org' })),
  'sign in, another nonce': text(login({ nonce: 'zzzzzzzz12345678' })),
  invite: text(inviteMessage(invite)),
  'another invite': text(inviteMessage({ ...invite, jti: 'e'.repeat(32) })),
  'link the agent of a computer': text(pairStatement({ address: ana.address.toLowerCase(), name: 'Ana', computer: 'Mac', pub: 'x' })),
  'open the private wallet, test network': typed(WALLET_TYPED_DATA),
  'open the private wallet, real money': typed(WALLET_TYPED_DATA_ALPHA),
  'pass a gift on': typed(passOnOrder({ ...order, to: bob })),
  'pass a gift on, another network': typed(passOnOrder({ ...order, to: bob, chainId: 8453 })),
  'pass a gift on, another contract': typed(passOnOrder({ ...order, to: bob, gifts: other })),
  'pass a gift on, later': typed(passOnOrder({ ...order, to: bob, turn: 4 })),
  'ask a price for a gift': typed(priceOrder({ ...order, price: 1_000_000n })),
  'pay a gift': pay(),
  'pay a gift for somebody else': pay({ nonce: giveNonce(7n, other, salt) }),
  'pay a gift, another network': pay({ usdc: usdc(8453) }),
  'pay a gift, another contract': pay({ gifts: other }),
  'buy a gift from somebody': pay({ nonce: buyNonce(7n, bob, other, 3, salt) }),
  'buy the same gift once it has changed hands': pay({ nonce: buyNonce(7n, bob, other, 4, salt) }),
};

describe('each signature of the account, everywhere it does not belong', () => {
  it('is good for its own and for none of the others', async () => {
    const names = Object.keys(SIGNED), sigs = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await SIGNED[n].sign()] as const)));
    for (const made of names) for (const used of names) {
      const who = await recoverAddress({ hash: SIGNED[used].digest, signature: sigs[made] });
      expect(who === ana.address, `«${made}» used to «${used}»`).toBe(made === used);
    }
  });
  it('and the code that checks them says the same: no other signature opens an account or lets anybody in', async () => {
    for (const [name, s] of Object.entries(SIGNED)) {
      const sig = await s.sign();
      const enters = await new SiweMessage(login()).verify({ signature: sig, nonce: 'abcdefgh12345678', domain: 'ledgerchat.org' }, { suppressExceptions: true });
      expect(enters.success, name).toBe(name === 'sign in');
      expect((await verifyInvite({ payload: invite, sig })).ok, name).toBe(name === 'invite');
    }
  });
});
