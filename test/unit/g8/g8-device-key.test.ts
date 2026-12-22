/**
 * Add a device to a passkey account (29 Nov 2026, lib/g8/deviceKey.ts). An iPhone with no passkey of
 * the account stopped at "The passkey request was closed"; now it creates its own passkey and the device
 * that has the account's passkey seals the root to it, behind a pairing code.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { accountFromPrf } from '@/lib/g8/passkeyAccount';
import {
  b64u, DEVICE_PUB_RE, deviceLabel, fromB64u, inviteFrom, isDeviceRecord, localDeviceRecord, newDeviceKeyPair, openExtra, openRoot,
  pairingCode, saveLocalDeviceRecord, sealRoot, unwrapRoot, wrapRoot,
} from '@/lib/g8/deviceKey';

const code = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const W = '0x' + 'ab'.repeat(20);
const ctx = { id: 'dk1-' + '0'.repeat(32), wallet: W };

describe('device key: moving the account root to a new passkey', () => {
  it('the new device opens what the old one sealed, and nothing else does', async () => {
    const root = crypto.getRandomValues(new Uint8Array(32));
    const kp = await newDeviceKeyPair();
    expect(DEVICE_PUB_RE.test(b64u(kp.pub))).toBe(true);
    const sealed = await sealRoot(root, fromB64u(b64u(kp.pub)), ctx);
    expect(Array.from(await openRoot(kp, sealed, { ...ctx, wallet: W.toUpperCase().replace('0X', '0x') }))).toEqual(Array.from(root));
    await expect(openRoot(kp, sealed, { ...ctx, id: 'dk1-' + '1'.repeat(32) })).rejects.toThrow();
    await expect(openRoot(kp, sealed, { ...ctx, wallet: '0x' + 'cd'.repeat(20) })).rejects.toThrow();
    await expect(openRoot(await newDeviceKeyPair(), sealed, ctx)).rejects.toThrow();
    await expect(sealRoot(new Uint8Array(16), kp.pub, ctx)).rejects.toThrow(/BAD_ROOT/);
  });

  it('the pairing code is 10 characters of the key hash, the same on both screens', async () => {
    const a = await newDeviceKeyPair(), b = await newDeviceKeyPair();
    const ca = await pairingCode(a.pub);
    expect(ca).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(await pairingCode(fromB64u(b64u(a.pub)))).toBe(ca);
    expect(await pairingCode(b.pub)).not.toBe(ca);
  });

  it('the wrapped root opens only with the same passkey PRF, credential and account; the account is the same', async () => {
    const root = crypto.getRandomValues(new Uint8Array(32));
    const prf = crypto.getRandomValues(new Uint8Array(32));
    const rec = await wrapRoot(prf, root, 'cred-A', W);
    expect(isDeviceRecord(rec)).toBe(true);
    const back = await unwrapRoot(prf, rec);
    expect((await accountFromPrf(back)).address).toBe((await accountFromPrf(root)).address);
    await expect(unwrapRoot(crypto.getRandomValues(new Uint8Array(32)), rec)).rejects.toThrow();
    await expect(unwrapRoot(prf, { ...rec, credentialId: 'cred-B' })).rejects.toThrow();
    await expect(unwrapRoot(prf, { ...rec, wallet: '0x' + 'cd'.repeat(20) })).rejects.toThrow();
  });

  it('records are kept on the device by credential id', async () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const rec = await wrapRoot(new Uint8Array(32).fill(1), new Uint8Array(32).fill(2), 'cred-A', W);
    saveLocalDeviceRecord(rec, s);
    expect(localDeviceRecord('cred-A', s)).toEqual(rec);
    expect(localDeviceRecord('cred-B', s)).toBeNull();
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)')).toBe('iPhone');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows computer');
  });

  it('wiring: iOS gets one more tap, a returning person adds the device, the server sees only public data', () => {
    const page = code('components/landing/ConnectPage.tsx');
    // Named after the person since #448, so a shared phone's passkey list tells two people apart.
    expect(page).toContain('g8.createPasskeyCredential(api, rpId, g8.passkeyLabelFor(pendingShortName()))');
    expect(page).toContain('setSecondTouch(true)');
    expect(page).toContain('setNoPasskeyHere(true)');
    expect(page).toContain('<AddThisDevice');
    expect(code('components/terminal/LedgerChatV2.tsx')).toContain('<DeviceKeyApprover wallet={address} />');
    const acct = code('lib/g8/passkeyAccount.ts');
    expect(acct).toContain("throw new Error('DEVICE_RECORD_UNAVAILABLE')");
    expect(acct).toMatch(/if \(res\.status === 404\) return null;/);
    const req = code('app/api/auth/device-key/request/route.ts');
    expect(req).toContain('verifiedChallenge(');
    expect(req).toContain("code: 'SAME_DOCUMENT'");
    expect(code('app/api/auth/device-key/approve/route.ts')).toContain('r.wallet !== caller.wallet');
    expect(code('app/api/auth/device-key/pending/route.ts')).toContain('caller.deviceId');
    // The account is named only for a document it holds (its first, or one linked later: 4 Dec 2026).
    expect(code('app/api/personhood/verify/route.ts')).toContain('existing && existing.docMatch');
  });
});

describe('link a phone from the computer (QR, 29 Nov 2026)', () => {
  const inv = 'dki-' + 'a1'.repeat(16) + '.' + 'A'.repeat(42) + 'b';
  it('reads the invite only from this site\'s /connect, in the fragment', () => {
    expect(inviteFrom('https://ledgerchat.org/connect#link=' + inv, 'https://ledgerchat.org')).toBe(inv);
    expect(inviteFrom('https://ledgerchat.org/connect#link=' + inv, 'https://www.ledgerchat.org')).toBe(inv);
    expect(inviteFrom('#link=' + inv, 'https://ledgerchat.org')).toBe(inv);
    expect(inviteFrom('https://evil.example/connect#link=' + inv, 'https://ledgerchat.org')).toBeNull();
    expect(inviteFrom('https://ledgerchat.org/chat#link=' + inv, 'https://ledgerchat.org')).toBeNull();
    expect(inviteFrom('https://ledgerchat.org/connect?link=' + inv, 'https://ledgerchat.org')).toBeNull();
  });
  it('the identity card travels sealed with the root and opens only on that request', async () => {
    const kp = await newDeviceKeyPair();
    const card = new TextEncoder().encode(JSON.stringify({ firstname: 'Stefan', verifiedAt: '2026-11-29' }));
    const sealed = await sealRoot(new Uint8Array(32).fill(3), kp.pub, ctx, card);
    expect(new TextDecoder().decode((await openExtra(kp, sealed, ctx))!)).toContain('Stefan');
    expect(await openExtra(kp, sealed, { ...ctx, id: 'dk1-' + '9'.repeat(32) })).toBeNull();
    expect(await openExtra(kp, await sealRoot(new Uint8Array(32).fill(3), kp.pub, ctx), ctx)).toBeNull();
  });
  it('wiring: the computer shows a single-use code; the phone scans it on /connect; the computer confirms', () => {
    const relay = code('lib/auth/deviceKeyRelay.ts');
    expect(relay).toContain('INVITE_TTL_SEC = 120');
    expect(relay).toContain('await takeOnce(inviteKey(id))');
    expect(code('app/api/auth/device-key/request/route.ts')).toContain('await claimInvite(body.invite)');
    expect(code('app/api/auth/device-key/invite/route.ts')).toContain('caller.deviceId');
    expect(code('components/link/LinkedDevicesPanel.tsx')).toContain('<PhoneLinkQr />');
    const page = code('components/landing/ConnectPage.tsx');
    expect(page).toContain('inviteFrom(window.location.hash)');
    expect(page).toContain('window.history.replaceState(null');
    expect(page).toContain('<PhoneLinkScreen');
    expect(code('components/connect/ConnectView.tsx')).toContain('p.onScanComputer');
    expect(code('components/link/DeviceKeyApprover.tsx')).toContain("current.req.via === 'invite'");
  });
  it('wiring (8 Dec 2026): "Create a passkey on this device" with the other ways in; a phone that holds the account shows the code too', () => {
    const view = code('components/connect/ConnectView.tsx');
    expect(view).toContain('name={t("Create a passkey on this device")}');
    // 22 Dec 2026: another device of the same account comes before ZKPassport, and right after a sign-in no passkey answered.
    const first = view.slice(view.indexOf('function ChatFirst('), view.indexOf('function Choose('));
    expect(first.indexOf('p.onAddDevice ? (')).toBeLessThan(first.indexOf('{p.verifyPanel}'));
    expect(first).toContain('data-testid="signin-miss"');
    expect(code('components/landing/ConnectPage.tsx')).toContain('onAddDevice={passkeyAccountsEnabled() ? () => setLinkScanner(true) : undefined}');
    expect(code('components/link/LinkedDevicesPanel.tsx')).toContain('primary && isPhone && isPasskeySession(address ?? null)');
    expect(code('components/link/LinkedDevicesPanel.tsx')).toContain('<PhoneLinkQr onPhone />');
  });
});
