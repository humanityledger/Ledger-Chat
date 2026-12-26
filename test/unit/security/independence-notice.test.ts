/**
 * Nobody should take Ledger Chat for a product of Ledger SAS, the hardware wallet company, or be asked for
 * a recovery phrase in our name (lib/brand/notice.ts). The notice stays where a new person looks first, with
 * the same words, and the copy guard refuses names that read like that company's products.
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { INDEPENDENCE_NOTICE, INDEPENDENCE_QUESTION } from '@/lib/brand/notice';
import { FAQ } from '@/lib/landing/chapters';

describe('independence notice', () => {
  it('says the three things that matter', () => {
    expect(INDEPENDENCE_NOTICE).toContain('independent open source project');
    expect(INDEPENDENCE_NOTICE).toContain('not affiliated with, endorsed by or connected to Ledger SAS or Ledger hardware wallets');
    expect(INDEPENDENCE_NOTICE).toContain('never ask for your recovery phrase');
  });
  it('README and SECURITY carry the same words', () => {
    for (const f of ['README.md', 'SECURITY.md']) expect(readFileSync(f, 'utf8'), f).toContain(INDEPENDENCE_NOTICE);
  });
  it('every way into an account shows it (three screens), and the landing answers the question', () => {
    const views = ['ConnectView', 'SignInStart'].map((f) => readFileSync(`components/connect/${f}.tsx`, 'utf8'));
    expect(views.map((v) => v.split('{t(INDEPENDENCE_NOTICE)}').length - 1)).toEqual([2, 1]);
    expect(views[0]).toContain('<SignInLegal />'); // the first screen, chat first
    expect(FAQ).toContainEqual(INDEPENDENCE_QUESTION);
  });
  it('is translated', () => {
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      for (const k of [INDEPENDENCE_NOTICE, INDEPENDENCE_QUESTION.q, INDEPENDENCE_QUESTION.a]) {
        expect(d[k], `${l}: ${k}`).toBeTruthy();
        expect(d[k]).not.toBe(k);
      }
    }
  });
  it('the copy guard passes, and knows the confusable names', () => {
    expect(() => execFileSync('node', ['scripts/check-forbidden-copy.mjs'], { stdio: 'pipe' })).not.toThrow();
    expect(readFileSync('scripts/check-forbidden-copy.mjs', 'utf8')).toContain('const CONFUSABLE_NAMES');
  });
});
