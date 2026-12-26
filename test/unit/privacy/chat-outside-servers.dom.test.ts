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
    expect(await needed('/chat')).toBe(true); expect(await needed('/')).toBe(false); expect(await needed('/docs/privacy')).toBe(false);
    signIn('siwe'); expect(await needed('/chat')).toBe(true);
  });
  it('on the sign-in page, only for a browser where a wallet was used, or that comes back from one', async () => {
    expect(await needed('/connect')).toBe(false);
for (const [name, value] of [['@appkit/connection_status', 'connected'], ['WALLETCONNECT_DEEPLINK_CHOICE', '{}']]) { localStorage.setItem(name, value); expect(await needed('/connect'), name).toBe(true); localStorage.clear(); }
    // What the library writes when it starts and nobody connects anything: this browser has no wallet for that.
    for (const [name, value] of [['@appkit/active_caip_network_id', 'eip155:1'], ['@appkit/active_namespace', 'eip155'], ['@appkit/connection_status', 'disconnected'], ['@appkit/disconnected_connector_ids', '{}']]) localStorage.setItem(name, value);
    expect(await needed('/connect')).toBe(false); localStorage.clear();
    localStorage.setItem('something.else', 'x'); expect(await needed('/connect')).toBe(false);
    window.history.replaceState(null, '', '/connect?wallet=1'); expect(await needed('/connect')).toBe(true); window.history.replaceState(null, '', '/connect');
    document.cookie = 'wagmi.recentConnectorId=%22io.metamask%22; path=/'; expect(await needed('/connect')).toBe(true);
  });
  it('does not for an account that opens with a passkey, unless it connected a wallet here to add funds', async () => {
    signIn('passkey'); expect(await needed('/chat')).toBe(false); expect(await needed('/wallet')).toBe(false);
    document.cookie = 'wagmi.recentConnectorId=%22walletConnect%22; path=/'; expect(await needed('/wallet')).toBe(true);
  });
  it('nor in the Android app, which has no payments', async () => {
    window.history.replaceState(null, '', '/connect?source=twa'); expect(await needed('/connect')).toBe(false);
  });
  it('starts when somebody asks for its window, and passes on what they asked for', async () => {
    const m = await import('@/lib/wallet/walletWindow'); const open = vi.fn(async () => undefined); const start = vi.fn(async () => ({ open }));
    await m.openWalletWindow(); m.registerWalletLibrary(start as never); expect(start).not.toHaveBeenCalled();
    await m.useWalletWindow().open({ view: 'Connect' }); expect(start).toHaveBeenCalledTimes(1); expect(open).toHaveBeenCalledWith({ view: 'Connect' });
  });
  it('is only opened that way: its own hook fails when it has not started. The Oxide forms use it, so whoever opens the panel starts it first', () => {
    const files = (what: string) => spawnSync('git', ['grep', '-l', '-E', what, '--', 'app', 'components', 'hooks', 'lib', 'config'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
    expect(files('useAppKit\\w*\\(')).toEqual(['components/zk/wallet/oxide/OxideDeposit.tsx', 'components/zk/wallet/oxide/OxideExit.tsx']);
    const openers = files("components/zk/ZkWalletPanel'"); expect(openers).toEqual(['components/zk/PrivateWalletPanel.tsx']);
    expect(readFileSync('components/zk/PrivateWalletPanel.tsx', 'utf8')).toContain('if (ready && getPrivateWallet().oxideHost()) startWalletLibraryWith(createWindow);');
    // The window is a piece of its own: one line downloads it, and only the private wallet has it from the start.
    expect(files("from ['\"]@reown/appkit(/react|-siwe)['\"]")).toEqual(['components/zk/wallet/oxide/OxideDeposit.tsx', 'components/zk/wallet/oxide/OxideExit.tsx', 'config/appkit-window.ts']);
    // The test page draws the card for DAI without that panel (scripts/ui/oxide-browser.mjs), so it starts the window itself, before the card.
    const alone = 'components/chat/e2e/OxideHarness.tsx';
    expect(files("from ['\"].*oxide/OxideCard['\"]")).toEqual([alone]); expect(readFileSync(alone, 'utf8')).toMatch(/startWalletLibraryWith\(createWindow\);[^\n]*\n\s*setCard\(true\)/);
    expect(files("from ['\"].*appkit-window['\"]")).toEqual([alone, 'components/zk/PrivateWalletPanel.tsx']);
    const s = readFileSync('config/appkit.tsx', 'utf8');
    expect(s.match(/import\('\.\/appkit-window'\)/g)).toHaveLength(1); expect(s).not.toMatch(/from ['"]\.\/appkit-window['"]/);
    expect(readFileSync('lib/store/wallet-store.ts', 'utf8')).not.toMatch(/^import (?!type).*['"](ethers|@\/lib\/tx-manager)['"]/m);
    expect(readFileSync('components/Providers.tsx', 'utf8')).toContain('<WalletWindowNotice />');
  });
  it('says that it is coming only when it takes long, and says when it did not come', async () => {
    vi.useFakeTimers();
    const m = await import('@/lib/wallet/walletWindow'); const said: string[] = []; const stop = m.onWalletWindowWait((x) => said.push(x));
    let come!: (w: unknown) => void; const open = vi.fn(async () => undefined);
    m.registerWalletLibrary((() => new Promise((ok) => { come = ok; })) as never);
    let done = m.openWalletWindow(); await vi.advanceTimersByTimeAsync(100); come({ open }); await done; expect(said).toEqual(['here']);
    said.length = 0; done = m.openWalletWindow(); await vi.advanceTimersByTimeAsync(700); expect(said).toEqual(['coming']); come(null); await done;
    expect(said).toEqual(['coming', 'failed']); expect(open).toHaveBeenCalledTimes(1);
    // It is there when its window is, and not when its code is; and a window that fails to open says so.
    said.length = 0; let shown!: () => void; open.mockImplementationOnce(() => new Promise<undefined>((ok) => { shown = () => ok(undefined); }));
    done = m.openWalletWindow(); come({ open }); await vi.advanceTimersByTimeAsync(700); expect(said).toEqual(['coming']); shown(); await done; expect(said).toEqual(['coming', 'here']);
    said.length = 0; open.mockRejectedValueOnce(new Error('no')); done = m.openWalletWindow(); come({ open }); await done; expect(said).toEqual(['failed']);
    stop(); said.length = 0; done = m.openWalletWindow(); await vi.advanceTimersByTimeAsync(700); come({ open }); await done; expect(said).toEqual([]);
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
