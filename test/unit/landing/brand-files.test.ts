/** Package 7: every third-party mark the site shows is recorded with its source, date and conditions. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { AZTEC_WORDMARK, AZTEC_WORDMARK_MIN } from '@/lib/brand/aztec';
import * as C from '@/lib/landing/content';

describe('third-party marks', () => {
  const readme = fs.readFileSync('public/brand/README.md', 'utf8');
  it('every file in BRAND_FILES has an entry with source, download date and conditions', () => {
    for (const [name, file] of Object.entries(C.BRAND_FILES)) {
      if (!file) continue;
      const at = readme.indexOf(`## ${file}`);
      expect(at, `${name}: ${file} has no entry in public/brand/README.md`).toBeGreaterThanOrEqual(0);
      const entry = readme.slice(at, readme.indexOf('\n## ', at + 1) === -1 ? undefined : readme.indexOf('\n## ', at + 1));
      expect(entry).toMatch(/\*\*Source:\*\*/);
      expect(entry).toMatch(/\*\*Downloaded:\*\* \d{2}\/\d{2}\/\d{4}/);
      expect(entry).toMatch(/\*\*Conditions:\*\*/);
      expect(fs.existsSync(`public${file}`), file).toBe(true);
    }
  });
  /** D-1 was closed by the operator on 23 December 2026. The rules are the ones of https://aztec.network/media. */
  describe('the Aztec wordmark', () => {
    const read = (f: string) => fs.readFileSync(f, 'utf8'), sha = (f: string) => createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16);
    const mark = read('components/brand/AztecWordmark.tsx');
    it('is their file, untouched: ink for light grounds, paper for dark ones', () => {
      expect(AZTEC_WORDMARK).toEqual({ onPaper: '/brand/aztec/aztec-wordmark-ink.svg', onInk: '/brand/aztec/aztec-wordmark-paper.svg' });
      expect(sha('public/brand/aztec/aztec-wordmark-ink.svg')).toBe('a1d9d906d918fe59');
      expect(sha('public/brand/aztec/aztec-wordmark-paper.svg')).toBe('a81c2b859338ebf2');
      expect(C.BRAND_FILES.aztec).toBe(AZTEC_WORDMARK.onPaper);
    });
    it('is never under 60 px wide, and has no effect over it', () => {
      expect(AZTEC_WORDMARK_MIN).toBe(60);
      expect(mark).toContain('Math.max(AZTEC_WORDMARK_MIN, width)');
      expect(mark).not.toMatch(/filter|opacity|rotate|shadow|invert|aztec-symbol/);
      expect(mark).toContain('alt="Aztec Network"');
    });
    it('names the network and claims nothing else, and the record says there is no written permission', () => {
      expect(readme).toMatch(/no written permission from Aztec on file/);
      expect(read('lib/docs/pages/brand.ts')).toMatch(/not made, endorsed or operated by Aztec/);
      for (const f of ['components/landing/site/SiteLanding.tsx', 'components/landing/site/Chrome.tsx', 'components/landing/v2/SiteFooter.tsx', 'components/connect/ConnectView.tsx', 'components/zk/ZkWalletPanel.tsx', 'components/chat/settings/AboutPanel.tsx']) {
        expect(read(f), f).toMatch(/<(AztecWordmark|BuiltOnAztec)/);
        expect(read(f), f).not.toMatch(/official partner|partner of Aztec|backed by Aztec|powered by Aztec Labs/i);
      }
    });
  });
});
