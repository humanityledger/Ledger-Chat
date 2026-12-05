import { describe, expect, it } from 'vitest';
import { withEmptyGivenName } from '@/lib/personhood/verify';
import { normalizeNameTokens, personKey, verifiedDisplayName } from '@/lib/personhood/keys';

/** 5 Dec 2026: identity cards whose name field holds only the surnames (lib/personhood/verify.ts). */
describe('a document without a given name in its chip', () => {
  const result = {
    firstname: { disclose: { result: '' } },
    lastname: { disclose: { result: 'GONZALEZ DEL VALLE MENENDEZ' } },
    birthdate: { disclose: { result: '1990-01-01T00:00:00.000Z' } },
    facematch: { passed: true },
  };

  it('gives the SDK the surname it derives from the proof, and changes nothing else', () => {
    const { queryResult, emptyGiven } = withEmptyGivenName(result);
    expect(emptyGiven).toBe(true);
    expect(queryResult.firstname.disclose.result).toBe('GONZALEZ DEL VALLE MENENDEZ');
    expect(queryResult.lastname).toBe(result.lastname);
    expect(queryResult.facematch).toBe(result.facematch);
    expect(result.firstname.disclose.result).toBe('');
  });

  it('leaves every document with a given name untouched', () => {
    const normal = { ...result, firstname: { disclose: { result: 'ANA' } } };
    expect(withEmptyGivenName(normal).queryResult).toBe(normal);
    expect(withEmptyGivenName(normal).emptyGiven).toBe(false);
    const noLast = { firstname: { disclose: { result: '' } }, lastname: { disclose: { result: '' } } };
    expect(withEmptyGivenName(noLast).emptyGiven).toBe(false);
    expect(withEmptyGivenName(null).emptyGiven).toBe(false);
  });

  it('still makes a person key and a verified name', () => {
    const names = normalizeNameTokens('', 'GONZALEZ DEL VALLE MENENDEZ');
    expect(names).toBe('DEL GONZALEZ MENENDEZ VALLE');
    expect(personKey(Buffer.alloc(32, 1), names, '1990-01-01')).toBeTruthy();
    expect(verifiedDisplayName('', 'GONZALEZ DEL VALLE MENENDEZ')).toBe('Gonzalez D.');
  });
});
