/**
 * The HTTP side of Oxide's enclaves (lib/aztec/oxide/fleet.ts): Oxide's framing and envelopes, and a host
 * that cannot pass its own words off as the enclave's.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { base64ToBytes, utf8 } from '@/lib/aztec/oxide/bytes';
import { MAX_MESSAGE_BYTES, TEE_HEADER, frame, httpFleet, unframe } from '@/lib/aztec/oxide/fleet';

const fx = JSON.parse(fs.readFileSync('test/fixtures/oxide/sample-attestation.json', 'utf8'));
const URL_ = 'https://enclave.example/rpc';
const TEE = `0x${'ab'.repeat(20)}` as const;

function host(body: unknown, status = 200) {
  const seen: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return new Response((body instanceof Uint8Array ? body : frame(JSON.stringify(body))) as BodyInit, { status });
  }) as unknown as typeof fetch;
  return { f, seen };
}

describe('framing', () => {
  it('is a 4-byte big-endian length and the JSON', () => {
    expect([...frame('{"a":1}')]).toEqual([0, 0, 0, 7, ...utf8('{"a":1}')]);
    expect(unframe(frame('{"a":"ñ"}'))).toEqual({ a: 'ñ' });
  });
  it('refuses a short, long, oversized or non-JSON frame', () => {
    const ok = frame('{}');
    for (const bad of [new Uint8Array(3), ok.subarray(0, 5), new Uint8Array([...ok, 0]), Uint8Array.of(0xff, 0xff, 0xff, 0xff), frame('nope')]) expect(() => unframe(bad)).toThrow();
    expect(() => frame('x'.repeat(MAX_MESSAGE_BYTES + 1))).toThrow(/larger/);
  });
});

describe('httpFleet', () => {
  it('asks for an attestation in the clear, naming no enclave, and sends nothing about the person', async () => {
    const h = host({ ok: true, result: { attestation: fx.attestation, userData: fx.userData } });
    expect((await httpFleet(URL_, { fetch: h.f }).getAttestation()).userData).toEqual(fx.userData);
    const { init } = h.seen[0];
    expect(unframe(init.body as unknown as Uint8Array)).toEqual({ method: 'getAttestation' });
    expect(init.headers).not.toHaveProperty(TEE_HEADER);
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  });
  it('sends a sealed request to the enclave it was sealed for', async () => {
    const h = host({ ok: true, ciphertext: 'AQID' });
    const wire = new Uint8Array(100_000).map((_, i) => i & 0xff);
    expect([...(await httpFleet(URL_, { fetch: h.f }).call(TEE, wire))]).toEqual([1, 2, 3]);
    const sent = unframe(h.seen[0].init.body as unknown as Uint8Array) as { method: string; payload: string };
    expect(sent.method).toBe('encrypted');
    expect(base64ToBytes(sent.payload)).toEqual(wire);
    expect(h.seen[0].init.headers).toMatchObject({ [TEE_HEADER]: TEE });
  });
  it('an unsealed answer or error to a sealed request is the host talking, not the enclave', async () => {
    for (const body of [{ ok: true, result: { signatures: [] } }, { ok: false, error: 'denied' }, { ciphertext: 'AQID' }, [], null]) {
      await expect(httpFleet(URL_, { fetch: host(body).f }).call(TEE, new Uint8Array(1))).rejects.toThrow();
    }
  });
  it('fails on an HTTP error, a body that is not one frame, and an address without https', async () => {
    await expect(httpFleet(URL_, { fetch: host({ ok: true }, 503).f }).getAttestation()).rejects.toThrow(/503/);
    await expect(httpFleet(URL_, { fetch: host(utf8('<html>')).f }).getAttestation()).rejects.toThrow();
    expect(() => httpFleet('http://enclave.example/rpc')).toThrow(/https/);
  });
});
