/**
 * Design 037 (23 Dec 2026): "New device on your account". Only what the code does: the linked computers
 * of GET /api/auth/link?devices=1, compared on this device with the ones it has already shown
 * (lib/link/new-device-notice.ts). The first look shows nothing; a computer linked from this device, or
 * before the first look, or more than 7 days ago, shows nothing; a short or empty list forgets nothing.
 * "Unlink" is Linked devices' own revoke, after the same confirmation.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  NOTICE_CHECK_MS,
  NOTICE_MAX_AGE_MS,
  SEEN_IDS_MAX,
  SEEN_LINKED_KEY,
  SEEN_OWNERS_MAX,
  markLinkedComputerSeen,
  parseLinkedList,
  unseenLinkedComputers,
  type LinkedList,
} from '@/lib/link/new-device-notice';

const ME = '0x00000000000000000000000000000000000000Aa';
const OTHER = '0x00000000000000000000000000000000000000bb';
const T0 = Date.parse('2026-12-23T10:00:00Z');
const H = 3_600_000;
const id = (n: number) => `dev_${n.toString(16).padStart(24, '0')}`;
const pc = (n: number, createdAt: number, label = 'Chrome on macOS') => ({ id: id(n), label, createdAt });
const list = (...devices: ReturnType<typeof pc>[]): LinkedList => ({ primary: true, devices });

let data: Record<string, string>;
const store = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
beforeEach(() => { data = {}; });

describe('unseenLinkedComputers (037)', () => {
  it('shows nothing on the first look, and remembers what is there', () => {
    expect(unseenLinkedComputers(ME, list(pc(1, T0 - H)), [], T0, store)).toEqual([]);
    expect(unseenLinkedComputers(ME, list(pc(1, T0 - H)), [], T0 + H, store)).toEqual([]);
    expect(JSON.parse(data[SEEN_LINKED_KEY])[ME.toLowerCase()].ids).toEqual([id(1)]);
  });

  it('shows a computer linked after the first look, newest first, until it is marked seen', () => {
    unseenLinkedComputers(ME, list(), [], T0, store);
    const two = list(pc(1, T0 + H), pc(2, T0 + 2 * H, 'Safari on macOS'));
    expect(unseenLinkedComputers(ME, two, [], T0 + 3 * H, store).map((d) => d.id)).toEqual([id(2), id(1)]);
    // Not answered: it is shown again.
    expect(unseenLinkedComputers(ME, two, [], T0 + 4 * H, store)).toHaveLength(2);
    markLinkedComputerSeen(ME, id(2), T0 + 4 * H, store);
    expect(unseenLinkedComputers(ME, two, [], T0 + 5 * H, store).map((d) => d.id)).toEqual([id(1)]);
    markLinkedComputerSeen(ME, id(1), T0 + 5 * H, store);
    expect(unseenLinkedComputers(ME, two, [], T0 + 6 * H, store)).toEqual([]);
  });

  it('never shows a computer this device linked itself', () => {
    unseenLinkedComputers(ME, list(), [], T0, store);
    expect(unseenLinkedComputers(ME, list(pc(1, T0 + H)), [id(1)], T0 + 2 * H, store)).toEqual([]);
    // Remembered: it stays quiet even after its channel key is gone.
    expect(unseenLinkedComputers(ME, list(pc(1, T0 + H)), [], T0 + 3 * H, store)).toEqual([]);
  });

  it('stays quiet for a computer linked before the first look or more than 7 days ago', () => {
    unseenLinkedComputers(ME, list(), [], T0, store);
    expect(unseenLinkedComputers(ME, list(pc(1, T0 - 1)), [], T0 + H, store)).toEqual([]);
    const late = T0 + NOTICE_MAX_AGE_MS + 2 * H;
    expect(unseenLinkedComputers(ME, list(pc(2, T0 + H)), [], late, store)).toEqual([]);
    expect(unseenLinkedComputers(ME, list(pc(3, T0 + H)), [], T0 + NOTICE_MAX_AGE_MS, store)).toHaveLength(1);
  });

  it('forgets nothing when the list comes back short or empty', () => {
    unseenLinkedComputers(ME, list(pc(1, T0 - H), pc(2, T0 - H)), [], T0, store);
    expect(unseenLinkedComputers(ME, list(), [], T0 + H, store)).toEqual([]);
    expect(unseenLinkedComputers(ME, list(pc(1, T0 - H), pc(2, T0 - H)), [], T0 + 2 * H, store)).toEqual([]);
  });

  it('looks only from a device that holds the account, with a valid address and a readable store', () => {
    unseenLinkedComputers(ME, list(), [], T0, store);
    expect(unseenLinkedComputers(ME, { primary: false, devices: [pc(1, T0 + H)] }, [], T0 + 2 * H, store)).toEqual([]);
    expect(unseenLinkedComputers(ME, null, [], T0 + 2 * H, store)).toEqual([]);
    expect(unseenLinkedComputers('not-an-address', list(pc(1, T0 + H)), [], T0 + 2 * H, store)).toEqual([]);
    expect(unseenLinkedComputers(ME, list(pc(1, T0 + H)), [], T0 + 2 * H, undefined)).toEqual([]);
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => undefined };
    expect(unseenLinkedComputers(ME, list(pc(1, T0 + H)), [], T0 + 2 * H, broken)).toEqual([]);
    // A notice that cannot be remembered would come back on every opening: none is shown.
    const readOnly = { getItem: store.getItem, setItem: () => { throw new Error('full'); } };
    expect(unseenLinkedComputers(ME, list(pc(1, T0 + H)), [], T0 + 2 * H, readOnly)).toEqual([]);
  });

  it('keeps each account apart, and the address case does not matter', () => {
    unseenLinkedComputers(ME, list(), [], T0, store);
    unseenLinkedComputers(OTHER, list(), [], T0, store);
    markLinkedComputerSeen(ME.toLowerCase(), id(1), T0, store);
    expect(unseenLinkedComputers(ME.toUpperCase().replace('0X', '0x'), list(pc(1, T0 + H)), [], T0 + 2 * H, store)).toEqual([]);
    expect(unseenLinkedComputers(OTHER, list(pc(1, T0 + H)), [], T0 + 2 * H, store)).toHaveLength(1);
  });

  it('caps what it keeps: 50 ids per account, 20 accounts, the least recent first', () => {
    unseenLinkedComputers(ME, list(), [], T0, store);
    for (let n = 1; n <= SEEN_IDS_MAX + 5; n++) markLinkedComputerSeen(ME, id(n), T0 + n, store);
    const ids = JSON.parse(data[SEEN_LINKED_KEY])[ME.toLowerCase()].ids as string[];
    expect(ids).toHaveLength(SEEN_IDS_MAX);
    expect(ids[ids.length - 1]).toBe(id(SEEN_IDS_MAX + 5));
    for (let n = 0; n < SEEN_OWNERS_MAX + 3; n++) unseenLinkedComputers(`0xc${n.toString(16).padStart(39, '0')}`, list(), [], T0 + 1000 + n, store);
    expect(Object.keys(JSON.parse(data[SEEN_LINKED_KEY]))).toHaveLength(SEEN_OWNERS_MAX);
  });
});

describe('parseLinkedList (037)', () => {
  it('reads the answer of /api/auth/link?devices=1 and drops what is not a linked computer', () => {
    const parsed = parseLinkedList({ primary: true, devices: [
      { id: id(1), label: ' Firefox on Windows ', createdAt: T0, lastSeenAt: T0, expiresAt: T0, current: false },
      { id: id(2), label: 'This one', createdAt: T0, current: true },
      { id: 'dev_bad', label: 'x', createdAt: T0 },
      { id: id(3), label: '', createdAt: 'yesterday' },
      { id: id(4), label: '', createdAt: T0 },
      null,
    ] });
    expect(parsed).toEqual({ primary: true, devices: [{ id: id(1), label: 'Firefox on Windows', createdAt: T0 }, { id: id(4), label: 'Computer', createdAt: T0 }] });
    expect(parseLinkedList({ error: 'NO_SESSION' })).toBeNull();
    expect(parseLinkedList(null)).toBeNull();
    expect(parseLinkedList({ primary: 'yes', devices: [] })).toBeNull();
  });
});

describe('037 on screen', () => {
  const sheet = fs.readFileSync('components/link/NewDeviceNotice.tsx', 'utf8');
  const lib = fs.readFileSync('lib/link/new-device-notice.ts', 'utf8');
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  const harness = fs.readFileSync('components/chat/e2e/ChatListHarness.tsx', 'utf8');
  const keys = ['New device on your account', 'A computer has been linked to your account. If it was you, there is nothing to do.', 'Device', 'When', 'Approved from', 'Another of your devices', 'It was me', 'Unlink', 'Unlink {label}?', '{label} was signed out.', 'Could not unlink the device.'];

  it('says every sentence through t(), in the four languages', () => {
    for (const k of keys) {
      expect(sheet).toContain(`t(${JSON.stringify(k).replace(/"/g, "'")}`);
      for (const lang of ['es', 'de', 'ru', 'zh']) expect(JSON.parse(fs.readFileSync(`lib/i18n/messages/${lang}.json`, 'utf8'))[k], `${lang}: ${k}`).toBeTruthy();
    }
    const es = JSON.parse(fs.readFileSync('lib/i18n/messages/es.json', 'utf8'));
    expect(es['New device on your account']).toBe('Nuevo dispositivo en tu cuenta');
    expect(es['It was me']).toBe('Fui yo');
  });

  it('is an ld-* sheet: one primary action, Unlink never primary and confirmed first, nothing that pulses or needs hover', () => {
    expect(sheet).toContain("from '@/components/ledger-ds'");
    expect(sheet).toMatch(/<LdSheet open title=\{t\('New device on your account'\)\}/);
    expect(sheet).toMatch(/className="ld-card"/);
    expect(sheet).toMatch(/className="ld-row"/);
    expect(sheet).toMatch(/className="ld-btn ld-btn--primary" onClick=\{onItWasMe\}/);
    expect(sheet).toMatch(/className="ld-btn ld-btn--secondary ld-btn--danger" onClick=\{\(\) => setAsk\(true\)\}/);
    expect(sheet).toMatch(/<ConfirmDialog[\s\S]*onConfirm=\{\(\) => \{ setAsk\(false\); onUnlink\(\); \}\}/);
    expect(sheet).not.toMatch(/animate-|pulse|hover:|#25D366|ld-gold|window\.confirm/i);
  });

  it('reads the Linked devices list, revokes with its own action, and never looks from a linked computer', () => {
    expect(sheet).toContain("fetch('/api/auth/link?devices=1', { credentials: 'include', cache: 'no-store' })");
    expect(sheet).toContain("JSON.stringify({ action: 'revoke', id: device.id })");
    expect(sheet).toMatch(/&& !getSelfLink\(\)/);
    expect(sheet).toContain('Object.keys(getPeers())');
    expect(NOTICE_CHECK_MS).toBe(5 * 60 * 1000);
    expect(NOTICE_MAX_AGE_MS).toBe(7 * 24 * 60 * 60 * 1000);
    // The same span as a linked computer's session (lib/auth/linkedDevices.ts).
    expect(fs.readFileSync('lib/auth/linkedDevices.ts', 'utf8')).toContain('export const DEVICE_TTL_SEC = 7 * 24 * 60 * 60;');
  });

  it('keeps what it has shown on this device only', () => {
    expect(lib).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/);
    expect(lib).toContain("'hl.link.seen-devices.v1'");
  });

  it('is mounted in the chat beside the other device approvers, with a harness state for its shot', () => {
    expect(chat).toContain("import { NewDeviceNotice } from '@/components/link/NewDeviceNotice';");
    expect(chat).toMatch(/<DeviceKeyApprover wallet=\{address\} \/>\n[^\n]*\n\s*<NewDeviceNotice wallet=\{address\} \/>/);
    expect(harness).toContain("param('state') === 'new-device'");
    expect(fs.readFileSync('scripts/ui/screenshots.mjs', 'utf8')).toContain("/chat?e2e=chatlist&state=new-device");
  });
});
