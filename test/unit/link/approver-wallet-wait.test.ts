/**
 * 18 Dec 2026 (the operator, iPhone screenshot): approving a computer from a phone whose account signs with a
 * wallet left "Approve" spinning for ever. iOS blocks opening the wallet app from a timer, the request
 * never reached the wallet, there was no time limit and Decline was disabled while busy.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const a = readFileSync('components/link/LinkedDeviceApprover.tsx', 'utf8');

describe('linked computer approval with a wallet', () => {
  it('waits for the wallet with a time limit, under the computer\'s own wait', () => {
    const ms = Number(a.match(/const WALLET_WAIT_MS = ([\d_]+);/)![1].replace(/_/g, ''));
    expect(ms).toBeGreaterThan(30_000);
    expect(ms).toBeLessThan(170_000); // remoteSign gives up at 170 s (lib/link/channel.ts)
    expect(a).toContain("Promise.race([pending, timeout])");
  });
  it('says what to do: open the wallet, accept, come back; with a link the person taps', () => {
    expect(a).toContain('data-testid="link-wallet-wait"');
    expect(a).toContain('<a href={walletHref}');
    expect(a).toContain('safeNativeWalletLink(walletApp.deepLink)');
    expect(a).toContain('tr("Accept the signature request from ledgerchat.org. It is a message, not a payment.")');
  });
  it('never traps the person: Decline is never disabled, and waiting can be cancelled', () => {
    expect(a).not.toMatch(/onClick=\{decline\} disabled=\{busy\}/);
    expect(a).toContain('onClick={stopWaiting}');
    expect(a).toContain('if (mine !== attempt.current) return;');
  });
});
