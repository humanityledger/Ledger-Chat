/**
 * Designs 193 (edit a contact) and 228 (bubbles and density), wave 52, 16 Dec 2026.
 *
 * 193: the name you give a contact stays yours. It is written to this browser and to your own
 * device sync (`contact:<address>`), never sent to our server or to the person; the sheet says so
 * and, for a person verified with ZKPassport, says the saved name is not the one shown.
 * 228: `ui_density` finally has a screen and a visible effect. Comfortable is today's look;
 * Compact tightens only the conversation, no longer every padding in the app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import {
  CONTACT_NAME_MAX, CONTACT_NAME_NOTE, CONTACT_NAME_VERIFIED_NOTE, cleanContactName, contactSheetMode,
} from '@/lib/chat/contact-name';
import { CHAT_DENSITIES, chatDensityOf, uiDensityFor } from '@/lib/chat/density';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';
import { registerSyncBridge } from '@/lib/sync/syncBridge';
import { getLocalContacts, resolveContactName, saveLocalContact } from '@/lib/wallet/localAddressBook';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>);
const sheet = read('components/chat/SaveContactSheet.tsx');
const chat = read('components/terminal/LedgerChatV2.tsx');
const studio = read('components/chat/ThemePickerSheet.tsx');
const settingsScreen = read('components/chat/LedgerSettingsFull.tsx');
const css = read('app/globals.css');

describe('the name you give a contact (193)', () => {
  it('is one clean line of at most 60 characters', () => {
    expect(CONTACT_NAME_MAX).toBe(60);
    expect(cleanContactName('  Sara   (estudio) \n')).toBe('Sara (estudio)');
    expect(cleanContactName('   ')).toBe('');
    expect(cleanContactName('x'.repeat(80))).toHaveLength(60);
    expect(cleanContactName(`${'a'.repeat(59)} b`)).toBe('a'.repeat(59));
  });

  it('the sheet says "Edit contact" once a name is saved, "Save contact" before', () => {
    expect(contactSheetMode(null)).toBe('save');
    expect(contactSheetMode(undefined)).toBe('save');
    expect(contactSheetMode('  ')).toBe('save');
    expect(contactSheetMode('Sara')).toBe('edit');
  });

  describe('where it goes', () => {
    const store = new Map<string, string>();
    const synced: Array<[string, Record<string, unknown>]> = [];
    const fetchSpy = vi.fn();
    beforeEach(() => {
      store.clear();
      synced.length = 0;
      fetchSpy.mockReset();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
      });
      vi.stubGlobal('window', { dispatchEvent: vi.fn() });
      vi.stubGlobal('fetch', fetchSpy);
      registerSyncBridge((account, changes) => { synced.push([account, changes]); });
    });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('is written to this browser and to your own device sync, and to nothing else', () => {
      const me = '0xMe00000000000000000000000000000000000001';
      const sara = '0xSARA000000000000000000000000000000000002';
      saveLocalContact(me, { peerAddress: sara, name: 'Sara (estudio)' });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(resolveContactName(me, sara)).toBe('Sara (estudio)');
      expect([...store.keys()]).toEqual([`ledger_contacts_${me.toLowerCase()}`]);
      expect(synced).toHaveLength(1);
      expect(synced[0][0]).toBe(me);
      expect(Object.keys(synced[0][1])).toEqual([`contact:${sara.toLowerCase()}`]);
    });

    it('editing keeps one entry per person, with its id and date', () => {
      const me = '0xme';
      saveLocalContact(me, { peerAddress: '0xAbC', name: 'Sara' });
      const [first] = getLocalContacts(me);
      saveLocalContact(me, { peerAddress: '0xabc', name: 'Sara (estudio)' });
      const all = getLocalContacts(me);
      expect(all).toHaveLength(1);
      expect(all[0]).toMatchObject({ id: first.id, createdAt: first.createdAt, name: 'Sara (estudio)' });
    });
  });

  it('device sync carries it only between your own devices, inside XMTP', () => {
    const runtime = read('lib/sync/runtime.ts');
    expect(runtime).toContain("import { XmtpSyncChannel } from './xmtpSyncChannel';");
    expect(runtime).toContain('registerSyncBridge((account, changes) => setSynced(account, changes));');
    expect(read('lib/wallet/localAddressBook.ts')).not.toMatch(/fetch\(/);
  });

  it('a verified person keeps the name of their document, and the sheet says so', () => {
    expect(chat).toMatch(/const verified = verifiedNameOf\(lower\);\s*if \(verified\) return verified;\s*const c = localContacts\.find/);
    expect(sheet).toContain('{verifiedName && (');
    expect(sheet).toContain('t(CONTACT_NAME_VERIFIED_NOTE, { name: verifiedName })');
    expect(chat).toContain('verifiedName={verifiedNameOf(activePeer.toLowerCase()) || null}');
  });

  it('the sheet has the board structure: ld title, label, note and one primary Save', () => {
    expect(sheet).toContain('<h2 id={titleId} className="ld-title">{mode === \'edit\' ? t("Edit contact") : t("Save contact")}</h2>');
    expect(sheet).toContain('<span className="ld-label">{t("Name you see")}</span>');
    expect(sheet).toContain('t(CONTACT_NAME_NOTE, { name: who })');
    expect(sheet).toContain('<button type="submit" className="ld-btn ld-btn--primary" disabled={!clean}>{t("Save")}</button>');
    expect(sheet).toContain('className="ld-icon-btn -mr-2" aria-label={t("Close")}');
    expect(sheet).toContain('min-h-[44px]');
    expect(sheet).not.toMatch(/hover:|group-hover|animate-/);
    expect(sheet).not.toMatch(/text-\[1[01](\.\d+)?px\]/);
  });

  it('LedgerChatV2 opens the sheet at the same layer and no longer says the name stays on this device', () => {
    expect(chat).toContain('<SaveContactSheet');
    expect(sheet).toContain('fixed inset-0 z-[300000]');
    expect(chat).not.toContain('Only you can see this name. It stays on this device.');
    expect(chat).toContain("contactSheetMode(address ? resolveContactName(address, activePeer!) : null) === 'edit' ? tr(\"Edit contact\") : tr(\"Save contact\")");
    // Editing starts from the saved name, not from the document name of a verified person.
    expect(chat).toContain('const n = (address ? resolveContactName(address, activePeer!) : null) || getDisplayName(activePeer!);');
  });

  it('its texts are in es, de, ru and zh', () => {
    for (const d of dicts) for (const k of ['Edit contact', 'Name you see', CONTACT_NAME_NOTE, CONTACT_NAME_VERIFIED_NOTE]) {
      expect(d[k], k).toBeTruthy();
      if (k.includes('{name}')) expect(d[k], k).toContain('{name}');
    }
  });
});

describe('density (228)', () => {
  it('Comfortable is the look every account has today; Compact is "dense"', () => {
    expect(DEFAULT_PXE_SETTINGS.ui_density).toBe('compact');
    expect(chatDensityOf(DEFAULT_PXE_SETTINGS.ui_density)).toBe('comfortable');
    expect(chatDensityOf('relaxed')).toBe('comfortable');
    expect(chatDensityOf(undefined)).toBe('comfortable');
    expect(chatDensityOf('dense')).toBe('compact');
    expect(uiDensityFor('comfortable')).toBe('compact');
    expect(uiDensityFor('compact')).toBe('dense');
    for (const d of CHAT_DENSITIES) expect(chatDensityOf(uiDensityFor(d.value))).toBe(d.value);
    expect(CHAT_DENSITIES.map((d) => d.value)).toEqual(['comfortable', 'compact']);
  });

  it('Compact tightens the conversation and leaves the rest of the app at the default spacing', () => {
    const rule = (sel: string) => (css.match(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`)) || [])[1]?.trim();
    for (const cls of ['.card-pad', '.row-gap', '.table-row', '.p-4', '.p-5', '.gap-4', '.gap-6', '.mb-4', '.mb-6']) {
      expect(rule(`html.ui-dense ${cls}`), cls).toBe(rule(`html.ui-compact ${cls}`));
    }
    expect(rule('html.ui-dense .ledger-bubble-text')).toBe('padding: 4px 12px;');
    expect(rule('html.ui-dense .ledger-msg-list > :not([hidden]) ~ :not([hidden])')).toBe('margin-top: 2px;');
    expect(rule('html.ui-dense .ledger-msg-row')).toBe('padding-bottom: 0;');
  });

  it('the bubbles and the list carry the classes the rules use', () => {
    expect(read('components/chat/MessageBubble.tsx')).toContain('<div className={`relative ledger-bubble-text ${textBubble} ${padding}');
    const list = read('components/chat/VirtualizedMessageList.tsx');
    expect(list).toContain('className="ledger-msg-list flex-1');
    expect(list).toContain('<div className="ledger-msg-row w-full pb-1">');
  });

  it('the setting puts ui-<value> on <html> as soon as it is written', () => {
    expect(read('lib/wallet/SettingsEnginePXE.ts')).toMatch(/case 'ui_density':\s*html\.classList\.remove\('ui-relaxed', 'ui-compact', 'ui-dense'\);\s*html\.classList\.add\(`ui-\$\{value\}`\);/);
  });

  it('the Bubbles tab starts with Density, and both openers write ui_density', () => {
    expect(studio).toContain('data-testid="density-picker"');
    expect(studio).toContain('<SectionTitle id={`${titleId}-density`}>{tr("Density")}</SectionTitle>');
    expect(studio).toContain('onChange={(d) => onSelectDensity(uiDensityFor(d))}');
    expect(studio).toContain('options={CHAT_DENSITIES.map((d) => ({ value: d.value, label: tr(d.label), hint: tr(d.hint) }))}');
    expect(settingsScreen).toContain("onSelectDensity={(d) => updateSetting('ui_density', d)}");
    expect(settingsScreen).toContain('label={tr("Bubbles and density")}');
    expect(chat).toContain('onSelectDensity={(d) => updateBatch({ ui_density: d })}');
  });

  it('its texts are in es, de, ru and zh, and Spanish says «Compacta»', () => {
    for (const d of dicts) for (const k of ['Density', 'Comfortable', 'Compact', 'Default', 'More messages in view', 'Bubbles and density', 'Chat with {name}', 'All chats']) expect(d[k], k).toBeTruthy();
    expect(dicts[0].Comfortable).toBe('Cómoda');
    expect(dicts[0].Compact).toBe('Compacta');
  });

  it('fixed on the way: the in-chat studio no longer names the wallpaper scope in English', () => {
    expect(chat).not.toContain("`Chat with ${getDisplayName(activePeer)}` : 'All chats'");
    expect(chat).toContain('tr("Chat with {name}", { name: getDisplayName(activePeer) }) : tr("All chats")');
  });
});
