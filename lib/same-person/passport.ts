/**
 * "The same passport as before", checked on the phone of whoever receives it (docs/design/SAME_PERSON.md §2).
 *
 * The person asks ZKPassport for a proof that says nothing about them except: a real document, a live face that matches its
 * photo, and, bound into the proof, this inbox and this device. ZKPassport gives with it an identifier of the document that
 * is the same every time for the same document, and different for every website and purpose (scope). The proof travels
 * encrypted, once, in our file storage; every chat gets a short pointer.
 *
 * A contact's phone downloads it only when it has to decide about a new device, and checks it with ZKPassport's verifier
 * running on that phone (never sent to ZKPassport's own verifier): the proof, the circuits it was made with, and the
 * registry of countries' certificates on Ethereum. Then it compares the identifier with the ones that person had shown
 * before. Our server only stores ciphertext: it cannot make, change or read a proof.
 *
 * What it rests on: ZKPassport's circuits and their registry, the proof system (UltraHonk over BN254, lib/security/bn254.ts)
 * and the face check of the ZKPassport app.
 */
import { decryptAttachment, parseAttachmentMessage } from '@/lib/chat/remote-attachment';
import type { Att, PassportStatement } from './core';
import { MAX_PROOF_BYTES } from './core';

export const SAME_PERSON_SCOPE = 'ledgerchat-same-person-v1';
/** A proof is accepted for this long after it was made; it names its device, so it cannot speak for another. */
export const PROOF_VALID_DAYS = 400;
/** NullifierType of @zkpassport/sdk: a real document gives 0; 2 is a mock passport, only in local dev mode. */
const NON_SALTED = 0;
const NON_SALTED_MOCK = 2;

/** What the proof is bound to. ZKPassport allows 509 bytes of bound data; this is 135. */
export const bindingFor = (inbox: string, id: string): string => `lcsp1:${inbox.toLowerCase()}:${id.toLowerCase()}`;

export interface PassportBlob { v: 1; domain: string; proofs: unknown[]; queryResult: any }
export interface Setup { domain: string; devMode: boolean }

/** The SDK, as the browser bundle has it; a test passes its own. */
export type Sdk = { ZKPassport: new (domain: string) => any };
export const loadSdk = (): Promise<Sdk> => import('@zkpassport/sdk') as Promise<Sdk>;

/** The query both sides build: no data disclosed, a live face, and the binding. */
export const buildQuery = (builder: any, inbox: string, id: string) => builder.facematch('strict').bind('custom_data', bindingFor(inbox, id));

/**
 * The document identifier the proof gives, or null. Every check fails closed. `expected` is what the proof must be about:
 * this person's inbox and the device the statement names, for the domain this application runs under.
 */
export async function checkPassport(blob: unknown, expected: { inbox: string; id: string } & Setup, sdk: Sdk): Promise<string | null> {
  const b = blob as Partial<PassportBlob> | null;
  if (!b || b.v !== 1 || b.domain !== expected.domain || !Array.isArray(b.proofs) || !b.proofs.length || b.proofs.length > 24 || !b.queryResult || typeof b.queryResult !== 'object') return null;
  let out: any;
  try {
    const zk = new sdk.ZKPassport(expected.domain);
    const { query } = buildQuery(zk.createQuery(), expected.inbox, expected.id).done() as { query: unknown };
    // Locally only: "auto" would send the proof to ZKPassport's verifier when the local check fails.
    out = await zk.verify({ proofs: b.proofs, originalQuery: query, queryResult: b.queryResult, scope: SAME_PERSON_SCOPE, devMode: expected.devMode, validity: PROOF_VALID_DAYS * 86_400, verifierMode: 'local' });
  } catch { return null; }
  if (out?.verified !== true || out?.queryResultErrors) return null;
  const type = Number(out.uniqueIdentifierType);
  if (type !== NON_SALTED && !(expected.devMode && type === NON_SALTED_MOCK)) return null;
  const doc = String(typeof out.uniqueIdentifier === 'string' ? out.uniqueIdentifier : out.uniqueIdentifier?.toString?.() ?? '');
  if (!doc) return null;
  if (b.queryResult.facematch?.passed !== true) return null;
  if (String(b.queryResult.bind?.custom_data ?? '') !== bindingFor(expected.inbox, expected.id)) return null;
  return doc;
}

