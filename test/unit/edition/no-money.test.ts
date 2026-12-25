/**
 * The Android app 1.0 says nothing about wallets or payments (lib/edition/play.ts), because Google Play is told it has
 * none. This walks every file its pages load and looks at every text about money in them. Each one must be
 *   - replaced for this edition, in lib/edition/copy.ts, or
 *   - written down in kept.json, with the reason it may stay:
 *       closed          only drawn by a screen or a button this edition does not have
 *       wallet account  only seen by an account made with an Ethereum wallet, which cannot sign in from the app
 *       safety          warns of a fraud, or says what an approval really does
 *       not money       another sense of the word, or never on the screen
 * A new text in neither place fails here: decide what the app says before it ships.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { readDictionary } from '@/lib/i18n/fragments';
import { MESSAGING_TEXT, messagingText } from '@/lib/edition/copy';
import kept from './kept.json';
import { reach } from './reach';

const PAGES = [
  'app/layout.tsx', 'app/error.tsx', 'app/not-found.tsx', 'app/global-error.tsx', 'app/chat/page.tsx', 'app/chat/error.tsx', 'app/connect/page.tsx',
  'app/communities/page.tsx', 'app/communities/[slug]/page.tsx', 'app/join/[code]/page.tsx', 'app/u/page.tsx', 'app/settings/page.tsx', 'app/support/page.tsx',
  'app/child-safety/page.tsx', 'app/account/delete/page.tsx', 'app/agent/page.tsx', 'app/agent/chat/page.tsx', 'app/agent/computer/page.tsx', 'app/open-elsewhere/page.tsx',
  'app/docs/[slug]/page.tsx',
];
/** Money screens: never drawn in this edition, so what they say does not matter. The second test checks that they are closed. */
const FOLDERS = /^(components\/(zk|beta|gifts|landing(?!\/ConnectPage)|chat\/e2e|wallet-access)\/|lib\/(docs|aztec|i18n)\/)/;
const SCREENS = ['SendTipModal', 'ZkMoneyModal', 'NativeCryptoSendModal', 'AgreementComposer', 'AgreementCard', 'PaymentCard', 'PaymentRequestCard', 'PaymentRequestComposer', 'PaymentNoticePending',
  'PaymentHistory', 'PublicTipTokenPicker', 'NodeChoiceSheet', 'AlphaRiskAck', 'AztecCredentialCard', 'IncomingPaymentNotifier'];
const closed = (f: string) => FOLDERS.test(f) || SCREENS.some((s) => f.endsWith(`/${s}.tsx`));
const MONEY = /wallet|usdc|\beth\b|ethereum|aztec|payment|\bpays?\b|\bpaid\b|money|on.chain|\bchain\b|transaction|\btokens?\b|escrow|crypto\b|\bgas\b|metamask|invoice|balance|blockchain|\btips?\b|funds|fee juice|coins?\b/i;

