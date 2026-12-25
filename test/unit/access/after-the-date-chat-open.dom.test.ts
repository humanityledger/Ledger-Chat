// @vitest-environment jsdom
/**
 * 1 January 2027 with the switches of production (NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on, NEXT_PUBLIC_HUMAN_GATE=1).
 * The chat stays open to an account that has not verified; only the paths where new money starts ask for the document
 * (middleware.ts, lib/access/chat-without-document.ts). Found on 25 Dec 2026 with the clock moved: a refused money
 * route, which the chat asks by itself when the private wallet opens, covered the whole chat with "Entering without
 * verifying has ended" and no way to close it, and four texts told those people that they had lost the chat.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accessEndedCovers } from '@/lib/personhood/config';
import { r6WalletWarning } from '@/lib/access/r6-wallet-warning';
import { betaStep } from '@/components/wallet-access/betaStep';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const AFTER = new Date('2027-01-01T00:00:05Z');
let root: Root; let box: HTMLElement;
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on'); vi.stubEnv('NEXT_PUBLIC_HUMAN_GATE', '1');
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  box = document.createElement('div'); document.body.append(box); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('the sheet "entering without verifying has ended"', () => {
  it('covers only a page that needs the document', () => {
    expect(['/chat', '/communities/x', '/settings', '/join/x', '/fees', '/wallet'].map((p) => accessEndedCovers(p, true))).toEqual([false, false, false, false, false, false]);
    expect(['/beta', '/alpha'].map((p) => accessEndedCovers(p, true))).toEqual([true, true]);
  });
  it('with the switch off, every page of the app, as before', () => {
    expect(['/chat', '/communities/x', '/settings', '/beta', '/wallet', '/connect'].map((p) => accessEndedCovers(p, false))).toEqual([true, true, true, true, false, false]);
  });
  it('the layout asks that rule', () => {
    expect(readFileSync('components/layout/ClientLayout.tsx', 'utf8')).toContain('accessEnded && accessEndedCovers(pathname) ? <AccessEnded');
  });
});

describe('what an account made with an Ethereum wallet reads', () => {
  const render = async (now: Date, legacy: boolean) => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    const { ConnectView } = await import('@/components/connect/ConnectView');
    const { ethereumAccessOpen, ethereumExitsOnly } = await import('@/lib/access/ethereum-wallet');
    const none = () => {};
    await act(async () => { root.render(React.createElement(ConnectView as unknown as React.FC<Record<string, unknown>>, {
      stage: 'choose', isMobile: false, wallets: [], chatFirst: true, showLegacyWallets: legacy, onPasskey: none, onPhone: none, onWallet: none, onOtherWallets: none,
      ethereumAccess: ethereumAccessOpen(), ethereumExits: ethereumExitsOnly(),
    })); });
    return box.textContent ?? '';
  };
  it.each([['before', new Date('2026-12-31T20:00:00Z')], ['after', AFTER]])('%s the date, the way in says that the chat opens', async (_, now) => {
    const other = await render(now as Date, false);
    expect(other).toContain('Enter with an Ethereum wallet');
    expect(other).not.toMatch(/31 December|without the chat/);
  });
  it.each([['before', new Date('2026-12-31T20:00:00Z')], ['after', AFTER]])('%s the date, so does its own page', async (_, now) => {
    const own = await render(now as Date, true);
    expect(own).toContain('Enter with your Ethereum wallet');
    expect(own).not.toMatch(/31 December|The chat needs ZKPassport/);
  });
  it('/wallet does not say that only the wallet opens, nor warns of a date that closes nothing', () => {
    const page = readFileSync('components/wallet-access/EthereumWalletPage.tsx', 'utf8');
    expect(page).toContain('chatWithoutDocument()');
    const owner = { now: Date.parse('2026-12-31T20:00:00Z'), verified: false, passkeys: 0, balances: [{ privateUnits: 1n, publicUnits: 0n }] };
    expect(r6WalletWarning(owner)).toBe(false);
    expect(r6WalletWarning({ ...owner, chatOpen: false })).toBe(true);
  });
});

describe('what a review of the first version found (25 Dec 2026)', () => {
  it('somebody signed out who opens /wallet, and whose account opens with a passkey, has a way to it that is not a wallet', async () => {
    window.history.replaceState(null, '', '/connect?redirect=%2Fwallet&wallet=1');
    const { ConnectView } = await import('@/components/connect/ConnectView');
    const none = () => {};
    await act(async () => { root.render(React.createElement(ConnectView as unknown as React.FC<Record<string, unknown>>, { stage: 'choose', isMobile: false, wallets: [], chatFirst: true, showLegacyWallets: true, ethereumExits: true, onPasskey: none, onPhone: none, onWallet: none, onOtherWallets: none })); });
    const way = document.querySelector('[data-testid="passkey-way-in"]');
    expect([way?.textContent, way?.getAttribute('href')]).toEqual(['My account opens with a passkey', '/connect?redirect=%2Fwallet']);
  });
  it('/wallet asks an unverified member of the beta for the document, not for a notice that changes nothing', () => {
    const b = { member: true, active: true, open: true, access: false, visibility: 'exits' as const, notice: { version: '1', text: [] } };
    expect(betaStep({ ...b, accessReasons: ['Verify with ZKPassport to send cUSDC.'] })).toBe('document');
    expect(betaStep({ ...b, accessReasons: ['Confirm the notice.'] })).toBe('confirm');
    expect(readFileSync('app/api/beta/cusdc/status/route.ts', 'utf8')).toContain("reasons: ['Verify with ZKPassport to send cUSDC.']");
  });
});

describe('usernames', () => {
  it.each([['only the database', {}], ['the switch on', { NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT: 'on' }]])('the script that frees those of unverified accounts refuses with %s', (_, env) => {
    const run = spawnSync(process.execPath, ['scripts/release-unverified-usernames.mjs', '--apply'], { env: { PATH: process.env.PATH, DATABASE_URL: 'postgresql://nobody@127.0.0.1:1/none', ...env } as never, encoding: 'utf8' });
    expect([run.status, run.stderr]).toEqual([1, expect.stringContaining('Nothing changed.')]);
    expect(run.stderr).not.toMatch(/ECONNREFUSED|reach database/);
  });
});
