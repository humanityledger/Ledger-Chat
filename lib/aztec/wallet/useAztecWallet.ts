'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAccount, useSignTypedData } from 'wagmi';
import { getPrivateWallet, type WalletSnapshot } from './client';
import type { WalletTypedData } from './keys';
import { useWalletStore } from '@/lib/store/wallet-store';
import { getSelfLink, remoteSign } from '@/lib/link/channel';
import { withSignTimeout } from '@/lib/auth/sign-timeout';
import { isPasskeySession, signTypedDataWithPasskey } from '@/lib/g8/passkeyAccount';

/**
 * A wallet that never answers (its popup closed without Sign or Cancel, two wallet extensions
 * competing for the page, a WalletConnect relay drop) used to leave the private wallet on
 * "Waiting for your wallet signature" forever. After this long it stops with a clear error and
 * the Open button works again.
 */
const SIGN_WAIT_MS = 120_000;

/**
 * React binding for the private payments wallet.
 *
 * `sessionAddress` is the Ethereum address the person is signed in with. The
 * wallet keys are derived from a signature by that same address.
 * Supports both Wagmi-connected wallets (MetaMask / WalletConnect) and native
 * sovereign in-memory local wallets (useWalletStore).
 */
export function useAztecWallet(sessionAddress: string) {
  const [state, setState] = useState<WalletSnapshot>(() =>
    typeof window === 'undefined'
      ? { phase: 'idle', balances: [], activity: [], busy: false }
      : getPrivateWallet().state,
  );
  const { address: connected, isConnected } = useAccount();
  const { signTypedDataAsync } = useSignTypedData();

  useEffect(() => getPrivateWallet().subscribe(setState), []);

  const localStoreAddr = useWalletStore(s => s.address);
  const isLocalConnected = !!localStoreAddr && !!sessionAddress && localStoreAddr.toLowerCase() === sessionAddress.toLowerCase();

  // A wallet connected with another address only funds the account (lib/g8/passkeySession.ts):
  // the linked phone or the passkey still signs for it.
  const connectedIsAccount = !!connected && !!sessionAddress && connected.toLowerCase() === sessionAddress.toLowerCase();
  const linkedComputer = typeof window !== 'undefined' && !connectedIsAccount && !!sessionAddress && !!getSelfLink(sessionAddress);
  // A G8 passkey account (no browser wallet): the passkey is the account's signer (lib/g8/passkeyAccount.ts).
  const passkeyAccount = typeof window !== 'undefined' && !connectedIsAccount && !!sessionAddress && isPasskeySession(sessionAddress);
  const sameAccount =
    (!!sessionAddress && !!connected && connected.toLowerCase() === sessionAddress.toLowerCase()) || isLocalConnected || linkedComputer || passkeyAccount;

  /** The account's signer: the connected wallet, the in-memory wallet, or the linked phone. */
  const resolveSigner = useCallback(async (): Promise<{ activeAddress: string; sign: (td: WalletTypedData) => Promise<string> }> => {
    let activeAddress: string | null = null;
    let signFn: (td: WalletTypedData) => Promise<string>;
    // The phone or the passkey signs: they have their own wait, no timeout here.
    let remote = false;

    // Priority 1: External Wagmi wallet
    if (isConnected && connected && connected.toLowerCase() === sessionAddress.toLowerCase()) {
      activeAddress = connected;
      signFn = async (td) => {
        return await signTypedDataAsync({
          domain: td.domain,
          types: td.types as unknown as Record<string, { name: string; type: string }[]>,
          primaryType: td.primaryType,
          message: td.message as unknown as Record<string, unknown>,
        });
      };
    } else {
      // Priority 2: Sovereign in-memory local wallet
      const localWallet = await useWalletStore.getState().getConnectedWallet();
      if (localWallet && localWallet.address.toLowerCase() === sessionAddress.toLowerCase()) {
        activeAddress = localWallet.address;
        signFn = async (td) => {
          return await (localWallet as any).signTypedData(td.domain, td.types, td.message);
        };
      }
    }

    // Priority 2b: a G8 passkey account signs with its passkey-derived key after Face ID / Touch ID.
    // Only for an account signed in with a passkey; a browser wallet above always wins. Key
    // derivation in the private wallet is unchanged (same typed data, deterministic signature).
    if (!activeAddress && sessionAddress && isPasskeySession(sessionAddress)) {
      activeAddress = sessionAddress;
      remote = true;
      signFn = async (td) => signTypedDataWithPasskey(sessionAddress, td as any);
    }

    // Priority 3: a computer linked by QR asks its phone, which shows the request and signs on approval.
    // The signed message is the same one a wallet would sign here (key derivation is unchanged).
    if (!activeAddress && sessionAddress && getSelfLink(sessionAddress)) {
      activeAddress = sessionAddress;
      remote = true;
      signFn = async (td) => remoteSign({ kind: 'aztec', typedData: td as any }, { wallet: sessionAddress });
    }

    if (!activeAddress || !signFn!) {
      if (!isConnected && !isLocalConnected) {
        throw new Error('Connect the wallet you signed in with to open your private wallet.');
      }
      throw new Error('The connected wallet is not the account you are signed in with. Switch accounts in your wallet and try again.');
    }

    return { activeAddress, sign: async (td: WalletTypedData) => {
      try {
        return remote ? await signFn(td) : await withSignTimeout(signFn(td), SIGN_WAIT_MS);
      } catch (err: any) {
        const msg = String(err?.shortMessage || err?.message || err || '');
        if (/signature request expired/i.test(msg)) {
          throw new Error('Your wallet did not answer. Open your wallet extension: if a signature request is waiting there, sign it; if not, tap Open private wallet again. If several wallet extensions are installed, keep only the one you signed in with enabled for this site.');
        }
        if (/user (rejected|denied)|rejected the request|denied message signature/i.test(msg)) throw err;
        console.error('[ZkWallet] signTypedData failed:', err);
        throw new Error(
          `Your wallet could not sign the request${msg ? `: ${msg}` : '.'} Unlock it, update it if it is old, and try again. Hardware wallets need typed-data signing enabled.`,
        );
      }
    } };
  }, [connected, isConnected, sessionAddress, isLocalConnected, signTypedDataAsync]);

  const open = useCallback(async () => {
    const { activeAddress, sign } = await resolveSigner();
    await getPrivateWallet().connect(activeAddress, sign);
  }, [resolveSigner]);

  /** Opens the wallet with an enrolled passkey: no Ethereum wallet needed (lib/aztec/wallet/passkey.ts). */
  const openWithPasskey = useCallback(async () => {
    if (!sessionAddress) throw new Error('Sign in first.');
    await getPrivateWallet().connectWithPasskey(sessionAddress);
  }, [sessionAddress]);

  /** Enrols a passkey for the open account; the wallet signs once more to confirm the account. */
  const enrollPasskey = useCallback(async (label: string) => {
    const { sign } = await resolveSigner();
    return getPrivateWallet().enrollPasskey(sign, label);
  }, [resolveSigner]);

  return {
    state,
    wallet: typeof window === 'undefined' ? null : getPrivateWallet(),
    open,
    openWithPasskey,
    enrollPasskey,
    walletConnected: isConnected || isLocalConnected || linkedComputer || passkeyAccount,
    sameAccount,
    /** A computer linked to the phone by QR: it reads everything, and the phone approves each signature. */
    linkedComputer,
  };
}
