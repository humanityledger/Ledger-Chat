/** In the chat, nothing gives value to a person without going through the question first (docs/design/SAME_PERSON.md). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('the chat', () => {
  const src = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it.each(['setShowZkModal', 'setShowWalletTransfer', 'setShowGifts', 'setShowAgreementComposer', 'setShowTipModal'])('%s(true) only behind samePerson.guard', (open) => {
    const lines = src.split('\n').filter((l) => l.includes(`${open}(true)`));
    expect(lines.length).toBe(open === 'setShowTipModal' ? 0 : 1);
    for (const l of lines) expect(l).toContain('samePerson.guard(');
  });
  it('listens to what the others say, and the devices are compared before the old memory is written over', () => {
    expect(src).toMatch(/content\.startsWith\(SAME_PERSON_SIGNAL\)\) void hearSamePerson\(client, address \|\| '', msg\.senderInboxId, content\)/);
    expect(src.indexOf('checkSamePerson(peer, d, lastSeenDevices(owner, peer))')).toBeLessThan(src.indexOf('observePeerDevices(owner, peer, d.inboxId, d.ids)'));
  });
});
