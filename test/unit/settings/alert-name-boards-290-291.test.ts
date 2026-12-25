/**
 * Designs 290 and 291 (wave 84, 23 Dec 2026; ficha docs/plan/fichas/290-solo-el-nombre.md).
 *  290: «Only the name» in Settings › Notifications: the alert says who wrote, not what. The name is
 *       written by the device that shows the alert; the push through our server still carries
 *       neither the name nor the text.
 *  291: the system alert of an incoming call by the same rules, with «Decline» through the service
 *       worker. Answering from the alert is not offered (the microphone is asked for within a tap).
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
import { alertShows, callNotification, hidesNotificationContent, messageNotification, pushRelayText } from '@/lib/privacy/defaults';
import { CALL_NOTE_TAG, callActionTarget, callNoteOptions, openCallNotification, parseCallAction } from '@/lib/calls/call-notification';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';
import { SETTING_EFFECTS } from '@/lib/settings/effects';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const NAME = { hide_notification_content: true, notification_show_sender: true };
const TEXT = { hide_notification_content: false };
const NONE = { hide_notification_content: true, notification_show_sender: false };
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('what the alert shows (290)', () => {
  it('three choices; never touched is the private one, and the name needs the text hidden', () => {
    expect(alertShows(undefined)).toBe('none');
    expect(alertShows({})).toBe('none');
    expect(alertShows(NONE)).toBe('none');
    expect(alertShows(NAME)).toBe('name');
    expect(alertShows(TEXT)).toBe('text');
    expect(alertShows({ hide_notification_content: false, notification_show_sender: true })).toBe('text');
    expect(alertShows({ notification_show_sender: true })).toBe('name');
  });
  it('«Only the name»: the name as the app shows it and «Wrote to you», never the text', () => {
    expect(messageNotification(NAME, ' Sara Ruiz ', 'meet at 9')).toEqual({ title: 'Sara Ruiz', body: 'Wrote to you' });
    expect(JSON.stringify(messageNotification(NAME, 'Sara Ruiz', 'meet at 9'))).not.toContain('meet at 9');
    // No name to show: the private alert, not an empty title.
    expect(messageNotification(NAME, '  ', 'meet at 9')).toEqual({ title: 'Ledger Chat', body: 'New message' });
  });
  it('the two choices that were there say what they said', () => {
    expect(messageNotification(TEXT, 'Sara Ruiz', 'meet at 9')).toEqual({ title: 'Ledger Chat: Sara Ruiz', body: 'meet at 9' });
    expect(messageNotification(NONE, 'Sara Ruiz', 'meet at 9')).toEqual({ title: 'Ledger Chat', body: 'New message' });
    expect(hidesNotificationContent(NAME)).toBe(true);
  });
  it('the push through our server carries neither the name nor the text with «Only the name»', () => {
    expect(pushRelayText(NAME, false, 'meet at 9')).toEqual({ send: true, body: null });
    expect(pushRelayText({ ...NAME, do_not_disturb: true }, false, 'x')).toEqual({ send: false, body: null });
    expect(pushRelayText(NAME, true, 'x')).toEqual({ send: false, body: null });
    const hook = read('lib/push/usePushNotifications.ts');
    const send = hook.slice(hook.indexOf('const notifyIfHidden'), hook.indexOf('return { ...state'));
    expect(send).not.toMatch(/getDisplayName|senderName|peerAddress:|sender:/);
  });
  it('a synced setting with its default and its effect', () => {
    expect(DEFAULT_PXE_SETTINGS.notification_show_sender).toBe(false);
    expect(SETTING_EFFECTS.notification_show_sender).toMatchObject({ effect: 'lib/privacy/defaults.ts' });
    expect(read('lib/privacy/defaults.ts')).toContain('notification_show_sender');
  });
});

describe('Settings › Notifications offers «Only the name» (290)', () => {
  const tab = read('components/chat/LedgerSettingsFull.tsx');
  it('a radio of three on the synced settings, and the footer says where the name comes from', () => {
    expect(tab).toContain("{ id: 'name', label: tr(\"Only the name\"), sample: tr(\"Sara Ruiz · Wrote to you\") }");
    expect(tab).toContain("updateSetting('hide_notification_content', o.id !== 'text'); updateSetting('notification_show_sender', o.id === 'name');");
    expect(tab).toContain('const on = o.id === shows;');
    expect(tab).toContain('This device writes the name; an alert that comes through our server says only “New message”.');
  });
  it('every new text is in the four dictionaries', () => {
    const keys = ['Wrote to you', 'Voice call · Ledger Chat', 'Video call · Ledger Chat', 'Only the name', 'Sara Ruiz · Wrote to you',
      'The alert shows who wrote, not what: the text does not show on the lock screen. This device writes the name; an alert that comes through our server says only “New message”.'];
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});

describe('the alert of a chat open in a hidden tab (290)', () => {
  const chat = read('components/terminal/LedgerChatV2.tsx');
  it('follows the same three choices, with the name, and no English words of its own', () => {
    expect(chat).toContain("const note = messageNotification(ledgerSettings as any, getDisplayName(String(msgConvPeer || '')) || shortAddr(msgConvPeer), previewWords(formatMessagePreview(content), tr, content));");
    expect(chat).toContain('notificationEngine.notifyLocal(note.title, note.body, msgConvPeer, false);');
    expect(chat).not.toContain('`Ledger Chat: ${shortAddr(msgConvPeer)}`');
  });
});

describe('the push without a text is in the person language (fixed on the way)', () => {
  it('the server asks the worker for its own words instead of an English sentence', () => {
    const route = read('app/api/push/send/route.ts');
    expect(route).not.toContain('You have a new message');
    expect(route).toContain("{ hideContent: true }");
  });
});

describe('the call alert (291)', () => {
  it('by the rules of 290: the name unless only «New message»', () => {
    expect(callNotification(NAME, 'Sara Ruiz', 'audio')).toEqual({ title: 'Sara Ruiz', body: 'Voice call · Ledger Chat' });
    expect(callNotification(TEXT, 'Sara Ruiz', 'video')).toEqual({ title: 'Sara Ruiz', body: 'Video call · Ledger Chat' });
    expect(callNotification(NONE, 'Sara Ruiz', 'audio')).toEqual({ title: 'Incoming voice call', body: 'Ledger Chat' });
    expect(callNotification({}, 'Sara Ruiz', 'video')).toEqual({ title: 'Incoming video call', body: 'Ledger Chat' });
    expect(callNotification(NAME, '', 'audio')).toEqual({ title: 'Incoming voice call', body: 'Ledger Chat' });
  });
  it('one alert at a time, with «Decline» and the caller in lower case', () => {
    const o = callNoteOptions('Voice call · Ledger Chat', '0xABCDEF', 'Rechazar');
    expect(o).toMatchObject({ tag: CALL_NOTE_TAG, requireInteraction: true, data: { kind: 'call', peer: '0xabcdef' } });
    expect(o.actions).toEqual([{ action: 'decline', title: 'Rechazar' }]);
    expect(JSON.stringify(o)).not.toMatch(/answer|accept/i);
  });
  it('only a CALL_ACTION decline from the worker counts', () => {
    expect(parseCallAction({ type: 'CALL_ACTION', action: 'decline', peer: '0xAB' })).toEqual({ action: 'decline', peer: '0xab' });
    expect(parseCallAction({ type: 'CALL_ACTION', action: 'answer', peer: '0xab' })).toBeNull();
    expect(parseCallAction({ type: 'NAVIGATE_CHAT', peerAddress: '0xab' })).toBeNull();
    expect(parseCallAction(null)).toBeNull();
    expect(parseCallAction('CALL_ACTION')).toBeNull();
  });
  it('«Decline» declines that person’s waiting or ringing call, and nothing else', () => {
    expect(callActionTarget('0xaa', { waitingPeer: '0xAA', ringingPeer: '0xbb', ringing: false })).toBe('waiting');
    expect(callActionTarget('0xbb', { waitingPeer: '0xaa', ringingPeer: '0xBB', ringing: true })).toBe('ringing');
    // The call stopped ringing (answered, ended, missed): nothing.
    expect(callActionTarget('0xbb', { waitingPeer: null, ringingPeer: '0xbb', ringing: false })).toBeNull();
    // Another person's alert, still on screen: nothing.
    expect(callActionTarget('0xcc', { waitingPeer: '0xaa', ringingPeer: '0xbb', ringing: true })).toBeNull();
    // An alert without an address matches only a ringing call whose caller is not known either.
    expect(callActionTarget('', { ringingPeer: null, ringing: true })).toBe('ringing');
    expect(callActionTarget('', { ringingPeer: '0xbb', ringing: true })).toBeNull();
    expect(callActionTarget('', { waitingPeer: null, ringingPeer: null, ringing: false })).toBeNull();
  });
});

describe('showing and closing the call alert (291)', () => {
  const worker = () => {
    const open: Array<{ title: string; o: any; closed: boolean }> = [];
    const reg = {
      showNotification: vi.fn(async (title: string, o: any) => {
        for (const n of open) if (n.o.tag === o.tag) n.closed = true; // the same tag replaces it
        open.push({ title, o, closed: false });
      }),
      getNotifications: vi.fn(async (f: { tag: string }) => open.filter((n) => !n.closed && n.o.tag === f.tag).map((n) => ({ close: () => { n.closed = true; } }))),
    };
    return { reg, open };
  };
  it('through the worker, with «Decline», and closed when the call stops ringing', async () => {
    const { reg, open } = worker();
    const page = vi.fn();
    const h = openCallNotification('Sara Ruiz', 'Voice call · Ledger Chat', '0xAA', 'Decline', { getRegistration: async () => reg, pageNotification: page });
    await flush(); await flush();
    expect(open).toHaveLength(1);
    expect(open[0].o.actions[0].action).toBe('decline');
    expect(page).not.toHaveBeenCalled();
    h.close(); await flush(); await flush();
    expect(open[0].closed).toBe(true);
  });
  it('closed before it could be shown: never shown', async () => {
    const { reg, open } = worker();
    const h = openCallNotification('Sara Ruiz', 'x', '0xaa', 'Decline', { getRegistration: async () => reg });
    h.close(); await flush(); await flush();
    expect(open.filter((n) => !n.closed)).toHaveLength(0);
  });
  it('replaced by the next call alert: the old one is forgotten, the new one stays', async () => {
    const { reg, open } = worker();
    const first = openCallNotification('Sara Ruiz', 'x', '0xaa', 'Decline', { getRegistration: async () => reg });
    await flush(); await flush();
    first.detach();
    openCallNotification('Marc Vidal', 'y', '0xbb', 'Decline', { getRegistration: async () => reg });
    await flush(); await flush();
    first.close(); await flush(); await flush();
    expect(open.filter((n) => !n.closed).map((n) => n.title)).toEqual(['Marc Vidal']);
  });
  it('without a worker, the page alert of before (no buttons), and a tap brings the page to the front', async () => {
    const shown: any[] = [];
    const focus = vi.fn();
    const pageNotification = vi.fn((title: string, o: any) => { const n = { title, o, onclick: null as any, close: vi.fn() }; shown.push(n); return n; });
    const h = openCallNotification('Incoming voice call', 'Ledger Chat', '', 'Decline', { getRegistration: async () => undefined, pageNotification, focus });
    await flush(); await flush();
    expect(shown).toHaveLength(1);
    expect(shown[0].o).toEqual({ body: 'Ledger Chat', tag: CALL_NOTE_TAG, requireInteraction: true, icon: '/favicon.ico' });
    shown[0].onclick();
    expect(focus).toHaveBeenCalled();
    h.close();
    expect(shown[0].close).toHaveBeenCalled();
  });
  it('a worker that refuses falls back to the page alert', async () => {
    const pageNotification = vi.fn(() => ({ onclick: null, close: vi.fn() }));
    openCallNotification('t', 'b', '0xaa', 'Decline', { getRegistration: async () => ({ showNotification: async () => { throw new Error('no permission'); } }), pageNotification });
    await flush(); await flush();
    expect(pageNotification).toHaveBeenCalledTimes(1);
  });
  it('the chat uses it, and declines from the alert as the screen does', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toContain("const note = callNotification(settings, p ? getDisplayName(p) : '', kind);");
    expect(chat).toContain('incomingCallNoteRef.current = openCallNotification(note.title, note.body, p, tr("Decline"), {');
    expect(chat).not.toContain("tag: 'ledger-call', requireInteraction: true, icon: '/favicon.ico' } as NotificationOptions");
    expect(chat).toContain("if (target === 'waiting') declineWaitingCallRef.current();");
    expect(chat).toContain("else if (target === 'ringing') void declineCallRef.current();");
    expect(chat).toContain("sw.removeEventListener('message', onMessage)");
  });
});

describe('the service worker passes «Decline» on and opens no new window for a call (291)', () => {
  function sw() {
    const handlers: Record<string, (e: any) => void> = {};
    const posted: any[] = [];
    const focused: string[] = [];
    const opened: string[] = [];
    const client = (id: string, url: string) => ({ id, url, postMessage: (m: any) => posted.push({ id, m }), focus: async () => { focused.push(id); } });
    const windows = [client('a', 'https://ledgerchat.org/chat'), client('b', 'https://ledgerchat.org/chat'), client('x', 'https://evil.example/')];
    const self: any = {
      location: { hostname: 'ledgerchat.org', origin: 'https://ledgerchat.org' },
      addEventListener: (type: string, fn: (e: any) => void) => { handlers[type] = fn; },
      registration: { showNotification: async () => {} },
      clients: { claim: async () => {}, matchAll: async () => windows, openWindow: async (u: string) => { opened.push(u); } },
      skipWaiting() {},
    };
    vm.runInNewContext(read('public/sw.js'), { self, caches: { open: async () => ({}), keys: async () => [] }, Response, Headers, URL, Request, fetch, console, setTimeout });
    const click = async (data: any, action = '') => {
      const waits: Promise<unknown>[] = [];
      const notification = { data, close: vi.fn() };
      handlers.notificationclick({ action, notification, waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await Promise.all(waits);
      return notification;
    };
    return { click, posted, focused, opened };
  }
  it('«Decline» goes to this site’s pages only and brings none to the front', async () => {
    const w = sw();
    const n = await w.click({ kind: 'call', peer: '0xaa' }, 'decline');
    expect(n.close).toHaveBeenCalled();
    expect(w.posted).toEqual([{ id: 'a', m: { type: 'CALL_ACTION', action: 'decline', peer: '0xaa' } }, { id: 'b', m: { type: 'CALL_ACTION', action: 'decline', peer: '0xaa' } }]);
    expect(w.focused).toEqual([]);
    expect(w.opened).toEqual([]);
  });
  it('a tap on the alert brings the page to the front, without asking anything and without a new window', async () => {
    const w = sw();
    await w.click({ kind: 'call', peer: '0xaa' });
    expect(w.focused).toEqual(['a']);
    expect(w.posted).toEqual([]);
    expect(w.opened).toEqual([]);
  });
  it('message alerts still open their chat as before', async () => {
    const w = sw();
    await w.click({ url: '/chat', peerAddress: '0xaa' });
    expect(w.posted[0]).toEqual({ id: 'a', m: { type: 'NAVIGATE_CHAT', peerAddress: '0xaa' } });
  });
});

describe('map, PENDIENTE and ficha', () => {
  it('290 and 291 are integrated, with the ficha approved under the delegation', () => {
    const map = read('docs/design/INTEGRATION_MAP.md');
    for (const n of ['290', '291']) expect(map.split('\n').find((l) => l.startsWith(`| ${n} |`))).toMatch(/ \| Integrado \|$/);
    const ficha = read('docs/plan/fichas/290-solo-el-nombre.md');
    expect(ficha).toContain('Estado: Aprobada por delegación del operador (16-12-2026)');
    expect(ficha).toMatch(/## 5\. Privacidad/);
  });
});
