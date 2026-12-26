/// <reference lib="webworker" />
/** Proof of work for G8 HumanGate, off the main thread (lib/g8/humanGatePow.ts). */
import { HG_POW_MAX_ATTEMPTS } from '@/lib/g8/humanGateMath';
import { tryPow } from '@/lib/g8/humanGatePow';

self.onmessage = (e: MessageEvent<{ seedHex: string; difficulty: number }>) => {
  const nonce = tryPow(e.data.seedHex, e.data.difficulty, 0, HG_POW_MAX_ATTEMPTS);
  (self as unknown as Worker).postMessage(nonce === null ? { error: 'exhausted' } : { nonce });
};
