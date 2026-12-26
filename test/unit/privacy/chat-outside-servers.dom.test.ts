/** @vitest-environment jsdom */
/**
 * What an account that opens with a passkey does NOT tell anyone when its chat opens (25 Dec 2026). Found with the real app and a real
 * passkey: its address went to a Polygon server (a balance that no screen shows) and to Reown, for seven networks (is this address a contract?), and
 * the wallet library told Reown that somebody was here. scripts/ui/device-keys.mjs repeats it in a browser.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ME = '0x1111111111111111111111111111111111111111';
const signIn = (source: string) => {
  localStorage.setItem('hl.g8.passkey-session', ME);
  localStorage.setItem('system_session_v2', JSON.stringify({ wallet: ME, exp: Date.now() + 60_000, source }));
};
const asked = vi.fn(); const detect = vi.fn(async () => ({ type: 'SCW' as const, chainId: 1 })); const create = vi.fn();
vi.mock('ethers', async (real) => {
  const m = await real<typeof import('ethers')>();
  class JsonRpcProvider { constructor(url: string) { asked(url); } getBalance = async () => 0n; }
  return { ...m, JsonRpcProvider, ethers: { ...m.ethers, JsonRpcProvider } };
});
vi.mock('@xmtp/browser-sdk', () => ({ Client: { create }, Utils: class { async init() {} async getInboxIdForIdentifier() { return undefined; } close() {} } }));
vi.mock('@/lib/xmtp/wallet-kind', () => ({ detectWalletKind: detect, isPlainEcdsa: () => true, SCW_CHAINS: [], COUNTERFACTUAL_DEFAULT_CHAIN: 8453 }));

beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); document.cookie = 'wagmi.recentConnectorId=; path=/; max-age=0'; window.history.replaceState(null, '', '/chat'); });
afterEach(() => { vi.useRealTimers(); });

describe('the wallet library', () => {
  const needed = async (path: string) => (await import('@/lib/wallet/walletWindow')).walletLibraryNeeded(path);
  it('starts by itself for whoever may bring a wallet, and not on pages that are only read', async () => {
    expect(await needed('/connect')).toBe(true); expect(await needed('/chat')).toBe(true); expect(await needed('/')).toBe(false); expect(await needed('/docs/privacy')).toBe(false);
    signIn('siwe'); expect(await needed('/chat')).toBe(true);
  });
  it('does not for an account that opens with a passkey, unless it connected a wallet here to add funds', async () => {
    signIn('passkey'); expect(await needed('/chat')).toBe(false); expect(await needed('/wallet')).toBe(false);
    document.cookie = 'wagmi.recentConnectorId=%22walletConnect%22; path=/'; expect(await needed('/wallet')).toBe(true);
  });
  it('nor in the Android app, which has no payments', async () => {
    window.history.replaceState(null, '', '/connect?source=twa'); expect(await needed('/connect')).toBe(false);
  });
  it('starts when somebody asks for its window, and passes on what they asked for', async () => {
    const m = await import('@/lib/wallet/walletWindow'); const open = vi.fn(async () => undefined); const start = vi.fn(() => ({ open }));
    await m.openWalletWindow(); m.registerWalletLibrary(start as never); expect(start).not.toHaveBeenCalled();
    await m.useWalletWindow().open({ view: 'Connect' }); expect(start).toHaveBeenCalledTimes(1); expect(open).toHaveBeenCalledWith({ view: 'Connect' });
  });
  it('is only opened that way: its own hook fails when it has not started. The Oxide card uses it, so whoever opens the panel starts it first', () => {
    const files = spawnSync('git', ['grep', '-l', '-E', 'useAppKit\\w*\\(', '--', 'app', 'components', 'hooks', 'lib', 'config'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
    expect(files).toEqual(['components/zk/wallet/oxide/OxideDeposit.tsx', 'components/zk/wallet/oxide/OxideExit.tsx']);
    const openers = spawnSync('git', ['grep', '-l', "components/zk/ZkWalletPanel'", '--', 'app', 'components', 'lib'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
    expect(openers.filter((f) => f !== 'components/zk/PrivateWalletPanel.tsx')).toEqual([]);
    expect(readFileSync('components/zk/PrivateWalletPanel.tsx', 'utf8')).toContain('if (ready && getPrivateWallet().oxideHost()) startWalletLibraryNow();');
  });
});

describe('the address of the account', () => {
  it('goes to no server for a balance unless its key is kept here', async () => {
    const { useWalletStore } = await import('@/lib/store/wallet-store');
    useWalletStore.getState().syncAddress(ME); await useWalletStore.getState().updateBalance();
    expect(useWalletStore.getState().address).toBe(ME); expect(asked).not.toHaveBeenCalled();
    useWalletStore.setState({ privateKey: '0x' + '1'.repeat(64) } as never); await useWalletStore.getState().updateBalance(); expect(asked).toHaveBeenCalledTimes(1);
  });
  it('is not looked up on seven networks when it opens with a passkey; a wallet still is', async () => {
    const signer = { getAddress: async () => ME, signMessage: async () => '0x' + '11'.repeat(65) }; create.mockRejectedValue(new Error('stop'));
    signIn('passkey'); await (await import('@/lib/xmtp/client')).getXMTPClient(signer as never).catch(() => {}); expect(detect).not.toHaveBeenCalled();
    vi.resetModules(); localStorage.clear(); await (await import('@/lib/xmtp/client')).getXMTPClient(signer as never).catch(() => {}); expect(detect).toHaveBeenCalledTimes(1);
  });
});

it('an account without a wallet is never told that its wallet was lost, and can approve a device while its messages open', () => {
  const s = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  expect(s).toMatch(/if \(!isConnected \|\| connector \|\| isSystemHandshake \|\| isPasskeySession\(address\)\) return;[\s\S]{0,900}INIT_ERROR\.walletLostEarly/);
  const loading = s.slice(s.indexOf('<PadlockLoader'), s.indexOf('</TuringShieldGate>', s.indexOf('<PadlockLoader')));
  expect(loading).toContain('<DeviceKeyApprover wallet={address} />');
});
