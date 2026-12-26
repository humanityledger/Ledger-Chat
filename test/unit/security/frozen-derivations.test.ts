/**
 * The former name of the project is an input of people's keys and the name of what their device
 * already keeps. It is not a brand there: change one of these strings and a person derives another
 * account, or opens an empty chat. Nothing is lost on the network, but nobody can reach it.
 *
 * Found on 25 Dec 2026, while the name was being retired: changing the HKDF salt of the wallet
 * passkey left all the wallet, access and G8 tests green. A round trip cannot see it, because it
 * seals and opens with the same changed salt. Only a fixed value can.
 *
 * Every expected value below was computed apart, with node:crypto alone, and not by
 * the code under test. If a test here fails, the answer is never to update the value: put the
 * string back, or write a migration that still opens what exists.
 */
import { createCipheriv, createHash, hkdfSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { databasesToWipe } from '@/lib/connect/device-databases';
import { unwrapRoot, type PasskeyRecord } from '@/lib/aztec/wallet/passkey';
import {
  deriveAccountKeys,
  deriveFeeJuiceClaimSecrets,
  deriveOxideDepositSalts,
  deriveStoreEncryptionKey,
  WALLET_TYPED_DATA,
} from '@/lib/aztec/wallet/keys';
import { accountFromPrf, prfSalt } from '@/lib/g8/passkeyAccount';
import { derivePortalMaster } from '@/lib/portal/receivers';

const FR = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const FQ = 21888242871839275222246405745257275088696311157297823662689037894645226208583n;
const SIGNATURE = `0x${'1b'.repeat(65)}`;
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const source = (p: string) => readFileSync(path.resolve(__dirname, '../../..', p), 'utf8');

describe('the private wallet opens the account it always opened', () => {
  it('from the signature of an Ethereum wallet', async () => {
    expect(await deriveAccountKeys(SIGNATURE, FR, FQ)).toEqual({
      secret: 0x188f10b97da4c9772d06ce921af9a776c95ec37f48245139c2f85ef044b70080n,
      salt: 0x0d164141b6e3938ba46f16195372fac1457aba08cfaa99e32e6ebbb4f8b7e041n,
      signingKey: 0x20216874f208573b023a82a688028042355a6f21d97b1beefc9113598d13dae8n,
    });
  });

  it('what is signed on the test network names the same domain', () => {
    expect(WALLET_TYPED_DATA.domain).toEqual({ name: 'Humanity Ledger', version: '1' });
  });

  it('and still finds the deposits and the store of that account', async () => {
    expect(await deriveFeeJuiceClaimSecrets(SIGNATURE, 1, FR)).toEqual([0x1d14e76348cd28baa3dfefd95e2408f7a3e7d00b8351b0c76bcd5a9556450d76n]);
    expect(await deriveOxideDepositSalts(SIGNATURE, 1, FR)).toEqual([0x2ec3771c5a8cf8aebdfb3dd79f7604cbe5fcd79fbeb58233d6e7ac3facd99713n]);
    expect(hex(await deriveStoreEncryptionKey(SIGNATURE))).toBe('c0bef8fcbf5ea142b84847344703f6ee40c2fc5922710d2cb442c23244f1fddb');
  });

  // The gap: before this test, no other one failed when this salt changed.
  it('from a passkey record made before today', async () => {
    const record: PasskeyRecord = {
      v: 1,
      scheme: 'hl/passkey-unlock/v1',
      evm: `0x${'1'.repeat(40)}`,
      network: 'mainnet',
      credentialId: 'BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU',
      prfSalt: 'AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM',
      iv: 'CQkJCQkJCQkJCQkJ',
      ct: 'mgEmfV-_wKT7PyGjDKN03Ervu80770XvOq-h8J-a84CHUmiXGtpd_BlPMA6Zf9yH4rZqAlC0Xhy_0BM_taMBtTjMH6wHOhEonGDkJDhTfh2c',
      label: 'phone',
      createdAt: 1_764_000_000_000,
    } as PasskeyRecord;
    expect(await unwrapRoot(new Uint8Array(32).fill(7), record)).toBe(`0x${'ab'.repeat(65)}`);
  });

  it('the receivers of the portal come from the same master', async () => {
    expect(await derivePortalMaster(`0x${'ab'.repeat(65)}`)).toBe(
      '0xb80efd5ba1ff1f413d5ce07b64472ca0f2e9e6a5efb786638f58e4a0d82c206f5e5b85c83b338de5c8c0dc8f9a52e3f5e8a0eec5d9c6faeb06f7fe563357034e',
    );
  });
});

describe('a passkey opens the Ledger Chat account it always opened', () => {
  it('the same input for the authenticator and the same address', async () => {
    expect(hex(await prfSalt())).toBe('205071dca3aa494b3ccd54981acb0a01520698dd77a30aaebe6345c5eaa0895d');
    const { privateKeyToAccount } = await import('viem/accounts');
    const expected = privateKeyToAccount('0x094427250be3951936400c507db7cecaefbafcbddf8aab9152aaa6964961ce95').address;
    expect((await accountFromPrf(new Uint8Array(32).fill(7))).address).toBe(expected);
  });
});

describe('what the device already keeps is still found', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('a value the vault wrote before today is read', async () => {
    // Written here as the vault writes it, with node:crypto and the strings of that day.
    const master = Buffer.alloc(32, 1);
    const key = Buffer.from(hkdfSync('sha256', master, 'hl_aes_gcm_salt_v2', 'HumanityLedger/SecureVault/v2', 32));
    const iv = Buffer.alloc(12, 9);
    const c = createCipheriv('aes-256-gcm', key, iv);
    const packed = Buffer.concat([iv, c.update('kept since before', 'utf8'), c.final(), c.getAuthTag()]);
    const kept = new Map<string, string>([
      ['hl_vault_master_v2', master.toString('base64')],
      [`hl_${createHash('sha256').update('hl_vault_v2::note').digest('hex')}`, `aes:${packed.toString('base64')}`],
    ]);
    const localStorage = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    };
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('window', { crypto: globalThis.crypto, localStorage, addEventListener: () => {} });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const { vault } = await import('@/lib/core/SecureVault');
      expect(await vault.getItem('note')).toBe('kept since before');
    } finally {
      vi.useRealTimers();
    }
  });

  // A new name here opens an empty database next to the full one, and says nothing.
  it.each([
    ['lib/chat/indexeddb.ts', "private dbName = 'HumanityLedgerChatDB'", 'the conversations'],
    ['lib/core/MediaArena.ts', "const DB = 'HumanityLedgerMediaDB'", 'the pictures'],
    ['lib/settings-sync.ts', "localStorage.getItem('Humanity Ledger_settings_v3')", 'the settings'],
    ['lib/xmtp/client.ts', "const INBOX_IDB_NAME = 'hl_xmtp_inbox_cache_v1'", 'the inbox addresses'],
    ['lib/communities/mls-history-backfill.ts', "const DB = 'hl_community_history_v1'", 'the history of the communities'],
  ])('%s keeps its name: %s', (file, text) => {
    expect(source(file)).toContain(text);
  });

  it('signing out still deletes the database that exists, and not one with a new name', () => {
    // Where the browser cannot list its databases, by name; what is left after the button: test/unit/connect/device-databases.dom.test.ts.
    expect(source('hooks/useSystemSignOut.ts')).toContain('databasesToWipe(accounts).forEach');
    expect(databasesToWipe()).toContain('HumanityLedgerChatDB');
  });
});
