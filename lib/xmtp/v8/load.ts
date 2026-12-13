/**
 * lib/xmtp/v8/load.ts — loads browser SDK 8 only in a build for our own XMTP backend (phase M3).
 *
 * next.config.js always defines NEXT_PUBLIC_XMTP_SELF_HOSTED as 'true' or 'false'. Webpack folds the
 * condition below at build time, so in today's build (switch off) the import is dead code and SDK 8,
 * with its WebAssembly and workers, never reaches the bundle. Only a build with the switch on and a
 * backend URL loads it.
 */
import { xmtpNetwork, type XmtpNetwork } from '../backend';
import { V8NotEnabledError, type V8Sdk } from './client';

export async function loadV8Sdk(network: XmtpNetwork = xmtpNetwork()): Promise<V8Sdk> {
  if (process.env.NEXT_PUBLIC_XMTP_SELF_HOSTED === 'true') {
    if (network.kind !== 'self-hosted') {
      throw new V8NotEnabledError('NEXT_PUBLIC_XMTP_SELF_HOSTED is on but no backend URL is configured.');
    }
    const mod = await import('@xmtp/browser-sdk-v8');
    return mod as unknown as V8Sdk;
  }
  throw new V8NotEnabledError('This build uses the XMTP Labs network (SDK 5.2.0).');
}
