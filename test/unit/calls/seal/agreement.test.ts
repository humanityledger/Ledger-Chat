/** Who is on the other side of a call, and its keys: what must agree, and everything that must not. */
import { describe, expect, it } from 'vitest';
import { ANSWER_SEAL_CHARS, OFFER_SEAL_CHARS, calleeAgree, callerAgree, callerStart, decodeAnswerSeal, decodeOfferSeal, encodeAnswerSeal, encodeOfferSeal, newCallId, readSealMessage, writeSealMessage, type SealMessage } from '@/lib/calls/seal/agreement';
import { sdpFingerprint } from '@/lib/calls/seal/identity';
import { CALL_ID } from '@/lib/calls/signals';

const rnd = (n = 32) => crypto.getRandomValues(new Uint8Array(n));
type Seal = Extract<SealMessage, { t: 'seal' }>;
async function call() {
  const id = newCallId(); const fa = rnd(); const fb = rnd();
  const { offer, pair } = await callerStart(fa, 1);
  const got = decodeOfferSeal(encodeOfferSeal(offer))!;
  const callee = await calleeAgree(id, got, fb, 1);
  const msg = readSealMessage(writeSealMessage(callee.message)) as Seal;
  return { id, fa, fb, offer, pair, callee, msg };
}

describe('the agreement of a call', () => {
  it('both sides get the same keys, different in each direction and in each call', async () => {
    const c = await call(); expect(CALL_ID.test(c.id)).toBe(true);
    const keys = (await callerAgree(c.id, c.offer, c.pair, c.fb, c.msg))!;
    expect(keys).toEqual(c.callee.keys);
    expect(keys.fromCaller).not.toEqual(keys.fromCallee);
    expect(keys.proofOfCaller).not.toEqual(keys.proofOfCallee);
    const again = await calleeAgree(c.id, c.offer, c.fb, 1);
    expect(again.keys.fromCallee).not.toEqual(keys.fromCallee);
  });
  it('a server in the middle shows another certificate, and is found out by both', async () => {
    const c = await call(); const middle = rnd();
    // The caller sees the middle's certificate, the callee answered with its own.
    expect(await callerAgree(c.id, c.offer, c.pair, middle, c.msg)).toBeNull();
    // The middle answers by itself. It knows the public key of the call (say it leaked), not the secret of the chat.
    const forged = await calleeAgree(c.id, { ...c.offer, secret: rnd() }, middle, 1);
    expect(await callerAgree(c.id, c.offer, c.pair, middle, forged.message as Seal)).toBeNull();
  });
  it('the secret of the chat alone is not enough either', async () => {
    const c = await call();
    const other = await callerStart(c.fa, 1); // has `s`, not the private half of this call
    expect(await callerAgree(c.id, { ...c.offer }, other.pair, c.fb, c.msg)).toBeNull();
  });
  it('nothing can be changed: the call, what each app can do, any byte of the answer', async () => {
    const c = await call(); const open = (m: Seal, o = c.offer, id = c.id) => callerAgree(id, o, c.pair, c.fb, m);
    expect(await open(c.msg, c.offer, newCallId())).toBeNull();
    expect(await open({ ...c.msg, flags: 0 }), 'the callee said it can seal').toBeNull();
    expect(await open(c.msg, { ...c.offer, flags: 0 })).toBeNull();
    for (const field of ['enc', 'box', 'mac'] as const) for (const at of [0, 1, 40, c.msg[field].length - 1].filter((x) => x < c.msg[field].length)) {
      const bad = Uint8Array.from(c.msg[field]); bad[at] ^= 1;
      expect(await open({ ...c.msg, [field]: bad }), `${field}, byte ${at}`).toBeNull();
    }
    expect(await open(c.msg)).not.toBeNull();
  });
  it('what does not have its exact form is not read', async () => {
    const c = await call(); const text = encodeOfferSeal(c.offer);
    expect([text.length, encodeAnswerSeal({ flags: 1, fingerprint: c.fb }).length]).toEqual([OFFER_SEAL_CHARS, ANSWER_SEAL_CHARS]);
    expect(decodeAnswerSeal(encodeAnswerSeal({ flags: 1, fingerprint: c.fb }))).toEqual({ flags: 1, fingerprint: c.fb });
    for (const bad of [text.slice(1), text + 'A', '', null, 7, 'Ag' + text.slice(2), text.slice(0, -1) + '=']) expect(decodeOfferSeal(bad)).toBeNull();
    expect(readSealMessage('{"hl":1,"t":"state","mic":true,"cam":false}')).toBe(false);
    expect(readSealMessage('no')).toBe(false); expect(readSealMessage('x'.repeat(5000))).toBe(false);
    const m = JSON.parse(writeSealMessage(c.msg));
    for (const change of [{ enc: 'AA' }, { mac: 1 }, { f: 1.5 }, { box: m.box + 'A' }, { hl: 2 }, { call: 4 }]) expect(readSealMessage(JSON.stringify({ ...m, ...change }))).toBeNull();
  });
});

describe('the certificate in use', () => {
  const line = (b: Uint8Array, alg = 'sha-256') => `a=fingerprint:${alg} ${[...b].map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(':')}`;
  it('is read when there is exactly one, however many times it is written', () => {
    const f = rnd();
    expect(sdpFingerprint(`v=0\r\n${line(f)}\r\nm=audio\r\n${line(f)}\r\n`)).toEqual(f);
  });
  it('is not read when the browser could accept another', () => {
    const f = rnd();
    expect(sdpFingerprint(`${line(f)}\r\n${line(rnd())}\r\n`)).toBeNull();
    expect(sdpFingerprint(`${line(f)}\r\n${line(rnd(20), 'sha-1')}\r\n`)).toBeNull();
    expect(sdpFingerprint(`${line(f)}\r\na=fingerprint:sha-256 zz\r\n`)).toBeNull();
    expect(sdpFingerprint('v=0')).toBeNull(); expect(sdpFingerprint(undefined)).toBeNull();
  });
});
