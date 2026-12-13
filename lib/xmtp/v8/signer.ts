/**
 * lib/xmtp/v8/signer.ts — the XMTP signer for browser SDK 8 (phase M3, docs/xmtp/SELF_HOSTED_MIGRATION.md).
 *
 * SDK 8 asks for an object with identity(), kind() and sign({ text }) (types in @xmtp/browser-sdk-v8,
 * public-values.gen.d.ts). It is built from the same wagmi/viem signer and the same EOA/SCW detection the
 * 5.2.0 client uses (lib/xmtp/wallet-kind.ts), so a person keeps one Ethereum identity on both networks.
 *
 * Only types are imported from the SDK: nothing here pulls the SDK into the bundle.
 */
import type { PublicIdentity, Signature, Signer, SignerKind, SigningRequest } from '@xmtp/browser-sdk-v8';
import type { WalletKind } from '../wallet-kind';

/** The part of a wagmi/viem wallet the signer needs. */
export interface EthereumWallet {
  getAddress(): Promise<string>;
  signMessage(message: string): Promise<string>;
}

export class SignerConfigError extends Error {}

/** A 0x-prefixed hex string to bytes; refuses anything else instead of guessing. */
export function hexToBytes(hex: string): Uint8Array {
  const h = hex.trim();
  if (!/^0x([0-9a-f]{2})*$/i.test(h)) throw new SignerConfigError('The wallet returned a signature that is not hex.');
  const out = new Uint8Array((h.length - 2) / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 + i * 2, 4 + i * 2), 16);
  return out;
}

export function signerKindFor(kind: WalletKind): SignerKind {
  return kind.type === 'SCW' ? { kind: 'scw', chainId: BigInt(kind.chainId) } : { kind: 'eoa' };
}

/**
 * Builds the SDK 8 signer. The identifier is the address in lower case: the same string for every device
 * and both networks, so the inbox id it derives does not depend on how a wallet happens to case it.
 */
export function buildV8Signer(wallet: EthereumWallet, kind: WalletKind): Signer {
  let address: string | null = null;
  const addr = async (): Promise<string> => {
    if (address) return address;
    const a = String(await wallet.getAddress()).trim().toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(a)) throw new SignerConfigError('The wallet has no Ethereum address.');
    address = a;
    return a;
  };
  return {
    async identity(): Promise<PublicIdentity> {
      return { identifier: await addr(), kind: 'ethereum' };
    },
    async kind(): Promise<SignerKind> {
      return signerKindFor(kind);
    },
    async sign(request: SigningRequest): Promise<Signature> {
      if (!request || typeof request.text !== 'string') throw new SignerConfigError('XMTP asked to sign something that is not text.');
      const bytes = hexToBytes(await wallet.signMessage(request.text));
      if (kind.type === 'SCW') return { kind: 'scw', bytes, address: await addr(), chainId: BigInt(kind.chainId) };
      if (bytes.length !== 65) throw new SignerConfigError(`An EOA signature has 65 bytes; the wallet returned ${bytes.length}.`);
      return { kind: 'ecdsa', value: bytes };
    },
  };
}
