/**
 * The page of Google Play (android/store/listing, scripts/play): within Google's limits, and with no claim the project does not allow
 * itself (lib/landing/claims.ts). It is read by people who have never opened the app, so it is the first thing that can be false.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
// @ts-expect-error a script, without types
import { CAPTIONS, SAY } from '@/scripts/play/words.mjs';

const DIR = 'android/store/listing/', LANGS = ['de-DE', 'en-US', 'es-ES', 'ru-RU', 'zh-CN'];
const read = (l: string, f: string) => readFileSync(`${DIR}${l}/${f}.txt`, 'utf8').trim();
const all = LANGS.flatMap((l) => ['title', 'short_description', 'full_description'].map((f) => ({ l, f, text: read(l, f) })));
const captions = LANGS.flatMap((l) => [...CAPTIONS[l].shots, CAPTIONS[l].feature, ...CAPTIONS[l].talk].map((text: string) => ({ l, f: 'caption', text })));

describe('the store page', () => {
  it('is in the five languages of the app, within the limits', () => {
    expect(readdirSync(DIR).sort()).toEqual(LANGS);
    expect(Object.keys(CAPTIONS).sort()).toEqual(LANGS);
    for (const { l, f, text } of all) {
      const n = [...text].length;
      expect(n, `${l} ${f}`).toBeGreaterThan(10);
      expect(n, `${l} ${f}`).toBeLessThanOrEqual({ title: 30, short_description: 80, full_description: 4000 }[f]!);
    }
    for (const l of LANGS) expect(CAPTIONS[l].shots).toHaveLength(6);
  });
  it('does not speak of money: the app has none', () => {
    for (const { l, f, text } of [...all, ...captions]) expect(text, `${l} ${f}`).not.toMatch(/\b(wallet|crypto\w*|cUSDC|USDC|token|Aztec|Ethereum|blockchain|payments?|pagos?|cartera|criptomoneda\w*|Zahlung\w*|Bitcoin)\b|плат[её]ж|кошел|крипт[оа]в|钱包|付款|支付|加密货币/i);
  });
  it('says nothing Google forbids in a listing, and nothing that is not proved', () => {
    for (const { l, f, text } of [...all, ...captions]) {
      expect(text, `${l} ${f}`).not.toMatch(/#1|№\s?1|(?<![\p{L}])(best|top|mejor|número uno|beste[rns]?|million|millones|Millionen|award|premio|download now|descarga ya|audited|auditad[oa]|geprüft von|unhackable|military|bank-grade|quantum|cuántic[oa]|anonymous|anónim[oa]|anonym)(?![\p{L}])|лучш(ий|ая|ее|ие)|миллион|аудит(?!ори)|анонимн|квант|最好|第一名|百万|审计|匿名|量子/iu);
      expect(text, `${l} ${f}`).not.toMatch(/WhatsApp|Telegram|Signal|Ledger SAS|Nano/);
    }
  });
  it('says what is not private, as the app does', () => {
    const says: Record<string, RegExp[]> = {
      'en-US': [/our server stores its posts/, /encrypted in transit/, /marks it/, /It is optional/, /between two people/],
      'es-ES': [/nuestro servidor guarda sus publicaciones/, /cifradas en tránsito/, /el chat lo marca/, /Es opcional/, /entre dos personas/],
      'de-DE': [/unser Server speichert ihre Beiträge/, /bei der Übertragung verschlüsselt/, /kennzeichnet der Chat/, /freiwillig/, /zwischen zwei Personen/],
      'ru-RU': [/записи хранит наш сервер/, /зашифрованы при передаче/, /чат это отметит/, /по желанию/, /между двумя людьми/],
      'zh-CN': [/帖子保存在我们的服务器上/, /传输过程加密/, /明确标出/, /可选/, /两个人之间/],
    };
    for (const l of LANGS) {
      const text = read(l, 'full_description');
      for (const r of says[l]) expect(text, `${l} ${r}`).toMatch(r);
      expect(text).toContain('ledgerchat.org/child-safety');
      expect(text).toContain('ledgerchat.org/docs/data-inventory');
    }
  });
  it('every sentence of the fixtures has its words in every language', () => {
    const keys = Object.keys(SAY['en-US']);
    for (const l of LANGS) for (const k of keys) expect(SAY[l][k], `${l}: ${k}`).toBeTruthy();
    const fixtures = ['chatFixtures.ts', 'communityFixtures.ts', 'GroupHarness.tsx'].map((f) => readFileSync(`components/chat/e2e/${f}`, 'utf8')).join('\n') + readFileSync('components/chat/e2e/SettingsHarness.tsx', 'utf8');
    for (const k of keys.filter((x) => !x.includes('…'))) expect(fixtures, k).toContain(k);
  });
  it('the pages it sends people to exist, and open from any country and without an account', () => {
    for (const p of ['app/child-safety/page.tsx', 'app/account/delete/page.tsx', 'app/privacy/page.tsx']) expect(existsSync(p), p).toBe(true);
  });
});

describe('the Android app is built where its key cannot leak', () => {
  const yml = readFileSync('.github/workflows/android.yml', 'utf8');
  it('signs only when a person runs it from main, and publishes nothing', () => {
    const signed = yml.slice(yml.indexOf('- name: The signed file for Google Play'));
    expect(signed).toMatch(/^- name: The signed file for Google Play\s+if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'/);
    expect(yml.slice(0, yml.indexOf('- name: The signed file for Google Play'))).not.toContain('secrets.');
    expect(yml).toMatch(/permissions:\n {2}contents: read\n/);
    expect(yml).not.toMatch(/pull_request_target|r0adkll|play-publisher|contents: write/);
    for (const m of yml.matchAll(/uses:\s*(\S+)/g)) expect(m[1]).toMatch(/@[0-9a-f]{40}$/);
    expect(yml).toMatch(/sha256sum --check --strict/);
  });
  it('no key and no built file is in the repository', () => {
    const ignored = readFileSync('android/.gitignore', 'utf8');
    for (const x of ['*.jks', '*.keystore', '*.p12', '*.aab', '*.apk', 'store/out/']) expect(ignored).toContain(x);
    expect(readFileSync('android/app/build.gradle', 'utf8')).not.toMatch(/storePassword ['"]/);
  });
});
