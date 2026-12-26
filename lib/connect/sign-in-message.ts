/**
 * lib/connect/sign-in-message.ts: the sentence a person signs to enter (EIP-4361).
 *
 * Until 26 Dec 2026 the `siwe` package wrote it in the browser, and with it came the whole of `ethers` (209 KB), before the sign-in page
 * answered. viem, which the page has anyway, writes the same text: test/unit/connect/sign-in-message.test.ts compares them letter by letter,
 * and reads it as the server does (app/api/siwe/verify/route.ts, still with `siwe`).
 */
import { createSiweMessage } from 'viem/siwe';

export interface SignInFields { domain: string; address: string; uri: string; nonce: string; issuedAt: string; chainId?: number; /** The person's post-quantum key, when it is named (lib/g8/passkeyAccount.ts). */ resources?: string[] }

export const signInMessage = ({ domain, address, uri, nonce, issuedAt, chainId = 1, resources }: SignInFields): string =>
  createSiweMessage({ domain, address: address as `0x${string}`, statement: 'Sign in to Ledger Chat.', uri, version: '1', chainId, nonce, issuedAt: new Date(issuedAt), ...(resources?.length ? { resources } : {}) });
