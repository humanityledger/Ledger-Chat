/**
 * The film's stand-in for lib/aztec/wallet/useAztecWallet.ts: the same return shape, with the wallet's
 * snapshot set by the film's script (src/harness.tsx) instead of the PXE. Every component that reads it
 * is the real one.
 */
import { useEffect, useState } from 'react';

type Snap = any;
const listeners = new Set<(s: Snap) => void>();
let snap: Snap = { phase: 'idle', balances: [], activity: [], busy: false };

export const filmWallet = {
  get: () => snap,
  set(p: Partial<Snap>) {
    snap = { ...snap, ...p };
    for (const l of listeners) l(snap);
  },
  send: null as null | ((token: string, amount: string, to: string) => Promise<any>),
};
(window as any).__filmWallet = filmWallet;

const wallet = {
  get state() { return snap; },
  send: (token: string, amount: string, to: string) => filmWallet.send!(token, amount, to),
  refresh: async () => {},
  refreshFeeJuice: async () => {},
  shield: async () => {},
  unshield: async () => {},
  addSender: async () => {},
  // A tester's account issues nothing (only the token's admin does): as client.ts answers for them.
  issuableTokens: () => [] as string[],
  issue: async () => {}, faucet: async () => {}, deployHlcTestToken: async () => {}, firstPaymentWithNewToken: async () => {},
  subscribe: (l: (s: Snap) => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function useAztecWallet(_sessionAddress: string) {
  const [s, set] = useState<Snap>(snap);
  useEffect(() => {
    listeners.add(set);
    set(snap);
    return () => { listeners.delete(set); };
  }, []);
  return {
    state: s, wallet, open: async () => {}, openWithPasskey: async () => {}, enrollPasskey: async () => {},
    walletConnected: true, sameAccount: true, linkedComputer: false, passkeyAccount: false,
  };
}
export default useAztecWallet;
