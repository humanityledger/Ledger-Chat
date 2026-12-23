/**
 * Design 049 «Escáner universal» (23 Dec 2026): the chat's «Scan a code» with the board's structure.
 * Only what the code does: lib/scan/chatScan.ts recognises contacts and devices, and the sheet lists
 * exactly those. Communities and payment codes are not opened, so they are not listed either. The
 * camera window is still, each state is an icon and a word, and the wallet's scanner keeps its look.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CHAT_SCAN_RECOGNISES, classifyChatScan, isComputerSignInCode } from '@/lib/scan/chatScan';

vi.mock('html5-qrcode', () => ({ Html5Qrcode: class { isScanning = false; } }));
vi.mock('@/components/chat/profile/BrandedQr', () => ({ BrandedQr: () => null }));

const read = (p: string) => fs.readFileSync(p, 'utf8');
const EVM = '0x' + 'ab'.repeat(20);
const AZTEC = '0x' + 'cd'.repeat(32);

describe('classifyChatScan (049): what the chat scanner opens', () => {
  it('a computer sign-in code is a device', () => {
    for (const code of [
      'https://ledgerchat.org/connect?s=11111111-2222-3333-4444-555555555555&p=abc',
      'https://www.ledgerchat.org/connect?uuid=abc-123&pub=x',
      'https://example.org/?session=abc',
    ]) {
      expect(isComputerSignInCode(code)).toBe(true);
      expect(classifyChatScan(code)).toEqual({ kind: 'device' });
    }
  });

  it('a Ledger Chat link or @username goes through as it is, with no wallet', () => {
    expect(classifyChatScan('https://ledgerchat.org/u/abcdef')).toEqual({ kind: 'contact', peer: 'https://ledgerchat.org/u/abcdef', wallet: null });
    expect(classifyChatScan('@marina')).toEqual({ kind: 'contact', peer: '@marina', wallet: null });
    expect(classifyChatScan('marina_c')).toEqual({ kind: 'contact', peer: 'marina_c', wallet: null });
  });

  it("any wallet's address code is reduced to the address, which offers to save the contact", () => {
    expect(classifyChatScan(EVM)).toEqual({ kind: 'contact', peer: EVM, wallet: EVM });
    expect(classifyChatScan(`ethereum:${EVM}@1`)).toEqual({ kind: 'contact', peer: EVM, wallet: EVM });
    expect(classifyChatScan(`https://etherscan.io/address/${EVM}`)).toEqual({ kind: 'contact', peer: EVM, wallet: EVM });
    expect(classifyChatScan(AZTEC)).toEqual({ kind: 'contact', peer: AZTEC, wallet: AZTEC });
  });

  it('a payment request, a community invite or free text is not opened', () => {
    for (const code of [
      `aztec:${AZTEC}?network=alpha&token=CUSDC&amount=1`,
      'https://ledgerchat.org/c/invite-token-123',
      'hello world',
      'bitcoin:bc1qxyz',
      '',
      '   ',
    ]) expect(classifyChatScan(code)).toEqual({ kind: 'none' });
  });

  it('the sheet lists the two kinds it opens, and nothing else', () => {
    expect(CHAT_SCAN_RECOGNISES).toEqual(['contact', 'device']);
  });
});

describe('ScanCodeSheet (049): the board with the ld pieces', () => {
  it('renders Close, the one h1, «Choose an image», what it recognises and what it does with the image', async () => {
    const { ScanCodeSheet } = await import('@/components/scan/ScanCodeSheet');
    const html = renderToStaticMarkup(React.createElement(ScanCodeSheet, { onClose: () => undefined, onScan: () => undefined }));
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('>Scan a code</h1>');
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain('aria-label="Choose an image"');
    expect(html).toContain('Recognises:');
    expect(html).toContain('>Contacts<');
    expect(html).toContain('>Devices<');
    expect(html).not.toMatch(/Communities|Payments/);
    expect(html).toContain('The image is read on this device and is not stored.');
    // Before the camera starts: the still window, a word, and the two ways in.
    expect(html).toContain('data-testid="qr-scanner-ld"');
    expect(html).toContain('data-state="idle"');
    expect(html).toContain('Camera off');
    expect(html).toContain('Turn the camera on');
    expect(html).toContain('id="qr-reader-container"');
    expect(html).toContain('id="scan-code-image"');
  });

  it('nothing loops, nothing spins and nothing waits for hover in the sheet or the ld scanner', () => {
    const sheet = read('components/scan/ScanCodeSheet.tsx');
    const scanner = read('components/terminal/QrScanner.tsx');
    const ld = scanner.slice(scanner.indexOf("if (variant === 'ld')"), scanner.indexOf('<AnimatePresence mode="wait">'));
    expect(ld.length).toBeGreaterThan(500);
    for (const src of [sheet, ld]) {
      expect(src).not.toMatch(/repeat: Infinity|animate-(spin|pulse|ping|bounce)|infinite|hover:|motion\./);
      expect(src).not.toMatch(/#25D366|#c0362c|text-red|bg-red/i);
    }
    // Every state of the ld scanner names itself with a word.
    for (const s of ['idle', 'requesting', 'validating', 'success', 'error']) expect(ld).toMatch(new RegExp(`${s}: \\{ icon:`));
    expect(ld).toContain('role={state === \'idle\' ? undefined : \'status\'}');
  });

  it('the wallet keeps the classic scanner, and its decoding is shared and unchanged', () => {
    const scanner = read('components/terminal/QrScanner.tsx');
    expect(scanner).toContain("variant = 'classic'");
    const wallet = read('components/zk/wallet/WalletSheets.tsx');
    expect(wallet).toMatch(/<QrScanner\s+onScanSuccess=/);
    expect(wallet).not.toContain('variant=');
    // aztec: requests still reach the caller before any device-link check.
    expect(scanner.indexOf('/^aztec:/i.test(raw)')).toBeLessThan(scanner.indexOf("if (variant === 'ld')"));
  });

  it('LedgerChatV2 opens the sheet and keeps what a code does', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toMatch(/const ScanCodeSheet = dynamic\(/);
    expect(chat).toContain('<ScanCodeSheet onClose={() => setShowScanner(false)}');
    expect(chat).toContain('const scan = classifyChatScan(text);');
    expect(chat).toContain("if (scan.kind === 'device')");
    expect(chat).toContain('completeSessionHandshake(');
    expect(chat).toContain('tr("This code holds no wallet address or Ledger Chat link.")');
    expect(chat).toContain('await handleStartConversationWithPeer(peer);');
    expect(chat).not.toContain("text.includes('?s=')");
  });

  it('the harness shows it, and the new text is in the four dictionaries', () => {
    expect(read('components/chat/e2e/ChatListHarness.tsx')).toContain("param('state') === 'scan' && <ScanCodeSheet");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-chatlist-scan', '/chat?e2e=chatlist&state=scan']");
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      expect(d['Recognises:'], lang).toBeTruthy();
    }
  });

  it('the board says only what the code does', () => {
    const gen = read('docs/design/canvas/gen/batchH.py');
    const board = gen.slice(gen.indexOf("page('Escaner.dc.html'"), gen.indexOf('# Atajos de teclado'));
    expect(board).toContain("[('user', 'Contactos'), ('device', 'Dispositivos')]");
    expect(board).not.toMatch(/Comunidades|Pagos|Antes de abrir nada/);
  });
});
