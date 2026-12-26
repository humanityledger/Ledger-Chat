/**
 * L04, L05, L06, L07, L08, L09, L10, L34 (prompt "100 errores nuevos", 18 Dec 2026): when the PeerJS
 * connection is built again, and what a call that never starts leaves behind.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import {
  PEER_INIT_RETRY_MS,
  afterWait,
  destroyPeerOnPurpose,
  destroyedOnPurpose,
  peerInitRetryDelay,
  peerNeedsRebuild,
  reinitOnError,
  signallingRetryMs,
  wantedIcePolicy,
} from '@/lib/calls/peer-lifecycle';
import { iceConfigFor } from '@/lib/calls/media';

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
    expect(chat).toMatch(/if \(!destroyed && !destroyedOnPurpose\(peer\)\) comeBack\(\);/);
  });
  it('L06: unavailable-id during a call does not rebuild', () => {
    expect(chat).toMatch(/if \(!reinitOnError\(err\.type, callStateRef\.current\) && carriesCall\) return;/);
  });
  it('L07: a failed load is retried', () => {
    expect(chat).toMatch(/\}\)\.catch\(\(err\) => \{\n.*\n\s+\/\/ L07:/);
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

describe('coming back to the signalling server (26 Dec 2026)', () => {
  it('a hundred thousand people do not come back in the same second', () => {
    const back = Array.from({ length: 100_000 }, () => signallingRetryMs({ losses: 1 }));
    const perSecond = new Map<number, number>();
    for (const ms of back) perSecond.set(Math.floor(ms / 1000), (perSecond.get(Math.floor(ms / 1000)) ?? 0) + 1);
    expect(Math.max(...perSecond.values())).toBeLessThan(8_000);
    expect(Math.max(...back)).toBeLessThan(16_000);
  });
  it('tries get rarer, and never stop', () => {
    const middle = [1, 2, 3, 4, 50].map((losses) => signallingRetryMs({ losses }, () => 0.5));
    expect(middle).toEqual([8_000, 15_000, 30_000, 60_000, 60_000]);
  });
  it('a phone that changed network comes back at once, three times', () => {
    expect(signallingRetryMs({ losses: 1, ownNetwork: true }, () => 1)).toBe(1_000);
    expect(signallingRetryMs({ losses: 3, ownNetwork: true }, () => 0)).toBe(300);
    expect(signallingRetryMs({ losses: 4, ownNetwork: true }, () => 0.5)).toBe(60_000);
  });
  it('without a network it waits for one, and a minute at most', () => {
    vi.useFakeTimers();
    try {
      let online = () => {}; let left = 0; let ran = 0;
      const env = { onLine: false, on: (f: () => void) => { online = f; return () => { left += 1; }; }, random: () => 0 };
      afterWait(1_000, () => { ran += 1; }, env);
      vi.advanceTimersByTime(5_000); expect(ran).toBe(0);
      online(); vi.advanceTimersByTime(300); expect([ran, left]).toEqual([1, 1]);
      vi.advanceTimersByTime(120_000); expect(ran).toBe(1);
      afterWait(1_000, () => { ran += 1; }, env); vi.advanceTimersByTime(60_000); expect(ran).toBe(2);
      const stop = afterWait(1_000, () => { ran += 1; }, { ...env, onLine: true }); stop(); vi.advanceTimersByTime(9_000); expect(ran).toBe(2);
    } finally { vi.useRealTimers(); }
  });
});

describe('relay credentials are asked for once while they are good (26 Dec 2026)', () => {
  it('a lost socket does not ask again; another account, or an hour later, does', async () => {
    let asked = 0; let at = 1_000_000;
    const answer = (own: boolean) => (async () => { asked += 1; return { ok: true, json: async () => (own ? { iceServers: [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'p' }], ttl: 21_600 } : { iceServers: [] }) }; }) as unknown as typeof fetch;
    const now = () => at;
    const a = await iceConfigFor('0xa', answer(true), now);
    expect([asked, a.own]).toEqual([1, true]);
    at += 60_000;
    const again = await iceConfigFor('0xa', answer(true), now);
    expect([asked, again.refreshInMs]).toEqual([1, a.refreshInMs - 60_000]);
    await iceConfigFor('0xb', answer(true), now); expect(asked).toBe(2);
    at += 21_600_000; await iceConfigFor('0xb', answer(false), now); expect(asked).toBe(3);
    await iceConfigFor('0xb', answer(true), now); expect(asked, 'an answer without a relay is not kept').toBe(4);
  });
});
