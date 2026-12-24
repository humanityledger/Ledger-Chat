/** The weekly look at the domain, the certificate and the records of the mail (scripts/ops/expiries.mjs). */
import { describe, expect, it } from 'vitest';
import { domainEnds, firstThatAnswers, mailGaps, verdict } from '../../../scripts/ops/expiries.mjs';

const NOW = Date.parse('2027-01-01T00:00:00Z');
describe('what ends on a date', () => {
  it('30 days is well for the domain, 29 is not; the certificate, which is renewed by itself, from 14; what cannot be read is not well', () => {
    expect(verdict('certificate', '2027-01-15T00:00:00Z', NOW).ok).toBe(true); expect(verdict('certificate', '2027-01-14T00:00:00Z', NOW).ok).toBe(false);
    expect(verdict('domain', '2027-01-31T00:00:00Z', NOW)).toEqual({ ok: true, line: 'domain: 30 days left (2027-01-31)' });
    expect(verdict('domain', '2027-01-30T23:00:00Z', NOW).ok).toBe(false);
    expect(verdict('certificate', 'Mar  5 12:00:00 2027 GMT', NOW).line).toBe('certificate: 63 days left (2027-03-05)');
    for (const bad of [null, undefined, 'soon']) expect(verdict('domain', bad, NOW)).toEqual({ ok: false, line: 'domain: the date could not be read' });
  });
  it('takes the end of the registration, not another date', () => {
    expect(domainEnds({ events: [{ eventAction: 'registration', eventDate: '2025-01-01' }, { eventAction: 'expiration', eventDate: '2028-01-01' }] })).toBe('2028-01-01');
    expect(domainEnds({ events: [] })).toBeNull(); expect(domainEnds(null)).toBeNull();
  });
  it('asks the next source when one fails or answers without a date, and says nothing it does not know', async () => {
    const no = async () => { throw new Error('HTTP 403'); };
    expect(await firstThatAnswers([['a', no], ['b', async () => null], ['c', async () => '2028-01-01']], 0)).toBe('2028-01-01'); expect(await firstThatAnswers([['a', no]], 0)).toBeNull();
  });
  it('names the records of the mail that are missing', () => {
    expect(mailGaps({ root: [], dkim: [], dmarc: [] })).toEqual(['SPF', 'DKIM', 'DMARC']);
    expect(mailGaps({ root: [['v=spf1 include:x ~all']], dkim: [['p=' + 'A'.repeat(200), 'B']], dmarc: [['v=DMARC1; p=none']] })).toEqual([]);
    expect(mailGaps({ root: [['google-site-verification=v=spf1']], dkim: [['p=']], dmarc: [] })).toEqual(['SPF', 'DKIM', 'DMARC']);
  });
});
