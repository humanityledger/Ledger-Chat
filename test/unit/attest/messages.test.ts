/**
 * Part B (17 Dec 2026): proof requests and responses are hostile input until matched to a request
 * of mine, in this conversation, with its nonce, in time, from the other person, once.
 */
import { describe, expect, it } from 'vitest';
import {
  BALANCE_LADDER,
  CLOCK_SKEW_MS,
  MAX_RESPONSE_BYTES,
  buildAttestationRequest,
  claimKey,
  contextDigest,
  matchResponse,
  parseAttestationRequest,
  parseAttestationResponse,
  safeParse,
  type AttestationContext,
  type Claim,
} from '@/lib/attest/messages';

const NOW = Date.parse('2026-12-17T10:00:00.000Z');
const ME = 'inboxMe0000000001';
const PEER = 'inboxPeer00000001';
const CONV = 'conversation-0001';
const TOKEN = '0x' + 'ab'.repeat(32);
const HEX = (b: string) => '0x' + b.repeat(64);

function request(claims: Claim[] = [{ kind: 'age_gte', value: 18 }]) {
  return buildAttestationRequest(claims, NOW);
}

function response(req: string, over: Record<string, unknown> = {}, ctxOver: Partial<AttestationContext> = {}) {
  const q = parseAttestationRequest(req)!;
  const context: AttestationContext = {
    conversation: CONV,
    prover: PEER,
    verifier: ME,
    nonce: q.nonce,
    issuedAt: new Date(NOW + 1000).toISOString(),
    expiresAt: new Date(NOW + 4 * 60_000).toISOString(),
    ...ctxOver,
  };
  return JSON.stringify({
    type: 'hl.attestation',
    version: 1,
    id: 'resp_00000001',
    requestId: q.id,
    claims: q.claims,
    context,
    proof: { system: 'zkpassport-ultrahonk', curve: 'bn254', vkHash: HEX('1'), publicInputs: [HEX('2')], bytes: 'AAAA' },
    ...over,
  });
}

function match(resp: string, req: string, extra: Partial<Parameters<typeof matchResponse>[0]> = {}) {
  return matchResponse({
    response: resp,
    responseSenderInboxId: PEER,
    history: [{ senderInboxId: ME, content: req }],
    myInboxId: ME,
    peerInboxId: PEER,
    conversationId: CONV,
    now: NOW + 2000,
    accepted: new Set(),
    ...extra,
  });
}

describe('requests', () => {
  it('build and parse back, with a fresh 32-byte nonce each time', () => {
    const a = parseAttestationRequest(request())!;
    const b = parseAttestationRequest(request())!;
    expect(a.claims).toEqual([{ kind: 'age_gte', value: 18 }]);
    expect(a.nonce).toMatch(/^0x[0-9a-f]{64}$/);
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.id).not.toBe(b.id);
  });

  it('expire within ten minutes', () => {
    expect(() => buildAttestationRequest([{ kind: 'personhood' }], NOW, 11 * 60_000)).toThrow();
    expect(() => buildAttestationRequest([{ kind: 'personhood' }], NOW, 0)).toThrow();
  });

  it('offer only the closed set of claims, without repeats', () => {
    const bad: unknown[][] = [
      [],
      [{ kind: 'name' }],
      [{ kind: 'age_gte', value: 12 }],
      [{ kind: 'age_gte', value: 18.5 }],
      [{ kind: 'age_gte', value: '18' }],
      [{ kind: 'nationality_in', set: 'ES' }],
      [{ kind: 'balance_gte', token: TOKEN, threshold: '1234' }],
      [{ kind: 'balance_gte', token: '0x1234', threshold: '100' }],
      [{ kind: 'personhood', extra: 1 }],
      [{ kind: 'personhood' }, { kind: 'personhood' }],
      [{ kind: 'personhood' }, { kind: 'document_valid' }, { kind: 'age_gte', value: 18 }, { kind: 'nationality_in', set: 'EU' }, { kind: 'age_gte', value: 21 }],
    ];
    for (const claims of bad) {
      expect(() => buildAttestationRequest(claims as Claim[], NOW)).toThrow();
    }
  });

  it('balance thresholds come only from the ladder', () => {
    for (const t of BALANCE_LADDER) {
      expect(parseAttestationRequest(request([{ kind: 'balance_gte', token: TOKEN, threshold: t }]))).not.toBeNull();
    }
  });

  it('refuse unknown keys, wrong versions and prototype keys', () => {
    const q = JSON.parse(request());
    expect(parseAttestationRequest(JSON.stringify({ ...q, extra: true }))).toBeNull();
    expect(parseAttestationRequest(JSON.stringify({ ...q, version: 2 }))).toBeNull();
    const polluted = request().replace('"claims":', '"__proto__":{"x":1},"claims":');
    expect(parseAttestationRequest(polluted)).toBeNull();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    const nested = request().replace('{"kind":"age_gte"', '{"constructor":{"prototype":{"y":1}},"kind":"age_gte"');
    expect(parseAttestationRequest(nested)).toBeNull();
  });
});

