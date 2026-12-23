/** "Is it still the same person?" (docs/design/SAME_PERSON.md): what is accepted, and every way we know of cheating. */
import { describe, expect, it } from 'vitest';
import { ed25519 } from '@noble/curves/ed25519';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import {
  DOCS_MAX, KNOWN_FOR_MS, SIGNAL, WAIT_MS, acceptAll, close, observe, open, pack, remember, settle, signedText, statusOf, unpack, valid,
  type ContactStatement, type DeviceStatement, type PassportStatement, type Person, type Statement, type World,
} from '@/lib/same-person/core';

const T0 = 1_800_000_000_000;
const inbox = (n: number) => String(n).repeat(64).slice(0, 64);
const ANA = inbox(1), BRUNO = inbox(2), CARLA = inbox(3), DARIO = inbox(4);
interface Dev { id: string; key: Uint8Array }
const dev = (): Dev => { const key = ed25519.utils.randomPrivateKey(); return { key, id: bytesToHex(ed25519.getPublicKey(key)) }; };
const sign = <S extends object>(s: S, d: Dev): S & { sig: string } => ({ ...s, sig: bytesToHex(ed25519.sign(utf8ToBytes(signedText(s as never)), d.key)) });
const says = (k: 'device' | 'deny', by: Dev, about: Dev, who = ANA): DeviceStatement => sign({ k, inbox: who, id: about.id, by: by.id, at: T0 }, by);
const vouches = (from: string, by: Dev, about: Dev, who = ANA): ContactStatement => sign({ k: 'contact' as const, inbox: who, id: about.id, from, by: by.id, at: T0 }, by);
const world = (contacts: { inbox: string; name: string; since?: number; devices: Dev[] }[] = [], doc = false): World => ({
  verify: async (text, sig, by) => ed25519.verify(sig, utf8ToBytes(text), by),
  contacts: () => contacts.map((c) => ({ inbox: c.inbox, name: c.name, since: c.since ?? T0 - KNOWN_FOR_MS * 2, devices: c.devices.map((d) => d.id) })),
  document: async () => doc,
});
const ids = (...d: Dev[]) => d.map((x) => x.id);

/** Ana had `old`; today her inbox has `today`. */
const after = async (old: Dev[], today: Dev[], said: Statement[], w = world(), now = T0): Promise<Person> =>
  settle(observe(observe(null, ANA, ids(...old), T0 - 1000), ANA, ids(...today), T0), ids(...today), said, w, now);

describe('a new phone', () => {
  const old = dev(), next = dev(), third = dev();
  it('is nobody until someone speaks for it', async () => {
    expect(statusOf(await after([old], [old, next], []))).toMatchObject({ state: 'unconfirmed', pending: [next.id] });
  });
  it('is the same person when the phone you knew says so, and so is the one after it', async () => {
    expect(statusOf(await after([old], [old, next], [says('device', old, next)]))).toMatchObject({ state: 'same', last: { how: 'device' } });
    expect(statusOf(await after([old], [old, next, third], [says('device', next, third), says('device', old, next)])).state).toBe('same');
  });
  it('the first time there is nothing to compare with, and an earlier version’s memory is used if there is one', () => {
    expect(statusOf(observe(null, ANA, ids(old, next), T0))).toEqual({ state: 'same', pending: [] });
    expect(statusOf(observe(null, ANA, ids(old, next), T0, { inbox: ANA, ids: ids(old) }))).toMatchObject({ state: 'unconfirmed', pending: [next.id] });
  });
  it('you can check it yourself, and it lasts', async () => {
    const p = acceptAll(await after([old], [old, next], []), T0);
    expect(statusOf(observe(p, ANA, ids(old, next), T0 + 5))).toMatchObject({ state: 'same', last: { how: 'me' } });
  });
  it('the same document counts only if our server says so', async () => {
    const d: Statement = { k: 'document', id: next.id, token: 'x' };
    expect(statusOf(await after([old], [next], [d], world([], true)))).toMatchObject({ state: 'same', last: { how: 'document' } });
    expect(statusOf(await after([old], [next], [d], world([], false))).state).toBe('unconfirmed');
  });
});

