/**
 * @vitest-environment jsdom
 *
 * The card says how the document was checked, and never calls a chip without a face check a verified person.
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { IdentityCard } from '@/components/personhood/IdentityCard';
import type { LocalIdentity } from '@/lib/personhood/identity-local';

const W = '0x' + 'a'.repeat(40);
const card = (method: LocalIdentity['method']): LocalIdentity => ({ wallet: W, firstname: 'ANNA', lastname: 'ERIKSSON', birthdate: '1974-08-12', nationality: 'UTO', verifiedAt: '2026-12-24T10:00:00Z', method });
const text = (props: Parameters<typeof IdentityCard>[0]) => renderToStaticMarkup(createElement(IdentityCard, props)).replace(/<[^>]+>/g, ' ');

describe('the card', () => {
  it('ZKPassport: a verified person, as until now', () => {
    const t = text({ identity: card('zkpassport'), wallet: W });
    expect(t).toContain('Verified person');
    expect(t).toContain('ZKPassport');
    expect(t).not.toContain('Verified document');
  });
  it('our own check of the chip: a verified document, and neither a person nor ZKPassport', () => {
    for (const props of [{ identity: card('chip'), wallet: W }, { identity: null, wallet: W, method: 'chip' as const }]) {
      const t = text(props);
      expect(t).toContain('Verified document');
      expect(t).toContain('One document, one account');
      expect(t).not.toMatch(/Verified person|ZKPassport|One person/);
      expect(t).toContain('Not an identity document');
    }
  });
  it('the server has the last word over what a device kept', () => {
    expect(text({ identity: card('zkpassport'), wallet: W, method: 'chip' })).toContain('Verified document');
    expect(text({ identity: card('chip'), wallet: W, method: 'zkpassport' })).toContain('Verified person');
  });
});
