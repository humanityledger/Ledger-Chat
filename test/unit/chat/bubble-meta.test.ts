/**
 * Designs 062, 077, 080 (14 Dec 2026): a plain text bubble carries its time, "edited" and the ticks
 * inside; a quote names who wrote the quoted message; the theme preview shows the same.
 */
import fs from 'node:fs';

const bubble = fs.readFileSync('components/chat/MessageBubble.tsx', 'utf8');
const v2 = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const preview = fs.readFileSync('components/chat/ThemePickerSheet.tsx', 'utf8');

describe('time, edited and ticks inside a text bubble (062, 077)', () => {
  it('only plain text puts them inside; warnings keep the line under the bubble', () => {
    expect(bubble).toMatch(/const metaInside = isPlainText && !msg\.viaServer && !isBurning && !msg\.failed;/);
    // A call-log row has no separate meta line (metaHidden), but never when there is a warning to show.
    expect(bubble).toMatch(/const metaHidden = isCallLog && !msg\.viaServer && !isBurning && !msg\.failed;/);
    expect(bubble).toContain('{!metaInside && !metaHidden && <div className={`msg-meta');
    expect(bubble).toMatch(/isMedia \|\| attachment \|\| msg\.senderInboxId === '__bot__' \|\| isCodeBlock\);/);
  });
  it('inside, "edited" comes before the time, and the colour is the bubble text colour (any theme)', () => {
    const inside = bubble.slice(bubble.indexOf('{metaInside && ('), bubble.indexOf('{metaInside && (') + 900);
    expect(inside).toMatch(/msg\.edited && !isBurned && <span>\{tr\("edited"\)\}/);
    expect(inside).toContain('opacity-[0.72]');
    expect(inside).not.toMatch(/text-white\/|text-\[#/);
    expect(inside).toContain('<MessageTicks status={msg.status} readReceipts={readReceipts} inBubble />');
  });
  it('the paragraph contains the floating time (flow-root), so it never hangs outside the bubble', () => {
    expect(bubble).toContain("select-text${metaInside ? ' flow-root' : ''}");
  });
  it('text stays 12 px or more', () => {
    expect(bubble).not.toMatch(/msg-inmeta[^"`]*text-\[(1[01]|[0-9])(\.\d+)?px\]/);
  });
  it('the theme preview draws the same inside meta', () => {
    expect((preview.match(/msg-inmeta float-right/g) || []).length).toBe(3);
    expect(preview).not.toContain('className="msg-meta');
  });
});

describe('the quote names its author (080)', () => {
  it('MessageBubble asks the chat, and falls back to "Reply" when the message is not loaded', () => {
    expect(bubble).toMatch(/replySender\?: \(replyId: string\) => \{ name: string; isMe: boolean \} \| null;/);
    expect(bubble).toContain('{quoted ? (quoted.isMe ? tr("You") : quoted.name) : tr("Reply")}');
  });
  it('LedgerChatV2 resolves it from the messages it holds, without changing the message format', () => {
    expect(v2).toMatch(/replySender=\{\(id\) => \{[\s\S]{0,200}filteredMsgs\.find\(m => String\(m\.id\) === id\)/);
    expect(v2).not.toMatch(/__REPLY__\$\{[^}]+\}__SENDER__/);
  });
  it('the typing line is translated', () => {
    expect(v2).toContain('typingLabel={tr("{name} is typing…", { name: getDisplayName(activePeer!) })}');
  });
});