/** The proof a statement points to: downloaded, its digest checked, decrypted. Null if anything is off. */
export async function fetchBlob(att: Att, fetcher: typeof fetch = fetch): Promise<unknown> {
  try {
    const r = await fetcher(att.url, { credentials: 'include', cache: 'no-store' });
    if (!r.ok) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.byteLength > MAX_PROOF_BYTES + 64) return null;
    return JSON.parse(new TextDecoder().decode(await decryptAttachment(bytes, att)));
  } catch { return null; }
}

/** Where the application asks for proofs, and whether it accepts mock passports (local development only). */
let setup: Promise<Setup | null> | null = null;
export const readSetup = (fetcher: typeof fetch = fetch): Promise<Setup | null> =>
  (setup ??= fetcher('/api/personhood/same-person', { credentials: 'include', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j && typeof j.domain === 'string' ? { domain: j.domain, devMode: j.devMode === true } : null))
    .catch(() => null)
    .then((v) => { if (!v) setup = null; return v; }));

/** Proofs checked on this device, by the digest of their ciphertext: each is downloaded and checked once. */
const CHECKED_KEY = 'hl.same-person.passports.v1';
const CHECKED_MAX = 200;
type Checked = Record<string, { doc: string | null; at: number }>;
const readChecked = (): Checked => { try { const j = JSON.parse(localStorage.getItem(CHECKED_KEY) ?? '{}'); return j && typeof j === 'object' ? j : {}; } catch { return {}; } };
function keepChecked(digest: string, doc: string | null): void {
  try {
    const all = readChecked();
    all[digest] = { doc, at: Date.now() };
    const keys = Object.keys(all).sort((a, b) => all[a].at - all[b].at);
    for (const k of keys.slice(0, Math.max(0, keys.length - CHECKED_MAX))) delete all[k];
    localStorage.setItem(CHECKED_KEY, JSON.stringify(all));
  } catch { /* full or blocked: it is checked again next time */ }
}

/** For World.passport: the document identifier of a statement, checked here once and remembered with what it was about. */
export async function passportOf(s: PassportStatement, deps: { sdk?: () => Promise<Sdk>; fetcher?: typeof fetch } = {}): Promise<string | null> {
  // The same file named in a statement about another device is checked again, and fails: a proof names its device.
  const key = `${s.att.contentDigest}:${s.inbox}:${s.id}`;
  const seen = readChecked()[key];
  if (seen) return seen.doc;
  const where = await readSetup(deps.fetcher);
  if (!where) return null;
  const blob = await fetchBlob(s.att, deps.fetcher);
  const doc = blob ? await checkPassport(blob, { inbox: s.inbox, id: s.id, ...where }, await (deps.sdk ?? loadSdk)()) : null;
  // A failed download is not remembered: it may be the network.
  if (blob) keepChecked(key, doc);
  return doc;
}

export type Phase = 'starting' | 'waiting' | 'received' | 'generating' | 'saving';
const RESUME_KEY = 'hl.same-person.passport-request.v1';
const RESUME_MS = 15 * 60_000;
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h: string) => Uint8Array.from(h.match(/.{2}/g) ?? [], (x) => parseInt(x, 16));

/** A request opened on this phone that sent the person to the ZKPassport app, waiting for them to come back. */
export function pendingRequest(): { inbox: string; id: string; kp: { privateKey: Uint8Array; publicKey: Uint8Array } } | null {
  try {
    const j = JSON.parse(localStorage.getItem(RESUME_KEY) ?? 'null');
    if (!j || Date.now() - Number(j.at) > RESUME_MS) return null;
    return { inbox: j.inbox, id: j.id, kp: { privateKey: unhex(j.kp.privateKey), publicKey: unhex(j.kp.publicKey) } };
  } catch { return null; }
}
export const forgetRequest = () => { try { localStorage.removeItem(RESUME_KEY); } catch { /* fine */ } };

