/**
 * Pinning an Oxide enclave and checking its answer (lib/aztec/oxide/enclave.ts): the real sample
 * attestation for connectEnclave, and an enclave double (double.ts) for enclaveSign, over the real HTTP
 * client (fleet.ts).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { base64ToBytes, bytesToBase64, bytesToHex, hexToBytes } from '@/lib/aztec/oxide/bytes';
import { keysFromHex, pcr0Hash, teeAddress } from '@/lib/aztec/oxide/enclave-keys';
import { ENCLAVE_MESSAGES, EnclaveError, connectAnyEnclave, connectEnclave, enclaveSign, signRequestJson, type ChainReads, type Fleet } from '@/lib/aztec/oxide/enclave';
import { frame, httpFleet, unframe } from '@/lib/aztec/oxide/fleet';
import { foundationPoseidon2, type OperationCommitments, type Poseidon2 } from '@/lib/aztec/oxide/operation';
import { enclaveDouble, signAnswerJson } from './double';

const fx = JSON.parse(fs.readFileSync('test/fixtures/oxide/sample-attestation.json', 'utf8'));
const keys = keysFromHex(fx.userData);
const hex = (b: Uint8Array) => `0x${bytesToHex(b)}`;
const today = new Date('2026-12-07T12:00:00Z');
const pins = { releasePcr0: fx.pcr0 as string, teeRegistry: '0x8b705C3519169F29850D156574ec377B686bd9CD' as const };

const fleetOk: Fleet = { getAttestation: async () => ({ attestation: fx.attestation, userData: fx.userData }), call: async () => new Uint8Array() };
const chainOk = (over: Partial<{ pcr0: string; keys: [string, string, string, string] }> = {}): ChainReads & { asked: string[] } => {
  const asked: string[] = [];
  return {
    asked,
    pcr0Hash: async () => over.pcr0 ?? pcr0Hash(hexToBytes(fx.pcr0)),
    registeredKeys: async (_r, tee) => {
      asked.push(tee);
      return over.keys ?? [hex(keys.pubKeyX), hex(keys.pubKeyY), hex(keys.encPubKeyX), hex(keys.encPubKeyY)];
    },
    registrationIndex: async () => 42n,
  };
};
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof EnclaveError ? e.reason : `other: ${(e as Error).message}`;
  }
  return 'passed';
};

describe('connectEnclave', () => {
  it('pins the enclave when the document, Ethereum and the registry all agree', async () => {
    const chain = chainOk();
    const e = await connectEnclave({ pins, fleet: fleetOk, chain, now: today });
    expect(e.tee).toBe(teeAddress(keys));
    expect(chain.asked).toEqual([teeAddress(keys)]);
    expect(e.encKey.length).toBe(65);
    expect(e.registrationLeafIndex).toBe(42n);
    expect(e.attestedAt.getTime()).toBe(fx.timestampMs);
  });
  it('asks for another enclave when one fails, checks each one whole, and stops after three', async () => {
    let n = 0;
    const flaky: Fleet = { ...fleetOk, getAttestation: async () => { if (++n < 3) throw new Error('502'); return fleetOk.getAttestation(); } };
    const chain = chainOk();
    expect((await connectAnyEnclave({ pins, fleet: flaky, chain, now: today })).tee).toBe(teeAddress(keys));
    expect([n, chain.asked.length]).toEqual([3, 1]);
    n = 0;
    const bad: Fleet = { ...fleetOk, getAttestation: async () => { n++; return fleetOk.getAttestation(); } };
    expect(await failure(connectAnyEnclave({ pins, fleet: bad, chain: chainOk({ pcr0: '0x' + '11'.repeat(32) }), now: today }))).toBe('pcr0-onchain');
    expect(n).toBe(3);
  });
  it('refuses when PCR0_HASH on Ethereum is another release', async () => {
    expect(await failure(connectEnclave({ pins, fleet: fleetOk, chain: chainOk({ pcr0: '0x' + '11'.repeat(32) }), now: today }))).toBe('pcr0-onchain');
  });
  it('refuses an enclave the registry does not know, or knows with other keys', async () => {
    const zero = '0x' + '00'.repeat(32);
    expect(await failure(connectEnclave({ pins, fleet: fleetOk, chain: chainOk({ keys: [zero, zero, zero, zero] }), now: today }))).toBe('not-registered');
    expect(await failure(connectEnclave({ pins, fleet: fleetOk, chain: chainOk({ keys: [hex(keys.pubKeyX), hex(keys.pubKeyY), '0x' + '22'.repeat(32), hex(keys.encPubKeyY)] }), now: today }))).toBe('keys-mismatch');
  });
  it('refuses when the fleet names keys its attestation does not commit to', async () => {
    const fleet: Fleet = { ...fleetOk, getAttestation: async () => ({ attestation: fx.attestation, userData: { ...fx.userData, encPubKeyX: '0x' + '33'.repeat(32) } }) };
    expect(await failure(connectEnclave({ pins, fleet, chain: chainOk(), now: today }))).toBe('attestation');
  });
  it('refuses the sample against the release PCR0 we actually pin', async () => {
    const release = { ...pins, releasePcr0: '4d28e5b10f51d67b1383f1cf738b567fe9e19efa6043d8470a5dad299d2e30c9e76e7493c0df7bb5e9c2cc2156348b73' };
    expect(await failure(connectEnclave({ pins: release, fleet: fleetOk, chain: chainOk(), now: today }))).toBe('attestation');
  });
  it('an enclave that is down, slow or answers nonsense: nothing is sent', async () => {
    const down: Fleet = { ...fleetOk, getAttestation: async () => { throw new Error('ECONNREFUSED'); } };
    const slow: Fleet = { ...fleetOk, getAttestation: () => new Promise(() => {}) };
    const junk: Fleet = { ...fleetOk, getAttestation: async () => ({ attestation: 'AAAA', userData: { publicKeyX: 'zz' } as any }) };
    expect(await failure(connectEnclave({ pins, fleet: down, chain: chainOk(), now: today }))).toBe('down');
    expect(await failure(connectEnclave({ pins, fleet: slow, chain: chainOk(), now: today, timeoutMs: 20 }))).toBe('down');
    expect(await failure(connectEnclave({ pins, fleet: junk, chain: chainOk(), now: today }))).toBe('answer');
    expect(ENCLAVE_MESSAGES.down).toBe('The Oxide enclave did not answer. Nothing was sent.');
    for (const m of Object.values(ENCLAVE_MESSAGES)) expect(m).toMatch(/Nothing was sent\.$/);
  });
});

describe('enclaveSign', () => {
  const commitments: OperationCommitments = {
    anchorBlockHash: 1n, l2Token: `0x${'02'.repeat(32)}`, l1Portal: `0x${'03'.repeat(20)}`, teeRegistry: pins.teeRegistry,
    requiredNullifiers: [5n], siloedNoteHashes: [4n, 10n], withdrawalMessageHashes: [],
  };
  const operationJson = '{"createdNotes":[{"amount":"1"}]}';
  let hash: Poseidon2;
  beforeAll(async () => { hash = await foundationPoseidon2(); }, 60_000);
  const req = () => ({ operationJson, commitments, hash });

  /** The double behind a host that speaks Oxide's HTTP format. */
  const served = (d: ReturnType<typeof enclaveDouble>, answer: (request: any) => unknown, mangle: (c: Uint8Array) => Uint8Array = (c) => c) =>
    httpFleet('https://enclave.example/rpc', {
      fetch: (async (_u: string, init: RequestInit) => {
        const outer = unframe(init.body as unknown as Uint8Array) as { payload: string };
        const sealed = mangle(await d.respond(base64ToBytes(outer.payload), answer));
        return new Response(frame(JSON.stringify({ ok: true, ciphertext: bytesToBase64(sealed) })) as BodyInit);
      }) as unknown as typeof fetch,
    });

  it('the enclave reads the method, the operation and the portal it is for; its signatures are accepted', async () => {
    const d = enclaveDouble();
    let read: any;
    const answer = await enclaveSign(d.pinned, served(d, async (r) => { read = r; return { ok: true, result: await signAnswerJson(d.signSk, commitments, hash) }; }), req());
    expect(read).toEqual({
      method: 'signTokenOperation',
      params: JSON.parse(operationJson),
      link: { l1Portal: commitments.l1Portal, l2Token: commitments.l2Token, teeRegistry: commitments.teeRegistry },
    });
    expect(answer.signatures).toHaveLength(2);
  });
  it('refuses signatures over another operation, by another key, or fewer than the notes', async () => {
    const d = enclaveDouble();
    const other = { ...commitments, siloedNoteHashes: [4n, 11n] };
    expect(await failure(enclaveSign(d.pinned, served(d, async () => ({ ok: true, result: await signAnswerJson(d.signSk, other, hash) })), req()))).toBe('signature');
    expect(await failure(enclaveSign(d.pinned, served(d, async () => ({ ok: true, result: await signAnswerJson(enclaveDouble().signSk, commitments, hash) })), req()))).toBe('signature');
    const short = async () => { const r: any = await signAnswerJson(d.signSk, commitments, hash); r.signatures.pop(); return { ok: true, result: r }; };
    expect(await failure(enclaveSign(d.pinned, served(d, short), req()))).toBe('signature');
  });
  it('tells a refusal by the enclave from a host that is down or an answer that does not open', async () => {
    const d = enclaveDouble();
    expect(await failure(enclaveSign(d.pinned, served(d, () => ({ ok: false, error: 'Balance mismatch' })), req()))).toBe('refused');
    expect(await failure(enclaveSign(d.pinned, served(d, () => ({ ok: true, result: {} })), req()))).toBe('answer');
    expect(await failure(enclaveSign(d.pinned, served(d, () => ({ hello: 1 })), req()))).toBe('answer');
    expect(await failure(enclaveSign(d.pinned, served(d, () => ({ ok: true }), (c) => { const b = c.slice(); b[0] ^= 1; return b; }), req()))).toBe('answer');
    const down: Fleet = { getAttestation: async () => { throw new Error('x'); }, call: async () => { throw new Error('502'); } };
    expect(await failure(enclaveSign(d.pinned, down, req()))).toBe('down');
    const slow: Fleet = { ...down, call: () => new Promise(() => {}) };
    expect(await failure(enclaveSign(d.pinned, slow, req(), 20))).toBe('down');
  });
  it('an operation that is not a JSON object is never sealed', () => {
    for (const bad of ['', '[]', 'null', '{},"method":"x"']) expect(() => signRequestJson({ operationJson: bad, commitments })).toThrow();
  });
});
