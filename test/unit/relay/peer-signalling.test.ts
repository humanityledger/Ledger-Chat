/**
 * Ledger Relay carries call set-up when it is switched on (lib/calls/media.ts, peerServerOptions):
 * PeerJS connects to the organisation's relay at /peerjs/peerjs instead of the public cloud.
 */
import { describe, expect, it } from 'vitest';
import { peerServerOptions } from '@/lib/calls/media';

describe('call signalling through Ledger Relay', () => {
  it('uses the first organisation relay when the relay is switched on', () => {
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.example.org, https://b.example.org' }))
      .toEqual({ host: 'relay.example.org', port: 443, path: '/peerjs/', key: 'peerjs', secure: true });
  });

  it('keeps the public service when the relay is off or not https', () => {
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.example.org' })).toEqual({});
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'http://relay.example.org' })).toEqual({});
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAY: '1' })).toEqual({});
  });

  it('a PeerServer set explicitly still wins', () => {
    expect(peerServerOptions({ NEXT_PUBLIC_PEERJS_HOST: 'peer.ledgerchat.org', NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.example.org' }))
      .toEqual({ host: 'peer.ledgerchat.org', port: 443, path: '/', secure: true });
  });
});

describe('falling back when the relay does not answer', () => {
  const relay = { host: 'relay.example.org', port: 443, path: '/peerjs/', key: 'peerjs', secure: true };
  it('keeps the relay when /health answers ok', async () => {
    const { pickPeerServer } = await import('@/lib/calls/media');
    const f = (async () => new Response('{"ok":true}', { status: 200 })) as unknown as typeof fetch;
    expect(await pickPeerServer(relay, f)).toEqual(relay);
  });
  /** A network where the relay and our own site answer after so many ms, or never (null). */
  const net = (relayMs: number | null, siteMs: number | null) => ((url: string, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    const ms = String(url).endsWith('/health') ? relayMs : siteMs;
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    if (ms !== null) setTimeout(() => resolve(new Response('{"ok":true}', { status: 200 })), ms);
  })) as unknown as typeof fetch;
  it('a weak signal is not a relay that is down: both people stay on the same server (24 Dec 2026)', async () => {
    const { pickPeerServer } = await import('@/lib/calls/media');
    expect(await pickPeerServer(relay, net(90, 10), 40, 200)).toEqual(relay); // slow relay answer
    expect(await pickPeerServer(relay, net(null, null), 40, 200)).toEqual(relay); // no network at all
    expect(await pickPeerServer(relay, (async () => { throw new Error('offline'); }) as unknown as typeof fetch, 40, 200)).toEqual(relay);
  });
  it('a relay that is really down: our site answers and the relay never does', async () => {
    const { pickPeerServer } = await import('@/lib/calls/media');
    expect(await pickPeerServer(relay, net(null, 10), 40, 80)).toEqual({});
  });
  it('goes back when the relay answers again, and asks nothing when there is no relay to go back to', async () => {
    const { relayIsBack } = await import('@/lib/calls/media');
    expect(await relayIsBack({}, relay, net(5, 5))).toBe(true);
    expect(await relayIsBack({}, relay, (async () => new Response('down', { status: 502 })) as unknown as typeof fetch)).toBe(false);
    const never = (async () => { throw new Error('not called'); }) as unknown as typeof fetch;
    expect(await relayIsBack(relay, relay, never)).toBe(false);
    expect(await relayIsBack({}, {}, never)).toBe(false);
  });
  it('uses the public cloud when /health fails or is another site', async () => {
    const { pickPeerServer } = await import('@/lib/calls/media');
    expect(await pickPeerServer(relay, (async () => new Response('down', { status: 502 })) as unknown as typeof fetch)).toEqual({});
    expect(await pickPeerServer(relay, (async () => new Response('<html>Ledger Chat</html>', { status: 200 })) as unknown as typeof fetch)).toEqual({});
  });
  it('leaves any other PeerServer alone', async () => {
    const { pickPeerServer } = await import('@/lib/calls/media');
    const own = { host: 'peer.ledgerchat.org', port: 443, path: '/', secure: true };
    expect(await pickPeerServer(own, (async () => { throw new Error('not called'); }) as unknown as typeof fetch)).toEqual(own);
    expect(await pickPeerServer({})).toEqual({});
  });
});