describe('responses', () => {
  it('parse when well formed', () => {
    const r = parseAttestationResponse(response(request()));
    expect(r?.proof.curve).toBe('bn254');
  });

  it('refuse malformed proofs and contexts', () => {
    const req = request();
    const cases = [
      response(req, { proof: { system: 'groth16', curve: 'bn254', vkHash: HEX('1'), publicInputs: [], bytes: 'AAAA' } }),
      response(req, { proof: { system: 'zkpassport-ultrahonk', curve: 'bls12-381', vkHash: HEX('1'), publicInputs: [], bytes: 'AAAA' } }),
      response(req, { proof: { system: 'zkpassport-ultrahonk', curve: 'bn254', vkHash: '0x12', publicInputs: [], bytes: 'AAAA' } }),
      response(req, { proof: { system: 'zkpassport-ultrahonk', curve: 'bn254', vkHash: HEX('1'), publicInputs: [], bytes: 'not base64!' } }),
      response(req, { proof: { system: 'zkpassport-ultrahonk', curve: 'bn254', vkHash: HEX('1'), publicInputs: [], bytes: '' } }),
      response(req, { proof: { system: 'zkpassport-ultrahonk', curve: 'bn254', vkHash: HEX('1'), publicInputs: Array(65).fill(HEX('2')), bytes: 'AAAA' } }),
      response(req, {}, { prover: ME }),
      response(req, {}, { conversation: 'has space in it' }),
      response(req, {}, { expiresAt: new Date(NOW).toISOString() }),
      response(req, {}, { issuedAt: 'yesterday' }),
    ];
    for (const c of cases) expect(parseAttestationResponse(c)).toBeNull();
  });

  it('refuse anything over the size ceiling', () => {
    const big = response(request()).replace('"bytes":"AAAA"', `"bytes":"${'A'.repeat(MAX_RESPONSE_BYTES)}"`);
    expect(parseAttestationResponse(big)).toBeNull();
  });
});

describe('matchResponse', () => {
  it('accepts an answer to my request, from the other person, in time', () => {
    const req = request();
    const m = match(response(req), req);
    expect(m.ok).toBe(true);
  });

  it('works on any of my devices: the request is found in the conversation history', () => {
    const req = request();
    const history = [
      { senderInboxId: PEER, content: 'hello' },
      { senderInboxId: ME, content: req },
    ];
    expect(match(response(req), req, { history }).ok).toBe(true);
  });

  it.each([
    ['malformed', () => { const req = request(); return match('{"type":"hl.attestation"}', req); }],
    ['no-request', () => { const req = request(); return match(response(req), req, { history: [] }); }],
    ['not-mine', () => { const req = request(); return match(response(req), req, { history: [{ senderInboxId: PEER, content: req }] }); }],
    ['wrong-conversation', () => { const req = request(); return match(response(req, {}, { conversation: 'conversation-0002' }), req); }],
    ['wrong-people', () => { const req = request(); return match(response(req, {}, { prover: 'inboxOther000001' }), req); }],
    ['nonce', () => { const req = request(); return match(response(req, {}, { nonce: HEX('f') }), req); }],
    ['expired', () => { const req = request(); return match(response(req), req, { now: NOW + 6 * 60_000 }); }],
    ['expired', () => { const req = request(); return match(response(req, {}, { issuedAt: new Date(NOW + CLOCK_SKEW_MS + 60_000).toISOString(), expiresAt: new Date(NOW + 9 * 60_000).toISOString() }), req); }],
    ['not-asked', () => { const req = request(); return match(response(req, { claims: [{ kind: 'personhood' }] }), req); }],
    ['duplicate', () => { const req = request(); return match(response(req), req, { accepted: new Set([parseAttestationRequest(req)!.id]) }); }],
  ] as const)('refuses: %s', (reason, run) => {
    const m = run();
    expect(m.ok).toBe(false);
    if (!m.ok) expect(m.reason).toBe(reason);
  });

  it('the authenticated sender must be the other person, whatever the message says', () => {
    const req = request();
    // A third party (or my own device) sends a response that names the peer as prover.
    expect(match(response(req), req, { responseSenderInboxId: 'inboxThird000001' })).toEqual({ ok: false, reason: 'wrong-people' });
    expect(match(response(req), req, { responseSenderInboxId: ME })).toEqual({ ok: false, reason: 'wrong-people' });
  });

  it('a request sent by the other person never authorises their own answer', () => {
    const req = request();
    // The peer writes a request with my id in it and answers it themselves.
    const m = match(response(req), req, { history: [{ senderInboxId: PEER, content: req }] });
    expect(m.ok).toBe(false);
  });
});

