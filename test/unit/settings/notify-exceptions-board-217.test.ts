/**
 * Design 217 (23 Dec 2026): notification exceptions, Settings › Notifications › Exceptions
 * (ficha docs/plan/fichas/217-excepciones-de-notificaciones.md). A chat marked "Always notify"
 * still alerts with Do not disturb; a mute and message alerts off still win. The flag lives in the
 * device store and reaches your other devices only.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  ALWAYS_NOTIFY_LEGACY_PREFIX, addableChats, alwaysNotifyChange, alwaysNotifyKey, chatAlwaysNotifies,
  exceptionRows, isAlwaysNotifyKey, messageMayAlert, quietForChat,
} from '@/lib/chat/notify-exceptions';
import { pushRelayText } from '@/lib/privacy/defaults';
import { isValidKey, isValidOp } from '@/lib/sync/lww';
import { DeviceStateStore } from '@/lib/sync/deviceState';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const sheet = read('components/chat/settings/NotificationExceptionsSheet.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const chat = read('components/terminal/LedgerChatV2.tsx');
const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');

const SARA = '0xAbCdEf0000000000000000000000000000000001';
const ANA = '0x1111111111111111111111111111111111111111';
const JONAS = '0x2222222222222222222222222222222222222222';
const MARIA = '0x4444444444444444444444444444444444444444';
const GROUP = 'a'.repeat(32);

const memKV = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null };
};

describe('when a message may alert (217)', () => {
  it('Do not disturb is quiet, unless the chat always notifies', () => {
    expect(quietForChat(true, false)).toBe(true);
    expect(quietForChat(true, true)).toBe(false);
    expect(quietForChat(false, false)).toBe(false);
    expect(quietForChat(undefined, true)).toBe(false);
  });
  it('a mute and message alerts off always win over the exception', () => {
    const base = { doNotDisturb: true, chatMuted: false, notificationsOn: true, alwaysNotify: true };
    expect(messageMayAlert(base)).toBe(true);
    expect(messageMayAlert({ ...base, chatMuted: true })).toBe(false);
    expect(messageMayAlert({ ...base, notificationsOn: false })).toBe(false);
    expect(messageMayAlert({ ...base, alwaysNotify: false })).toBe(false);
    expect(messageMayAlert({ ...base, doNotDisturb: false, alwaysNotify: false })).toBe(true);
  });
  it('the push to your devices follows the same rule, still without text unless previews are on', () => {
    const dnd = { do_not_disturb: true };
    expect(pushRelayText(dnd, false, 'hola').send).toBe(false);
    expect(pushRelayText(dnd, false, 'hola', true)).toEqual({ send: true, body: null });
    expect(pushRelayText({ ...dnd, hide_notification_content: false }, false, 'hola', true)).toEqual({ send: true, body: 'hola' });
    expect(pushRelayText(dnd, true, 'hola', true).send).toBe(false);
    expect(pushRelayText({ ...dnd, notifications_private: false }, false, 'hola', true).send).toBe(false);
  });
  it('reads the written-through key, and nothing else; storage that throws reads as no', () => {
    const kv = memKV();
    expect(chatAlwaysNotifies(ANA, kv)).toBe(false);
    kv.setItem(ALWAYS_NOTIFY_LEGACY_PREFIX + ANA, '1');
    expect(chatAlwaysNotifies(ANA.toUpperCase().replace('0X', '0x'), kv)).toBe(true);
    kv.setItem(ALWAYS_NOTIFY_LEGACY_PREFIX + JONAS, 'true');
    expect(chatAlwaysNotifies(JONAS, kv)).toBe(false);
    expect(chatAlwaysNotifies('', kv)).toBe(false);
    expect(chatAlwaysNotifies(ANA, null)).toBe(false);
    expect(chatAlwaysNotifies(ANA, { getItem: () => { throw new Error('blocked'); } })).toBe(false);
  });
});

describe('the rows of the page (217)', () => {
  const NOW = Date.UTC(2026, 11, 23, 9);
  it('exceptions first, then muted chats: always before an end, then the soonest end', () => {
    const until = new Map<string, unknown>([[MARIA, NOW + 86_400_000], [GROUP, NOW + 3_600_000]]);
    const rows = exceptionRows([ANA.toUpperCase().replace('0X', '0x')], [MARIA, JONAS, GROUP], (p) => until.get(p), NOW);
    expect(rows.map((r) => [r.kind, r.peer])).toEqual([
      ['always', ANA], ['muted', JONAS], ['muted', GROUP], ['muted', MARIA],
    ]);
    expect(rows[1].until).toBeNull();
    expect(rows[3].until).toBe(NOW + 86_400_000);
  });
  it('a chat that is both is listed once, as muted, because the mute applies', () => {
    const rows = exceptionRows([ANA], [ANA], () => undefined, NOW);
    expect(rows).toEqual([{ peer: ANA, kind: 'muted', until: null }]);
  });
  it('an ended mute is not listed, and neither are duplicates or empty ids', () => {
    const rows = exceptionRows([ANA, ANA, ''], [JONAS, JONAS], () => NOW - 1, NOW);
    expect(rows).toEqual([{ peer: ANA, kind: 'always', until: null }]);
  });
  it('the chats to add leave out the ones already there and repeats, in the order given', () => {
    const rows = exceptionRows([ANA], [JONAS], () => undefined, NOW);
    const chats = [{ peerAddress: MARIA }, { peerAddress: ANA }, { peerAddress: JONAS.toUpperCase().replace('0X', '0x') }, { peerAddress: GROUP }, { peerAddress: MARIA }];
    expect(addableChats(chats, rows).map((c) => c.peerAddress)).toEqual([MARIA, GROUP]);
  });
});

describe('device sync carries it, and only it (217)', () => {
  it('one key per chat, in lower case; true or null, nothing else', () => {
    expect(alwaysNotifyKey(ANA.toUpperCase().replace('0X', '0x'))).toBe(`alwaysnotify:${ANA}`);
    expect(isAlwaysNotifyKey(`alwaysnotify:${ANA}`)).toBe(true);
    expect(isAlwaysNotifyKey(`muted:${ANA}`)).toBe(false);
    expect(alwaysNotifyChange(ANA, false)).toEqual({ [`alwaysnotify:${ANA}`]: null });
    expect(isValidKey(`alwaysnotify:${ANA}`)).toBe(true);
    expect(isValidKey(`alwaysnotify:${GROUP}`)).toBe(true);
    expect(isValidKey('alwaysnotify:someone')).toBe(false);
    expect(isValidOp([`alwaysnotify:${ANA}`, true, 5, 'device1'])).toBe(true);
    expect(isValidOp([`alwaysnotify:${ANA}`, null, 5, 'device1'])).toBe(true);
    expect(isValidOp([`alwaysnotify:${ANA}`, 'yes', 5, 'device1'])).toBe(false);
    expect(isValidOp([`alwaysnotify:${ANA}`, 1, 5, 'device1'])).toBe(false);
  });
  it('an exception on the phone reaches the laptop and its readers; removing it wins', () => {
    const phoneKV = memKV();
    const laptopKV = memKV();
    const phone = new DeviceStateStore(SARA, 'phonedevice1', phoneKV as any);
    const laptop = new DeviceStateStore(SARA, 'laptopdevice1', laptopKV as any);
    const on = phone.set(alwaysNotifyChange(ANA, true));
    expect(on).toHaveLength(1);
    expect(chatAlwaysNotifies(ANA, phoneKV)).toBe(true);
    laptop.applyRemote(on);
    expect(laptop.peersWhere('alwaysnotify')).toEqual([ANA]);
    expect(chatAlwaysNotifies(ANA, laptopKV)).toBe(true);
    const off = laptop.set(alwaysNotifyChange(ANA, false));
    phone.applyRemote(off);
    laptop.applyRemote(on); // the old exception arriving again changes nothing
    expect(chatAlwaysNotifies(ANA, laptopKV)).toBe(false);
    expect(chatAlwaysNotifies(ANA, phoneKV)).toBe(false);
    expect(phone.peersWhere('alwaysnotify')).toEqual([]);
  });
  it('an exception written before the store existed is imported', () => {
    const kv = memKV();
    kv.setItem(ALWAYS_NOTIFY_LEGACY_PREFIX + ANA, '1');
    const store = new DeviceStateStore(SARA, 'phonedevice1', kv as any);
    expect(store.peersWhere('alwaysnotify')).toEqual([ANA]);
  });
});

describe('where it applies (217)', () => {
  it('the four Do not disturb checks of the chat ask quietForChat with the chat\'s exception', () => {
    expect(chat).toContain("import { chatAlwaysNotifies, quietForChat } from '@/lib/chat/notify-exceptions';");
    expect(chat).toContain('if (quietForChat(settings?.do_not_disturb, chatAlwaysNotifies(p, localStorage)) || settings?.notifications_private === false) return;');
    expect(chat).toMatch(/pushRelayText\(ledgerSettings, chatMuted, [^\n]*chatAlwaysNotifies\(msgConvPeer,/);
    expect(chat).toContain('const dndOn = quietForChat((ledgerSettings as any)?.do_not_disturb, chatAlwaysNotifies(msgConvPeer,');
    expect(chat).toContain('const dnd = quietForChat((ledgerSettings as any)?.do_not_disturb, chatAlwaysNotifies(bgPeerLower,');
    // The in-app notice (292) gets the same effective Do not disturb.
    expect(chat).toContain('doNotDisturb: !!dnd, chatMuted: mutedPeer');
    // No raw Do not disturb check for messages is left beside them.
    expect(chat).not.toMatch(/const dnd = \(ledgerSettings as any\)\?\.do_not_disturb;/);
  });
  it('Settings › Notifications opens the page, with Do not disturb passed in', () => {
    expect(settings).toContain("onTap={() => setModal('notify_exceptions')}");
    expect(settings).toContain('label={tr("Exceptions")}');
    expect(settings).toContain("{modal === 'notify_exceptions' && <NotificationExceptionsSheet account={myAddress} doNotDisturb={!!settings.do_not_disturb} onClose={() => setModal(null)} />}");
  });
});

describe('the page is the board (217)', () => {
  it('title, rows with a visible action each, and Add an exception', () => {
    expect(sheet).toContain('<h3 className="ld-title">{tr("Exceptions")}</h3>');
    expect(sheet).toContain('tr("Always notify, also with Do not disturb")');
    expect(sheet).toContain('aria-label={tr("Remove the exception for {name}", { name })}');
    expect(sheet).toContain('aria-label={tr("Unmute {name}", { name })}');
    expect(sheet).toContain('{tr("Add an exception")}');
    expect(sheet).toContain('<h3 className="ld-title">{tr("Add an exception")}</h3>');
  });
  it('states are words with an icon; no hover-only actions, no pulsing, no raw strings', () => {
    expect(sheet).toContain('tr("No exceptions")');
    expect(sheet).toContain('tr("Loading…")');
    expect(sheet).not.toMatch(/hover:|animate-pulse|animate-ping|window\.confirm/);
    expect(sheet).not.toMatch(/fetch\(/);
    // Every visible string goes through tr(): no JSX text between tags made of letters.
    expect(sheet).not.toMatch(/>\s*[A-Z][a-z]+[^<{]*</);
  });
  it('the harness and the screenshots know the sheet', () => {
    expect(harness).toContain("'notify-exceptions'");
    expect(harness).toContain('<NotificationExceptionsSheet account={HARNESS_ME} doNotDisturb');
    expect(shots).toContain("'notify-exceptions'");
  });
});