/**
 * Asks ZKPassport for the proof of this device. `onUrl` gets the link (a QR on a computer, a button on a phone). On a phone the
 * ZKPassport app sends the person back to the chat, which picks the same request up again (`resume`).
 */
export async function requestProof(o: {
  inbox: string; id: string; name: string; purpose: string; onUrl: (url: string) => void; onPhase: (p: Phase) => void;
  phone: boolean; resume?: { privateKey: Uint8Array; publicKey: Uint8Array };
}): Promise<PassportBlob> {
  const where = await readSetup();
  if (!where) throw new Error('NOT_CONFIGURED');
  const mod = await loadSdk();
  const zk = new mod.ZKPassport(where.domain);
  const builder = await zk.request({
    name: o.name, logo: `${window.location.origin}/apple-touch-icon.png`, purpose: o.purpose, scope: SAME_PERSON_SCOPE,
    ...(o.phone ? { returnDeepLink: `${window.location.origin}/chat?samepassport=1` } : {}),
    ...(o.resume ? { keyPairOverride: o.resume, replayMissedMessages: true } : {}),
    ...(where.devMode ? { devMode: true } : {}),
  });
  const req = await Promise.resolve(buildQuery(builder, o.inbox, o.id).done()) as any;
  if (!req || typeof req.url !== 'string') throw new Error('NO_LINK');
  if (!o.resume && o.phone) {
    try {
      const kp = zk.getRequestKeyPair?.(req.requestId);
      if (kp) localStorage.setItem(RESUME_KEY, JSON.stringify({ inbox: o.inbox, id: o.id, kp: { privateKey: hex(kp.privateKey), publicKey: hex(kp.publicKey) }, at: Date.now() }));
    } catch { /* storage blocked: the request still works while this page stays open */ }
  }
  o.onUrl(String(req.url));
  o.onPhase(o.resume ? 'generating' : 'waiting');
  return new Promise<PassportBlob>((done, fail) => {
    const collected: unknown[] = [];
    let over = false;
    req.onRequestReceived?.(() => o.onPhase('received'));
    req.onGeneratingProof?.(() => o.onPhase('generating'));
    req.onProofGenerated?.((p: unknown) => { collected.push(p); });
    const finish = (r: { proofs?: unknown[]; result?: unknown }) => {
      if (over) return;
      over = true;
      forgetRequest();
      done({ v: 1, domain: where.domain, proofs: Array.isArray(r?.proofs) && r.proofs.length ? r.proofs : collected, queryResult: r?.result });
    };
    if (typeof req.onSuccess === 'function') req.onSuccess(finish); else req.onResult?.(finish);
    req.onReject?.(() => { if (!over) { over = true; forgetRequest(); fail(new Error('REJECTED')); } });
    req.onError?.(() => { if (!over) { over = true; fail(new Error('BRIDGE')); } });
  });
}

/** The proof, encrypted, in our file storage: what goes in the chats is the pointer. */
export async function storeProof(blob: PassportBlob): Promise<Att> {
  const { prepareAttachmentMessage } = await import('@/lib/chat/send-attachment');
  const json = new TextEncoder().encode(JSON.stringify(blob));
  if (json.byteLength > MAX_PROOF_BYTES) throw new Error('TOO_LARGE');
  const prepared = await prepareAttachmentMessage(new Blob([json as BlobPart], { type: 'application/json' }), { filename: 'passport-proof.json', mimeType: 'application/json' });
  const m = prepared.mode === 'encrypted' ? parseAttachmentMessage(prepared.message) : null;
  if (!m) throw new Error('STORAGE');
  return { url: m.url, contentDigest: m.contentDigest, secret: m.secret, salt: m.salt, nonce: m.nonce, contentLength: m.contentLength };
}
