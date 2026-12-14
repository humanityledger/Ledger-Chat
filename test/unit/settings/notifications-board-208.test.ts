/** Design 208 (14 Dec 2026): Notifications — this device as an icon and a word, what the alert shows, the switches. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { PUSH_DEVICE_COPY, isAppleMobile, needsHomeScreenForPush, pushDeviceState } from '@/lib/push/pushStatus';

const settings = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
const tab = settings.slice(settings.indexOf("{activeTab === 'notifications' && ("), settings.indexOf('SECURITY TAB'));

describe('push state on this device (208)', () => {
  it('blocked wins, then push, then alerts only while open', () => {
    expect(pushDeviceState({ pushSupported: true, subscribed: true, permission: 'denied' })).toBe('blocked');
    expect(pushDeviceState({ pushSupported: true, subscribed: true, permission: 'granted' })).toBe('on');
    expect(pushDeviceState({ pushSupported: true, subscribed: false, permission: 'default' })).toBe('off');
    expect(pushDeviceState({ pushSupported: false, subscribed: false, permission: 'default' })).toBe('ask');
    expect(pushDeviceState({ pushSupported: false, subscribed: false, permission: 'granted' })).toBe('open-only');
    expect(pushDeviceState({ pushSupported: false, subscribed: false, permission: null })).toBe('unsupported');
  });
  it('every state has a word and a sentence; an action only where one exists', () => {
    for (const [k, c] of Object.entries(PUSH_DEVICE_COPY)) {
      expect(c.word.length, k).toBeGreaterThan(0);
      expect(c.text.length, k).toBeGreaterThan(0);
      expect(!!c.action, k).toBe(!!c.actionLabel);
    }
    expect(PUSH_DEVICE_COPY.blocked.action).toBeNull();
    expect(PUSH_DEVICE_COPY.on.action).toBe('unsubscribe');
  });
  it('the Home Screen hint only on iPhone or iPad outside the installed app', () => {
    expect(isAppleMobile('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5)).toBe(true);
    expect(isAppleMobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(needsHomeScreenForPush('unsupported', true, false)).toBe(true);
    expect(needsHomeScreenForPush('unsupported', true, true)).toBe(false);
    expect(needsHomeScreenForPush('on', true, false)).toBe(false);
    expect(needsHomeScreenForPush('off', false, false)).toBe(false);
  });
});

describe('Notifications screen (208)', () => {
  it('shows the state as an icon and a word, never a coloured dot or an amber banner', () => {
    expect(tab).toContain('data-testid="push-device"');
    expect(tab).toContain('className={`ld-status ld-status--${copy.tone}`}');
    expect(tab).toContain('<StateIcon');
    expect(tab).not.toMatch(/bg-amber|text-amber|#d93036|underline/);
  });
  it('what the alert shows is a radio group on the synced setting, and says where the text goes', () => {
    expect(tab).toContain('role="radiogroup"');
    expect(tab).toContain("updateSetting('hide_notification_content', o.id !== 'text')");
    expect(tab).toContain("the text passes through our server and your browser's push service");
  });
  it('keeps every switch that was there, with no new casts', () => {
    for (const k of ['notifications_private', 'do_not_disturb', 'notification_sound', 'haptics_intensity']) expect(tab).toContain(`updateSetting('${k}'`);
    expect(tab).not.toContain('as any');
  });
  it('the old page with switches that were never saved now opens the real screen', () => {
    const page = fs.readFileSync('app/settings/notifications/page.tsx', 'utf8');
    expect(page).toContain("redirect('/chat?settings=1')");
    expect(page).not.toContain('useState');
  });
});
