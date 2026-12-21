/**
 * lib/agents/store.ts: where agent links live. The service (lib/agents/service.ts) depends on this
 * interface only, so its rules are tested against the in-memory store and the routes use Prisma.
 * Server only.
 */
export interface AgentLinkRecord {
  id: string;
  ownerWallet: string;
  agentAddress: string;
  name: string;
  keyHash: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
}

export interface AgentStore {
  create(data: Pick<AgentLinkRecord, 'ownerWallet' | 'agentAddress' | 'name' | 'keyHash'>): Promise<AgentLinkRecord>;
  listByOwner(ownerWallet: string): Promise<AgentLinkRecord[]>;
  findActiveByKeyHash(keyHash: string): Promise<AgentLinkRecord | null>;
  findByKeyHash(keyHash: string): Promise<AgentLinkRecord | null>;
  revoke(ownerWallet: string, id: string, at: Date): Promise<boolean>;
  touch(id: string, at: Date): Promise<void>;
}

export function memoryAgentStore(): AgentStore & { rows: AgentLinkRecord[] } {
  const rows: AgentLinkRecord[] = [];
  let n = 0;
  return {
    rows,
    async create(d) {
      const r: AgentLinkRecord = { id: `agent_${++n}`, ...d, createdAt: new Date(), lastUsedAt: null, revokedAt: null };
      rows.push(r);
      return { ...r };
    },
    async listByOwner(owner) {
      return rows.filter((r) => r.ownerWallet === owner).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map((r) => ({ ...r }));
    },
    async findActiveByKeyHash(h) {
      const r = rows.find((x) => x.keyHash === h && !x.revokedAt);
      return r ? { ...r } : null;
    },
    async findByKeyHash(h) {
      const r = rows.find((x) => x.keyHash === h);
      return r ? { ...r } : null;
    },
    async revoke(owner, id, at) {
      const r = rows.find((x) => x.id === id && x.ownerWallet === owner && !x.revokedAt);
      if (!r) return false;
      r.revokedAt = at;
      return true;
    },
    async touch(id, at) {
      const r = rows.find((x) => x.id === id);
      if (r) r.lastUsedAt = at;
    },
  };
}

/** The Prisma store (model AgentLink in prisma/schema.prisma). Loaded lazily by the routes. */
export async function prismaAgentStore(): Promise<AgentStore> {
  const { prisma } = await import('@/lib/prisma');
  const db = prisma.agentLink;
  return {
    create: (data) => db.create({ data }),
    listByOwner: (ownerWallet) => db.findMany({ where: { ownerWallet }, orderBy: { createdAt: 'desc' } }),
    findActiveByKeyHash: (keyHash) => db.findFirst({ where: { keyHash, revokedAt: null } }),
    findByKeyHash: (keyHash) => db.findUnique({ where: { keyHash } }),
    async revoke(ownerWallet, id, at) {
      const r = await db.updateMany({ where: { id, ownerWallet, revokedAt: null }, data: { revokedAt: at } });
      return r.count > 0;
    },
    async touch(id, at) {
      await db.update({ where: { id }, data: { lastUsedAt: at } }).catch(() => {});
    },
  };
}
