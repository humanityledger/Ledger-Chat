/**
 * Designs 009 (beta access), 010 (beta request sent) and 019 (verification completed), wave 33, 15 Dec 2026:
 * the board structure on ld-* pieces, with only what the code does. The Ethereum sign-in sentence of 009
 * disappears by itself after ETHEREUM_ACCESS_UNTIL; the places of 010 come from the server; 019 says what is
 * not kept without claiming that nothing else is.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { BETA_ACCESS_ROWS, ETHEREUM_ENTRY_NOTE, PAYMENTS_NOTE, ethereumEntryNote, formatAccessDate } from '@/lib/beta/access-summary';
import { ETHEREUM_ACCESS_UNTIL } from '@/lib/access/ethereum-wallet';
import { MAX_BETA_TESTERS } from '@/lib/beta/cusdc-beta';
import { placesLimit, sentAtTime } from '@/components/beta/BetaRequestForm';
import { readDictionary } from '@/lib/i18n/fragments';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const gate = read('components/beta/BetaGateView.tsx');
const form = read('components/beta/BetaRequestForm.tsx');
const center = read('components/g8/HumanVerificationCenter.tsx');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, readDictionary(l as 'es') as Record<string, string>]));

const END = Date.parse(ETHEREUM_ACCESS_UNTIL);

describe('009: what is open and what needs an invitation', () => {
  it('the three rows of the board, in its order, with icon-and-word states', () => {
    expect(BETA_ACCESS_ROWS.map((r) => [r.label, r.state, r.kind])).toEqual([
      ['Messages and calls', 'Open', 'ok'],
      ['Communities', 'Open', 'ok'],
      ['Private payments', 'By invitation', 'warn'],
    ]);
    expect(gate).toContain('<LdStatus kind={r.kind}>{t(r.state)}</LdStatus>');
    expect(gate).toContain('data-testid="beta-access-summary"');
  });
  it('the Ethereum sentence holds until 23:59:59 UTC on 31 Dec 2026 and is gone one second later', () => {
    expect(ETHEREUM_ACCESS_UNTIL).toBe('2026-12-31T23:59:59Z');
    expect(ethereumEntryNote(Date.parse('2026-12-15T12:00:00Z'))).toEqual({ key: ETHEREUM_ENTRY_NOTE, until: new Date(END) });
    expect(ethereumEntryNote(END)).not.toBeNull();
    expect(ethereumEntryNote(END + 1000)).toBeNull();
    expect(ethereumEntryNote(Date.parse('2027-01-01T00:00:00Z'))).toBeNull();
    expect(ethereumEntryNote(Date.now(), 'not a date')).toBeNull();
  });
  it('the date is the UTC calendar day, in the page language', () => {
    const until = new Date(END);
    expect(formatAccessDate(until, 'es')).toBe('31 de diciembre de 2026');
    expect(formatAccessDate(until, 'en')).toBe('December 31, 2026');
    expect(formatAccessDate(until, 'de')).toBe('31. Dezember 2026');
  });
  it('no invented end date for the payments beta, and the payments sentence stays', () => {
    expect(strip(gate + read('lib/beta/access-summary.ts'))).not.toMatch(/FECHA DE FIN|end of the beta/i);
    expect(gate).toContain('{t(PAYMENTS_NOTE)}');
    expect(PAYMENTS_NOTE).toBe('Private payments are only for invited people, with limits.');
    expect(gate).toContain('formatAccessDate(eth.until, locale)');
  });
});

describe('010: request sent', () => {
  it('places come from the server capacity, never above the program maximum', () => {
    expect(MAX_BETA_TESTERS).toBe(100);
    expect(placesLimit(50)).toBe(50);
    expect(placesLimit(null)).toBe(MAX_BETA_TESTERS);
    expect(placesLimit(undefined)).toBe(MAX_BETA_TESTERS);
    expect(placesLimit(0)).toBe(MAX_BETA_TESTERS);
    expect(placesLimit(-3)).toBe(MAX_BETA_TESTERS);
    expect(placesLimit(2.5)).toBe(MAX_BETA_TESTERS);
    expect(placesLimit(1000)).toBe(MAX_BETA_TESTERS);
    expect(gate).toContain('capacity={capacity}');
    expect(form).not.toMatch(/limited to 100/);
    expect(form).toContain('t("Tell us who you are and we will reply by email. Places are limited to {n} people.", { n: places })');
  });
  it('the sent time is a clock time of today', () => {
    expect(sentAtTime(new Date(2026, 11, 15, 22, 51), 'es')).toBe('22:51');
    expect(sentAtTime(new Date(2026, 11, 15, 9, 5), 'de')).toBe('09:05');
    expect(form).toContain('t("Today, {time}", { time: sentAtTime(sentAt) })');
  });
  it('board structure: facts card, one primary action, chats only for an account that may open them', () => {
    const sent = form.slice(form.indexOf('if (sentTo) {'), form.indexOf('const invalid = (f: Field)'));
    expect(sent).toContain('data-testid="beta-request-facts"');
    expect(sent).toContain('t("Up to {n}", { n: places })');
    expect(sent).toContain('{chatsOpen ? (');
    expect(sent).toContain('href="/chat"');
    expect(sent.match(/className=\{`\$\{primaryClass\}/g)).toHaveLength(2); // one in each branch
    // Gold is for human verification only (NORMA §3): the sent mark is ink on grey.
    expect(sent).not.toMatch(/conic-gradient|#c9a24a|#f6e3a1/);
    expect(gate).toContain("chatsOpen={stage === 'join' && (human?.verified === true || ethereumAccessOpen())}");
  });
  it('says only what happens: the reply goes by email, nothing notifies in the app', () => {
    expect(strip(form)).not.toMatch(/let you know here|notify you here/i);
    expect(form).toContain('we will reply to {0} with your invitation code.');
  });
  it('the questionnaire speaks the reader language: titles, summary, chips and server sentences', () => {
    expect(form).toContain('{t(TITLES[step])}');
    expect(form).toContain('<dt className="text-[13px] text-[#626554]">{t(k)}</dt>');
    expect(form).toContain('interests.map((x) => t(x))');
    expect(form).toContain("t(data?.error || 'Your request could not be sent right now. Try again in a few minutes.')");
    const server = read('app/api/beta/cusdc/apply/route.ts') + read('lib/beta/beta-application.ts');
    const sentences = [...server.matchAll(/error: '([^']+)'/g), ...server.matchAll(/NOT_SENT = '([^']+)'/g)].map((m) => m[1]);
    expect(sentences.length).toBeGreaterThanOrEqual(8);
    for (const l of LOCALES) for (const k of sentences) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
  });
});

describe('019: verification completed', () => {
  const hero = center.slice(center.indexOf('data-testid="verification-status"'), center.indexOf('<div className="lg-card bg-white rounded-2xl border border-[#e8e8e6] p-5 mb-4">'));
  it('board structure on ld pieces: title, the person with the gold tick and the word, the note', () => {
    expect(hero).toContain("t('You are a verified person')");
    expect(hero).toContain("t('The mark appears next to your name.')");
    expect(hero).toContain('data-testid="verification-person"');
    expect(hero).toContain("<GoldTick size={14} />{t('Verified person')}");
    expect(hero).toContain('<UserAvatar address={address} size={44} isMe />');
    expect(hero).toContain('className="ld-note mt-4"');
    expect(center).toContain('<div className="ld-card ld-card--pad mb-4" data-testid="verification-status"');
  });
  it('while the server answers it says so, never "not verified"', () => {
    expect(hero).toContain("ph.loading ? t('Checking your verification')");
    expect(hero).toContain('aria-busy={ph.loading || undefined}');
  });
  it('true copy: no "only that you verified" (two keyed fingerprints are kept), no verified-only setting, no Done', () => {
    expect(hero).not.toMatch(/only that you verified|only accept verified|t\('Done'\)/i);
    expect(hero).toContain('the server refuses a second account for the same person.');
    expect(center).toContain('The server keeps two keyed fingerprints, of the document and of the person');
  });
  it('no raw colours, guilloche or hover in the header, and the level logic is unchanged', () => {
    expect(hero).not.toMatch(/#[0-9a-f]{6}|<ellipse|hover:|animate-/i);
    expect(center).toContain('if (zkVerified) return G8Level.UniqueHuman;');
    expect(center).toContain('const level = currentLevel(address, ph.verified);');
  });
});

describe('texts', () => {
  const keys = [
    ...BETA_ACCESS_ROWS.flatMap((r) => [r.label, r.state]), ETHEREUM_ENTRY_NOTE, PAYMENTS_NOTE, 'What needs an invitation',
    'A little about you', 'How you would use it', 'Check and send', 'Not given', 'Paying friends', 'Invoices for my work', 'Testing the privacy',
    'Building on Aztec', 'Just curious', "How you'd use it", 'Interested in', 'X or Telegram',
  ];
  for (const src of [gate, form, center]) for (const m of src.matchAll(/\bt\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')/g)) keys.push(m[1] ?? m[2]);
  it('every key is in the four dictionaries, with its placeholders', () => {
    for (const l of LOCALES) {
      for (const k of keys) {
        expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
        for (const p of k.match(/\{\w+\}/g) ?? []) expect(dicts[l][k], `${l}: ${k}`).toContain(p);
      }
    }
  });
  it('the four dictionaries have the same keys', () => {
    const es = Object.keys(dicts.es).sort();
    for (const l of LOCALES) expect(Object.keys(dicts[l]).sort()).toEqual(es);
  });
});
