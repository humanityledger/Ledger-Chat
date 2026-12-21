/**
 * Wave 47 (16 Dec 2026), plan wave 50 «Contactos y cuenta»: designs 188 (contact list), 200 (account
 * and profile), 202 (security) and 212 (last accesses) on the board structure, with every sentence
 * backed by the code.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { contactSections } from '@/lib/chat/contacts-list';
import { accessRows, whenLabel } from '@/lib/link/last-access';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** Without comments: the notes on what was left out name the board's words on purpose. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));
const keysIn = (src: string) => [...src.matchAll(/\b(?:t|tr)\(\s*(["'])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));

const contacts = read('components/chat/list/ContactsList.tsx');
const lastAccess = read('components/link/LastAccessPanel.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const v2 = read('components/terminal/LedgerChatV2.tsx');
const harness = read('components/chat/e2e/ChatListHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');

describe('188 contact list: how many, verified people, then the rest', () => {
  const verified: Record<string, string | null | undefined> = { '0xaa': 'Sara R.', '0xbb': null, '0xcc': undefined, '0xdd': 'Ana G.' };
  const vn = (a: string) => verified[a.toLowerCase()];

  it('splits by the gold tick and sorts each part A to Z; the verified name wins over the saved one', () => {
    const s = contactSections([
      { peerAddress: '0xAA', name: 'my friend' },
      { peerAddress: '0xbb', name: 'zoe' },
      { peerAddress: '0xcc', name: 'Bruno' },
      { peerAddress: '0xdd', name: 'x' },
    ], vn);
    expect(s.total).toBe(4);
    expect(s.verified.map((c) => c.name)).toEqual(['Ana G.', 'Sara R.']);
    expect(s.unverified.map((c) => c.name)).toEqual(['Bruno', 'zoe']);
    expect(s.verified.every((c) => c.verified) && s.unverified.every((c) => !c.verified)).toBe(true);
  });
  it('not known yet counts as not verified; a duplicate address is listed once; no name goes last', () => {
    const s = contactSections([
      { peerAddress: '0xcc', name: '' },
      { peerAddress: '0xCC', name: 'again' },
      { peerAddress: '0xee', name: 'Eva' },
      { peerAddress: '', name: 'nobody' },
    ], vn);
    expect(s.total).toBe(2);
    expect(s.verified).toEqual([]);
    expect(s.unverified.map((c) => c.peerAddress)).toEqual(['0xee', '0xcc']);
    expect(contactSections([], vn)).toEqual({ verified: [], unverified: [], total: 0 });
  });
  it('the tab draws ContactsList; the count, the two sections and the empty state pass through tr()', () => {
    expect(v2).toContain("import { ContactsList } from '@/components/chat/list/ContactsList';");
    expect(v2).toMatch(/<ContactsList\s+contacts=\{localContacts\}/);
    expect(v2).not.toContain('localContacts.map((contact) => (');
    for (const k of ['{count} contact', '{count} contacts', 'Verified people', 'Without verification', 'No saved contacts']) expect(keysIn(contacts)).toContain(k);
    expect(contacts).toContain('{c.verified ? <GoldTick size={15} /> : null}');
    expect(contacts).toContain('useVerifiedNamesVersion();');
  });
  it('nothing the code does not do: no search box, no @username, no account age; no hover-only action', () => {
    expect(code(contacts)).not.toMatch(/<input|Search contacts|@\$\{|days old|group-hover|hover:opacity/);
    expect(contacts).toContain('min-h-[64px]');
  });
  it('has a harness and a shot', () => {
    expect(harness).toContain("const contacts = param('state') === 'contacts';");
    expect(harness).toContain('<ContactsList contacts={FIXTURE_CONTACTS} onOpen={setActivePeer} verifiedName={fixtureVerifiedName} />');
    expect(shots).toContain("['harness-chatlist-contacts', '/chat?e2e=chatlist&state=contacts']");
  });
});

describe('200 account and profile', () => {
  const card = settings.slice(settings.indexOf('const profileCardBody'), settings.indexOf('const accountGroups'));
  it('"Change photo" in words beside the camera badge; Remove photo only with a photo', () => {
    expect(card).toContain('{tr("Change photo")}');
    expect(card).toMatch(/\{avatarUrl && \(\s*<button[\s\S]*?\{tr\("Remove photo"\)\}/);
  });
  it('Name and About you are labelled fields and "Edit" is always in view (it was hover-only)', () => {
    expect(card).not.toMatch(/opacity-0 group-hover:opacity-100/);
    expect(card).toContain('<span className="ld-label">{tr("Name")}</span>');
    expect(card).toContain('<span className="ld-label">{tr("About you")}</span>');
    expect((card.match(/<Pencil size=\{13\}/g) || []).length).toBe(2);
    expect(card).toContain('data-testid="profile-edit-name"');
    expect(card).toContain('data-testid="profile-edit-bio"');
  });
  it('a verified name says "Verified person" in words with the gold mark, and still cannot be changed', () => {
    expect(card).toContain('data-testid="profile-verified"');
    expect(card).toContain('{tr("Verified person")}');
    expect(card).toContain("style={{ color: 'var(--ld-gold)' }}");
    expect(card).toContain('Name from your verified document. It cannot be changed.');
    expect(settings).toContain('onTap={nameLocked ? undefined : () => setEditingName(true)}');
  });
  it('the note says who sees the name and photo as the code does; Delete account stays on the page', () => {
    expect(read('components/chat/profile/ProfileShare.tsx')).toContain('Your name and photo are visible to the people you message, your contacts and your groups.');
    expect(card).not.toContain('directory');
    const groups = settings.slice(settings.indexOf('const accountGroups'), settings.indexOf('return (', settings.indexOf('const accountGroups')));
    expect(groups).toContain('label={tr("Delete account")}');
  });
});

describe('202 security: on this device, then activity', () => {
  const sec = settings.slice(settings.indexOf("{activeTab === 'security' && ("), settings.indexOf('CHAT TAB'));
  it('keeps the PIN lock where PINs exist, then On this device and Activity before Encryption', () => {
    expect(settings).toMatch(/\{pinLockEnabled\(\) && \(\s*<Group title=\{tr\("App lock"\)\}/);
    const order = ['title={tr("App lock")}', 'title={tr("On this device")}', 'title={tr("Activity")}', 'title={tr("Encryption")}', 'title={tr("Danger zone")}'].map((s) => sec.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('"hide in the app switcher" is the existing Screen privacy switch, the same key as in Privacy', () => {
    expect(sec).toContain("onToggle={v => updateSetting('anti_screenshot', v)}");
    expect(settings.match(/updateSetting\('anti_screenshot', v\)/g)?.length).toBe(2);
    expect(sec).toContain("Browsers can't block screenshots.");
  });
  it('no passkey list and no "lock after": the app has neither', () => {
    expect(code(sec)).not.toMatch(/Lock after|Face ID|iCloud|Add another passkey/);
  });
  it('Last accesses opens the read-only panel, which can send you to Linked devices', () => {
    expect(sec).toContain("onTap={() => setModal('last_access')}");
    expect(settings).toContain("<LastAccessPanel onClose={() => setModal(null)} onOpenDevices={() => setModal('linked_devices')} />");
  });
});

describe('212 last accesses', () => {
  const now = Date.UTC(2026, 11, 16, 12, 0);
  it('the device that holds the account is first and "now"; linked computers follow, latest first', () => {
    const rows = accessRows({ primary: true, devices: [
      { id: 'a', label: 'MacBook', createdAt: now - 9e8, lastSeenAt: now - 600_000, current: false },
      { id: 'b', label: 'Work PC', createdAt: now - 9e8, lastSeenAt: now - 60_000, current: false },
      { id: 'c', label: 'Old', createdAt: now - 9e8, lastSeenAt: Number.NaN, current: false },
    ] }, now);
    expect(rows.map((r) => r.id)).toEqual(['this', 'b', 'a', 'c']);
    expect(rows[0]).toEqual({ id: 'this', kind: 'holder', label: null, current: true, at: now });
    expect(rows[3].at).toBeNull();
  });
  it('on a linked computer: no holder row, this computer first and "now"', () => {
    const rows = accessRows({ primary: false, devices: [
      { id: 'x', label: 'Other', createdAt: 1, lastSeenAt: now - 1000, current: false },
      { id: 'me', label: 'Laptop', createdAt: 1, lastSeenAt: now - 3_600_000, current: true },
    ] }, now);
    expect(rows.map((r) => [r.id, r.current, r.at])).toEqual([['me', true, now], ['x', false, now - 1000]]);
    expect(accessRows(null, now)).toEqual([]);
    expect(accessRows({ primary: false, devices: [] }, now)).toEqual([]);
  });
  it('says the time with the same words as Linked devices', () => {
    expect(whenLabel(now - 30_000, now)).toEqual({ key: 'just now' });
    expect(whenLabel(now - 10 * 60_000, now)).toEqual({ key: '{n} min ago', n: 10 });
    expect(whenLabel(now - 5 * 3_600_000, now)).toEqual({ key: '{n} h ago', n: 5 });
    expect(whenLabel(now - 3 * 86_400_000, now)).toEqual({ date: now - 3 * 86_400_000 });
    expect(whenLabel(now + 5000, now)).toEqual({ key: 'just now' });
  });
  it('reads what Linked devices reads, changes nothing, and says what the time is', () => {
    expect(lastAccess).toContain("fetch('/api/auth/link?devices=1'");
    expect(lastAccess).not.toMatch(/method: 'POST'|revoke/);
    expect(read('app/api/auth/link/route.ts')).toContain('if (me.deviceId && !(await touchDevice(me.wallet, me.deviceId))) return json(401');
    expect(lastAccess).toContain('asks your phone for a signature');
    expect(code(lastAccess)).not.toMatch(/iCloud|Google key|animate-spin|group-hover/);
    expect(lastAccess).toContain('<LdStatus kind="ok">{t(\'Now\')}</LdStatus>');
    expect(shots).toContain('harness-settings-last-access-390x844.png');
  });
});

describe('texts of the wave', () => {
  it('every tr() text in the new pieces is in es, de, ru and zh', () => {
    const card = settings.slice(settings.indexOf('const profileCardBody'), settings.indexOf('const accountGroups'));
    const sec = settings.slice(settings.indexOf("{activeTab === 'security' && ("), settings.indexOf('CHAT TAB'));
    const keys = new Set([...keysIn(contacts), ...keysIn(lastAccess), ...keysIn(card), ...keysIn(sec)]);
    for (const l of LOCALES) {
      const missing = [...keys].filter((k) => !(k in dicts[l]));
      expect(missing, l).toEqual([]);
    }
  });
});
