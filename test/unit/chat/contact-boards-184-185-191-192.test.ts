/** Designs 184, 185, 191 and 192 (14 Dec 2026): add a contact, your code and link, the profile link page. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const search = fs.readFileSync('components/chat/LedgerChatUserSearch.tsx', 'utf8');
const share = fs.readFileSync('components/chat/profile/ProfileShare.tsx', 'utf8');
const page = fs.readFileSync('app/u/page.tsx', 'utf8');
const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const panel = share.slice(share.indexOf('export function ProfileSharePanel('), share.indexOf('export function WalletAddressPanel('));
const route = fs.readFileSync('app/api/chat/users/search/route.ts', 'utf8');

describe('Add a contact (184)', () => {
  it('is the board: title, results as rows of one ld card, verification as an icon and a word', () => {
    expect(search).toContain('<h2 id="add-contact-title" className="ld-title">{t("Add a contact")}</h2>');
    expect(search).toContain('<ul className="ld-card" data-testid="add-contact-results">');
    expect(search).toContain('<li key={user.address} className="ld-row">');
    expect(search).toContain('<LdStatus kind="ok">{t("Verified person")}</LdStatus>');
    expect(search).toContain('<LdStatus kind="muted">{t("Not verified")}</LdStatus>');
    expect(search).toContain('{reqStatus === \'sending\' ? t("Sending...") : t("Send request")}');
  });
  it('nothing spins or pulses, no legacy green, no tier badges, nothing only on hover', () => {
    expect(search).not.toMatch(/animate-spin|animate-pulse|#25D366|#30d158|emerald|TIER_BADGE|hover:/);
  });
  it('says only what the search route does: prefix matches on @username, name or address', () => {
    expect(search).toContain('t("Only people whose @username, name or address starts with what you type appear.")');
    expect(route).toMatch(/username: \{ startsWith: q\.toLowerCase\(\) \}/);
    expect(route).toMatch(/chatName: \{ startsWith: v \}/);
    expect(route).toMatch(/walletAddress: \{ startsWith: hexPrefix \}/);
  });
  it('"Other ways" opens the existing scanner and your own code, and only when the chat passes them', () => {
    expect(search).toContain('{(onScan || onShareLink) && (');
    expect(chat).toContain("onScan={() => { setShowUserSearch(false); setShowScanner(true); }}");
    expect(chat).toContain("onShareLink={() => { setShowUserSearch(false); setMyCodeView('share'); setShowMyQR(true); }}");
  });
});

describe('Your code and link (185, 192)', () => {
  it('keeps the protected card and every action, now as rows of one ld card', () => {
    expect(panel).toMatch(/<HumanIdCard address=\{address\} link=\{link\} handle=\{handle\} card=\{c\.card\} text=\{c\.text\}/);
    expect(panel).toContain('data-testid="share-actions"');
    for (const label of ['Send with another app', 'Copy link', 'Save image', 'QR code colour']) {
      expect(panel).toContain(`label={tr("${label}")}`);
    }
  });
  it('resets the link through ConfirmDialog, not an inline box', () => {
    expect(panel).toContain('<ConfirmDialog');
    expect(panel).toContain('onConfirm={() => void reset()}');
    expect(panel).not.toContain('role="group" aria-label={tr("Reset your link?")}');
  });
  it('loading is a still placeholder, nothing pulses, nothing only on hover', () => {
    expect(panel).toContain('data-testid="share-loading"');
    expect(panel).not.toMatch(/animate-pulse|hover:/);
  });
  it('does not promise a public-profile switch the code does not have', () => {
    expect(share).not.toMatch(/Public profile on|Perfil público activado/);
  });
});

describe('Profile link page (191)', () => {
  it('one h1 inside an ld card, and the redirect is unchanged', () => {
    expect(page).toContain('<h1 className="ld-title">');
    expect(page).toContain('className="ld-card ld-card--pad text-center"');
    expect(page).toContain('router.replace(`/chat#u=${token}`)');
  });
  it('does not show the owner: the page never asks the server who the link belongs to', () => {
    expect(page).not.toMatch(/fetch\(|\/api\//);
    expect(page).toContain('t("This page does not show who shared the link. Ledger Chat looks it up after you sign in.")');
  });
});

describe('Texts in the four dictionaries', () => {
  const keys = [
    'Add a contact',
    'Other ways',
    'Only people whose @username, name or address starts with what you type appear.',
    'This page does not show who shared the link. Ledger Chat looks it up after you sign in.',
  ];
  for (const lang of ['es', 'de', 'ru', 'zh']) {
    it(lang, () => {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${lang}.json`, 'utf8')) as Record<string, string>;
      for (const k of keys) expect(d[k], `${lang}: ${k}`).toBeTruthy();
    });
  }
});
