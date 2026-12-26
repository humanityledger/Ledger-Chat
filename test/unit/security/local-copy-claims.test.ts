/**
 * K5 (26 Dec 2026): what the public pages say about the copy of the messages that the browser keeps, in the five languages. Two days after the
 * correction (docs/security/XMTP_DB_KEY.md), the page about messages still said that the copy had a key of its own and that its files alone
 * could not be read.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { messaging } from '@/lib/docs/pages/ledger-chat';
import { readDictionary } from '@/lib/i18n/fragments';

const LANGUAGES = ['es', 'de', 'ru', 'zh'] as const;
const all = Object.fromEntries(LANGUAGES.map((l) => [l, { ...(JSON.parse(readFileSync(`lib/i18n/docs/${l}.json`, 'utf8')) as Record<string, string>), ...readDictionary(l) }]));

describe('the copy of the messages in the browser', () => {
  const SAYS_ENCRYPTED: Record<'en' | (typeof LANGUAGES)[number], RegExp> = {
    en: /\b(local|browser'?s?) (history|copy)\b[^.]*\b(is|kept|stored) (encrypted|sealed)\b|encrypted on this device and never sent/i,
    es: /(historial|copia) local[^.]* se cifra|se cifra en este dispositivo y nunca/i,
    de: /lokale (Verlauf|Kopie) (ist|wird)\b[^.]* verschlüsselt|auf diesem Gerät verschlüsselt und nie/i,
    ru: /локальная (история|копия)[^.]*(шифруется|зашифрована)|шифруется на этом устройстве и никогда/i,
    zh: /本地(历史记录|副本)使用[^。]*加密|在本设备上加密，从不/,
  };
  const pages = readdirSync('lib/docs/pages').filter((f) => f !== 'changelog.ts').map((f) => readFileSync(`lib/docs/pages/${f}`, 'utf8')).join('\n');
  it('no page says that it is encrypted', () => { expect(pages.match(SAYS_ENCRYPTED.en)?.[0]).toBeUndefined(); });
  // What the changelog said on its day stays as it was said.
  it.each(LANGUAGES)('%s: nor its translation', (l) => {
    expect(Object.entries(all[l]).filter(([en, here]) => !/^\*\*(New|Fixed|Security|Improved)\.\*\*/.test(en) && (SAYS_ENCRYPTED.en.test(en) || SAYS_ENCRYPTED[l].test(here))).map(([, here]) => here.slice(0, 160))).toEqual([]);
  });
  it('the page about messages says that it is not, for as long as the engine leaves it so', () => {
    // scripts/xmtp/local-db-encryption.mjs says when that changes: this sentence and this test go together.
    expect(readFileSync('docs/security/XMTP_DB_KEY.md', 'utf8')).toMatch(/^# The copy of the messages in the browser is not encrypted/);
    const said = JSON.stringify(messaging.blocks);
    expect(said).toContain('writes that copy without encrypting it');
    expect(said).toContain('also after you sign out');
    for (const l of LANGUAGES) expect(all[l]['The copy in your browser is not encrypted'], l).toMatch({ es: /no está cifrada/, de: /nicht verschlüsselt/, ru: /не зашифрована/, zh: /未加密/ }[l]);
  });
  it('the list of what only your device keeps says it of each one, and what signing out leaves', () => {
    for (const x of ['The browser keeps it without encrypting it', 'so signing out keeps it. It is not encrypted.', 'only to your own devices', 'older messages come back only from a backup that you exported']) expect(pages).toContain(x);
    const NOT: Record<(typeof LANGUAGES)[number], RegExp> = { es: /sin cifrar|No está cifrado/, de: /unverschlüsselt|nicht verschlüsselt|ohne sie zu verschlüsseln/, ru: /без шифрования|не зашифрованы/, zh: /不加密|未加密/ };
    for (const start of ['The XMTP software that runs in your browser writes that copy', 'Your message history. The browser keeps it', 'The record of your private payments:']) {
      const en = Object.keys(all.es).filter((k) => k.startsWith(start)); expect(en, start).toHaveLength(1);
      for (const l of LANGUAGES) expect(all[l][en[0]], `${l}: ${start}`).toMatch(NOT[l]);
    }
  });
});
