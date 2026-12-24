/**
 * The Android app of Google Play is the chat and has no money in it (lib/edition/play.ts, android/). What this keeps:
 * the browser of the same phone never loses its wallet, the app never shows one, and the same id is written everywhere.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { appIsInstalled, editionFrom, outsidePlay, PLAY_APP_ID, type PageFacts } from '@/lib/edition/play';
import manifest from '@/app/manifest';
import { DOCS_SLUGS } from '@/lib/docs/registry';
import { labelInPlay, PLAY_WORDS } from '@/lib/edition/play-words';

const dictionaryOf = (l: string): Record<string, string> => Object.assign({}, JSON.parse(read(`lib/i18n/messages/${l}.json`)), ...readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(`lib/i18n/messages/${l}.d/${f}`))));
const read = (p: string) => readFileSync(p, 'utf8');
const page = (o: Partial<PageFacts> = {}): PageFacts => ({ referrer: '', search: '', remembered: null, installedWindow: false, android: true, ...o });

describe('which one is this page', () => {
  it('the app says it is the app: by the referrer or by its first address', () => {
    expect(editionFrom(page({ referrer: `android-app://${PLAY_APP_ID}/` }))).toBe('play');
    expect(editionFrom(page({ search: '?source=twa' }))).toBe('play');
    expect(editionFrom(page({ search: '?redirect=%2Fchat&source=twa' }))).toBe('play');
    expect(editionFrom(page({ remembered: 'play' }))).toBe('play');
  });
  it('a browser is the web, on that phone too: whoever has money there finds it', () => {
    expect(editionFrom(page())).toBe('web');
    expect(editionFrom(page({ referrer: 'https://www.google.com/' }))).toBe('web');
    expect(editionFrom(page({ referrer: 'android-app://com.google.android.gm/' }))).toBe('web');
    expect(editionFrom(page({ search: '?source=other' }))).toBe('web');
    expect(editionFrom(page({ android: false, installedWindow: true }))).toBe('web'); // the site installed on an iPhone or a computer
  });
  it('an installed window that says nothing waits for Chrome, and an answer is kept for the tab', () => {
    expect(editionFrom(page({ installedWindow: true }))).toBe('asking');
    expect(editionFrom(page({ installedWindow: true, remembered: 'web' }))).toBe('web');
  });
  it('signing in does not make the page forget which app it is', () => {
    expect(read('middleware.ts')).toContain("if (req.nextUrl.searchParams.get('source') === 'twa') signInUrl.searchParams.set('source', 'twa');");
  });
  it('no switch of ours brings the wallet back: Google reviews what this app opens', () => {
    const src = read('lib/edition/play.ts');
    expect(src).not.toMatch(/process\.env/);
    expect(read('scripts/env-inventory.mjs') + read('Dockerfile')).not.toMatch(/PLAY_EDITION/);
  });
  it('in a country where the chat opens without its money, no edition has it', () => {
    expect(editionFrom(page({ chatOnly: true, android: false }))).toBe('play');
    expect(editionFrom(page({ chatOnly: true, remembered: 'web' }))).toBe('play');
  });
  it('Chrome is asked whether the app is installed; no answer hides, it never shows', async () => {
    const nav = (f?: () => Promise<unknown>) => ({ ...(f ? { getInstalledRelatedApps: f } : {}) }) as unknown as Navigator;
    expect(await appIsInstalled(nav(async () => [{ platform: 'play', id: PLAY_APP_ID }]))).toBe(true);
    expect(await appIsInstalled(nav(async () => []))).toBe(false);
    expect(await appIsInstalled(nav(async () => [{ platform: 'play', id: 'org.other' }]))).toBe(false);
    expect(await appIsInstalled(nav(async () => { throw new Error('no'); }))).toBe(true);
    expect(await appIsInstalled(nav())).toBe(true);
  });
  it('is remembered for the tab and never where the browser would read it', () => {
    const src = read('lib/edition/play.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).toContain('sessionStorage');
    expect(src).not.toMatch(/localStorage|document\.cookie|indexedDB/);
  });
});

describe('what the app leaves out', () => {
  it('the pages about money, and no other', () => {
    for (const p of ['/wallet', '/dashboard', '/beta', '/beta/x', '/alpha', '/fees', '/studio', '/protocol', '/status', '/docs', '/docs/payments', '/docs/whitepaper', '/docs/overview']) expect(outsidePlay(p), p).toBe(true);
    for (const p of ['/', '/chat', '/communities', '/settings', '/support', '/account/delete', '/child-safety', '/security', '/connect', '/betas', '/play']) expect(outsidePlay(p), p).toBe(false);
  });
  it('what a person must be able to read opens in it, whole: the law, the rules, their data and how to write to us', () => {
    for (const p of ['privacy', 'terms', 'legal-notice', 'cookies', 'community-guidelines', 'content-policy', 'disclaimer', 'data-inventory', 'contact']) {
      expect(outsidePlay(`/docs/${p}`), p).toBe(false);
      expect(DOCS_SLUGS, p).toContain(p);
    }
  });
  it('says another way what speaks of money, in every language, and never hides a warning', () => {
    for (const [from, to] of Object.entries(PLAY_WORDS)) {
      expect(to, from).not.toMatch(/\b(wallet|payments?|money|funds|blockchain|Aztec)\b/i);
      for (const l of ['es', 'de', 'ru', 'zh'] as const) expect(dictionaryOf(l)[to] ?? null, `${l}: ${to}`).not.toBeNull();
      expect(from).not.toMatch(/cannot be undone|not touched|move your|before you (delete|leave)/i);
    }
    // Whoever deletes the account in the app still reads it about their money.
    expect(read('components/settings/DeleteAccountSheet.tsx')).not.toMatch(/usePlayEdition|inPlayApp/);
  });
  it('a payment in the list, in a quote and in a notification is a message', () => {
    for (const l of ['Payment', 'Private payment', 'Payment request', 'Private escrow', 'Gift', 'Invoice: 25 USDC', 'Private agreement', 'Shared an Aztec address', '__TIP__{"a":1}']) expect(labelInPlay(l), l).toBe('Message');
    for (const l of ['Payment tomorrow?', 'Gift ideas', 'Invoice sent by post', 'Photo', '', 'hola']) expect(labelInPlay(l), l).toBe(l);
    // Kept with its name: the browser of the same phone reads the same list.
    expect(read('components/terminal/LedgerChatV2.tsx')).toMatch(/const lastMessageOf = .*messageLabel\(content\) : content\);/);
  });
  it('every sheet, button and card of the chat that moves money asks first which app this is', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    // Each component that holds, sends or asks for money is drawn behind the question.
    for (const name of ['ZkMoneyModal', 'ZkWalletPanel', 'AgreementComposer', 'PaymentRequestComposer', 'ZkStreamManager', 'ZkInvoiceModal', 'NativeCryptoSendModal', 'GiftShop', 'GiftOwed', 'GiftLook', 'IncomingPaymentNotifier', 'PaymentNoticePending', 'AlphaNetworkBanner']) {
      const uses = [...chat.matchAll(new RegExp(`<${name}\\b`, 'g'))];
      expect(uses.length, name).toBeGreaterThan(0);
      for (const u of uses) expect(chat.slice(Math.max(0, u.index! - 1000), u.index), name).toContain('inPlayApp');
    }
    for (const f of ['openPay', 'openTransfer', 'openAgreement', 'openGifts']) expect(chat).toContain(`const ${f} = () => inPlayApp ? undefined : `);
    // Every button that opens the wallet is behind it as well, or inside a sheet that is.
    for (const m of chat.matchAll(/onClick: \(\) => setShowZkWallet\(true\)/g)) expect(chat.slice(m.index! - 260, m.index)).toContain('inPlayApp ? []');
  });
  it('a payment somebody sent is said to be there, with none of its words', () => {
    const b = read('components/chat/MessageBubble.tsx');
    const at = b.indexOf(') : inPlayApp && (isAgreement || isZkPayment || isZkEscrow || isZkTip || isZkStream || isZkInvoice || isPayment || isTip || isHandoffRecord(recordMessage)) ? (');
    expect(at).toBeGreaterThan(0);
    for (const k of [') : isAgreement ? (', ') : isZkPayment ? (', ') : isPayment ? (', ') : isTip ? (', ') : isZkInvoice ? (']) expect(b.indexOf(k)).toBeGreaterThan(at);
  });
});

describe('the site and the app of main speak of the same edition (android/)', () => {
  const twa = JSON.parse(read('android/twa-manifest.json'));
  it('every address the app opens carries the mark this module reads', () => {
    for (const u of [twa.startUrl, twa.shareTarget.action]) {
      const url = new URL(u, 'https://ledgerchat.org');
      expect(editionFrom(page({ search: url.search })), u).toBe('play');
      expect(outsidePlay(url.pathname), u).toBe(false);
    }
    expect(read('scripts/android/java/LaunchUrls.java')).toContain('start.getRawQuery()');
  });
  it('no address about money opens in the app, and the site names the app it asks Chrome for', () => {
    for (const m of read('android/app/src/main/AndroidManifest.xml').matchAll(/android:pathPrefix="([^"]+)"/g)) expect(outsidePlay(m[1]), m[1]).toBe(false);
    expect(twa.packageId).toBe(PLAY_APP_ID);
    expect((manifest() as any).related_applications).toEqual([expect.objectContaining({ platform: 'play', id: PLAY_APP_ID })]);
  });
});
