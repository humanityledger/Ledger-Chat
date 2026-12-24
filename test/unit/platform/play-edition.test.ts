/**
 * The Android app of Google Play is the chat and has no money in it (lib/platform/play-edition.ts, android/). What this keeps:
 * the browser of the same phone never loses its wallet, the app never shows one, and the same id is written everywhere.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { appIsInstalled, editionFrom, outsidePlay, PLAY_APP_ID, playIsFull, type PageFacts } from '@/lib/platform/play-edition';
import { GET } from '@/app/.well-known/assetlinks.json/route';
import { androidCerts } from '@/lib/platform/android-certs';
import manifest from '@/app/manifest';
import { DOCS_SLUGS } from '@/lib/docs/registry';
import { labelInPlay, PLAY_WORDS } from '@/lib/platform/play-words';

const dictionaryOf = (l: string): Record<string, string> => Object.assign({}, JSON.parse(read(`lib/i18n/messages/${l}.json`)), ...readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(`lib/i18n/messages/${l}.d/${f}`))));
const read = (p: string) => readFileSync(p, 'utf8');
const page = (o: Partial<PageFacts> = {}): PageFacts => ({ referrer: '', search: '', remembered: null, installedWindow: false, android: true, ...o });

describe('which one is this page', () => {
  it('the app says it is the app: by the referrer or by its first address', () => {
    expect(editionFrom(page({ referrer: `android-app://${PLAY_APP_ID}/` }))).toBe('play');
    expect(editionFrom(page({ search: '?app=play' }))).toBe('play');
    expect(editionFrom(page({ search: '?redirect=%2Fchat&app=play' }))).toBe('play');
    expect(editionFrom(page({ remembered: 'play' }))).toBe('play');
  });
  it('a browser is the web, on that phone too: whoever has money there finds it', () => {
    expect(editionFrom(page())).toBe('web');
    expect(editionFrom(page({ referrer: 'https://www.google.com/' }))).toBe('web');
    expect(editionFrom(page({ referrer: 'android-app://com.google.android.gm/' }))).toBe('web');
    expect(editionFrom(page({ search: '?app=other' }))).toBe('web');
    expect(editionFrom(page({ android: false, installedWindow: true }))).toBe('web'); // the site installed on an iPhone or a computer
  });
  it('an installed window that says nothing waits for Chrome, and an answer is kept for the tab', () => {
    expect(editionFrom(page({ installedWindow: true }))).toBe('asking');
    expect(editionFrom(page({ installedWindow: true, remembered: 'web' }))).toBe('web');
  });
  it('signing in does not make the page forget which app it is', () => {
    expect(read('middleware.ts')).toContain("if (req.nextUrl.searchParams.get('app') === 'play') signInUrl.searchParams.set('app', 'play');");
  });
  it('published by an organisation, the app is everything', () => {
    expect(editionFrom(page({ search: '?app=play', referrer: `android-app://${PLAY_APP_ID}/` }), true)).toBe('web');
    expect([playIsFull('full'), playIsFull(''), playIsFull('on'), playIsFull(undefined)]).toEqual([true, false, false, false]);
  });
  it('in a country where the chat opens without its money, no edition has it', () => {
    expect(editionFrom(page({ chatOnly: true, android: false }))).toBe('play');
    expect(editionFrom(page({ chatOnly: true, remembered: 'web' }), true)).toBe('play');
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
    const src = read('lib/platform/play-edition.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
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

describe('the site and the app name each other', () => {
  beforeEach(() => { vi.stubEnv('ANDROID_APP_CERTS', ''); });
  afterEach(() => vi.unstubAllEnvs());
  const CERT = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase();
  it('assetlinks.json: nothing until there is a certificate, and only to open addresses', async () => {
    expect(GET().status).toBe(404);
    vi.stubEnv('ANDROID_APP_CERTS', `${CERT.toLowerCase()}, ${CERT}`);
    const body = await GET().json();
    expect(body).toEqual([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: PLAY_APP_ID, sha256_cert_fingerprints: [CERT, CERT] } }]);
  });
  it('a certificate written wrong publishes nothing', () => {
    for (const v of ['', 'x', CERT.replace(/:/g, ''), CERT.slice(3), `${CERT},x`, Array(6).fill(CERT).join(',')]) expect(androidCerts(v), v).toBeNull();
  });
  it('the same id, the same site and the same level everywhere', () => {
    const gradle = read('android/app/build.gradle'), xml = read('android/app/src/main/AndroidManifest.xml'), strings = read('android/app/src/main/res/values/strings.xml');
    expect(gradle).toContain(`applicationId '${PLAY_APP_ID}'`);
    expect(gradle).toMatch(/targetSdk 36\b/);
    expect(strings).toContain(`${PLAY_APP_ID}.fileprovider`);
    expect(strings).toContain('https://ledgerchat.org/chat?app=play');
    expect(read('android/app/src/main/res/xml/shortcuts.xml').match(new RegExp(PLAY_APP_ID, 'g'))!.length).toBeGreaterThanOrEqual(4);
    expect((manifest() as any).related_applications).toEqual([expect.objectContaining({ platform: 'play', id: PLAY_APP_ID })]);
    // One permission, and none of the addresses about money opens in the app.
    expect([...xml.matchAll(/uses-permission android:name="([^"]+)"/g)].map((m) => m[1])).toEqual(['android.permission.POST_NOTIFICATIONS']);
    for (const m of xml.matchAll(/android:path(?:Prefix)?="([^"]+)"/g)) if (m[1].startsWith('/')) expect(outsidePlay(m[1]), m[1]).toBe(false);
    expect(xml).not.toMatch(/WebViewFallback|usesCleartextTraffic="true"|debuggable="true"/);
    // The share target of the app is the one of the site.
    const share = JSON.parse(/name="share_target"[^>]*>([^<]+)</.exec(strings)![1].replace(/\\"/g, '"'));
    expect({ ...share, action: new URL(share.action).pathname }).toEqual((manifest() as any).share_target);
  });
});
