import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

describe('ZKPassport only, no wallet (29 Nov 2026)', () => {
  it('/connect: a wallet wagmi reconnects on its own never flashes a wallet stage or asks to sign', () => {
    const c = code('components/landing/ConnectPage.tsx');
    expect(c).toContain('const effectiveIsConnected = legacyWalletMode && isConnected');
    expect(c).toMatch(/accountStatus !== "connected" \|\| !address\) return;\s*if \(!legacyWalletMode\) return;/);
    expect(c).toContain('legacyWalletMode && pendingWallet && isPending');
    // The phone-link code is not the first thing on a computer any more.
    expect(c).toContain('get("link") === "1"');
  });

  it('linking a computer uses its own scanner, with no wallet', () => {
    expect(code('components/scan/UniversalScanModal.tsx')).toContain("props.mode === 'session-only'");
    const s = code('components/link/LinkComputerScanner.tsx');
    expect(s).not.toMatch(/wagmi|useAccount|signMessage|appkit/i);
    expect(s).toContain('completeSessionHandshake(data, () =>');
    const panel = code('components/link/LinkedDevicesPanel.tsx');
    expect(panel).toContain('<LinkComputerScanner');
    expect(panel).not.toMatch(/Your wallet stays/);
  });

  it('the phone keeps its server session as the account and links only verified accounts', () => {
    expect(code('lib/scan/sessionHandshake.ts')).not.toContain('Re-minting');
    expect(code('app/api/auth/qr-mobile-link/route.ts')).toContain("code: 'VERIFY_FIRST'");
    expect(code('app/api/auth/link/route.ts')).toContain("code: 'VERIFY_FIRST'");
  });

  it('the phone approves a linked computer with Face ID; the chat loader never says wallet to a passkey account', () => {
    const a = code('components/link/LinkedDeviceApprover.tsx');
    expect(a).toContain('signWithPasskey(me, payload.message)');
    expect(a).toContain('signTypedDataWithPasskey(me,');
    const p = code('components/terminal/PadlockLoader.tsx');
    expect(p).toContain("getSelfLink() ? 'phone' : hasPasskeySession() ? 'passkey' : 'wallet'");
    expect(p).toContain('tr("Confirm with Face ID")');
  });
});
