import { describe, expect, it } from 'vitest';
import { buildPayerShareLink, readPayerParam } from '@/lib/payments/payer-link';

const ADDR = '0x' + 'a'.repeat(64);
const OTHER = '0x' + 'b'.repeat(64);

describe('E-401b payer share link', () => {
  it('builds a clean wallet link containing only the payer address', () => {
    const link = buildPayerShareLink(ADDR.toUpperCase(), 'https://ledgerchat.org');
    expect(link).toBe(`https://ledgerchat.org/wallet?payer=${ADDR}`);
  });

  it('rejects invalid addresses and non-http origins', () => {
    expect(buildPayerShareLink('0x1234', 'https://ledgerchat.org')).toBeNull();
    expect(buildPayerShareLink(ADDR, 'javascript:alert(1)')).toBeNull();
  });

  it('reads valid payer parameter and ignores self-address', () => {
    expect(readPayerParam(`?payer=${ADDR}`, OTHER)).toBe(ADDR);
    expect(readPayerParam(`?payer=${ADDR}`, ADDR)).toBeNull();
    expect(readPayerParam('?payer=invalid', OTHER)).toBeNull();
  });
});
