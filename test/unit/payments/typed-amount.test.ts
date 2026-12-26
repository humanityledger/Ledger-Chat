/** What a person types as an amount is read in one way, or not at all (docs/plan/PROTOCOLO_MAESTRO.md §8.3, 26 Dec 2026). */
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { AMOUNT_SAYS, typedAmount } from '@/lib/aztec/wallet/amounts';

const dictionary = (l: string): Record<string, string> => Object.assign({}, JSON.parse(readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')),
  ...readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`lib/i18n/messages/${l}.d/${f}`, 'utf8'))));
const ETH = 18, USDC = 6, says = (text: string, decimals = USDC) => typedAmount(text, decimals).problem?.says ?? null, units = (text: string, decimals = USDC) => typedAmount(text, decimals).units;

describe('an amount typed by a person', () => {
  it.each([['5', 5_000_000n, '5'], ['1.5', 1_500_000n, '1.5'], ['1,5', 1_500_000n, '1.5'], [' 10 ', 10_000_000n, '10'], ['1.', 1_000_000n, '1'], ['0.000001', 1n, '0.000001'], ['1000', 1_000_000_000n, '1000'],
    ['0,500', 500_000n, '0.500'], ['12.3456', 12_345_600n, '12.3456'], ['1000.123', 1_000_123_000n, '1000.123']])('%j is %s units, and is shown as %s', (text, n, shown) => {
    expect(typedAmount(text, USDC)).toEqual({ units: n, text: shown, problem: null });
  });
  it.each(['1.000', '1,000', '12.500', '999,999'])('%j may be a thousand or one: nobody guesses', (text) => { expect(says(text)).toBe(AMOUNT_SAYS.thousand); expect(units(text)).toBeNull(); });
  it.each(['1,000.50', '1.000,50', '1.000.000', '1,5,'])('%j has two separators', (text) => { expect(units(text)).toBeNull(); expect(says(text)).not.toBeNull(); });
  it.each(['1e3', '1E3', '-1', '+1', '0x10', 'abc', '.', ',5', '.5', '1 000', '1\u00a0000', '１', '٣', '007', '01.5', 'NaN', 'Infinity', '1_000', '$5', '5€'])('%j is not an amount', (text) => {
    expect(units(text)).toBeNull(); if (text !== '.') expect(says(text)).toBe(AMOUNT_SAYS.form);
  });
  it('decimals that the token does not have are refused, and never rounded', () => {
    expect(typedAmount('1.2345678', USDC)).toEqual({ units: null, text: '1.2345678', problem: { says: AMOUNT_SAYS.decimals, vars: { n: 6 } } });
    expect(units('0.0000019')).toBeNull(); expect(units(`0.${'0'.repeat(17)}1`, ETH)).toBe(1n); expect(units(`0.${'0'.repeat(18)}1`, ETH)).toBeNull(); expect(units('1.5', 0)).toBeNull(); expect(units('2', 0)).toBe(2n);
  });
  it('nothing, or still a zero, is not an amount and not a fault', () => { for (const text of ['', '  ', '0', '0.', '0,', '0.0', '0.00', '00']) expect(units(text), text).toBeNull(); for (const text of ['', '0', '0.', '0.0', '0,00']) expect(says(text), text).toBeNull(); });
  it('what does not fit in 128 bits is refused', () => {
    const most = 2n ** 128n - 1n; expect(units(String(most), 0)).toBe(most); expect(typedAmount(String(most + 1n), 0)).toMatchObject({ units: null, problem: { says: AMOUNT_SAYS.large } }); expect(units('9'.repeat(400), ETH)).toBeNull();
  });
  it('says why in the five languages', () => {
    for (const l of ['es', 'de', 'ru', 'zh']) for (const s of Object.values(AMOUNT_SAYS)) { const w = dictionary(l)[s]; expect(w, `${l}: ${s}`).toBeTruthy(); expect(w === s).toBe(false); expect(w.includes('{n}')).toBe(s.includes('{n}')); }
  });
});

describe('every form that signs with an Ethereum wallet', () => {
  const FORMS = ['components/chat/NativeCryptoSendModal.tsx', 'components/chat/SendTipModal.tsx', 'components/zk/FeeSponsor.tsx', 'components/zk/ZkBridgePortal.tsx'];
  it('reads it with that reader, and with no other', () => {
    for (const f of FORMS) { const s = readFileSync(f, 'utf8'); expect(s, f).toMatch(/typedAmount\(amount, /); expect(s, f).not.toMatch(/replace\(',', '\.'\)|Number\(amount|parseFloat\(amount/); }
    // viem's own reader rounds the decimals that are too many. It is for numbers that the app writes.
    const viem = spawnSync('git', ['grep', '-l', '-E', "import \\{[^}]*\\b(parseUnits|parseEther)\\b[^}]*\\} from 'viem'", '--', 'app', 'components', 'hooks'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
    expect(viem).toEqual([]);
  });
  it('shows and writes in the chat the number it signs, and not the text', () => {
    expect(readFileSync(FORMS[0], 'utf8')).toContain('onSent(hash, typed.text, selectedToken.symbol)'); expect(readFileSync(FORMS[1], 'utf8')).toContain('onTipSent({ amount: typed.text,');
    for (const f of FORMS) expect(readFileSync(f, 'utf8'), f).not.toMatch(/\{\s*amount \|\| '[0?]'/);
  });
});
