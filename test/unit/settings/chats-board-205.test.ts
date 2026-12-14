/** Design 205 (14 Dec 2026): Chats settings — the default timer for new chats, chosen in place. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { AUTO_DELETE_OPTIONS, sendBurnSeconds } from '@/lib/chat/autoDelete';

const settings = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
const chatTab = settings.slice(settings.indexOf("{activeTab === 'chat' && ("), settings.indexOf("{activeTab === 'calls' && ("));

describe('Chats (205)', () => {
  it('offers the timer as a radio list built from the options the sender enforces', () => {
    expect(chatTab).toContain('data-testid="chats-default-timer"');
    expect(chatTab).toContain('role="radiogroup"');
    expect(chatTab).toContain('AUTO_DELETE_OPTIONS.map(opt =>');
    expect(chatTab).toContain("updateSetting('auto_delete_timer', opt)");
    expect(chatTab).toContain('aria-checked={on}');
  });

  it('says only what the code does: a chat timer wins, screenshots stay possible', () => {
    expect(chatTab).toContain(`tr("A chat's own timer wins over this one. Someone can still take a screenshot before a message disappears.")`);
    expect(sendBurnSeconds('1h', '1 week')).toBe(3_600);
    expect(sendBurnSeconds(undefined, '1 week')).toBe(604_800);
    expect(sendBurnSeconds(undefined, 'off')).toBe(0);
  });

  it('every option has a label in the four dictionaries', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(fs.readFileSync(`lib/i18n/messages/${lang}.json`, 'utf8')) as Record<string, string>;
      for (const opt of AUTO_DELETE_OPTIONS) expect(dict[opt === 'off' ? 'Off' : opt], `${lang}:${opt}`).toBeTruthy();
      expect(dict['Disappearing messages for new chats']).toBeTruthy();
      expect(dict['On a computer. Shift+Enter makes a new line.']).toBeTruthy();
    }
  });

  it('Enter to send says it applies on a computer, as the composer does (pointer: coarse skips it)', () => {
    expect(chatTab).toContain('tr("On a computer. Shift+Enter makes a new line.")');
    const composer = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(composer).toMatch(/e\.key === 'Enter' && !e\.shiftKey && !isTouch && enterToSend/);
  });
});
