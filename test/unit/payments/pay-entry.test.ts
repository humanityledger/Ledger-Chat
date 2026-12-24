/**
 * A.2 (17 Dec 2026): a private payment is one tap away in a DM on every screen size.
 * Before this, the header's Pay button was `hidden lg:flex` and phones had no visible entry.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { isDmPeer, offersPayment, showsComposerPay, type PayEntryContext } from '@/lib/payments/pay-entry';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

const dm: PayEntryContext = { isDm: true, isGroup: false, paymentsEnabled: true, peerBlocked: false };
const idle = { hasDraft: false, recording: false };

describe('isDmPeer', () => {
  it('accepts an Ethereum-style address and nothing else', () => {
    expect(isDmPeer('0x' + 'a'.repeat(40))).toBe(true);
    expect(isDmPeer('0x' + 'A'.repeat(40))).toBe(true);
    expect(isDmPeer('0x' + 'a'.repeat(39))).toBe(false);
    expect(isDmPeer('0x' + 'a'.repeat(41))).toBe(false);
    expect(isDmPeer('0x' + 'g'.repeat(40))).toBe(false);
    expect(isDmPeer('group-123')).toBe(false);
    expect(isDmPeer('')).toBe(false);
    expect(isDmPeer(null)).toBe(false);
    expect(isDmPeer(undefined)).toBe(false);
    expect(isDmPeer(' 0x' + 'a'.repeat(40))).toBe(false);
  });
});

describe('offersPayment', () => {
  it.each([
    ['a DM with payments on', dm, true],
    ['payments switched off in Settings', { ...dm, paymentsEnabled: false }, false],
    ['a group', { ...dm, isGroup: true }, false],
    ['not a DM', { ...dm, isDm: false }, false],
    ['a blocked contact', { ...dm, peerBlocked: true }, false],
  ] as const)('%s', (_label, ctx, expected) => {
    expect(offersPayment(ctx)).toBe(expected);
  });
});

describe('showsComposerPay', () => {
  it('shows in an idle DM composer', () => {
    expect(showsComposerPay(dm, idle)).toBe(true);
  });
  it('steps aside while writing or recording, so the field keeps its width', () => {
    expect(showsComposerPay(dm, { hasDraft: true, recording: false })).toBe(false);
    expect(showsComposerPay(dm, { hasDraft: false, recording: true })).toBe(false);
  });
  it('never shows where the conversation offers no payment', () => {
    for (const ctx of [
      { ...dm, paymentsEnabled: false },
      { ...dm, isGroup: true },
      { ...dm, isDm: false },
      { ...dm, peerBlocked: true },
    ]) {
      expect(showsComposerPay(ctx, idle)).toBe(false);
    }
  });
});

describe('wiring in the chat', () => {
  const chat = read('components/terminal/LedgerChatV2.tsx');
  const header = read('components/chat/conversation/ConversationHeader.tsx');

  it('the composer has a Pay button that only shows where the header hides its own', () => {
    // The header's button is desktop-only; the composer's is the complement, so no width shows two.
    expect(header).toMatch(/p\.pay && !inPlayApp && \(\s*<button[^>]*className="hidden lg:flex/);
    const i = chat.indexOf('data-testid="composer-pay"');
    expect(i).toBeGreaterThan(0);
    const button = chat.slice(chat.lastIndexOf('<button', i), i);
    // Measured in Chrome with the app's compiled CSS (docs/audit/VERIFICATION_2026-12-17_pagos_atestaciones_pq.md):
    // under 375 px the extra button left the field too narrow for "Mensaje" (es) and "Сообщение" (ru),
    // so there the payment stays in the "+" drawer; from 1024 px the header has its own button.
    expect(button).toMatch(/className="hidden min-\[375px\]:flex lg:hidden /);
    expect(button).toContain('aria-label={tr("Send a private payment")}');
  });

  it('opens the same modal as every other entry, so the same policy applies', () => {
    const i = chat.indexOf('data-testid="composer-pay"');
    const button = chat.slice(chat.lastIndexOf('<button', i), i);
    // One door for all of them: it asks first when nobody has vouched for the other person's new device (docs/design/SAME_PERSON.md).
    expect(button).toContain('openPay()');
    expect(chat).toMatch(/const openPay = \(\) => inPlayApp \? undefined : samePerson\.guard\([^\n]*setShowZkModal\(true\)/);
    expect(chat).toContain('showsComposerPay(');
  });

  it('reuses translated words: the label exists in the Spanish catalogue', () => {
    const es = JSON.parse(read('lib/i18n/messages/es.json')) as Record<string, string>;
    expect(es['Send a private payment']).toBeTruthy();
  });
});
