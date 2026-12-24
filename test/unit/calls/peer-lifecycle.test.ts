/**
 * L04, L05, L06, L07, L08, L09, L10, L34 (prompt "100 errores nuevos", 18 Dec 2026): when the PeerJS
 * connection is built again, and what a call that never starts leaves behind.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  PEER_INIT_RETRY_MS,
  destroyPeerOnPurpose,
  destroyedOnPurpose,
  peerInitRetryDelay,
  peerNeedsRebuild,
  reinitOnError,
  wantedIcePolicy,
} from '@/lib/calls/peer-lifecycle';

describe('"Hide my IP address" (L04)', () => {
  it('maps the setting to an ICE policy', () => {
    expect(wantedIcePolicy(true)).toBe('relay');
    expect(wantedIcePolicy(false)).toBe('all');
    expect(wantedIcePolicy(undefined)).toBe('all');
  });
  it('a change made during a call is applied when the call ends', () => {
    // During the call: never rebuilt (it would cut the call).
    expect(peerNeedsRebuild({ want: 'relay', built: 'all', callState: 'active', hasPeer: true })).toBe(false);
    // Back to idle, still built with 'all': rebuilt. The old rule had already forgotten the change.
    expect(peerNeedsRebuild({ want: 'relay', built: 'all', callState: 'idle', hasPeer: true })).toBe(true);
    expect(peerNeedsRebuild({ want: 'relay', built: 'relay', callState: 'idle', hasPeer: true })).toBe(false);
    expect(peerNeedsRebuild({ want: 'relay', built: null, callState: 'idle', hasPeer: false })).toBe(false);
  });
});

describe('errors that rebuild PeerJS (L06)', () => {
  it('never during a call', () => {
    for (const t of ['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed']) {
      expect(reinitOnError(t, 'active')).toBe(false);
      expect(reinitOnError(t, 'ringing')).toBe(false);
      expect(reinitOnError(t, 'idle')).toBe(true);
    }
    expect(reinitOnError('peer-unavailable', 'idle')).toBe(false);
  });
});

describe('loading PeerJS again (L07)', () => {
  it('waits 1 s, 5 s, then 30 s', () => {
    expect([1, 2, 3, 4, 10].map(peerInitRetryDelay)).toEqual([1000, 5000, 30000, 30000, 30000]);
    expect(PEER_INIT_RETRY_MS).toHaveLength(3);
  });
});

describe('a destroy of our own (L05)', () => {
  it('marks the peer before destroying it, so its close event does not rebuild again', () => {
    let closedOnPurpose: boolean | null = null;
    const peer: any = { destroy() { closedOnPurpose = destroyedOnPurpose(peer); } };
    destroyPeerOnPurpose(peer);
    expect(closedOnPurpose).toBe(true);
    expect(destroyedOnPurpose({})).toBe(false);
    expect(() => destroyPeerOnPurpose(null)).not.toThrow();
  });
});

describe('the chat wiring', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('L04: the peer remembers its policy and is rebuilt when a call ends', () => {
    expect(chat).toMatch(/const icePolicy = wantedIcePolicy\(ipMaskingWantedRef\.current\);/);
    expect(chat).toMatch(/iceTransportPolicy: icePolicy as RTCIceTransportPolicy,/);
    expect(chat).toMatch(/\}, \[ipMaskingOn, callState\]\);/);
    expect(chat).not.toMatch(/ipMaskingPrevRef/);
  });
  it('L05: the close of our own destroy does not rebuild', () => {
    expect(chat).toMatch(/if \(!destroyed && !destroyedOnPurpose\(peer\)\) schedulePeerReinit\(2000\);/);
  });
  it('L06: unavailable-id during a call does not rebuild', () => {
    expect(chat).toMatch(/if \(!reinitOnError\(err\.type, callStateRef\.current\)\) return;/);
  });
  it('L07: a failed load is retried', () => {
    expect(chat).toMatch(/\}\)\.catch\(\(err\) => \{\n\s+\/\/ L07:/);
  });
  it('L08: a call that does not start forgets its person', () => {
    expect((chat.match(/\/\/ L08:/g) || []).length).toBeGreaterThanOrEqual(2);
  });
  it('B02: one call at a time', () => {
    expect(chat).toMatch(/const startCall = async \(type: 'audio' \| 'video', targetPeerOverride\?: string\) => \{\n(?:\s*\/\/.*\n)*\s+if \(callStateRef\.current !== 'idle' \|\| callPreparingRef\.current\) return;/);
  });
  it('L09, L10: answering that fails ends the call and tells the caller', () => {
    expect((chat.match(/\/\/ L10:/g) || []).length).toBe(1);
    expect(chat).toMatch(/\/\/ L09:[\s\S]{0,600}performEndCallRef\.current\(\);/);
  });
  it('L34: a peer built for another account is destroyed', () => {
    expect(chat).toMatch(/if \(peerBuiltForRef\.current === address\.toLowerCase\(\)\) return;/);
  });
});