const files = reach(PAGES, closed);
const code = [...files.keys()].filter((f) => f !== 'lib/edition/copy.ts' && f !== 'lib/landing/content.ts').map((f) => readFileSync(f, 'utf8'));
const written = (text: string) => {
  const forms = [JSON.stringify(text).slice(1, -1), text.replace(/'/g, "\\'"), text];
  return code.some((s) => forms.some((e) => s.includes(`"${e}"`) || s.includes(`'${e}'`) || s.includes(`\`${e}\``)));
};

describe('the texts of the Android app 1.0', () => {
  const reasons = kept as Record<string, string[]>;
  const stays = new Set(Object.values(reasons).flat());

  it('walks the whole app', () => {
    expect(files.size).toBeGreaterThan(400);
    for (const f of ['components/terminal/LedgerChatV2.tsx', 'components/connect/ConnectView.tsx', 'components/chat/LedgerSettingsFull.tsx']) expect(files.has(f), f).toBe(true);
  });
  it('every text about money is replaced or has a reason to stay', { timeout: 120_000 }, () => {
    const texts = Object.keys(readDictionary('es')).filter((k) => MONEY.test(k) && !(k in MESSAGING_TEXT) && !stays.has(k));
    expect(texts.filter(written)).toEqual([]);
  });
  it('what replaces them speaks of none, in any language', () => {
    const languages = (['es', 'de', 'ru', 'zh'] as const).map((l) => [l, readDictionary(l)] as const);
    for (const [from, to] of Object.entries(MESSAGING_TEXT)) {
      expect(to, from).not.toMatch(MONEY);
      expect(to in MESSAGING_TEXT, to).toBe(false);
      for (const [l, texts] of languages) expect(texts[to], `${l}: ${to}`).toBeTruthy();
    }
    expect(messagingText('Hello')).toBe('Hello');
    expect(messagingText(7)).toBe(7);
  });
  it('the invisible button of the wallet library, whose text is not ours, is not in the app and never takes the keyboard', () => {
    const page = readFileSync('components/landing/ConnectPage.tsx', 'utf8');
    expect(page.match(/<appkit-button/g)).toHaveLength(1);
    expect(page).toMatch(/\{money && \(\s*<div aria-hidden="true" inert [^>]*>\s*\{[^}]*\}\s*<appkit-button \/>/);
  });
  it('the title and the description of the chat page say nothing of it: they are the app\'s too', () => {
    const layout = readFileSync('app/layout.tsx', 'utf8');
    const said = [...layout.slice(layout.indexOf('export const metadata'), layout.indexOf('export const viewport')).matchAll(/\b(default|title|description): '([^']+)'/g)].map((m) => m[2]);
    expect(said.length).toBeGreaterThanOrEqual(5);
    for (const text of said) expect(text).not.toMatch(MONEY);
  });
  it('keeps the variables a text needs', () => {
    const vars = (s: string) => new Set(s.match(/\{\w+\}/g) ?? []);
    for (const [from, to] of Object.entries(MESSAGING_TEXT)) for (const v of vars(to)) expect(vars(from).has(v), `${v} in ${to}`).toBe(true);
  });
});

describe('the money screens are closed where they are drawn', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  const chat = read('components/terminal/LedgerChatV2.tsx');
  it('in the chat, every one passes through moneyOnly and every sheet through useMoneySheet', () => {
    for (const s of ['NativeCryptoSendModal', 'SendTipModal', 'ZkMoneyModal', 'ZkWalletPanel', 'ZkStreamManager', 'ZkInvoiceModal', 'AgreementComposer', 'PaymentRequestComposer', 'IncomingPaymentNotifier', 'AlphaNetworkBanner', 'EthereumAccessNotice']) {
      expect(chat, s).toMatch(new RegExp(`const ${s} = moneyOnly\\(`));
    }
    for (const s of ['WalletTransfer', 'TipModal', 'ZkModal', 'ZkWallet', 'ZkStreamModal', 'AgreementComposer', 'RequestComposer', 'ZkInvoiceModal']) expect(chat, s).toContain(`setShow${s}] = useMoneySheet();`);
  });
  it('no other file of the app draws one without asking for the edition', () => {
    const own = new RegExp(`from ['"][^'"]*/(components/zk/[A-Z]\\w+|(${SCREENS.join('|')}))['"]|from ['"]@/components/zk/[A-Z]\\w+['"]`);
    const loose = [...files.keys()].filter((f) => /\.tsx$/.test(f) && own.test(read(f)) && !/edition\/useMoneyInApp/.test(read(f)));
    expect(loose).toEqual([]);
  });
  it('the shared pieces ask too: the filters of the list, the credit under the chat and the list of what the server sees', () => {
    expect(read('components/chat/list/ChatListChrome.tsx')).toContain("CHAT_FILTERS.filter(([id]) => money || id !== 'payments')");
    expect(read('components/chat/ChatCredit.tsx')).toMatch(/\{money && <>[\s\S]*AztecWordmark/);
    expect(read('components/chat/settings/ServerSeesPanel.tsx')).toMatch(/\{money && \(\s*<a\s+href="\/docs\/data-inventory"/);
  });
  it('around the legal pages: no site footer, no way into the rest of the documentation', () => {
    const layout = read('components/docs/v2/DocsLayout.tsx');
    expect(layout).toMatch(/<WebOnly>\s*<div className=\{`\$\{site\.site\} \$\{s\.siteFooter\}`\}>\s*<SiteFooter \/>/);
    expect(layout).toMatch(/<WebOnly>\s*\{\(prev \|\| next\) && \(/);
    const header = read('components/docs/v2/DocsHeader.tsx');
    for (const [, href] of header.matchAll(/<Link href="(\/docs\/[^"]+)"/g)) expect(header).toMatch(new RegExp(`<WebOnly>\\s*<Link href="${href}"`));
    expect(read('components/docs/v2/SearchDialog.tsx')).toContain('!insideApp() ? ix : ix.filter((e) => pageInMessaging(e.href.split("#")[0]))');
  });
});
