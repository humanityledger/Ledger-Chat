/** The rail uses Ledger Chat's own icons, no dead entries, and wallets without a photo get a glyph. */
import fs from 'node:fs';
import { walletCells } from '@/components/chat/WalletGlyph';
import { TONES_OF_PEOPLE, personTone } from '@/lib/brand/person';
import { contrast } from '@/scripts/brand/palette.mjs';
import { untranslated } from '../../helpers/untranslated';

describe('wallet glyph', () => {
  it('is deterministic, mirrored, never empty or full', () => {
    const a = '0x5012aa3c9d0e44f1b6d9';
    expect(walletCells(a)).toEqual(walletCells(a));
    const c = walletCells(a);
    // 10 x 10: all 100 squares, the right half mirroring the left
    expect(c).toHaveLength(100);
    for (let r = 0; r < 10; r++) {
      for (let k = 0; k < 5; k++) expect(c[r * 10 + k]).toBe(c[r * 10 + 9 - k]);
    }
    expect(walletCells('0x0000000000000000').some(Boolean)).toBe(true);
    expect(walletCells('0xffffffffffffffff').every(Boolean)).toBe(false);
    expect(walletCells(a)).not.toEqual(walletCells('0x1ba9ccccdeadbeef0f675'));
  });
  it('takes one of the pairs of the brand, always the same one, and every pair can be read', () => {
    const a = '0x5012aa3c9d0e44f1b6d9';
    expect(TONES_OF_PEOPLE).toContain(personTone(a));
    expect(personTone(a.toUpperCase().replace('0X', '0x'))).toBe(personTone(a));
    for (const t of TONES_OF_PEOPLE) expect(contrast(t.ground, t.ink), t.ground).toBeGreaterThanOrEqual(4.5);
    const many = new Set(Array.from({ length: 400 }, (_, i) => personTone(`0x${(i * 7919).toString(16).padStart(40, '0')}`)));
    expect(many.size).toBe(TONES_OF_PEOPLE.length);
  });
});

describe('rail', () => {
  const src = untranslated(fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8'));
  const rail = src.slice(src.indexOf('aria-label="Ledger Chat" data-hl-rail'), src.indexOf('</GlassTabs>', src.indexOf('aria-label="Ledger Chat" data-hl-rail')));
  it('has Chats, Calls, Status, Contacts, Communities, Payments and Settings with the custom icons', () => {
    for (const icon of ['ChatsIcon', 'CallsIcon', 'StatusIcon', 'ContactsIcon', 'CommunitiesIcon', 'PaymentsIcon', 'SettingsIcon']) expect(rail).toContain(`<${icon}`);
    expect(rail).not.toMatch(/lucide|<MessageSquare|<Wallet |<Settings size/);
  });
  it('keeps the order Chats, Calls, Status, Contacts, Payments, Communities, then Settings', () => {
    const at = (x: string) => rail.indexOf(x);
    const seq = ["id: 'chats'", "id: 'calls'", "id: 'updates'", "id: 'contacts'", "id: 'payments'", "id: 'communities'", '<SettingsIcon'];
    for (let i = 1; i < seq.length; i++) expect(at(seq[i - 1])).toBeLessThan(at(seq[i]));
    expect(at(seq[0])).toBeGreaterThan(-1);
  });
  it('the settings icon is a gear outline with a hub, not a sun of spokes', () => {
    const icons = untranslated(fs.readFileSync('components/chat/icons/LedgerIcons.tsx', 'utf8'));
    const gear = icons.slice(icons.indexOf('export const SettingsIcon'), icons.indexOf('export const BellIcon'));
    expect((gear.match(/A9 9 0 0 1/g) || []).length).toBe(8);
    expect(gear).toMatch(/<circle cx="12" cy="12" r="2.75" \/>/);
    expect(gear).not.toMatch(/M12 3v2/);
  });
  it('has no entry to the closed Ledger Studio', () => {
    expect(rail).not.toMatch(/openStudio|Ledger Studio"/);
  });
  it('contacts without a photo show a wallet glyph, not two letters', () => {
    // Avatar() delegates to UserAvatar, whose last fallback is the wallet glyph.
    expect(src).toMatch(/return <UserAvatar address=\{address\} isMe=\{isMe \|\| undefined\} size=\{size\} \/>;/);
    expect(fs.readFileSync('components/chat/UserAvatar.tsx', 'utf8')).toMatch(/<WalletGlyph address=\{isWalletAddress\(addr\) \|\| HEX_ID\.test\(addr\) \? addr : ''\} size=\{size\} \/>/);
    expect(src).not.toMatch(/const initials = address \? address\.slice\(2, 4\)/);
  });
  it('no icon in the set comes from an icon library', () => {
    expect(untranslated(fs.readFileSync('components/chat/icons/LedgerIcons.tsx', 'utf8'))).not.toMatch(/lucide|heroicons|@mui/);
  });
});
