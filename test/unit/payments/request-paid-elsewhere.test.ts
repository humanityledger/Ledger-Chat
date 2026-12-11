/**
 * E-412 (12 Dec 2026): a request paid from one device must not be paid again, unnoticed, from
 * another. The paid record lives in each device's localStorage, but the payment message that names
 * the request is in the synced chat history; the "Pay" button reads it and the form asks first.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { buildPaymentMessage, parsePaymentMessage } from '@/lib/payments/payment-message';
import { isPayPrefill, requestNamedInHistory } from '@/lib/payments/request-draft';

const TOKEN = { symbol: 'cUSDC', address: `0x${'1'.repeat(64)}` };
const TX = `0x${'a'.repeat(64)}`;
const paid = (requestId?: string) => buildPaymentMessage({ network: 'mainnet', token: TOKEN, txHash: TX, requestId });

describe('a request already paid in the chat history', () => {
  it('is found by its id among payment messages only', () => {
    const history = ['hello', { not: 'a payment' }, paid(), paid('req_aaaaaaaa')];
    expect(requestNamedInHistory(history, 'req_aaaaaaaa', parsePaymentMessage)).toBe(true);
    expect(requestNamedInHistory(history, 'req_bbbbbbbb', parsePaymentMessage)).toBe(false);
    expect(requestNamedInHistory([], 'req_aaaaaaaa', parsePaymentMessage)).toBe(false);
  });

  it('a request id written in a plain text message does not count', () => {
    expect(requestNamedInHistory(['paid req_aaaaaaaa'], 'req_aaaaaaaa', parsePaymentMessage)).toBe(false);
  });

  it('the prefill carries the hint as a boolean only', () => {
    const base = { requestId: 'req_aaaaaaaa', token: 'CUSDC', amount: '5' };
    expect(isPayPrefill(base)).toBe(true);
    expect(isPayPrefill({ ...base, maybePaidElsewhere: true })).toBe(true);
    expect(isPayPrefill({ ...base, maybePaidElsewhere: 'yes' })).toBe(false);
  });

  it('the chat checks the history when "Pay privately" is pressed', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toMatch(/requestNamedInHistory\(messagesRef\.current\.map\(\(m\) => m\?\.content\), detail\.requestId, parsePaymentMessage\)/);
    expect(chat).toMatch(/setPayPrefill\(\{ \.\.\.detail, maybePaidElsewhere \}\)/);
  });

  it('the form will not send until the payer confirms it is unpaid', () => {
    const form = fs.readFileSync('components/chat/ZkMoneyModal.tsx', 'utf8');
    expect(form).toMatch(/const needsUnpaidConfirm = !!prefill\?\.maybePaidElsewhere && !confirmedUnpaid;/);
    expect(form).toMatch(/if \(busy \|\| blockedFor\(useAck\) \|\| needsUnpaidConfirm\) return;/);
    expect(form).toMatch(/disabled=\{busy \|\| blocked \|\| !amount \|\| needsUnpaidConfirm\}/);
    expect(form).toContain('data-testid="maybe-paid-elsewhere"');
  });
});
