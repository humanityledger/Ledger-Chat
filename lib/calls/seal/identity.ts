/**
 * lib/calls/seal/identity.ts: the certificate this page uses in its calls, and how to read whose certificate
 * is at the other end of a connection. 26 Dec 2026.
 *
 * WebRTC protects a call with a certificate made by each browser, and trusts whichever one the signalling
 * server hands over. That server is not trusted here: the fingerprint of the certificate travels in the
 * messages of the chat, which are end-to-end encrypted and signed by the person's device, and each side
 * compares it with the certificate really in use (docs/CALLS.md).
 */
export interface CallIdentity { certificate: RTCCertificate; fingerprint: Uint8Array }

const LINE = /^a=fingerprint:(\S+) ([0-9A-Fa-f:]+)\s*$/gm;
/** Anything a lenient browser could take for such a line. */
const LOOSE = /^\s*a\s*=\s*fingerprint/gim;

/**
 * The one SHA-256 fingerprint of an SDP, or null when there is none, there is more than one, or any other
 * kind stands beside it: the browser would accept a certificate that matches any of them. Browsers always
 * offer SHA-256, so null is never a person with an odd browser.
 */
export function sdpFingerprint(sdp: unknown): Uint8Array | null {
  if (typeof sdp !== 'string') return null;
  const lines = [...sdp.matchAll(LINE)];
  if (!lines.length || (sdp.match(LOOSE) ?? []).length !== lines.length) return null;
  let found: string | null = null;
  for (const m of lines) {
    const hex = m[2].replaceAll(':', '').toLowerCase();
    if (m[1].toLowerCase() !== 'sha-256' || hex.length !== 64 || (found !== null && found !== hex)) return null;
    found = hex;
  }
  return Uint8Array.from(found!.match(/../g)!, (x) => parseInt(x, 16));
}

/** The certificate of the caller, in the first bytes of the last field of an offer: version 1, flags, 32 bytes (agreement.ts, which is not loaded until there is a call). */
export function offerFingerprint(field: string): Uint8Array | null {
  try {
    const head = Uint8Array.from(atob(field.slice(0, 48).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    return head.length === 36 && head[0] === 1 ? head.slice(2, 34) : null;
  } catch { return null; }
}

/** Whose certificate somebody who dials us shows, or somebody we dialled. `undefined`: none yet. */
export function shownFingerprint(conn: any): Uint8Array | null | undefined {
  const dialled = conn?.options?._payload?.sdp?.sdp;
  return dialled !== undefined ? sdpFingerprint(dialled) : remoteFingerprint(conn);
}

/**
 * Whose certificate is at the other end of a connection, by its description. `undefined`: it has none yet.
 * `null`: it has one that cannot be read, which is never taken for good.
 */
export function remoteFingerprint(conn: any): Uint8Array | null | undefined {
  const pc: RTCPeerConnection | undefined = conn?.peerConnection;
  const sdp = pc?.currentRemoteDescription?.sdp ?? pc?.remoteDescription?.sdp;
  return sdp === undefined ? undefined : sdpFingerprint(sdp);
}

/** The certificate itself, once connected, hashed here. `null`: this browser does not give it (Firefox). */
export async function certificateInUse(conn: any): Promise<Uint8Array | null> {
  try {
    const pc: any = conn?.peerConnection;
    const t = pc?.sctp?.transport ?? pc?.getReceivers?.()[0]?.transport;
    const [der] = t?.getRemoteCertificates?.() ?? [];
    return der ? new Uint8Array(await crypto.subtle.digest('SHA-256', der)) : null;
  } catch { return null; }
}

export function sameBytes(a: Uint8Array | null | undefined, b: Uint8Array | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

/** A certificate of our own and its fingerprint; null where the browser cannot say it. */
export async function newCallIdentity(): Promise<CallIdentity | null> {
  try {
    const certificate = await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' } as EcKeyGenParams);
    const said = (certificate as any).getFingerprints?.().find((f: any) => /^sha-256$/i.test(f.algorithm ?? ''))?.value as string | undefined;
    let fingerprint = said ? sdpFingerprint(`a=fingerprint:sha-256 ${said}`) : null;
    if (!fingerprint) {
      // Browsers without getFingerprints say it in any offer made with the certificate.
      const pc = new RTCPeerConnection({ certificates: [certificate] });
      try { pc.createDataChannel('x'); fingerprint = sdpFingerprint((await pc.createOffer()).sdp); } finally { pc.close(); }
    }
    return fingerprint ? { certificate, fingerprint } : null;
  } catch { return null; }
}

const RENEW_MS = 24 * 3600_000;
let mine: Promise<CallIdentity | null> | null = null;
let until = 0;

/**
 * One certificate for as long as the page lives, so a call that moves to another network is still the same
 * person. Null where the browser cannot say its own fingerprint: calls then work as they always did.
 */
export function callIdentity(now: number = Date.now()): Promise<CallIdentity | null> {
  if (mine && now < until) return mine;
  mine = newCallIdentity();
  until = now + RENEW_MS; // until the certificate says its own date
  void mine.then((id) => { if (id) until = id.certificate.expires - RENEW_MS; else mine = null; });
  return mine;
}
