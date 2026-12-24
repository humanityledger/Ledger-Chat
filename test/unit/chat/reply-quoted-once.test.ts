/**
 * 24 Dec 2026: a reply written in the composer went out with its quote twice, and the other person read
 * "__REPLY__story-image-…__SNIPPET____::Alo". Reported from a phone, on a reply to a photo story.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { dropRepeatedQuote, hasQuote } from '@/lib/chat/unwrap-message';
import { readStoryReply } from '@/lib/chat/story-replies';
import { viewerName } from '@/lib/chat/story-views';

const Q = '__REPLY__story-image-efc7ac10-c717-473a-b744-19bb5bde7fec__SNIPPET____::';
const body = (wire: string) => dropRepeatedQuote(wire.split('__::').slice(1).join('__::')); // as MessageBubble

describe('a reply carries its quote once', () => {
  it('sees the quote the composer already put on, also inside a disappearing or thread wrapper', () => {
    for (const w of ['', '__BURN_60__::', '__THREAD__m1__::', '__BURN_60__::__THREAD__m1__::']) expect(hasQuote(`${w}${Q}Alo`), w).toBe(true);
    for (const t of ['Alo', '', '__BURN_60__::Alo', '__REPLY__never closed', 'I wrote __REPLY__x__:: here', '{"type":"hl.attachment"}']) expect(hasQuote(t), t).toBe(false);
  });
  it('executeSend does not quote a second time', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toMatch(/if \(replyingTo && !isSignal && !isAgreementMsg && !isRecordMsg && !hasQuote\(content\)\)/);
  });
  it('messages already sent with two quotes read clean', () => {
    expect(body(`${Q}${Q}Alo`)).toBe('Alo');
    expect(body(`${Q}__BURN_60__::${Q}Alo`)).toBe('Alo');
    expect(body(`${Q}Alo`)).toBe('Alo');
    expect(body(`${Q}a __:: b`)).toBe('a __:: b');
    expect(dropRepeatedQuote('__REPLY__never closed')).toBe('__REPLY__never closed');
    expect(dropRepeatedQuote('__BURN_60__::x')).toBe('__BURN_60__::x');
    expect(readStoryReply(`${Q}${Q}Alo`)).toEqual({ storyId: 'efc7ac10-c717-473a-b744-19bb5bde7fec', body: 'Alo' });
    expect(fs.readFileSync('components/chat/MessageBubble.tsx', 'utf8')).toContain("content = dropRepeatedQuote(p.slice(1).join('__::'));");
  });
  it('a hostile message of nothing but quotes does not hold the tab', () => {
    const t = performance.now();
    dropRepeatedQuote('__REPLY____::'.repeat(80_000)); hasQuote('__BURN_1__::'.repeat(80_000));
    expect(performance.now() - t).toBeLessThan(1_000);
  });
});

describe('"Viewed by" shows the same name as "Replies"', () => {
  const v = { address: '0x3516000000000000000000000000000000d540ab', name: '0x3516…40ab' };
  it('the name this app knows, else the profile name, else the address', () => {
    expect(viewerName(v, 'Ana G.')).toBe('Ana G.');
    expect(viewerName({ ...v, name: 'ana' }, '0x3516…40ab')).toBe('ana');
    expect(viewerName(v, '0x3516…40ab')).toBe('0x3516…40ab');
    expect(viewerName(v)).toBe('0x3516…40ab');
    expect(fs.readFileSync('components/chat/status/StoryViewer.tsx', 'utf8')).toContain('viewerName(v, replyName?.(v.address))');
  });
});
