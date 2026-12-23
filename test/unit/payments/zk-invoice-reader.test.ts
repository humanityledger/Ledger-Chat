/** The invoice in a message (lib/zk/zkInvoice.ts): written by another person, so every field is checked. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_FOREIGN_JSON, amount, foreignObject, moment, num, text, token } from '@/lib/zk/foreign-payload';
import { encodeInvoicePayload, parseInvoicePayload, type ZkInvoice } from '@/lib/zk/zkInvoice';

const invoice: ZkInvoice = {
  id: 'zinvoice_1', invoiceNumber: 'INV-2026-1234', title: 'Design work', senderTag: 'zk:ana', senderAddress: '0xaa', recipientTag: 'zk:leo', recipientAddress: '0xbb', token: 'USDC',
  items: [{ id: 'item_1', description: 'Hours', quantity: 2, unitPrice: 50, total: 100 }], subtotal: '100.00', taxRate: 10, taxAmount: '10.00', totalAmount: '110.00', notes: 'Thanks',
  dueDate: 1_767_000_000_000, createdAt: 1_766_000_000_000, status: 'unpaid',
};
const wire = (v: unknown) => `__ZK_INVOICE__:${JSON.stringify(v)}`;

describe('parseInvoicePayload', () => {
  it('reads back what the app writes, also with more than one colon', () => {
    expect(parseInvoicePayload(encodeInvoicePayload(invoice))).toEqual(invoice);
    expect(parseInvoicePayload(`__ZK_INVOICE__::${JSON.stringify(invoice)}`)).toEqual(invoice);
  });

  it.each([
    ['nothing', {}], ['null', null], ['a list', []], ['a number', 5],
    ['no items', { ...invoice, items: undefined }], ['items that are not a list', { ...invoice, items: { length: 3 } }], ['an item that is null', { ...invoice, items: [null] }],
    ['a total in words', { ...invoice, items: [{ description: 'x', total: 'a thousand' }] }], ['a negative total', { ...invoice, items: [{ description: 'x', total: -1 }] }],
    ['an object as title', { ...invoice, title: {} }], ['another token', { ...invoice, token: 'SCAM' }], ['another status', { ...invoice, status: 'settled' }],
    ['a date out of range', { ...invoice, dueDate: 1e300 }], ['a negative amount', { ...invoice, totalAmount: '-5' }], ['an amount in scientific notation', { ...invoice, totalAmount: '1e9' }],
    ['a title of a megabyte', { ...invoice, title: 'x'.repeat(1_000_000) }], ['300 items', { ...invoice, items: Array(300).fill(invoice.items[0]) }],
  ])('refuses %s', (_name, v) => { expect(parseInvoicePayload(wire(v))).toBeNull(); });

  it('drops an optional field that does not fit and never passes unknown ones on', () => {
    const read = parseInvoicePayload(wire({ ...invoice, notes: { html: '<b>' }, __proto__: { admin: true }, onClick: 'x' }));
    expect(read).not.toBeNull();
    expect(read).not.toHaveProperty('notes');
    expect(read).not.toHaveProperty('onClick');
  });

  it('whatever one field holds, the result is null or safe to draw', () => {
    const keys = Object.keys(invoice) as (keyof ZkInvoice)[];
    fc.assert(fc.property(fc.constantFrom(...keys), fc.jsonValue(), (key, value) => {
      const r = parseInvoicePayload(wire({ ...invoice, [key]: value }));
      if (!r) return;
      for (const k of ['invoiceNumber', 'title', 'senderTag', 'recipientTag', 'totalAmount', 'token', 'status'] as const) expect(typeof r[k]).toBe('string');
      for (const it of r.items) { expect(typeof it.description).toBe('string'); expect(it.total.toFixed(2)).toMatch(/^\d+\.\d\d$/); }
      expect(new Date(r.dueDate).toISOString()).toBeTruthy();
    }), { numRuns: 3000, seed: 7 });
  });
});

describe('the checks one by one', () => {
  it('foreignObject: only a plain object after the prefix, up to a size', () => {
    expect(foreignObject('__X__:{"a":1}', '__X__:')).toEqual({ a: 1 });
    for (const bad of ['{"a":1}', '__X__:', '__X__:[]', '__X__:null', '__X__:"a"', '__X__:{', 7, null, `__X__:{"a":"${'x'.repeat(MAX_FOREIGN_JSON)}"}`]) expect(foreignObject(bad, '__X__:')).toBeNull();
  });
  it('limits are inclusive', () => {
    expect(text('abc', 3)).toBe('abc'); expect(text('abcd', 3)).toBeUndefined(); expect(text(3)).toBeUndefined();
    expect(num(0, 0, 1)).toBe(0); expect(num(1, 0, 1)).toBe(1); expect(num(1.01, 0, 1)).toBeUndefined(); expect(num(-0.01, 0, 1)).toBeUndefined(); expect(num(NaN, 0, 1)).toBeUndefined(); expect(num('1', 0, 1)).toBeUndefined();
    expect(moment(8_000_000_000_000)).toBe(8_000_000_000_000); expect(moment(8_000_000_000_001)).toBeUndefined();
    expect(token('USDC')).toBe('USDC'); expect(token('usdc')).toBeUndefined();
  });
  it('amount: digits and at most one point', () => {
    for (const ok of ['0', '10', '10.50', '1.000000000000000001']) expect(amount(ok)).toBe(ok);
    for (const bad of ['', '.5', '5.', '1,5', '1e9', '-1', '+1', ' 1', '0x1', '٣', '1.0000000000000000001', '1'.repeat(25), 5]) expect(amount(bad), String(bad)).toBeUndefined();
  });
});
