/** Design 084 (14 Dec 2026): a message that was not sent says why, and offers Retry and Delete. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { failedReason } from '@/components/chat/MessageBubble';

const bubble = fs.readFileSync('components/chat/MessageBubble.tsx', 'utf8');
const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');

describe('failedReason', () => {
  it('keeps the send path\'s whole sentence, so it is translated as one', () => {
    expect(failedReason('Not sent. Could not reach the encrypted group. Check your connection and try again.'))
      .toBe('Not sent. Could not reach the encrypted group. Check your connection and try again.');
    expect(failedReason('Message delivery failed via XMTP: Not sent. You are no longer a member of this encrypted group.'))
      .toBe('Not sent. You are no longer a member of this encrypted group.');
  });
  it('shows nothing for raw errors, so "Not sent" stands alone', () => {
    expect(failedReason('TypeError: x is undefined')).toBeNull();
    expect(failedReason(undefined)).toBeNull();
    expect(failedReason('Not sent.')).toBeNull();
  });
});

describe('the failed bubble', () => {
  it('offers Retry and Delete, and Delete also clears the offline outbox', () => {
    expect(bubble).toContain('data-testid="send-failed"');
    expect(bubble).toMatch(/onDiscard\(msg\)/);
    expect(chat).toMatch(/onDiscard=\{\(failedMsg\) => \{\s*setMessages\(prev => prev\.filter\(m => m\.id !== failedMsg\.id\)\);/);
    expect(chat).toMatch(/Delete must not let it go out later\.[\s\S]{0,200}unpark\(localOutbox\(address\)/);
  });
});

describe('first chat after accepting (186)', () => {
  it('shows one card in the accepted person\'s chat that opens the safety number', () => {
    expect(chat).toMatch(/handleStartConversationWithPeer\(peer\);\s*setJustAccepted\(peer\.toLowerCase\(\)\);/);
    expect(chat).toContain('data-testid="just-accepted"');
    expect(chat).toMatch(/onClick=\{\(\) => \{ setJustAccepted\(null\); setShowEncryptionInfo\(true\); \}\}/);
  });
});
