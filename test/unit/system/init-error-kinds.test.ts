/**
 * V08, V37 (prompt «arranque y visibilidad», 18 Dec 2026): the actions offered on the session error
 * screen depend on what happened, in every language.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { INIT_ERROR, initErrorKind } from '@/lib/chat/init-errors';
import { readDictionary, type FragmentLocale } from '@/lib/i18n/fragments';

const dict = (l: string): Record<string, string> => readDictionary(l as FragmentLocale);

describe('error kinds in every language (V37)', () => {
  for (const l of ['es', 'ru', 'de', 'zh']) {
    const d = dict(l);
    const tr = (s: string) => d[s] ?? s;
    it(`${l}: the device limit offers clearing, a lost wallet offers reconnecting`, () => {
      expect(initErrorKind(tr(INIT_ERROR.limitFull), tr)).toBe('limit');
      expect(initErrorKind(tr(INIT_ERROR.limitRevokeFailed), tr)).toBe('limit');
      expect(initErrorKind(tr(INIT_ERROR.walletLost), tr)).toBe('wallet');
      expect(initErrorKind(tr(INIT_ERROR.walletLostEarly), tr)).toBe('wallet');
      expect(initErrorKind(tr(INIT_ERROR.notSynced), tr)).toBe('wallet');
      expect(initErrorKind(tr(INIT_ERROR.engineBlocked), tr)).toBe('other');
      expect(initErrorKind(tr(INIT_ERROR.openElsewhere), tr)).toBe('busy');
      expect(initErrorKind(tr(INIT_ERROR.notMended), tr)).toBe('mending');
    });
  }

  it('the old English heuristics still work for raw errors from the SDK or an older build', () => {
    expect(initErrorKind('Maximum device limit reached (10/10). Please clear cache or disconnect old devices.')).toBe('limit');
    expect(initErrorKind('XMTP_LIMIT_REACHED:abc')).toBe('limit');
    expect(initErrorKind('No active wallet found')).toBe('wallet');
    expect(initErrorKind('')).toBe('other');
    expect(initErrorKind('Something else')).toBe('other');
  });

  it('a generic failure no longer counts as a wallet problem because it said "handshake"', () => {
    expect(initErrorKind(INIT_ERROR.generic.replace('{value}', 'timeout'))).toBe('other');
  });
});

describe('plain-language texts, translated (V08)', () => {
  it('every error text has es, ru, de and zh', () => {
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = dict(l);
      for (const k of Object.values(INIT_ERROR)) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
  it('the chat uses them and the screen picks its buttons by kind', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    for (const old of ['Cryptographic Engine Failure', 'Maximum device limit reached', 'Identity authorization rejected', 'Ledger Chat handshake failure', 'reload the terminal']) {
      expect(chat).not.toContain(old);
    }
    expect(chat).toMatch(/setInitError\(tr\(INIT_ERROR\.engineBlocked\)\)/);
    const loader = fs.readFileSync('components/terminal/PadlockLoader.tsx', 'utf8');
    expect(loader).toMatch(/const kind = initErrorKind\(initError, tr\);/);
    expect(loader).not.toMatch(/lower\.includes\('limit'\)/);
  });
});
