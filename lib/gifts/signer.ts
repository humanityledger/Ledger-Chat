'use client';
/**
 * lib/gifts/signer.ts: who signs in this browser. A passkey account signs with its passkey (Face ID or fingerprint,
 * lib/g8/passkeyAccount.ts); an account that entered with an Ethereum wallet, with that wallet. No key is kept here.
 */
import { useMemo } from 'react';
import { useAccount, useSignTypedData, useSwitchChain } from 'wagmi';
import { getAddress, isAddress, type Address, type Hex } from 'viem';
import { activePasskeyAccount } from '@/lib/g8/passkeySession';
import { giftsConfig } from './config';
import type { GiftSigner, TypedData } from './client';

let forTests: GiftSigner | null = null;
/** For the harness of the end-to-end tests only (NEXT_PUBLIC_E2E_HARNESS). */
export function signerForTests(s: GiftSigner | null): void { if (process.env.NEXT_PUBLIC_E2E_HARNESS === '1') forTests = s; }

export function useGiftSigner(account: string | null | undefined): GiftSigner | null {
  const { address } = useAccount(), { signTypedDataAsync } = useSignTypedData(), { switchChainAsync } = useSwitchChain();
  return useMemo(() => {
    if (forTests) return forTests;
    const me = account && isAddress(account, { strict: false }) ? getAddress(account) : null, passkey = activePasskeyAccount();
    if (me && passkey === me.toLowerCase()) return { address: me, sign: async (td: TypedData) => (await import('@/lib/g8/passkeyAccount')).signTypedDataWithPasskey(me, td as never) as Promise<Hex> };
    // The first edition costs nothing and is on no chain: the session says who gives it, and nothing is signed
    if (me && giftsConfig()?.free) return { address: me, sign: () => Promise.reject(new Error('Nothing to sign')) };
    if (!address || (me && address.toLowerCase() !== me.toLowerCase())) return null;
    return { address: address as Address, sign: async (td: TypedData) => {
      const chainId = giftsConfig()?.chainId; if (chainId) await switchChainAsync({ chainId }).catch(() => { /* some wallets sign for any network; the others will say no below */ });
      return signTypedDataAsync(td as never);
    } };
  }, [account, address, signTypedDataAsync, switchChainAsync]);
}

/** The account of this session, as the app keeps it (lib/g8/passkeySession.ts), or null signed out. */
export function myAccount(): Address | null {
  if (forTests) return forTests.address;
  try { const w = (JSON.parse(localStorage.getItem('system_session_v2') ?? 'null') as { wallet?: unknown } | null)?.wallet; return typeof w === 'string' && isAddress(w, { strict: false }) ? getAddress(w) : null; } catch { return null; }
}