describe('contextDigest', () => {
  it('differs when any field differs, and cannot be shifted across fields', () => {
    const base: AttestationContext = { conversation: 'conversation-0001', prover: PEER, verifier: ME, nonce: HEX('a'), issuedAt: '2026-12-17T10:00:00Z', expiresAt: '2026-12-17T10:05:00Z' };
    const d = contextDigest(base);
    expect(d).toMatch(/^0x[0-9a-f]{64}$/);
    expect(contextDigest({ ...base })).toBe(d);
    for (const k of Object.keys(base) as (keyof AttestationContext)[]) {
      expect(contextDigest({ ...base, [k]: base[k] + 'x' })).not.toBe(d);
    }
    // Moving characters from one field to the next changes the digest (length prefixes).
    expect(contextDigest({ ...base, conversation: 'conversation-000', prover: '1' + PEER })).not.toBe(d);
  });
});

describe('fuzz: parsers never throw and never accept garbage', () => {
  it('random and hostile strings', () => {
    const samples: unknown[] = [
      undefined, null, 1, {}, [], '', '{', '{"type":"hl.attestation"', '{"type":"hl.attestation_request"}',
      '{"type":"hl.attestation","version":1,"id":"x"}', '\u202e{"type":"hl.attestation"}', '{"type":"hl.attestation",' + '['.repeat(5000),
    ];
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const alphabet = '{}[]":,0123456789abcdefxhl.typeversionclaimsnonce_\\u0000\u202e ';
    for (let i = 0; i < 2000; i++) {
      const len = Math.floor(rnd() * 200);
      let s = rnd() < 0.5 ? '{"type":"hl.attestation' : '';
      for (let j = 0; j < len; j++) s += alphabet[Math.floor(rnd() * alphabet.length)];
      samples.push(s);
    }
    for (const s of samples) {
      expect(() => parseAttestationRequest(s)).not.toThrow();
      expect(() => parseAttestationResponse(s)).not.toThrow();
      expect(parseAttestationRequest(s)).toBeNull();
      expect(parseAttestationResponse(s)).toBeNull();
    }
  });
});

describe('safeParse (second line of defence)', () => {
  it('refuses prototype keys at any depth, including inside arrays', () => {
    expect(safeParse('{"a":1}')).toEqual({ a: 1 });
    for (const bad of ['{"__proto__":{"x":1}}', '{"a":{"constructor":{}}}', '{"a":[{"prototype":1}]}', '[{"b":{"__proto__":null}}]']) {
      expect(safeParse(bad)).toBeUndefined();
    }
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe('claimKey', () => {
  it('normalises token case', () => {
    expect(claimKey({ kind: 'balance_gte', token: TOKEN.toUpperCase().replace('0X', '0x'), threshold: '100' }))
      .toBe(claimKey({ kind: 'balance_gte', token: TOKEN, threshold: '100' }));
  });
});
