/**
 * A call that started ringing while Ledger Chat was closed rings when the chat opens
 * (lib/calls/pending-offer.ts), through the same function as the live stream.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { MIN_RING_MS, OFFER_FRESH_MS, RING_MS, pendingCallOffer, ringWindowMs } from '@/lib/calls/pending-offer';

const NOW = 1_800_000_000_000;
const m = (content: string, agoMs: number, fromPeer = true, id = content + agoMs) => ({ id, content, sentAtMs: NOW - agoMs, fromPeer });

describe('pendingCallOffer', () => {
  it('rings for a fresh offer from the other person', () => {
    const offer = m('__CALL_OFFER__:peer1:video', 8_000);
    expect(pendingCallOffer([m('hola', 60_000), offer], NOW)).toBe(offer);
  });

  it('does not ring once the call is over or taken', () => {
    const offer = m('__CALL_OFFER__:peer1:audio', 20_000);
    expect(pendingCallOffer([offer, m('__CALL_HANGUP__', 10_000)], NOW)).toBeNull();
    expect(pendingCallOffer([offer, m('__CALL_DECLINE__', 10_000, false)], NOW)).toBeNull();
    // Answered on our other device: same inbox, so not from the peer.
    expect(pendingCallOffer([offer, m('__CALL_ANSWER__:me', 5_000, false)], NOW)).toBeNull();
  });

  it('ignores our own offers and offers older than the caller rings', () => {
    expect(pendingCallOffer([m('__CALL_OFFER__:me:audio', 5_000, false)], NOW)).toBeNull();
    expect(pendingCallOffer([m('__CALL_OFFER__:peer1:audio', OFFER_FRESH_MS + 1)], NOW)).toBeNull();
  });

  it('accepts an offer stamped a little in the future (clock skew), not one far ahead', () => {
    expect(pendingCallOffer([m('__CALL_OFFER__:peer1:audio', -30_000)], NOW)).not.toBeNull();
    expect(pendingCallOffer([m('__CALL_OFFER__:peer1:audio', -10 * 60_000)], NOW)).toBeNull();
  });

  it('text after the offer does not hide it; bad timestamps are ignored', () => {
    const offer = m('__CALL_OFFER__:peer1:audio', 9_000);
    expect(pendingCallOffer([offer, m('are you there?', 2_000)], NOW)).toBe(offer);
    expect(pendingCallOffer([{ id: 'x', content: '__CALL_OFFER__:p:audio', sentAtMs: Number.NaN, fromPeer: true }], NOW)).toBeNull();
    expect(pendingCallOffer([], NOW)).toBeNull();
  });
});

describe('ringWindowMs', () => {
  it('rings 35 s for a new offer and never past the caller', () => {
    expect(ringWindowMs(0)).toBe(RING_MS);
    expect(ringWindowMs(30_000)).toBe(OFFER_FRESH_MS - 30_000);
    expect(ringWindowMs(44_000)).toBe(MIN_RING_MS);
    expect(ringWindowMs(-20_000)).toBe(RING_MS);
  });
});

describe('the chat uses it on both paths', () => {
  const src = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('the live stream and the poll ring through ringForOffer', () => {
    expect(src).toMatch(/const ringForOffer = \(content: string, msgConvPeer: string, sentAtNs: number, msgId: string \| undefined\) => \{/);
    expect(src).toContain('ringForOffer(content, msgConvPeer, sentAtNs, msg.id);');
    expect(src).toContain('ringForOffer(pending.content, pLower, pending.sentAtMs, pending.id || undefined);');
    expect(src).toContain('isFreshOffer(callAge)');
    expect(src).toContain('ringWindowMs(callAge)');
  });
});
