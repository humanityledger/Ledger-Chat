/**
 * W01 and W04 (prompt "100 errores nuevos", 18 Dec 2026).
 *
 * W01: a payment request carries a symbol and a token address. The card showed the message's symbol
 * while the Pay button used the token found by address, so "12.5 USDC" could open a payment of 12.5 ETH.
 * W04: a received request could ask for more than a u128 balance holds, or stay open for years.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  MAX_REQUEST_MS,
  REQUEST_SKEW_MS,
  buildPaymentRequest,
  parsePaymentRequest,
  requestCardState,
  requestProblem,
  requestTokenView,
} from '@/lib/payments/payment-message';

const ETH = { key: 'ETH', symbol: 'ETH', decimals: 18, address: '0x' + '11'.repeat(32) };
const USDC = { key: 'USDC', symbol: 'USDC', decimals: 6, address: '0x' + '22'.repeat(32) };
const TOKENS = [ETH, USDC];

describe('W01: the card shows the configured symbol and refuses an incoherent request', () => {
  it('a coherent request pays the token at its address', () => {
    const v = requestTokenView({ token: { symbol: 'USDC', address: USDC.address } }, TOKENS);
    expect(v).toEqual({ token: USDC, coherent: true, symbol: 'USDC' });
  });

  it('a request naming USDC with the ETH address has no token to pay with', () => {
    const v = requestTokenView({ token: { symbol: 'USDC', address: ETH.address } }, TOKENS);
    expect(v.coherent).toBe(false);
    expect(v.token).toBeNull();
    // What is shown is the token that would really move, never the message's word for it.
    expect(v.symbol).toBe('ETH');
  });

  it('symbol case and address case do not matter', () => {
    const v = requestTokenView({ token: { symbol: 'usdc', address: USDC.address.toUpperCase().replace('0X', '0x') } }, TOKENS);
    expect(v.token?.key).toBe('USDC');
  });

  it('an unknown token is not incoherent: it simply cannot be paid here', () => {
    const v = requestTokenView({ token: { symbol: 'XYZ', address: '0x' + '33'.repeat(32) } }, TOKENS);
    expect(v).toEqual({ token: null, coherent: true, symbol: 'XYZ' });
  });

  it('the card uses the view for the symbol, the amount and the Pay button', () => {
    const card = fs.readFileSync('components/chat/PaymentRequestCard.tsx', 'utf8');
    expect(card).toMatch(/const view = requestTokenView\(req, AZTEC_WALLET_CONFIG\.tokens\);/);
    expect(card).toMatch(/<CardAmount value=\{amountValue\} symbol=\{view\.symbol\} \/>/);
    expect(card).not.toMatch(/symbol=\{req\.token\.symbol\}/);
    expect(card).toMatch(/state\.kind === 'open' && !incoherent/);
  });
});

describe('W04: impossible requests are invalid', () => {
  const base = JSON.parse(buildPaymentRequest({
    network: 'mainnet',
    token: { symbol: 'USDC', address: USDC.address },
    amount: 5n,
    validForMs: 86400_000,
    now: 0,
    id: 'req_12345678',
  }));

  it('an honest request has no problem', () => {
    const req = parsePaymentRequest(JSON.stringify(base))!;
    expect(requestProblem(req, { now: 1000, sentAtMs: 0 })).toBeNull();
  });

  it('an amount of 2^128 or more is refused', () => {
    const req = parsePaymentRequest(JSON.stringify({ ...base, amount: (2n ** 128n).toString() }))!;
    expect(req).not.toBeNull();
    expect(requestProblem(req, { now: 1000 })).toBe('amount');
    expect(requestCardState(req, { network: 'mainnet', now: 1000, paidRequestIds: new Set() })).toEqual({ kind: 'invalid', problem: 'amount' });
  });

  it('a request open for longer than 30 days plus a day of clock skew is refused, measured from when it was sent', () => {
    const sent = Date.parse('2026-12-01T00:00:00Z');
    const year = parsePaymentRequest(JSON.stringify({ ...base, expiresAt: new Date(sent + 365 * 86400_000).toISOString() }))!;
    expect(requestProblem(year, { now: sent, sentAtMs: sent })).toBe('expiry');
    // Still refused eleven months later: the lifetime is judged from the message, not from today.
    expect(requestProblem(year, { now: sent + 330 * 86400_000, sentAtMs: sent })).toBe('expiry');
    const edge = parsePaymentRequest(JSON.stringify({ ...base, expiresAt: new Date(sent + MAX_REQUEST_MS + REQUEST_SKEW_MS).toISOString() }))!;
    expect(requestProblem(edge, { now: sent, sentAtMs: sent })).toBeNull();
  });

  it('a paid request stays paid even if it is invalid (nobody is asked to pay again)', () => {
    const req = parsePaymentRequest(JSON.stringify({ ...base, amount: (2n ** 128n + 1n).toString() }))!;
    expect(requestCardState(req, { network: 'mainnet', now: 1000, paidRequestIds: new Set(['req_12345678']) })).toEqual({ kind: 'paid' });
  });
});
