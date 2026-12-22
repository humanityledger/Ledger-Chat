/**
 * lib/agents/pairing.ts: link an agent by approving a short code on the phone, with nothing to copy
 * (docs/design/AGENT_BRIDGE.md §5). The same shape as RFC 8628 (device authorization). Server only.
 *
 *   computer  POST /api/agents/pair/start    { address, name, computer, pub, sig } -> { id, secret, code }
 *   phone     POST /api/agents/pair/lookup   { code }           signed in: who is asking
 *   phone     POST /api/agents/pair/approve  { code, approve }  signed in: links the agent, or refuses
 *   computer  POST /api/agents/pair/poll     { id, secret }     -> pending | denied | the sealed key, once
 *
 * Rules:
 *  - the agent signs its request with its own key, so nobody can ask for an address they do not
 *    control, nor swap the key the answer is sealed for;
 *  - the code is 8 characters (39 bits), lives 10 minutes, and is spent by the first answer;
 *  - the agent key is sealed for the computer's one-time P-256 key (ECDH, HKDF-SHA256, AES-256-GCM),
 *    so it is never at rest in Redis in the clear, and leaves it on the first poll;
 *  - whoever approves becomes the account the computer obeys, so the computer shows that account and
 *    saves nothing until the person there confirms it (someone who saw the code could approve first);
 *  - approving links under the rules of service.ts. The same agent linked again replaces its old key.
 */
import { createCipheriv, createECDH, createHash, hkdfSync, randomBytes, randomInt } from 'node:crypto';
import { normalizeAgentAddress, normalizeAgentName } from './keys';
import { AgentError, linkAgent, listAgents, revokeAgent, type AgentLinkView } from './service';
import type { AgentStore } from './store';
import { hashClaim, readKey, sameHash, setFor, setOnce, takeOnce } from '@/lib/security/qrLogin';

export const PAIR_TTL_SEC = 600;
/** No 0/O, 1/I/L or U: easy to read aloud and to type. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; // 30 characters
export const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{8}$`);
export const PUB_RE = /^[A-Za-z0-9_-]{87}$/; // uncompressed P-256 point, 65 bytes
const ID_RE = /^ap1-[0-9a-f]{32}$/;
const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
const SIG_RE = /^0x[0-9a-fA-F]{130}$/;

export interface PairKv {
  setOnce(key: string, value: string, ttlSec: number): Promise<boolean>;
  setFor(key: string, value: string, ttlSec: number): Promise<void>;
  read(key: string): Promise<string | null>;
  take(key: string): Promise<string | null>;
}
export const redisPairKv: PairKv = { setOnce, setFor, read: readKey, take: takeOnce };

export type PairErrorCode = 'BAD_REQUEST' | 'BAD_SIGNATURE' | 'CODE_NOT_FOUND' | 'EXPIRED' | 'UNAVAILABLE';
export class PairError extends Error {
  constructor(public readonly code: PairErrorCode, public readonly status: number) { super(code); }
}

/** What the agent signs (EIP-191). packages/ledgerchat-agent/src/pair.js builds the same text. */
export function pairStatement(p: { address: string; name: string; computer: string; pub: string }): string {
  return `Ledger Chat: link this agent\nAddress: ${p.address.toLowerCase()}\nName: ${p.name}\nComputer: ${p.computer}\nKey: ${p.pub}`;
}

interface PairRequest { id: string; address: string; name: string; computer: string; pub: string; at: number }
export interface PairView { address: string; name: string; computer: string; at: number; relink: boolean }

const codeKey = (code: string) => `agentpair:code:${createHash('sha256').update(code).digest('hex')}`;
const idKey = (id: string) => `agentpair:id:${id}`;
const answerKey = (id: string) => `agentpair:answer:${id}`;

/** What a person types: any case, with or without the dash. */
export function normalizeCode(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 40) return null;
  const c = v.toUpperCase().replace(/[\s-]/g, '');
  return CODE_RE.test(c) ? c : null;
}
const newCode = () => Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export function sealFor(pub: string, id: string, value: object): { epk: string; iv: string; ct: string } {
  const ecdh = createECDH('prime256v1');
  const epk = ecdh.generateKeys();
  const shared = ecdh.computeSecret(Buffer.from(pub, 'base64url')); // throws on a point off the curve
  const key = Buffer.from(hkdfSync('sha256', shared, id, 'ledgerchat-agent/link/v1', 32));
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(id));
  const ct = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final(), c.getAuthTag()]);
  key.fill(0);
  shared.fill(0);
  return { epk: epk.toString('base64url'), iv: iv.toString('base64url'), ct: ct.toString('base64url') };
}

