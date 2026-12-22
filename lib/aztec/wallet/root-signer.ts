/**
 * lib/aztec/wallet/root-signer.ts: is the signature that opens the private wallet really from the
 * account that is signed in?
 *
 * The keys come from the signature, so a wallet that signs with another of its accounts would open
 * another private wallet, empty, under this person's name. The passkey path always checked this
 * (passkey.ts assertRootOwner); the normal path did not until 22 Dec 2026.
 *
 * Nobody may be locked out of their money by this check, so it refuses only what is certain: a plain
 * 65-byte signature by someone else, for an address known to be a plain key. A smart contract wallet
 * signs with its owner's key (a Safe with one owner also gives 65 bytes), and when the chain cannot be
 * read the wallet opens as before.
 */
import type { WalletTypedData } from './keys';

// The Aztec side imports nothing from messaging (test/unit/sync/aztec-boundary.test.ts), so these few
// rules are written here too; lib/xmtp/wallet-kind.ts holds the chat's version.
const PLAIN_ECDSA = /^0x[0-9a-f]{130}$/i;
/** Chains where the app has an RPC (config/appkit.tsx). */
export const CONTRACT_CHAINS = [1, 8453, 10, 42161, 137, 59144, 324] as const;
/** Real contract code: not empty, and not an EIP-7702 delegation (that account still signs with its key). */
const isContract = (code: string | undefined): boolean => !!code && !/^0x0*$/.test(code) && !/^0xef0100[0-9a-f]{40}$/i.test(code);

export const OTHER_SIGNER_MESSAGE =
  'Your wallet signed with a different account than the one you are signed in with, so your private wallet was not opened. Switch accounts in your wallet and try again.';

export type ReadCode = (chainId: number) => Promise<string | undefined>;
const READ_MS = 4_000;

/** 'key' only when every chain answered and none has a contract there. */
async function accountKind(address: string, read: ReadCode): Promise<'key' | 'contract' | 'unknown'> {
  const timed = (c: number) => {
    let t: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([read(c), new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('timeout')), READ_MS); })]).finally(() => { if (t) clearTimeout(t); });
  };
  const all = await Promise.allSettled(CONTRACT_CHAINS.map(timed));
  if (all.some((r) => r.status === 'fulfilled' && isContract(r.value))) return 'contract';
  return all.every((r) => r.status === 'fulfilled') ? 'key' : 'unknown';
}

const chainReader = (address: string): ReadCode => async (chainId) => {
  const [{ getPublicClient }, { config }] = await Promise.all([import('@wagmi/core'), import('@/config/appkit')]);
  const client = getPublicClient(config as never, { chainId } as never) as { getCode(a: { address: string }): Promise<string | undefined> } | undefined;
  if (!client) throw new Error('no client');
  return client.getCode({ address });
};

export async function assertSignedByAccount(signature: string, evm: string, typedData: WalletTypedData, read: ReadCode = chainReader(evm)): Promise<void> {
  if (!PLAIN_ECDSA.test(signature.trim())) return; // a smart account's signature: only its contract can check it
  let signer: string;
  try {
    const { recoverTypedDataAddress } = await import('viem');
    signer = await recoverTypedDataAddress({ ...(typedData as never as object), signature: signature.trim() as `0x${string}` } as never);
  } catch {
    return; // not recoverable here: as before
  }
  if (signer.toLowerCase() === evm.toLowerCase()) return;
  if ((await accountKind(evm, read)) === 'key') throw new Error(OTHER_SIGNER_MESSAGE);
  console.warn('[private wallet] the signature is not by the account key; opened because the account is, or may be, a smart contract wallet');
}
