import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';

/**
 * The copy of the messages in the browser is not encrypted by the XMTP browser SDK, whatever key it is
 * given (proved with the real engine: scripts/xmtp/local-db-encryption.mjs, 24 Dec 2026). Until then
 * the app made a key for it, asked some people for a signature to unlock it, and refused to open the
 * messages when the browser had lost that key: "Clear this device and retry". Clearing made a new
 * installation, which is outside every encrypted community until somebody lets it in.
 */
const create = vi.fn(async (_signer: unknown, _options: Record<string, unknown>) => ({ inboxId: 'inbox', installationId: 'inst', conversations: {}, close: () => {} }));
vi.mock('@xmtp/browser-sdk', () => ({ Client: { create }, Utils: class { async init() {} async getInboxIdForIdentifier() { return undefined; } close() {} } }));
vi.mock('@/lib/xmtp/wallet-kind', () => ({ detectWalletKind: async () => ({ type: 'EOA' }), isPlainEcdsa: () => true, SCW_CHAINS: [], COUNTERFACTUAL_DEFAULT_CHAIN: 8453 }));

const ADDR = '0x' + 'd'.repeat(40);
const sign = vi.fn(async () => '0x' + '1'.repeat(130));
const signer = { getAddress: async () => ADDR, signMessage: sign };

/** What earlier versions left in this browser. */
const LEFT_BEHIND: Record<string, Record<string, string>> = {
  'the vault marker, with the vault gone (site data partly cleared)': { [`ledger_xmtp_db_vault_${ADDR}`]: '1' },
  'a database locked by a signature': { [`ledger_xmtp_db_key_check_${ADDR}`]: 'ab'.repeat(16), [`ledger_xmtp_db_key_wrapped_${ADDR}`]: btoa('x'.repeat(60)) },
  'a key in plain text (before 13 Nov 2026)': { [`ledger_xmtp_db_key_${ADDR}`]: '7'.repeat(64) },
  'nothing': {},
};

describe('opening the messages does not depend on a key that encrypts nothing', () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    vi.resetModules(); create.mockClear(); sign.mockClear();
    kept = new Map();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); }, key: () => null, length: 0 });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  for (const [what, entries] of Object.entries(LEFT_BEHIND)) {
    it(`opens with ${what}, without a signature and without a key`, async () => {
      for (const [k, v] of Object.entries(entries)) kept.set(k, v);
      const { getXMTPClient } = await import('@/lib/xmtp/client');
      const client = await getXMTPClient(signer);
      expect(client.inboxId).toBe('inbox');
      expect(create).toHaveBeenCalledTimes(1);
      expect(create.mock.calls[0][1]).not.toHaveProperty('dbEncryptionKey');
      expect(sign).not.toHaveBeenCalled();
      // Left as it was, so that going back to the previous version still opens.
      for (const [k, v] of Object.entries(entries)) expect(kept.get(k)).toBe(v);
    });
  }
});

describe('what we tell people about that copy', () => {
  const read = (p: string) => fs.readFileSync(p, 'utf8');
  it('the landing and the security page say it is not encrypted', () => {
    expect(read('lib/landing/chapters.ts')).toMatch(/k: 'On your device', v: '[^\n]*not encrypted/);
    expect(read('app/security/page.tsx')).toMatch(/That copy is not encrypted/);
  });
  it('no language still says the opposite', () => {
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const texts = Object.keys(JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>);
      expect(texts.filter((t) => /encrypted local database|message database is encrypted|encrypts the copy of your messages|Your encrypted messages and this device|encrypted messaging database|^Encrypted on this device ·|Encrypted on this device and sent/i.test(t)), l).toEqual([]);
    }
  });
  it('no page of the repository still says it either', () => {
    // Where it is described: what XMTP keeps here has no key and is not encrypted.
    const wrong = /encrypted messag(e|ing) (store|database)|encrypted (local |message )?(store|database)[^|]{0,30}(XMTP|messag)|(XMTP|messag)[^|.]{0,40}encrypted (local )?(store|database)|local database key|guarda cifrados en su base local|dbEncryptionKey: /i;
    for (const p of ['README.md', 'SECURITY.md', 'docs/EVALUATION_DOSSIER.md', 'docs/DASHBOARD.md', 'docs/STATUS.md', 'docs/mobile/secure-storage.md', 'docs/plan/fichas/045-busqueda-local.md', 'components/dashboard/Views.tsx']) {
      expect(read(p).split('\n').filter((l) => wrong.test(l) && !/not encrypted|sin cifrar|used to say|said since/i.test(l)), p).toEqual([]);
    }
  });
  it('private notes do not promise more than the rest: their synced copy is in that database', () => {
    expect(read('components/chat/PrivateNotesView.tsx')).not.toMatch(/tr\('Encrypted on this device/);
    expect(read('docs/security/XMTP_DB_KEY.md')).toMatch(/private notes/);
  });
});