export async function startPairing(kv: PairKv, body: Record<string, unknown>, now = Date.now()) {
  const address = normalizeAgentAddress(body.address);
  const name = normalizeAgentName(body.name);
  const computer = normalizeAgentName(body.computer);
  const { pub, sig } = body;
  if (!address || !name || !computer || typeof pub !== 'string' || !PUB_RE.test(pub) || typeof sig !== 'string' || !SIG_RE.test(sig)) throw new PairError('BAD_REQUEST', 400);
  const id = `ap1-${randomBytes(16).toString('hex')}`;
  try { sealFor(pub, id, {}); } catch { throw new PairError('BAD_REQUEST', 400); }
  const { recoverMessageAddress } = await import('viem');
  const signer = await recoverMessageAddress({ message: pairStatement({ address, name, computer, pub }), signature: sig as `0x${string}` }).catch(() => '');
  if (signer.toLowerCase() !== address) throw new PairError('BAD_SIGNATURE', 401);

  const secret = randomBytes(32).toString('base64url');
  const req: PairRequest = { id, address, name, computer, pub, at: now };
  if (!(await kv.setOnce(idKey(id), hashClaim(secret), PAIR_TTL_SEC))) throw new PairError('UNAVAILABLE', 503);
  for (let i = 0; i < 3; i++) {
    const code = newCode();
    if (await kv.setOnce(codeKey(code), JSON.stringify(req), PAIR_TTL_SEC)) return { id, secret, code, expiresIn: PAIR_TTL_SEC };
  }
  throw new PairError('UNAVAILABLE', 503);
}

const parse = (raw: string | null): PairRequest => {
  if (!raw) throw new PairError('CODE_NOT_FOUND', 404);
  return JSON.parse(raw) as PairRequest;
};
const codeOf = (v: unknown): string => {
  const c = normalizeCode(v);
  if (!c) throw new PairError('CODE_NOT_FOUND', 404);
  return c;
};

export async function lookupPairing(kv: PairKv, store: AgentStore, owner: string, code: unknown): Promise<PairView> {
  const r = parse(await kv.read(codeKey(codeOf(code))));
  const relink = (await listAgents(store, owner)).some((a) => !a.revokedAt && a.agentAddress === r.address);
  return { address: r.address, name: r.name, computer: r.computer, at: r.at, relink };
}

export async function answerPairing(kv: PairKv, store: AgentStore, owner: string, body: { code?: unknown; approve?: unknown }, pepper: string, now = Date.now()): Promise<{ agent: AgentLinkView | null; owner?: string }> {
  if (typeof body.approve !== 'boolean') throw new PairError('BAD_REQUEST', 400);
  const key = codeKey(codeOf(body.code));
  const r = parse(await kv.take(key)); // spent here: a second approval finds nothing
  const left = Math.max(30, PAIR_TTL_SEC - Math.floor((now - r.at) / 1000));
  if (!body.approve) {
    await kv.setFor(answerKey(r.id), JSON.stringify({ status: 'denied' }), left);
    return { agent: null };
  }
  try {
    // The agent proved it holds this address, so linking it again replaces its lost or old key.
    const old = (await listAgents(store, owner)).find((a) => !a.revokedAt && a.agentAddress === r.address);
    if (old) await revokeAgent(store, owner, old.id, new Date(now));
    const { link, agentKey } = await linkAgent(store, owner, { address: r.address, name: r.name }, pepper);
    await kv.setFor(answerKey(r.id), JSON.stringify({ status: 'approved', ...sealFor(r.pub, r.id, { agentKey, owner: owner.toLowerCase() }) }), left);
    return { agent: link, owner: owner.toLowerCase() }; // the phone shows its ending, to compare with the computer
  } catch (e) {
    // Five agents already, or the person's own address: the code can be used once that is fixed.
    if (e instanceof AgentError) await kv.setFor(key, JSON.stringify(r), left);
    throw e;
  }
}

export async function pollPairing(kv: PairKv, body: { id?: unknown; secret?: unknown }): Promise<Record<string, unknown>> {
  const { id, secret } = body;
  if (typeof id !== 'string' || !ID_RE.test(id) || typeof secret !== 'string' || !SECRET_RE.test(secret)) throw new PairError('BAD_REQUEST', 400);
  const hash = await kv.read(idKey(id));
  if (!hash) throw new PairError('EXPIRED', 410);
  if (!sameHash(hash, hashClaim(secret))) throw new PairError('EXPIRED', 410);
  const answer = await kv.take(answerKey(id));
  if (!answer) return { status: 'pending' };
  await kv.take(idKey(id));
  return JSON.parse(answer);
}
