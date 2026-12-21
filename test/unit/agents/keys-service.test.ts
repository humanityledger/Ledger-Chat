import { describe, expect, it } from 'vitest';
import { AGENT_KEY_RE, agentPepper, bearerAgentKey, hashAgentKey, newAgentKey, normalizeAgentName, sameDigest, MAX_ACTIVE_AGENTS } from '@/lib/agents/keys';
import { AgentError, agentSubjectInput, authenticateAgent, linkAgent, listAgents, revokeAgent } from '@/lib/agents/service';
import { memoryAgentStore } from '@/lib/agents/store';

const PEPPER = 'p'.repeat(40);
const OWNER = '0x' + 'ab'.repeat(20);
const AGENT = '0x' + 'cd'.repeat(20);
const addr = (n: number) => '0x' + n.toString(16).padStart(40, '0');

describe('agent keys', () => {
  it('are lca_ + 43 base64url characters, unique, hashed with a pepper', () => {
    const a = newAgentKey();
    const b = newAgentKey();
    expect(a).toMatch(AGENT_KEY_RE);
    expect(a).not.toBe(b);
    expect(hashAgentKey(a, PEPPER)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAgentKey(a, PEPPER)).not.toBe(hashAgentKey(a, 'q'.repeat(40)));
    expect(sameDigest(hashAgentKey(a, PEPPER), hashAgentKey(a, PEPPER))).toBe(true);
    expect(sameDigest(hashAgentKey(a, PEPPER), 'zz')).toBe(false);
  });

  it('agents stay off without a long pepper', () => {
    expect(agentPepper({})).toBeNull();
    expect(agentPepper({ AGENT_KEY_PEPPER: 'short' })).toBeNull();
    expect(agentPepper({ AGENT_KEY_PEPPER: PEPPER })).toBe(PEPPER);
  });

  it('only "Bearer lca_…" is read from the Authorization header', () => {
    const k = newAgentKey();
    expect(bearerAgentKey(`Bearer ${k}`)).toBe(k);
    for (const h of [k, `bearer ${k}`, `Bearer ${k} `, `Bearer ${k}x`, 'Bearer sk-123', '', null, undefined]) expect(bearerAgentKey(h as string)).toBeNull();
  });

  it('names: letters, digits, space, . _ -, up to 40', () => {
    expect(normalizeAgentName('  Claude   Code ')).toBe('Claude Code');
    expect(normalizeAgentName('Agent\n2')).toBe('Agent 2');
    for (const bad of ['', ' ', '<script>', 'a'.repeat(41), '[Claude]', 42]) expect(normalizeAgentName(bad)).toBeNull();
  });
});

describe('linking, listing, revoking, authenticating', () => {
  it('links an agent, returns the key once, stores only its hash', async () => {
    const store = memoryAgentStore();
    const { link, agentKey } = await linkAgent(store, OWNER.toUpperCase().replace('0X', '0x'), { address: AGENT, name: 'Claude Code' }, PEPPER);
    expect(link).toMatchObject({ agentAddress: AGENT, name: 'Claude Code', revokedAt: null });
    expect(JSON.stringify(store.rows)).not.toContain(agentKey);
    expect(store.rows[0].keyHash).toBe(hashAgentKey(agentKey, PEPPER));
    expect(JSON.stringify(await listAgents(store, OWNER))).not.toContain(store.rows[0].keyHash);
  });

  it('refuses bad input, self-links, duplicates and a sixth active agent', async () => {
    const store = memoryAgentStore();
    const code = async (p: Promise<unknown>) => { try { await p; return 'OK'; } catch (e) { return (e as AgentError).code; } };
    expect(await code(linkAgent(store, OWNER, { address: 'nope', name: 'x' }, PEPPER))).toBe('BAD_ADDRESS');
    expect(await code(linkAgent(store, OWNER, { address: AGENT, name: '<b>' }, PEPPER))).toBe('BAD_NAME');
    expect(await code(linkAgent(store, OWNER, { address: OWNER, name: 'me' }, PEPPER))).toBe('SELF_LINK');
    expect(await code(linkAgent(store, OWNER, { address: AGENT, name: 'a' }, PEPPER))).toBe('OK');
    expect(await code(linkAgent(store, OWNER, { address: AGENT.toUpperCase().replace('0X', '0x'), name: 'b' }, PEPPER))).toBe('ALREADY_LINKED');
    for (let i = 1; i < MAX_ACTIVE_AGENTS; i++) expect(await code(linkAgent(store, OWNER, { address: addr(i), name: `a${i}` }, PEPPER))).toBe('OK');
    expect(await code(linkAgent(store, OWNER, { address: addr(99), name: 'six' }, PEPPER))).toBe('TOO_MANY_AGENTS');
    const first = (await listAgents(store, OWNER)).find((a) => a.agentAddress === AGENT)!;
    await revokeAgent(store, OWNER, first.id);
    expect(await code(linkAgent(store, OWNER, { address: AGENT, name: 'again' }, PEPPER))).toBe('OK');
  });

  it('an owner can revoke only their own agents', async () => {
    const store = memoryAgentStore();
    const { link } = await linkAgent(store, OWNER, { address: AGENT, name: 'a' }, PEPPER);
    await expect(revokeAgent(store, addr(5), link.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(revokeAgent(store, OWNER, '../../x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await revokeAgent(store, OWNER, link.id);
    await expect(revokeAgent(store, OWNER, link.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('authenticates by key, refuses unknown and revoked keys, records last use', async () => {
    const store = memoryAgentStore();
    const { link, agentKey } = await linkAgent(store, OWNER, { address: AGENT, name: 'a' }, PEPPER);
    const now = new Date('2026-12-22T10:00:00Z');
    const rec = await authenticateAgent(store, `Bearer ${agentKey}`, PEPPER, now);
    expect(rec.agentAddress).toBe(AGENT);
    expect(store.rows[0].lastUsedAt).toEqual(now);
    await expect(authenticateAgent(store, `Bearer ${newAgentKey()}`, PEPPER)).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
    await expect(authenticateAgent(store, null, PEPPER)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(authenticateAgent(store, `Bearer ${agentKey}`, 'q'.repeat(40))).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await revokeAgent(store, OWNER, link.id);
    await expect(authenticateAgent(store, `Bearer ${agentKey}`, PEPPER)).rejects.toMatchObject({ code: 'AGENT_REVOKED', status: 403 });
  });

  it('the backend subject input is distinct from any wallet', () => {
    expect(agentSubjectInput(AGENT.toUpperCase().replace('0X', '0x'))).toBe(`agent:${AGENT}`);
  });
});
