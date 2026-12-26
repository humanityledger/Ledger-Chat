/**
 * A push to your own devices goes through our server and the browser's push service. Until
 * 14 Dec 2026 it carried the message text whatever the preview setting said; now it follows the
 * same rules as the alert on this device (lib/privacy/defaults.ts pushRelayText).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { pushRelayText } from '@/lib/privacy/defaults';

describe('push relay text', () => {
  it('sends no text by default (previews never touched)', () => {
    expect(pushRelayText({ notifications_private: true }, false, 'see you at 10')).toEqual({ send: true, body: null });
    expect(pushRelayText(undefined, false, 'see you at 10')).toEqual({ send: true, body: null });
    expect(pushRelayText({ hide_notification_content: true }, false, 'x')).toEqual({ send: true, body: null });
  });
  it('sends the text only when previews were turned on', () => {
    expect(pushRelayText({ hide_notification_content: false }, false, 'see you at 10')).toEqual({ send: true, body: 'see you at 10' });
  });
  it('sends nothing with Do not disturb, a muted chat or message alerts off', () => {
    const on = { hide_notification_content: false };
    expect(pushRelayText({ ...on, do_not_disturb: true }, false, 'x').send).toBe(false);
    expect(pushRelayText(on, true, 'x').send).toBe(false);
    expect(pushRelayText({ ...on, notifications_private: false }, false, 'x').send).toBe(false);
  });
  it('the chat and the hook use it: no body leaves unless the rules allow it', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain('if (relay.send && shown) push.notifyIfHidden(msgConvPeer, relay.body);');
    expect(chat).not.toMatch(/push\.notifyIfHidden\(msgConvPeer, typeof body/);
    const hook = fs.readFileSync('lib/push/usePushNotifications.ts', 'utf8');
    expect(hook).toContain('content: string | null');
    expect(hook).toContain("const body = content ? previewText(content) : '';");
    expect(hook).toContain('...(body ? { body } : {}),');
  });
});
