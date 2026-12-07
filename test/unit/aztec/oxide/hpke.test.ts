/**
 * HPKE for Oxide (lib/aztec/oxide/hpke.ts): RFC 9180 test vector A.3.1, DHKEM(P-256, HKDF-SHA256),
 * HKDF-SHA256, AES-128-GCM, base mode; and the request/response framing (lib/aztec/oxide/transport.ts).
 */
import { describe, expect, it } from 'vitest';
import { p256 } from '@noble/curves/nist';
import { bytesToHex, concatBytes, hexToBytes, utf8 } from '@/lib/aztec/oxide/bytes';
import { aesGcmOpen, aesGcmSeal, deriveKeyPair, exportSecret, openWith, sealWith, setupBaseR, setupBaseS } from '@/lib/aztec/oxide/hpke';
import { TRANSPORT_LABELS, domainBytes, sealRequest } from '@/lib/aztec/oxide/transport';

// RFC 9180, Appendix A.3.1.
const V = {
  info: '4f6465206f6e2061204772656369616e2055726e',
  ikmE: '4270e54ffd08d79d5928020af4686d8f6b7d35dbe470265f1f5aa22816ce860e',
  pkEm: '04a92719c6195d5085104f469a8b9814d5838ff72b60501e2c4466e5e67b325ac98536d7b61a1af4b78e5b7f951c0900be863c403ce65c9bfcb9382657222d18c4',
  skEm: '4995788ef4b9d6132b249ce59a77281493eb39af373d236a1fe415cb0c2d7beb',
  ikmR: '668b37171f1072f3cf12ea8a236a45df23fc13b82af3609ad1e354f6ef817550',
  pkRm: '04fe8c19ce0905191ebc298a9245792531f26f0cece2460639e8bc39cb7f706a826a779b4cf969b8a0e539c7f62fb3d30ad6aa8f80e30f1d128aafd68a2ce72ea0',
  skRm: 'f3ce7fdae57e1a310d87f1ebbde6f328be0a99cdbcadf4d6589cf29de4b8ffd2',
  sharedSecret: 'c0d26aeab536609a572b07695d933b589dcf363ff9d93c93adea537aeabb8cb8',
  key: '868c066ef58aae6dc589b6cfdd18f97e',
  baseNonce: '4e0bc5018beba4bf004cca59',
  exporterSecret: '14ad94af484a7ad3ef40e9f3be99ecc6fa9036df9d4920548424df127ee0d99f',
  pt: '4265617574792069732074727574682c20747275746820626561757479',
  aad0: '436f756e742d30',
  ct0: '5ad590bb8baa577f8619db35a36311226a896e7342a6d836d8b7bcd2f20b6c7f9076ac232e3ab2523f39513434',
};

describe('HPKE, RFC 9180 A.3.1', () => {
  it('derives the vector key pairs', () => {
    const e = deriveKeyPair(hexToBytes(V.ikmE));
    const r = deriveKeyPair(hexToBytes(V.ikmR));
    expect(bytesToHex(e.sk)).toBe(V.skEm);
    expect(bytesToHex(e.pk)).toBe(V.pkEm);
    expect(bytesToHex(r.sk)).toBe(V.skRm);
    expect(bytesToHex(r.pk)).toBe(V.pkRm);
  });
  it('reaches the vector shared secret, key, nonce and exporter secret, on both sides', () => {
    const s = setupBaseS(hexToBytes(V.pkRm), hexToBytes(V.info), hexToBytes(V.ikmE));
    expect(bytesToHex(s.enc)).toBe(V.pkEm);
    expect(bytesToHex(s.sharedSecret)).toBe(V.sharedSecret);
    expect(bytesToHex(s.key)).toBe(V.key);
    expect(bytesToHex(s.baseNonce)).toBe(V.baseNonce);
    expect(bytesToHex(s.exporterSecret)).toBe(V.exporterSecret);
    const r = setupBaseR(s.enc, hexToBytes(V.skRm), hexToBytes(V.info));
    expect(bytesToHex(r.sharedSecret)).toBe(V.sharedSecret);
  });
  it('seals the first vector message to the vector ciphertext and opens it', async () => {
    const s = setupBaseS(hexToBytes(V.pkRm), hexToBytes(V.info), hexToBytes(V.ikmE));
    const ct = await sealWith(s, hexToBytes(V.aad0), hexToBytes(V.pt));
    expect(bytesToHex(ct)).toBe(V.ct0);
    const r = setupBaseR(s.enc, hexToBytes(V.skRm), hexToBytes(V.info));
    expect(bytesToHex(await openWith(r, hexToBytes(V.aad0), ct))).toBe(V.pt);
  });
  it('refuses a tampered ciphertext, a wrong aad and an invalid recipient key', async () => {
    const s = setupBaseS(hexToBytes(V.pkRm), hexToBytes(V.info), hexToBytes(V.ikmE));
    const ct = await sealWith(s, hexToBytes(V.aad0), hexToBytes(V.pt));
    const r = setupBaseR(s.enc, hexToBytes(V.skRm), hexToBytes(V.info));
    const bad = ct.slice();
    bad[0] ^= 1;
    await expect(openWith(r, hexToBytes(V.aad0), bad)).rejects.toThrow();
    await expect(openWith(r, utf8('Count-1'), ct)).rejects.toThrow();
    expect(() => setupBaseS(new Uint8Array(65))).toThrow();
    expect(() => setupBaseS(hexToBytes(V.pkRm).subarray(0, 64))).toThrow();
  });
});

