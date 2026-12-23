/**
 * Design 083 (22 Dec 2026): "Sara added a device" in a one-to-one chat. Only what the code does:
 * the other person's XMTP installations, read when the chat opens and compared on this device
 * with the last set seen there (lib/chat/device-change.ts). Your own devices never raise it; the
 * first sight of a chat raises nothing; "Compare numbers" opens the safety number sheet.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  DEVICE_CHANGES_MAX,
  DEVICE_PEERS_MAX,
  PEER_DEVICES_KEY,
  deviceChangeKind,
  deviceChangesFor,
  isDeviceNotice,
  messageTimeMs,
  normalizeIds,
  observePeerDevices,
  readPeerDevices,
  withDeviceNotices,
} from '@/lib/chat/device-change';
import { canonicalSafetyText } from '@/lib/chat/safety-glyphs';

const ME = '0x00000000000000000000000000000000000000Aa';
const OTHER_ME = '0x00000000000000000000000000000000000000Bb';
const SARA = '0x1111111111111111111111111111111111111111';
const MARC = '0x2222222222222222222222222222222222222222';
const INBOX = 'inbox-sara';
const T0 = Date.parse('2026-12-22T10:00:00Z');

let data: Record<string, string>;
const store = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
beforeEach(() => { data = {}; });

describe('observePeerDevices (083)', () => {
  it('raises nothing the first time a chat is seen, and stores the devices', () => {
    expect(observePeerDevices(ME, SARA, INBOX, ['a1', 'b2'], T0, store)).toBeNull();
    expect(deviceChangesFor(ME, SARA, store)).toEqual([]);
    expect(JSON.parse(data[PEER_DEVICES_KEY])).toBeTruthy();
  });
  it('raises nothing while the devices are the same, in any order or case', () => {
    observePeerDevices(ME, SARA, INBOX, ['a1', 'b2'], T0, store);
    expect(observePeerDevices(ME, SARA, INBOX, ['B2', ' a1 ', 'a1'], T0 + 1000, store)).toBeNull();
    expect(observePeerDevices(ME.toLowerCase(), SARA.toUpperCase().replace('0X', '0x'), INBOX.toUpperCase(), ['a1', 'b2'], T0 + 2000, store)).toBeNull();
  });
  it('records a device the other person added', () => {
    observePeerDevices(ME, SARA, INBOX, ['a1'], T0, store);
    expect(observePeerDevices(ME, SARA, INBOX, ['a1', 'c3'], T0 + 60_000, store)).toEqual({ at: T0 + 60_000, added: 1, removed: 0 });
    expect(deviceChangesFor(ME, SARA, store)).toEqual([{ at: T0 + 60_000, added: 1, removed: 0 }]);
  });
  it('records a device the other person removed, and a swap', () => {
    observePeerDevices(ME, SARA, INBOX, ['a1', 'b2'], T0, store);
    expect(observePeerDevices(ME, SARA, INBOX, ['a1'], T0 + 1, store)).toEqual({ at: T0 + 1, added: 0, removed: 1 });
    expect(observePeerDevices(ME, SARA, INBOX, ['z9'], T0 + 2, store)).toEqual({ at: T0 + 2, added: 1, removed: 1 });
    expect(deviceChangesFor(ME, SARA, store).map(deviceChangeKind)).toEqual(['removed', 'changed']);
  });
  it('counts every device as new when another inbox answers for the same address', () => {
    observePeerDevices(ME, SARA, INBOX, ['a1', 'b2'], T0, store);
    expect(observePeerDevices(ME, SARA, 'inbox-other', ['a1', 'b2'], T0 + 1, store)).toEqual({ at: T0 + 1, added: 2, removed: 2 });
  });
  it('never alarms for your own devices: only the other person’s installations are compared', () => {
    // Your devices are not an input: adding one changes the safety number, not this record.
    observePeerDevices(ME, SARA, INBOX, ['a1'], T0, store);
    const before = canonicalSafetyText({ inboxId: 'me', installationIds: ['m1'] }, { inboxId: INBOX, installationIds: ['a1'] });
    const after = canonicalSafetyText({ inboxId: 'me', installationIds: ['m1', 'm2'] }, { inboxId: INBOX, installationIds: ['a1'] });
    expect(before).not.toBe(after);
    expect(observePeerDevices(ME, SARA, INBOX, ['a1'], T0 + 1, store)).toBeNull();
  });
  it('stores nothing and raises nothing when the devices cannot be read', () => {
    expect(observePeerDevices(ME, SARA, INBOX, [], T0, store)).toBeNull();
    expect(observePeerDevices(ME, SARA, '', ['a1'], T0, store)).toBeNull();
    expect(observePeerDevices('', SARA, INBOX, ['a1'], T0, store)).toBeNull();
    expect(data[PEER_DEVICES_KEY]).toBeUndefined();
    observePeerDevices(ME, SARA, INBOX, ['a1'], T0, store);
    // A failed read later (offline) is not "every device removed".
    expect(observePeerDevices(ME, SARA, INBOX, [], T0 + 1, store)).toBeNull();
    expect(deviceChangesFor(ME, SARA, store)).toEqual([]);
  });
  it('keeps each signed-in address and each chat apart', () => {
    observePeerDevices(ME, SARA, INBOX, ['a1'], T0, store);
    observePeerDevices(ME, SARA, INBOX, ['a1', 'b2'], T0 + 1, store);
    expect(deviceChangesFor(OTHER_ME, SARA, store)).toEqual([]);
    expect(deviceChangesFor(ME, MARC, store)).toEqual([]);
    expect(observePeerDevices(OTHER_ME, SARA, INBOX, ['a1', 'b2', 'c3'], T0 + 2, store)).toBeNull();
  });
  it('keeps only the newest changes and forgets the least recently seen chats', () => {
    observePeerDevices(ME, SARA, INBOX, ['d0'], T0, store);
    for (let i = 1; i <= DEVICE_CHANGES_MAX + 3; i++) observePeerDevices(ME, SARA, INBOX, [`d${i}`], T0 + i, store);
    const kept = deviceChangesFor(ME, SARA, store);
    expect(kept).toHaveLength(DEVICE_CHANGES_MAX);
    expect(kept[kept.length - 1].at).toBe(T0 + DEVICE_CHANGES_MAX + 3);
    for (let i = 0; i < DEVICE_PEERS_MAX + 5; i++) observePeerDevices(ME, `0x${String(i).padStart(40, '0')}`, `inbox-${i}`, ['x'], T0 + 100 + i, store);
    expect(Object.keys(JSON.parse(data[PEER_DEVICES_KEY])).length).toBe(DEVICE_PEERS_MAX);
  });
  it('survives a broken or foreign value in storage', () => {
    data[PEER_DEVICES_KEY] = '{not json';
    expect(observePeerDevices(ME, SARA, INBOX, ['a1'], T0, store)).toBeNull();
    data[PEER_DEVICES_KEY] = JSON.stringify({ [`${ME.toLowerCase()}|${SARA}`]: { inbox: INBOX, ids: ['a1'], seen: T0, changes: [{ at: 'x' }, { at: T0, added: 0, removed: 0 }] } });
    expect(deviceChangesFor(ME, SARA, store)).toEqual([]);
    expect(normalizeIds([1, null, ' A ', 'a', ''] as unknown[])).toEqual(['a']);
    expect(normalizeIds(null)).toEqual([]);
  });
});

describe('withDeviceNotices (083): the line sits in the thread at its moment', () => {
  const msg = (id: string, minutes: number, extra: Record<string, unknown> = {}) => ({ id, sentAtNs: String(BigInt(T0 + minutes * 60_000) * 1_000_000n), ...extra });
  it('goes after the last message sent before the change', () => {
    const out = withDeviceNotices([msg('m1', 0), msg('m2', 10), msg('m3', 20)], [{ at: T0 + 15 * 60_000, added: 1, removed: 0 }], 'dm-sara');
    expect(out.map((m: any) => (isDeviceNotice(m) ? 'line' : m.id))).toEqual(['m1', 'm2', 'line', 'm3']);
  });
  it('goes at the end when it is the newest, and before messages scheduled for later', () => {
    const out = withDeviceNotices([msg('m1', 0), { id: 'sched_1', sentAtNs: T0 + 90 * 60_000, status: 'scheduled' }], [{ at: T0 + 5 * 60_000, added: 1, removed: 0 }], 'dm-sara');
    expect(out.map((m: any) => (isDeviceNotice(m) ? 'line' : m.id))).toEqual(['m1', 'line', 'sched_1']);
    expect(withDeviceNotices([msg('m1', 0)], [{ at: T0 + 1, added: 0, removed: 1 }], 'dm').map((m: any) => (isDeviceNotice(m) ? 'line' : m.id))).toEqual(['m1', 'line']);
  });
  it('leaves out a change from before the chat was cleared, and changes the list in no other way', () => {
    const msgs = [msg('m1', 30)];
    expect(withDeviceNotices(msgs, [{ at: T0, added: 1, removed: 0 }], 'dm', T0 + 60_000)).toEqual(msgs);
    expect(withDeviceNotices(msgs, [], 'dm')).toEqual(msgs);
    expect(withDeviceNotices(msgs, [], 'dm')).not.toBe(msgs);
  });
  it('makes an item that is never a message: no sender, not mine, its own id', () => {
    const [line] = withDeviceNotices([], [{ at: T0, added: 2, removed: 0 }], 'dm-sara');
    expect(isDeviceNotice(line)).toBe(true);
    expect(line).toMatchObject({ id: `devchg:${T0}`, kind: 'device-change', isMe: false, content: '', added: 2, conversationId: 'dm-sara' });
    expect((line as any).senderInboxId).toBeUndefined();
    expect(isDeviceNotice({ id: 'm1', kind: 'text' })).toBe(false);
    expect(isDeviceNotice({ id: 'x', kind: 'device-change' })).toBe(false);
  });
  it('reads message times in ns, ms or as dates', () => {
    expect(messageTimeMs({ sentAtNs: String(BigInt(T0) * 1_000_000n) })).toBe(T0);
    expect(messageTimeMs({ sentAtNs: T0 })).toBe(T0);
    expect(messageTimeMs({ sentAt: new Date(T0) })).toBe(T0);
    expect(messageTimeMs({})).toBe(0);
  });
});

describe('readPeerDevices (083): the same XMTP lookup as the safety number', () => {
  const client = (states: any[], inbox: string | null = INBOX) => ({
    findInboxIdByIdentifier: async (q: any) => { expect(q).toEqual({ identifier: SARA.toLowerCase(), identifierKind: 'Ethereum' }); return inbox; },
    preferences: { inboxStateFromInboxIds: async (ids: string[], refresh: boolean) => { expect(ids).toEqual([INBOX]); expect(refresh).toBe(true); return states; } },
  });
  it('returns only the other person’s inbox and installations', async () => {
    expect(await readPeerDevices(client([{ inboxId: INBOX, installations: [{ id: 'B2' }, { id: 'a1' }, {}] }]), SARA)).toEqual({ inboxId: INBOX, ids: ['a1', 'b2'] });
  });
  it('returns null when it cannot read them, without throwing', async () => {
    expect(await readPeerDevices(client([], null), SARA)).toBeNull();
    expect(await readPeerDevices(client([{ inboxId: INBOX, installations: [] }]), SARA)).toBeNull();
    expect(await readPeerDevices(null, SARA)).toBeNull();
    expect(await readPeerDevices({ findInboxIdByIdentifier: async () => { throw new Error('offline'); } }, SARA)).toBeNull();
  });
});

describe('083 on screen', () => {
  const line = fs.readFileSync('components/chat/conversation/DeviceChangeLine.tsx', 'utf8');
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  const harness = fs.readFileSync('components/chat/e2e/ChatListHarness.tsx', 'utf8');
  const lib = fs.readFileSync('lib/chat/device-change.ts', 'utf8');
  const es = JSON.parse(fs.readFileSync('lib/i18n/messages/es.json', 'utf8'));
  const keys = ['{name} added a device', '{name} added {count} devices', '{name} removed a device', '{name} removed {count} devices', '{name} changed devices', 'Your safety numbers have changed. If it matters, compare them again.', 'Compare numbers'];

  it('says every sentence through t(), in the four languages', () => {
    for (const k of keys) {
      expect(line).toContain(`tr(${JSON.stringify(k)}`);
      for (const lang of ['es', 'de', 'ru', 'zh']) expect(JSON.parse(fs.readFileSync(`lib/i18n/messages/${lang}.json`, 'utf8'))[k], `${lang}: ${k}`).toBeTruthy();
    }
    expect(es['{name} added a device']).toBe('{name} ha añadido un dispositivo');
  });
  it('is a quiet card with ld-* pieces: icon and words, nothing that pulses, nothing on hover', () => {
    expect(line).toMatch(/ld-card/);
    expect(line).toMatch(/ld-title/);
    expect(line).toMatch(/ld-meta/);
    expect(line).toMatch(/ld-btn ld-btn--secondary/);
    expect(line).toMatch(/role="note"/);
    expect(line).not.toMatch(/animate-|pulse|hover:|#25D366|ld-gold/i);
  });
  it('is wired into the thread: read when a one-to-one chat opens, placed by time, Compare opens the safety sheet', () => {
    expect(chat).toContain('readPeerDevices(client, peer)');
    expect(chat).toContain('observePeerDevices(owner, peer, d.inboxId, d.ids)');
    expect(chat).toMatch(/isXmtpConversationId\(String\(peer\)\) \|\| peer\.toLowerCase\(\) === owner\.toLowerCase\(\)/);
    expect(chat).toContain('messages={withDeviceNotices(filteredMsgs, deviceChanges, convId, clearTsMs)}');
    expect(chat).toMatch(/isDeviceNotice\(msg\)\) return <DeviceChangeLine [^>]*onCompare=\{\(\) => setShowEncryptionInfo\(true\)\}/);
  });
  it('sends nothing: no fetch, only localStorage and the XMTP client', () => {
    expect(lib).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/);
    expect(lib).toContain("'hl.chat.peer-devices.v1'");
  });
  it('has a harness state for its shot', () => {
    expect(harness).toContain("param('state') === 'devices'");
    expect(fs.readFileSync('scripts/ui/screenshots.mjs', 'utf8')).toContain("/chat?e2e=conversation&state=devices");
  });
});
