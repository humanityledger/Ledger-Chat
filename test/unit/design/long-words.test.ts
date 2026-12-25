/** Columns that a long word cannot push out of the screen. Measured in a browser by scripts/ui/text-fits.mjs; this keeps the two rules that make it true. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const site = readFileSync('components/landing/site/site.module.css', 'utf8'), docs = readFileSync('components/docs/v2/Docs.module.css', 'utf8');

describe('a word wider than a phone', () => {
  it('does not widen the only column of the landing: a bare 1fr is never narrower than its longest word', () => {
    expect(site.match(/grid-template-columns: 1fr\s*[;}]/g) ?? []).toEqual([]);
  });
  it('breaks in a title instead of being cut', () => {
    expect(site).toMatch(/\.h1, \.h2, \.h3 \{ overflow-wrap: break-word; \}/);
    expect(docs.slice(docs.indexOf('.title {'), docs.indexOf('}', docs.indexOf('.title {')))).toContain('overflow-wrap: break-word');
  });
});

/** Large text makes the page 300 px wide at 130 % and 195 at 200 % (scripts/ui/large-text.mjs measures it in a browser). */
describe('with large text, who it is comes first and every key can be reached', () => {
  it('the chat header gives its buttons up before the name', () => {
    const header = readFileSync('components/chat/conversation/ConversationHeader.tsx', 'utf8');
    for (const [press, below] of [['onVerify', 339], ['onVideoCall', 279], ['onVoiceCall', 259]] as const) expect(header).toContain(`onClick={p.${press}} className="icon-btn max-[${below}px]:hidden`);
    // And each is still offered in the contact's sheet.
    const sheet = readFileSync('components/chat/ContactInfoPanel.tsx', 'utf8');
    for (const there of ['label={tr("Verify encryption")}', 'onClick: onVoiceCall', 'onClick: onVideoCall']) expect(sheet).toContain(there);
  });

  it('the PIN pad scrolls when it does not fit', () => {
    expect(readFileSync('components/chat/pin/PinPrompt.module.css', 'utf8')).toMatch(/\.screen,\s*\.overlay \{[^}]*overflow-y: auto/);
  });
});
