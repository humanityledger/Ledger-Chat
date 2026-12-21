/**
 * lib/agents/service.ts: linking, listing, revoking and authenticating agents
 * (docs/design/AGENT_BRIDGE.md §1–§2). Pure rules over an AgentStore; the routes add sessions,
 * rate limits and HTTP. Server only.
 *
 * Rules:
 *  - at most MAX_ACTIVE_AGENTS active links per owner; an agent address is linked once per owner;
 *  - an owner cannot link their own wallet address as an agent;
 *  - the key is returned once, at creation; only its HMAC is stored;
 *  - a revoked key is refused with AGENT_REVOKED; an unknown key with UNAUTHORIZED;
 *  - a link never grants a session, a wallet, a payment or a personhood credential: the only thing an
 *    agent key buys is a 10-minute credential for our own XMTP backend (app/api/agents/xmtp-token).
 */
import { MAX_ACTIVE_AGENTS, bearerAgentKey, hashAgentKey, newAgentKey, normalizeAgentAddress, normalizeAgentName } from './keys';
import type { AgentLinkRecord, AgentStore } from './store';

export type AgentErrorCode =
  | 'BAD_ADDRESS' | 'BAD_NAME' | 'SELF_LINK' | 'ALREADY_LINKED' | 'TOO_MANY_AGENTS'
  | 'NOT_FOUND' | 'UNAUTHORIZED' | 'AGENT_REVOKED';

export class AgentError extends Error {
  constructor(public readonly code: AgentErrorCode, public readonly status: number) {
    super(code);
  }
}

/** What an owner sees about a link: never the hash. */
export interface AgentLinkView {
  id: string;
  agentAddress: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export function toView(r: AgentLinkRecord): AgentLinkView {
  return {
    id: r.id,
    agentAddress: r.agentAddress,
    name: r.name,
    createdAt: r.createdAt.toISOString(),
    lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
    revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
  };
}

export async function linkAgent(store: AgentStore, ownerWallet: string, input: { address?: unknown; name?: unknown }, pepper: string) {
  const owner = normalizeAgentAddress(ownerWallet);
  const address = normalizeAgentAddress(input.address);
  if (!owner || !address) throw new AgentError('BAD_ADDRESS', 400);
  const name = normalizeAgentName(input.name);
  if (!name) throw new AgentError('BAD_NAME', 400);
  if (address === owner) throw new AgentError('SELF_LINK', 400);
  const existing = await store.listByOwner(owner);
  const active = existing.filter((r) => !r.revokedAt);
  if (active.some((r) => r.agentAddress === address)) throw new AgentError('ALREADY_LINKED', 409);
  if (active.length >= MAX_ACTIVE_AGENTS) throw new AgentError('TOO_MANY_AGENTS', 409);
  const agentKey = newAgentKey();
  const rec = await store.create({ ownerWallet: owner, agentAddress: address, name, keyHash: hashAgentKey(agentKey, pepper) });
  return { link: toView(rec), agentKey };
}

export async function listAgents(store: AgentStore, ownerWallet: string): Promise<AgentLinkView[]> {
  const owner = normalizeAgentAddress(ownerWallet);
  if (!owner) throw new AgentError('BAD_ADDRESS', 400);
  return (await store.listByOwner(owner)).map(toView);
}

export async function revokeAgent(store: AgentStore, ownerWallet: string, id: unknown, now = new Date()): Promise<void> {
  const owner = normalizeAgentAddress(ownerWallet);
  if (!owner || typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new AgentError('NOT_FOUND', 404);
  if (!(await store.revoke(owner, id, now))) throw new AgentError('NOT_FOUND', 404);
}

/** The agent behind an Authorization header, or an AgentError. Updates lastUsedAt. */
export async function authenticateAgent(store: AgentStore, authorization: string | null | undefined, pepper: string, now = new Date()): Promise<AgentLinkRecord> {
  const key = bearerAgentKey(authorization);
  if (!key) throw new AgentError('UNAUTHORIZED', 401);
  const hash = hashAgentKey(key, pepper);
  const rec = await store.findByKeyHash(hash);
  if (!rec) throw new AgentError('UNAUTHORIZED', 401);
  if (rec.revokedAt) throw new AgentError('AGENT_REVOKED', 403);
  await store.touch(rec.id, now);
  return rec;
}

/** The backend credential subject for an agent: distinct from any wallet's, stable per agent. */
export function agentSubjectInput(agentAddress: string): string {
  return `agent:${agentAddress.toLowerCase()}`;
}
