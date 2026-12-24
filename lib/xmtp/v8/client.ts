/**
 * lib/xmtp/v8/client.ts — the SDK 8 client for our own XMTP backend (phase M3), off by default.
 *
 * Used only when the build sets NEXT_PUBLIC_XMTP_SELF_HOSTED=true and NEXT_PUBLIC_XMTP_BACKEND_URL
 * (lib/xmtp/backend.ts). The 5.2.0 client (lib/xmtp/client.ts) is untouched: the two networks do not
 * interoperate, so the switch is per build, never per person.
 *
 * The SDK is passed in (`sdk`) instead of imported here. That keeps @xmtp/browser-sdk-v8 and its
 * WebAssembly out of the bundle until the loader that wires it into the chat lands (M3, next step in
 * docs/plan/RELEVO_ESTADO.md), and lets the tests run without WebAssembly.
 *
 * Known limit, stated in the plan (R3): SDK 8 does not encrypt the browser database. Nothing here
 * claims encryption at rest for the XMTP store.
 */
import type { Client, ClientOptions, Signer } from '@xmtp/browser-sdk-v8';
import { xmtpNetwork, type XmtpNetwork } from '../backend';
import { TokenCredentialSource } from './credentials';

export class V8NotEnabledError extends Error {}
/** The server that answered is not the one this build is for. */
export class V8WrongServerError extends Error {}

/**
 * SDK 5.2 derives an account's inbox id with nonce 1; SDK 8 with 0 unless told otherwise. Without this
 * every person would get another inbox id: the G7 proofs that name it (lib/aztec/peer-binding.ts) would
 * stop matching, and the history could not be imported, because an archive belongs to one inbox.
 * test/unit/xmtp/inbox-id.test.ts compares the two SDKs. Never change it once anyone has registered.
 */
export const INBOX_NONCE = 1n;

/** The part of the SDK module this file uses. */
export interface V8Sdk {
  Client: { create(signer: Signer, options: ClientOptions): Promise<Client> };
}

/**
 * One local database per account and per backend, named after the server's own identifier and never after
 * its address. The SDK makes the label a folder name, so it is one path segment of letters, digits and `-`.
 */
export function storageLabel(address: string, serverId: string): string {
  const a = address.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(a)) throw new V8NotEnabledError('An account address is required for the XMTP store.');
  return `hl-xmtp8-${serverId.toLowerCase().replace(/[^0-9a-z]+/g, '-')}-${a}`;
}

export function v8ClientOptions(
  network: XmtpNetwork,
  address: string,
  credentials: TokenCredentialSource,
  appVersion: string,
): ClientOptions {
  if (network.kind !== 'self-hosted') {
    throw new V8NotEnabledError('SDK 8 talks only to our own backend; this build uses the XMTP Labs network.');
  }
  return {
    backend: { url: network.url, appVersion, credentials },
    storage: { location: 'default', label: storageLabel(address, network.serverId) },
    registration: { nonce: INBOX_NONCE },
  };
}

export interface CreateV8ClientArgs {
  sdk: V8Sdk;
  signer: Signer;
  address: string;
  appVersion?: string;
  network?: XmtpNetwork;
  credentials?: TokenCredentialSource;
}

/** Creates (or reopens) the person's SDK 8 client against our backend. Throws V8NotEnabledError when off. */
export async function createV8Client(args: CreateV8ClientArgs): Promise<{ client: Client; credentials: TokenCredentialSource }> {
  const network = args.network ?? xmtpNetwork();
  const credentials = args.credentials ?? new TokenCredentialSource();
  const options = v8ClientOptions(network, args.address, credentials, args.appVersion ?? 'ledgerchat-web');
  const client = await args.sdk.Client.create(args.signer, options);
  // A production build pointed at the test server (or the reverse) stops here, before anything is sent.
  const answered = client.serverConfiguration?.identifier;
  if (network.kind === 'self-hosted' && answered !== network.serverId) {
    await client.end().catch(() => undefined);
    throw new V8WrongServerError(`The XMTP backend calls itself "${answered ?? 'nothing'}", not "${network.serverId}".`);
  }
  return { client, credentials };
}
