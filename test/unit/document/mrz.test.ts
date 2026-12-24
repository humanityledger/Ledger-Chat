/** lib/document/mrz.ts: A14 and A17, and the three layouts of ICAO Doc 9303. */
import { describe, expect, it } from 'vitest';
import { ANNA, der, dg1Of, td1, td3 } from '@/test/helpers/document-maker';
import { birthDate, checkDigit, parseDg1, parseMrz } from '@/lib/document/mrz';
import { countryMatches } from '@/lib/document/countries';

const TODAY = new Date('2026-12-24T12:00:00Z');
const read = (z: string) => parseMrz(z, TODAY);

describe('the specimens printed in Doc 9303', () => {
  it('passport (part 4)', () => {
    expect(read('P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<L898902C36UTO7408122F1204159ZE184226B<<<<<10')).toMatchObject({
      format: 'TD3', kind: 'P', issuer: 'UTO', number: 'L898902C3', nationality: 'UTO', surname: 'ERIKSSON', given: 'ANNA MARIA', birth: '1974-08-12', sex: 'F', expiry: '2012-04-15', centuryUncertain: false,
    });
  });
  it('identity card (part 5)', () => {
    expect(read('I<UTOD231458907<<<<<<<<<<<<<<<7408122F1204159UTO<<<<<<<<<<<6ERIKSSON<<ANNA<MARIA<<<<<<<<<<')).toMatchObject({ format: 'TD1', kind: 'I', issuer: 'UTO', number: 'D23145890', surname: 'ERIKSSON', given: 'ANNA MARIA', expiry: '2012-04-15' });
  });
  it('the middle size (part 6)', () => {
    expect(read('I<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<D231458907UTO7408122F1204159<<<<<<<6')).toMatchObject({ format: 'TD2', number: 'D23145890', nationality: 'UTO', birth: '1974-08-12' });
  });
  it('the check digit of the standard', () => {
    expect(checkDigit('520727')).toBe('3');
    expect(checkDigit('AB2134<<<')).toBe('5');
  });
});

describe('what a wrong zone does', () => {
  it('A14: any single character changed in a checked field is noticed', () => {
    const z = td3(ANNA);
    for (const at of [45, 48, 53, 57, 60, 63, 65, 70, 71, 86, 87]) {
      const c = String((Number(z[at].replace(/\D/, '') || 0) + 3) % 10 || 5); // a digit of another weight: letters and digits ten apart look the same to the sum
      expect(() => read(z.slice(0, at) + c + z.slice(at + 1)), `position ${at}`).toThrow(/MRZ_/);
    }
  });
  it('another length, another alphabet, a visa, or bytes around it', () => {
    expect(() => read(td3(ANNA).slice(1))).toThrow('MRZ_FORMAT');
    expect(() => read(td3(ANNA).toLowerCase())).toThrow('MRZ_FORMAT');
    expect(() => read('V' + td3(ANNA).slice(1))).toThrow('MRZ_FORMAT');
    const dg1 = dg1Of(td3(ANNA));
    expect(parseDg1(dg1, TODAY).number).toBe('L898902C3');
    expect(() => parseDg1(Buffer.concat([dg1, Buffer.from([0])]), TODAY)).toThrow('MRZ_FORMAT');
    expect(() => parseDg1(dg1.subarray(2), TODAY)).toThrow('MRZ_FORMAT');
    expect(() => parseDg1(der(0x61, dg1.subarray(2), Buffer.from([5, 0])), TODAY)).toThrow('MRZ_FORMAT'); // something else beside the zone
    expect(() => parseDg1(der(0x61, der(0x04, Buffer.from(td3(ANNA)))), TODAY)).toThrow('MRZ_FORMAT'); // the zone under another tag
  });
  it('a date that does not exist, or a birth with unknown parts', () => {
    expect(() => read(td3({ ...ANNA, birth: '740231' }))).toThrow('MRZ_DATE');
    expect(() => read(td3({ ...ANNA, birth: '74<<<<' }))).toThrow('MRZ_DATE');
    expect(() => read(td3({ ...ANNA, expiry: '321301' }))).toThrow('MRZ_DATE');
  });
});

describe('names and numbers that do not fit', () => {
  it('a document number longer than its field goes on in the optional data', () => {
    expect(read(td1({ ...ANNA, number: 'D23145890734' }))).toMatchObject({ number: 'D23145890734', issuer: 'ESP' });
    const z = td1({ ...ANNA, number: 'D23145890734' });
    expect(() => read(z.slice(0, 16) + '9' + z.slice(17))).toThrow('MRZ_CHECK');
  });
  it('a surname that fills the field leaves no given name, and is still a person', () => {
    expect(read(td1({ ...ANNA, surname: 'FERNANDEZ<DE<LA<VEGA<Y<GONZALEZ', given: '' }))).toMatchObject({ surname: 'FERNANDEZ DE LA VEGA Y GONZALE', given: '' });
    expect(read(td3({ ...ANNA, given: '' }))).toMatchObject({ surname: 'ERIKSSON', given: '' });
  });
});

describe('A17: two digits for a year', () => {
  const on = (d: string) => birthDate(d, TODAY);
  it('takes the later century unless it has not happened yet, and says when both are possible', () => {
    expect(on('740812')).toEqual({ birth: '1974-08-12', uncertain: false });
    expect(on('300101')).toEqual({ birth: '1930-01-01', uncertain: false }); // read as 2030 by the library used until now
    expect(on('261225')).toEqual({ birth: '1926-12-25', uncertain: false }); // tomorrow, so a hundred years ago
    expect(on('261224')).toEqual({ birth: '2026-12-24', uncertain: true }); // born today, or a hundred years old
    expect(on('010101')).toEqual({ birth: '2001-01-01', uncertain: true });
    expect(on('000229')).toEqual({ birth: '2000-02-29', uncertain: false }); // 1900 had no 29 February
  });
});

describe('A04: the country that signs and the country that is named', () => {
  it('ISO codes, and the ones ICAO adds', () => {
    for (const [c, s] of [['ES', 'ESP'], ['RO', 'ROU'], ['DE', 'D'], ['de', 'D'], ['GB', 'GBD'], ['HK', 'CHN'], ['UN', 'UNO'], ['EU', 'EUE'], ['KS', 'RKS']]) expect(countryMatches(c, s), `${c} ${s}`).toBe(true);
    for (const [c, s] of [['ES', 'D'], ['FR', 'DEU'], ['', 'ESP'], ['ES', ''], ['ESP', 'ESP'], ['CN', 'HKG'], ['ZZ', 'ZZZ']]) expect(countryMatches(c, s), `${c} ${s}`).toBe(false);
  });
});
