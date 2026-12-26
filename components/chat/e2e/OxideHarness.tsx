'use client';
/**
 * Test-only: Oxide in a real browser, on Aztec Alpha, with no funds. Reachable only in builds with
 * NEXT_PUBLIC_E2E_HARNESS=1, at /chat?e2e=oxide. scripts/ui/oxide-browser.mjs opens it.
 *
 * Real: the private wallet's storage, node client, simulator and prover (lib/aztec/wallet, lib/aztec/prover),
 * Aztec Alpha, Ethereum, a live enclave, the whole of a payment of zero up to the node's verdict
 * (lib/aztec/oxide/zero-payment.ts), and then OxideCard, reading the balance of that account on Aztec.
 * Not real: the account, made here and thrown away, which the wallet's gate is made to lend to the card.
 * Nothing is sent: assertCanSend refuses.
 */
import React, { useEffect, useRef, useState } from 'react';
import { usePublicClient } from 'wagmi';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { getPrivateWallet } from '@/lib/aztec/wallet/client';
import { walletNodeClientOptions } from '@/lib/aztec/wallet/node-fetch';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import type { OxideHost } from '@/lib/aztec/oxide/wallet';
import { zeroPayment, type ZeroPaymentReport } from '@/lib/aztec/oxide/zero-payment';
import OxideCard from '@/components/zk/wallet/oxide/OxideCard';
import { startWalletLibraryWith } from '@/config/appkit';
import { createWindow } from '@/config/appkit-window';

interface HarnessState { report: ZeroPaymentReport | null; done: boolean; error: string | null; isolated: boolean }

declare global {
  interface Window {
    __oxide?: HarnessState;
  }
}

export default function OxideHarness() {
  const l1 = usePublicClient({ chainId: 1 });
  const started = useRef(false);
  const [card, setCard] = useState(false);

  useEffect(() => {
    if (!l1 || started.current) return;
    started.current = true;
    const out: HarnessState = { report: null, done: false, error: null, isolated: window.crossOriginIsolated };
    window.__oxide = out;
    void (async () => {
      (await import('@/lib/aztec/wasm-guard')).installWasmGuard();
      const [{ createAztecNodeClient }, { EmbeddedWallet }, { createEphemeralProver }, { WASMSimulator }, { openEncryptedWalletStores }] = await Promise.all([
        import('@aztec-labs/aztec.js/node'),
        import('@aztec-labs/wallets/embedded'),
        import('@/lib/aztec/prover/ephemeral-prover'),
        import('@aztec-labs/simulator/client'),
        import('@/lib/aztec/wallet/store'),
      ]);
      // The same pieces, in the same order, as PrivateWallet.connect; random bytes stand for the signature.
      const node: any = createAztecNodeClient(AZTEC_WALLET_CONFIG.nodeUrl, (await walletNodeClientOptions(AZTEC_WALLET_CONFIG.rpcMaxBatch, { relay: false })) as any);
      const signature = `0x${Array.from(crypto.getRandomValues(new Uint8Array(65)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
      const stores = await openEncryptedWalletStores(signature, {});
      const simulator = new WASMSimulator();
      const wallet: any = await (EmbeddedWallet as any).create(node, {
        pxe: { store: stores.pxeStore, simulator, proverOrOptions: createEphemeralProver(simulator) },
        walletDb: { store: stores.walletStore },
      });
      const pins = oxidePins()!;
      const { report, ctx } = await zeroPayment({ wallet, node, l1, pins }, (r) => { out.report = { ...r }; });
      out.report = report;

      const host: OxideHost = {
        wallet, node, me: ctx.me, keys: ctx.keys, pins, depositSalts: [7n], pilot: true, privateFeesOffered: false,
        assertCanSend: async () => { throw new Error('This test page never sends.'); },
        assertCanExit: async () => { throw new Error('This test page never sends.'); },
        validAddress: async () => { throw new Error('This test page never sends.'); },
        limitProblem: () => null, feeBalance: async () => 0n, exclusive: (fn) => fn(),
      };
      const pw = getPrivateWallet() as unknown as { oxideHost: () => OxideHost; set(p: object): void };
      pw.oxideHost = () => host;
      pw.set({ phase: 'ready', aztecAddress: ctx.me.toString() });
      startWalletLibraryWith(createWindow); // as components/zk/PrivateWalletPanel.tsx does before this card can be drawn
      setCard(true);
      out.done = true;
    })().catch((e) => {
      out.error = String(e?.stack ?? e).slice(0, 1500);
      out.done = true;
    });
  }, [l1]);

  return (
    <div data-testid="oxide-harness" className="mx-auto max-w-[480px] p-4">
      {card ? <OxideCard /> : <p>Running</p>}
    </div>
  );
}