describe('two people you know', () => {
  const old = dev(), next = dev(), b = dev(), c = dev(), d = dev();
  const friends = [{ inbox: BRUNO, name: 'Bruno', devices: [b] }, { inbox: CARLA, name: 'Carla', devices: [c] }];
  const both = [vouches(BRUNO, b, next), vouches(CARLA, c, next)];
  it('are enough after the wait, not before, and one is not enough', async () => {
    expect(statusOf(await after([old], [next], both, world(friends)))).toEqual({ state: 'waiting', pending: [next.id], by: ['Bruno', 'Carla'], until: T0 + WAIT_MS });
    expect(statusOf(await after([old], [next], both, world(friends), T0 + WAIT_MS))).toMatchObject({ state: 'same', last: { how: 'contacts', by: ['Bruno', 'Carla'] } });
    expect(statusOf(await after([old], [next], both.slice(0, 1), world(friends), T0 + WAIT_MS))).toMatchObject({ state: 'unconfirmed', by: ['Bruno'] });
  });
  it('closed, only who knows them can read who they are', async () => {
    const shut = await Promise.all(both.map(close));
    expect(JSON.stringify(shut)).not.toContain(BRUNO);
    expect(JSON.stringify(shut)).not.toContain(b.id);
    expect(await open(shut[0], DARIO)).toBeNull();
    expect(statusOf(await after([old], [next], shut, world(friends), T0 + WAIT_MS)).state).toBe('same');
    expect(statusOf(await after([old], [next], shut, world([friends[0]]), T0 + WAIT_MS)).state).toBe('unconfirmed');
  });
  it('do not count if you met them this week, if they are the same one twice, or if it is not their device', async () => {
    const late = T0 + WAIT_MS;
    const fresh = [friends[0], { ...friends[1], since: T0 - KNOWN_FOR_MS + 1 }];
    expect(statusOf(await after([old], [next], both, world(fresh), late)).state).toBe('unconfirmed');
    expect(statusOf(await after([old], [next], [both[0], both[0]], world(friends), late)).state).toBe('unconfirmed');
    expect(statusOf(await after([old], [next], [both[0], vouches(CARLA, d, next)], world(friends), late)).state).toBe('unconfirmed');
    // Ana's own new phone, saying it is Carla.
    expect(statusOf(await after([old], [next], [both[0], vouches(CARLA, next, next)], world(friends), late)).state).toBe('unconfirmed');
  });
  it('an old phone that objects stops them', async () => {
    const p = await after([old], [old, next], [...both, says('deny', old, next)], world(friends), T0 + WAIT_MS);
    expect(statusOf(p).state).toBe('denied');
  });
});

describe('a thief', () => {
  const old = dev(), laptop = dev(), bad = dev(), other = dev();
  it('with the account’s wallet key adds a phone, and it cannot vouch for itself nor bring one that does', async () => {
    expect(statusOf(await after([old], [old, bad], [says('device', bad, bad)])).state).toBe('unconfirmed');
    expect(statusOf(await after([old], [old, bad, other], [says('device', other, bad), says('device', bad, other)])).state).toBe('unconfirmed');
  });
  it('who also throws the old phones out is not believed when they repeat what those said about another device', async () => {
    expect(statusOf(await after([old], [bad], [{ ...says('device', old, other), id: bad.id }])).state).toBe('unconfirmed');
    expect(statusOf(await after([old], [bad], [says('device', old, bad)])).state).toBe('unconfirmed'); // the one who speaks is not there any more
  });
  it('cannot use what was said about someone else, nor change what was signed', async () => {
    expect(statusOf(await after([old], [old, bad], [{ ...says('device', old, bad, BRUNO), inbox: ANA }])).state).toBe('unconfirmed');
    const s = says('device', old, other);
    expect(statusOf(await after([old], [old, bad], [{ ...s, id: bad.id }, { ...s, id: bad.id, at: 1 }])).state).toBe('unconfirmed');
    // A no does not turn into a yes.
    expect(statusOf(await after([old], [old, bad], [{ ...says('deny', old, bad), k: 'device' }])).state).toBe('unconfirmed');
  });
  it('with a stolen phone vouches for theirs, and the laptop that is left takes it back', async () => {
    const yes = says('device', old, bad), no = says('deny', laptop, bad);
    expect(statusOf(await after([old, laptop], [old, laptop, bad], [yes])).state).toBe('same');
    expect(statusOf(await after([old, laptop], [old, laptop, bad], [yes, no])).state).toBe('denied');
    const p = await after([old, laptop], [old, laptop, bad], [yes]);
    expect(statusOf(await settle(p, ids(old, laptop, bad), [yes, no], world(), T0 + 9)).state).toBe('denied');
    // Only your own check lifts it.
    const denied = await settle(p, ids(old, laptop, bad), [yes, no], world(), T0 + 9);
    expect(statusOf(await settle(acceptAll(denied, T0), ids(old, laptop, bad), [yes, no], world(), T0 + 9)).state).toBe('same');
  });
  it('who moves the address to another inbox starts from nothing', async () => {
    const p = observe(observe(null, ANA, ids(old), T0), BRUNO, ids(old, bad), T0);
    expect(statusOf(await settle(p, ids(old, bad), [says('device', old, bad, BRUNO)], world(), T0))).toMatchObject({ state: 'unconfirmed' });
    expect(statusOf(p).pending).toHaveLength(2);
  });
});