describe('Oxide request framing', () => {
  const sk = p256.utils.randomPrivateKey();
  const pk = p256.getPublicKey(sk, false);
  const domain = {
    l1Portal: '0xCB99C58Fe81Ae6b2cB4835e46F7b703745879042',
    l2Token: '0x11d2bed21a36289fd6f6a6af93a546b5be7115caf957f0f700f42d56e25fe0a3',
    teeRegistry: '0x8b705C3519169F29850D156574ec377B686bd9CD',
    l1ChainId: 1n,
    rollupVersion: 2070860440n,
  };

  it('encodes the portal domain in 88 bytes', () => {
    const d = domainBytes(domain);
    expect(d.length).toBe(88);
    expect(bytesToHex(d.subarray(72, 80))).toBe('0000000000000001');
    expect(bytesToHex(d.subarray(80))).toBe((2070860440).toString(16).padStart(16, '0'));
    expect(() => domainBytes({ ...domain, l1Portal: '0x1234' })).toThrow();
  });

  it('a request opens only with the domain it was sealed for, and the answer only with that request', async () => {
    const body = utf8('{"method":"signTokenOperation"}');
    const sealed = await sealRequest(pk, body, domain);
    const enc = sealed.wire.subarray(0, 65);
    const ct = sealed.wire.subarray(65);
    const r = setupBaseR(enc, sk);
    const aad = concatBytes(TRANSPORT_LABELS.REQ_AAD_DOMAIN, domainBytes(domain));
    expect(new TextDecoder().decode(await openWith(r, aad, ct))).toBe('{"method":"signTokenOperation"}');
    await expect(openWith(r, TRANSPORT_LABELS.REQ_AAD, ct)).rejects.toThrow();
    // The enclave answers with a key exported from this request's context.
    const key = exportSecret(r, TRANSPORT_LABELS.RESP_EXPORT, 16);
    const answer = await aesGcmSeal(key, TRANSPORT_LABELS.RESP_NONCE, TRANSPORT_LABELS.RESP_AAD, utf8('ok'));
    expect(new TextDecoder().decode(await sealed.openResponse(answer))).toBe('ok');
    // An answer made for another request does not open.
    const other = await sealRequest(pk, body, domain);
    const r2 = setupBaseR(other.wire.subarray(0, 65), sk);
    const foreign = await aesGcmSeal(exportSecret(r2, TRANSPORT_LABELS.RESP_EXPORT, 16), TRANSPORT_LABELS.RESP_NONCE, TRANSPORT_LABELS.RESP_AAD, utf8('ok'));
    await expect(sealed.openResponse(foreign)).rejects.toThrow();
    await expect(aesGcmOpen(key, TRANSPORT_LABELS.RESP_NONCE, TRANSPORT_LABELS.REQ_AAD, answer)).rejects.toThrow();
  });
});
