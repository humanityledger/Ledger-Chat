/**
 * Oxide stays switched off and fails closed (prompt F2): flag, registry stage, pins, consent, the wallet's
 * words, and one way into the app.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import registry from '../../../../deployments/aztec-mainnet.json';
import { oxideAvailability, oxideMode } from '@/lib/aztec/oxide/flag';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import { CONSENT_STORAGE_KEY, CONSENT_VERSION, OXIDE_CONSENT, hasConsented, recordConsent } from '@/lib/aztec/oxide/consent';
import { canReceiveOxide, sendersToRegister } from '@/lib/aztec/oxide/receive';
import { oxideRecord, oxideIsLive } from '@/lib/security/bn254';
import { OxideSecondCheck } from '@/components/zk/wallet/oxide/OxideSecondCheck';
import { OxideConsent } from '@/components/zk/wallet/oxide/OxideConsent';
import { OxideTxLink } from '@/components/zk/wallet/oxide/OxideTxLink';

const reg = JSON.parse(JSON.stringify(registry));
const withOxide = (o: Record<string, unknown>, pins: Record<string, unknown> = {}) => ({
  ...reg,
  oxide: { ...reg.oxide, ...o, pins: { ...reg.oxide.pins, ...pins } },
});

describe('switched off', () => {
  it('the flag opens it only for exactly "on" or "pilot", and .env.example leaves it empty', () => {
    for (const v of [undefined, '', 'off', 'ON', 'Pilot', 'true', '1']) expect(oxideMode(v)).toBe('off');
    expect([oxideMode('on'), oxideMode('pilot')]).toEqual(['on', 'pilot']);
    expect(fs.readFileSync('.env.example', 'utf8')).toMatch(/^NEXT_PUBLIC_OXIDE=$/m);
  });
  it('the registry has Oxide as a pilot, disabled for everyone else, with the first operation that Aztec mined', () => {
    expect(oxideRecord()).toEqual({ enabled: false, stage: 'spike', firstOperation: { tx: '0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f', block: 82317 } });
    // A recorded operation opens nothing and lets nobody say that Oxide is live.
    expect(oxideAvailability('on')).toEqual({ ok: false, reason: 'stage' });
    expect(oxideAvailability(undefined)).toEqual({ ok: false, reason: 'flag-off' });
    expect(oxideAvailability('pilot')).toMatchObject({ ok: true, pilot: true });
    expect(oxideIsLive()).toBe(false);
  });
  it('even with the flag on, it stays closed until the stage moves and the pins are verified on chain', () => {
    for (const mode of ['on', 'pilot']) expect(oxideAvailability(mode, withOxide({ stage: 'evaluating' }))).toEqual({ ok: false, reason: 'stage' });
    expect(oxideAvailability('pilot', withOxide({ stage: 'spike' }, { verifiedOnChain: false }))).toEqual({ ok: false, reason: 'pins-unverified' });
    expect(oxideAvailability('pilot', withOxide({ stage: 'spike' }, { teeRegistry: 'nope' }))).toEqual({ ok: false, reason: 'pins-missing' });
    expect(oxideAvailability(undefined, withOxide({ stage: 'live' }, { verifiedOnChain: true }))).toEqual({ ok: false, reason: 'flag-off' });
    // In the pilot's stage, "on" opens nothing: only "pilot" does.
    expect(oxideAvailability('on', withOxide({ stage: 'spike' }, { verifiedOnChain: true }))).toEqual({ ok: false, reason: 'stage' });
    expect(oxideAvailability('on', withOxide({ stage: 'staged' }, { verifiedOnChain: true }))).toMatchObject({ ok: true, pilot: false });
    expect(oxideAvailability('pilot', withOxide({ stage: 'spike' }, { verifiedOnChain: true }))).toMatchObject({ ok: true, pilot: true });
  });
});

describe('pins', () => {
  const p = oxidePins()!;
  it('match the network we pin and the reconnaissance', () => {
    expect(p.l1ChainId).toBe(reg.network.l1ChainId);
    expect(p.rollupVersion).toBe(reg.network.rollupVersion);
    expect(p.verifiedOnChain).toBe(true); // recorded by the operator: OXIDE_INTEGRATION.md section 5
    expect(p.releasePcr0).toMatch(/^4d28e5b1/);
    expect(fs.readFileSync('docs/aztec/OXIDE_INTEGRATION.md', 'utf8')).toContain(p.releasePcr0);
    expect(p.teeRegistry.toLowerCase()).toBe('0x8b705c3519169f29850d156574ec377b686bd9cd');
  });
  it('name the asset as the bridge it is, never as Ledger Chat\'s', () => {
    expect(p.assets.map((a) => a.label)).toEqual(['DAI · Oxide bridge (zk.money)']);
    expect(p.assets[0].maxNoteAmount).toBe(5166n * 10n ** 18n);
  });
  it('are refused whole when any value is off', () => {
    const bad = (pins: Record<string, unknown>) => oxidePins(withOxide({}, pins));
    expect(bad({ rollupVersion: 1 })).toBeNull();
    expect(bad({ l1ChainId: 11155111 })).toBeNull();
    expect(bad({ releasePcr0: 'abc' })).toBeNull();
    expect(bad({ enclaveUrl: 'http://insecure.example/rpc' })).toBeNull();
    expect(bad({ assets: [{ ...reg.oxide.pins.assets[0], label: 'Ledger Chat Dollar' }] })).toBeNull();
    expect(bad({ assets: [{ ...reg.oxide.pins.assets[0], maxNoteAmount: '0' }] })).toBeNull();
    expect(bad({ assets: [] })).toBeNull();
  });
});

describe('consent and receiving', () => {
  it('says what the enclave sees, once per device', () => {
    expect(OXIDE_CONSENT.body).toMatch(/sees who sends, who receives and how much/);
    expect(OXIDE_CONSENT.body).toMatch(/Taking funds out of Oxide needs a live enclave/);
    // The key it receives is the account's master key, not one for this token (vendor/oxide hash.ts).
    expect(OXIDE_CONSENT.body).toMatch(/cannot spend your money, but could show which of your private notes were spent, in this and in other tokens/);
    expect(OXIDE_CONSENT.body).not.toMatch(/fully private|cannot see|never sees/i);
    const data = new Map<string, string>();
    const s = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(hasConsented(s)).toBe(false);
    expect(recordConsent(s)).toBe(true);
    expect(data.get(CONSENT_STORAGE_KEY)).toBe(CONSENT_VERSION);
    expect(hasConsented(s)).toBe(true);
    data.set(CONSENT_STORAGE_KEY, 'oxide-consent-v1');
    expect(hasConsented(s)).toBe(false);
    expect(hasConsented(null)).toBe(false);
  });
  it('only stock Schnorr accounts receive; senders are registered once', () => {
    expect(canReceiveOxide('schnorr')).toBe(true);
    expect(canReceiveOxide('other')).toBe(false);
    const a = '0x' + '1'.repeat(64);
    const b = '0x' + '2'.repeat(64);
    expect(sendersToRegister([a, b, a.toUpperCase().replace('0X', '0x'), 'junk'], [b])).toEqual([a]);
  });
});

describe('the wallet\'s words', () => {
  it('a failed second check says nothing was sent and offers to try again', () => {
    const html = renderToStaticMarkup(React.createElement(OxideSecondCheck, { state: { kind: 'failed', reason: 'down' }, onRetry: () => {} }));
    expect(html).toContain('The Oxide enclave did not answer. Nothing was sent.');
    expect(html).toContain('Try again');
    expect(renderToStaticMarkup(React.createElement(OxideSecondCheck, { state: { kind: 'checking' }, onRetry: () => {} }))).toContain('Second check by a hardware enclave');
  });
  it('the consent links to the explanation and has a way out', () => {
    const html = renderToStaticMarkup(React.createElement(OxideConsent, { onAccept: () => {}, onDecline: () => {} }));
    expect(html).toContain('href="/docs/bn254"');
    expect(html).toContain('Not now');
    expect(html).toContain('Continue');
  });
});

describe('the one way in', () => {
  it('only the private wallet reaches Oxide, behind oxideAvailability, and the card loads on demand', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.next', '.git', 'archive'].includes(e.name)) continue;
        const f = path.join(dir, e.name);
        if (e.isDirectory()) walk(f);
        else if (/\.(ts|tsx)$/.test(e.name) && /from '[^']*aztec\/oxide\/|from '\.\.\/oxide\/|wallet\/oxide\/|vendor\/oxide/.test(fs.readFileSync(f, 'utf8'))) hits.push(f.split(path.sep).join('/'));
      }
    };
    for (const d of ['app', 'components', 'lib', 'hooks']) if (fs.existsSync(d)) walk(d);
    const outside = hits.filter((f) => !f.startsWith('lib/aztec/oxide/') && !f.startsWith('components/zk/wallet/oxide/'));
    expect(outside.sort()).toEqual(['app/api/oxide/pilot/route.ts', 'components/chat/e2e/OxideHarness.tsx', 'components/zk/ZkWalletPanel.tsx', 'hooks/useSystemSignOut.ts', 'lib/aztec/wallet/client.ts']);
    // Sign-out only trims the journal. It reaches nothing else of Oxide.
    expect(fs.readFileSync('hooks/useSystemSignOut.ts', 'utf8').match(/aztec\/oxide\/[a-z-]+/g)).toEqual(expect.arrayContaining(['aztec/oxide/journal']));
    expect(fs.readFileSync('hooks/useSystemSignOut.ts', 'utf8')).not.toMatch(/aztec\/oxide\/(?!journal)/);
    // The harness exists only in test builds (NEXT_PUBLIC_E2E_HARNESS=1), and has no way to send.
    expect(fs.readFileSync('components/chat/surface/ChatSurface.tsx', 'utf8')).toMatch(/const OxideHarness = E2E \? dynamic\(/);
    for (const f of ['components/chat/e2e/OxideHarness.tsx', 'lib/aztec/oxide/zero-payment.ts']) expect(fs.readFileSync(f, 'utf8')).not.toMatch(/\.(submit|sendTx|send)\(/);
    // Reads every source file once: seconds on a cold disk.
  }, 60_000);
  it('a payment links to its transaction, and only with a whole hash', () => {
    const hash = `0x${'ab'.repeat(32)}`;
    const html = renderToStaticMarkup(React.createElement(OxideTxLink, { hash, href: `https://aztecscan.xyz/tx-effects/${hash}` }));
    expect(html).toContain(`href="https://aztecscan.xyz/tx-effects/${hash}"`);
    expect(html).toContain('noopener noreferrer');
    for (const props of [{}, { hash }, { hash: '0x12', href: 'https://aztecscan.xyz/' }]) expect(renderToStaticMarkup(React.createElement(OxideTxLink, props))).toBe('');
  });

  it('the panel renders the card, and the wallet keeps the key and lends it, only when Oxide is allowed', () => {
    const panel = fs.readFileSync('components/zk/ZkWalletPanel.tsx', 'utf8');
    expect(panel).toMatch(/const OXIDE_ON = AZTEC_WALLET_CONFIG\.network === 'mainnet' && oxideAvailability\(\)\.ok;/);
    expect(panel).toMatch(/const OxideCard = dynamic\(/);
    expect(panel.match(/<OxideCard/g)).toHaveLength(1);
    expect(panel).toContain('{OXIDE_ON && ready && <OxideCard');
    const client = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    expect(client).toMatch(/const oxide = oxideAvailability\(\);\s*if \(AZTEC_WALLET_CONFIG\.network === 'mainnet' && oxide\.ok && \(!oxide\.pilot \|\| \(await askOxidePilot\(evm\)\)\)\) \{[^}]*\{[^}]*\}[^}]*this\.oxideKeys = \{/);
    expect(client).toMatch(/const a = oxideAvailability\(\);\s*if \(!a\.ok \|\| !this\.oxideKeys/);
    // Closing the wallet forgets it, like the signing key.
    expect(client).toMatch(/this\.ivsk = null;\s*this\.oxideKeys = null;\s*this\.oxideSalts = \[\];/);
  });
});