describe('the same passport', () => {
  const old = dev(), next = dev(), bad = dev();
  let n = 0;
  /** A proof of document `doc` bound to `about` in `who`'s inbox, as the checker on the contact's phone would read it. */
  const proof = (about: Dev, doc: string, who = ANA): PassportStatement & { doc: string } => {
    const digest = (++n).toString(16).padStart(64, '0');
    return { k: 'passport', inbox: who, id: about.id, att: { url: `/api/chat/attachments/${'a'.repeat(32)}`, contentDigest: digest, secret: 'b'.repeat(64), salt: 'c'.repeat(64), nonce: 'd'.repeat(24), contentLength: 9000 }, doc };
  };
  const checked: string[] = [];
  /** Only what the proof really binds counts: here, the statement's own inbox and device, as passport.ts checks. */
  const withPassports = (w: World = world()): World => ({ ...w, passport: async (s) => { checked.push(s.att.contentDigest); return (s as PassportStatement & { doc?: string }).doc ?? null; } });
  /** Ana's chat had this proof from a phone her contact knew, and now a new device. */
  const after2 = async (anchors: Statement[], today: Dev[], said: Statement[], w = withPassports()) => {
    const before = remember(observe(null, ANA, ids(old), T0 - 1000), anchors);
    return settle(observe(before, ANA, ids(...today), T0), ids(...today), said, w, T0);
  };

  it('the same passport, proved for the new device, is enough at once; the old proof is checked only then', async () => {
    checked.length = 0;
    const a = proof(old, 'doc-ana'), b = proof(next, 'doc-ana');
    const p = remember(observe(null, ANA, ids(old), T0 - 1000), [a]);
    expect(checked).toEqual([]);
    expect(statusOf(await settle(observe(p, ANA, ids(next), T0), ids(next), [b], withPassports(), T0))).toMatchObject({ state: 'same', last: { how: 'passport' } });
    expect(checked).toEqual([b.att.contentDigest, a.att.contentDigest]);
  });

  it('another passport, or none seen before, does not', async () => {
    expect(statusOf(await after2([proof(old, 'doc-ana')], [next], [proof(next, 'doc-thief')]))).toMatchObject({ state: 'unconfirmed', otherDoc: true });
    expect(statusOf(await after2([], [next], [proof(next, 'doc-ana')]))).toMatchObject({ state: 'unconfirmed', otherDoc: true });
  });

  it('a proof that does not check, or that is about someone else, is nothing', async () => {
    expect(statusOf(await after2([proof(old, 'doc-ana')], [next], [{ ...proof(next, 'doc-ana'), doc: '' }]))).toMatchObject({ state: 'unconfirmed' });
    expect(statusOf(await after2([proof(old, 'doc-ana')], [next], [proof(next, 'doc-ana', BRUNO)])).state).toBe('unconfirmed');
    expect(statusOf(await after2([proof(old, 'doc-ana')], [next], [proof(next, 'doc-ana')], world())).state).toBe('unconfirmed'); // no checker: no passport
  });

  it('only proofs from devices known then become references, and the first ones stay', () => {
    const p = observe(null, ANA, ids(old), T0);
    expect(remember(p, [proof(next, 'x'), proof(old, 'y', BRUNO)]).anchors ?? []).toEqual([]);
    const full = remember(p, Array.from({ length: DOCS_MAX + 2 }, (_, i) => proof(old, `d${i}`)));
    expect(full.anchors?.map((a) => (a as PassportStatement & { doc: string }).doc)).toEqual(['d0', 'd1', 'd2']);
    // A thief with the account cannot push the real ones out.
    expect(remember(full, [proof(old, 'thief')]).anchors).toHaveLength(DOCS_MAX);
  });

  it('“not mine” from a device that is still there wins over a passport', async () => {
    const p = await after2([proof(old, 'doc-ana')], [old, bad], [proof(bad, 'doc-ana'), says('deny', old, bad)]);
    expect(statusOf(p).state).toBe('denied');
  });

  it('travels as a pointer and nothing else', () => {
    const { doc: _doc, ...s } = proof(next, 'doc-ana');
    expect(valid(s)).toBe(true);
    for (const bad of [{ ...s, att: { ...s.att, url: 'https://evil.example/x' } }, { ...s, att: { ...s.att, contentLength: 5e9 } }, { ...s, att: { ...s.att, nonce: 'zz' } }, { ...s, id: 'x' }]) expect(valid(bad)).toBe(false);
    expect(unpack(pack([s]))).toEqual([s]);
  });
});

describe('what travels', () => {
  it('goes and comes back, and what is not ours or is broken is nothing', () => {
    const s = says('device', dev(), dev());
    expect(unpack(pack([s]))).toEqual([s]);
    for (const bad of ['', 'hola', SIGNAL, SIGNAL + '{}', SIGNAL + '[null,1,{}]', SIGNAL + JSON.stringify([{ ...s, sig: 'zz' }, { ...s, id: 'x' }]), null, 7]) expect(unpack(bad)).toEqual([]);
  });
  it('every field is in what is signed', () => {
    const [a, b] = [dev(), dev()], s = vouches(BRUNO, a, b), base = signedText(s);
    for (const other of [{ ...s, k: 'device' as const }, { ...s, inbox: DARIO }, { ...s, id: a.id }, { ...s, from: CARLA }, { ...s, by: b.id }, { ...s, at: 1 }]) expect(signedText(other)).not.toBe(base);
  });
  it('is hidden by every version of the chat, also the ones from before today', () => { expect(SIGNAL.startsWith('__SIGNAL_')).toBe(true); });
});
