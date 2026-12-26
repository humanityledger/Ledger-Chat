// @vitest-environment jsdom
/**
 * What the screens of the chat say about an account and about a start that failed (26 Dec 2026).
 *
 * Since 18 December an account opens without a document. Five screens went on telling everybody that theirs was verified with
 * ZKPassport. And a start that failed showed the words of the engine («api client error api client at endpoint "/xmtp.identity…"»).
 */
import { execSync } from 'node:child_process';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engineErrorText, INIT_ERROR, initErrorKind, passkeyClosed } from '@/lib/chat/init-errors';
import { readDictionary } from '@/lib/i18n/fragments';
import { remoteSignText } from '@/lib/link/channel';

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let signer = 'passkey';
vi.mock('@/lib/g8/passkeyAccount', () => ({ hasPasskeySession: () => signer === 'passkey' }));
vi.mock('@/lib/link/channel', async (real) => ({ ...(await real<typeof import('@/lib/link/channel')>()), getSelfLink: () => (signer === 'phone' ? {} : null) }));

let host: HTMLElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

const show = async (more: object) => {
  const { PadlockLoader } = await import('@/components/terminal/PadlockLoader');
  const none = () => {};
  await act(async () => root.render(React.createElement(PadlockLoader, { isInitializing: false, isWaitingForSignature: false, initError: '', onActivate: none, onClearAndRetry: none, onReconnect: none, onRefreshSession: none, onClearError: none, onSignOut: none, ...more })));
  return host.textContent ?? '';
};

describe('an account that nobody has verified', () => {
  it('is not called verified while its messages open', async () => {
    for (signer of ['passkey', 'phone', 'wallet']) for (const waiting of [true, false]) {
      const said = await show({ isInitializing: true, isWaitingForSignature: waiting });
      expect(said, signer).not.toMatch(/verified|ZKPassport/i);
    }
    signer = 'passkey';
    expect(await show({ isInitializing: true })).toContain('Opens with your passkey');
  });
  it('nor in any other screen: the claim is only where somebody looked whether it is true', () => {
    const where = execSync(`git grep -n -i -E "verified with zkpassport" -- components || true`, { encoding: 'utf8' }).split('\n').filter((l) => /\b(t|tr)\(/.test(l)).map((l) => l.split(':')[0]);
    // Each of these is drawn only for a person whose verification was read; the operator's says "not verified".
    expect([...new Set(where)].sort()).toEqual(['components/chat/ContactInfoPanel.tsx', 'components/communities/MemberSheet.tsx', 'components/operator/OperatorPanel.tsx', 'components/personhood/GoldTick.tsx', 'components/terminal/LedgerChatV2.tsx']);
  });
});

describe('a start that failed', () => {
  const engine = 'api client error api client at endpoint "/xmtp.identity.api.v1.IdentityApi/GetInboxIds" has error';
  it('never shows the words of the engine, whatever they are', async () => {
    for (const raw of [engine, 'XMTP_INIT_TIMEOUT: Client.create timed out after 20s.', 'Failed to fetch', 'Load failed', 'storage error: Pool needs to reconnect', '', 'undefined is not an object']) {
      const text = engineErrorText(raw, true);
      expect([INIT_ERROR.unreachable, INIT_ERROR.generic]).toContain(text);
      expect(await show({ initError: text })).not.toMatch(/xmtp\.|endpoint|Client\.create|undefined|storage error/);
    }
    expect(engineErrorText(engine, true)).toBe(INIT_ERROR.unreachable);
    expect(engineErrorText('undefined is not an object', true)).toBe(INIT_ERROR.generic);
    expect(engineErrorText('undefined is not an object', false)).toBe(INIT_ERROR.unreachable); // no connection at all
    expect(execSync('cat components/terminal/LedgerChatV2.tsx', { encoding: 'utf8', maxBuffer: 64 << 20 })).not.toMatch(/setInitError\([^;]*errorMsg\.slice/);
  });
  it('in every language, and it still offers to try again', () => {
    for (const l of ['es', 'de', 'ru', 'zh'] as const) {
      const d = readDictionary(l), tr = (s: string) => d[s] ?? s;
      for (const k of ['unreachable', 'generic', 'passkeyClosed'] as const) { expect(d[INIT_ERROR[k]], `${l} ${k}`).toBeTruthy(); expect(initErrorKind(tr(INIT_ERROR[k]), tr)).toBe('other'); }
    }
  });
  it('closing the passkey window is not a fault of the network, and does not ask twice', () => {
    expect(passkeyClosed(new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError'))).toBe(true);
    expect(passkeyClosed(Object.assign(new Error('The passkey request was closed.'), { name: 'PasskeyError', code: 'CANCELLED' }))).toBe(true);
    expect(passkeyClosed(Object.assign(new Error('no secret'), { name: 'PasskeyError', code: 'NO_PRF' }))).toBe(false);
    for (const e of [null, undefined, 'x', new Error('timed out')]) expect(passkeyClosed(e)).toBe(false);
  });
});

describe('a computer that waits for its phone', () => {
  it('says what the phone said, and never a sentence of the server for whoever writes the app', () => {
    const d = readDictionary('es');
    for (const said of ['You declined the request on your phone.', 'Your phone already has requests waiting. Answer them first.', 'Internal server error', 'Invalid request', '']) {
      const text = remoteSignText(said);
      expect(d[text], text).toBeTruthy();
      expect(text).not.toMatch(/Internal|Invalid/);
    }
    expect(remoteSignText('You declined the request on your phone.')).toBe('You declined the request on your phone.');
  });
});
