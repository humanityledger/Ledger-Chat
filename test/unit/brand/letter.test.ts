import { describe, expect, it } from 'vitest';
import { letterHtml, letterText } from '@/lib/email-letter';
import { pinResetLetter } from '@/lib/email';

describe('the letter every email is written on (lib/email-letter.ts)', () => {
  const l = pinResetLetter('482913'), html = letterHtml(l);
  it('carries the brand and the code, and asks nothing of any server', () => {
    expect(html).toContain('background:#c8fa00'); expect(html).toContain('482913'); expect(letterText(l)).toContain('482913');
    expect(html).not.toMatch(/<img|<link|@import|<script|url\(/);
    expect(html).not.toMatch(/turing|enclave|sovereign|HumanID/i);
  });
  it('writes what a person typed as text, never as HTML', () => {
    const bad = letterHtml({ label: '<i>', title: '<script>x</script>', body: ['<b>b</b>'], rows: [['<k>', '"><img src=x>']], notes: ['<a>'] });
    expect(bad).not.toMatch(/<script>|<img|<b>|<i>|<k>|<a>/);
  });
});
