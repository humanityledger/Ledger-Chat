/**
 * Security review, 6 December 2026: the issuer side of the Aztec human credential, run against an
 * in-memory database (M-1 screening version and revocation, L-3 64-bit expiry and error codes, L-4 and
 * R-1 snapshots, L-6 re-binding). The hashes are the real Poseidon2 of lib/aztec/credential-tree.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, any>;
const mem = {
  bindings: [] as Row[],
  documents: [] as Row[],
  screenings: [] as Row[],
  credentials: [] as Row[],
  snapshots: [] as Row[],
  failCreate: null as null | { code?: string },
};
let nextId = 1;
let nextSnap = 1;
const pick = (r: Row, select?: Row) => (select ? Object.fromEntries(Object.keys(select).map((k) => [k, r[k]])) : { ...r });
const inList = (v: unknown, w: any) => (w && typeof w === 'object' && 'in' in w ? w.in.includes(v) : v === w);
const matches = (r: Row, where: Row = {}) =>
  Object.entries(where).every(([k, w]) => {
    if (w && typeof w === 'object' && 'not' in w) return r[k] !== w.not;
    return inList(r[k], w);
  });

const fake = {
  personhoodBinding: {
    findUnique: async ({ where }: any) => mem.bindings.find((b) => b.wallet === where.wallet) ?? null,
    findMany: async ({ where, select }: any) => mem.bindings.filter((b) => matches(b, where)).map((b) => pick(b, select)),
  },
  personhoodDocument: {
    findMany: async ({ where, select }: any) => mem.documents.filter((b) => matches(b, where)).map((b) => pick(b, select)),
  },
  personhoodScreening: {
    findMany: async ({ where, select }: any) => mem.screenings.filter((b) => matches(b, where)).map((b) => pick(b, select)),
    upsert: async ({ where, create, update }: any) => {
      const r = mem.screenings.find((x) => x.docKey === where.docKey);
      if (r) Object.assign(r, update);
      else mem.screenings.push({ ...create });
    },
    deleteMany: async ({ where }: any) => { mem.screenings = mem.screenings.filter((x) => x.docKey !== where.docKey); },
  },
  humanCredential: {
    findUnique: async ({ where }: any) => mem.credentials.find((c) => c.wallet === where.wallet) ?? null,
    findMany: async ({ where, select }: any) => mem.credentials.filter((c) => matches(c, where)).sort((a, b) => a.id - b.id).map((c) => pick(c, select)),
    create: async ({ data }: any) => {
      if (mem.failCreate) throw mem.failCreate;
      if (mem.credentials.some((c) => c.wallet === data.wallet || c.commitment === data.commitment)) throw { code: 'P2002' };
      const row = { id: nextId++, revokedAt: null, publishedAt: null, ...data };
      mem.credentials.push(row);
      return { ...row };
    },
    update: async ({ where, data }: any) => {
      const r = mem.credentials.find((c) => matches(c, where));
      if (!r) throw { code: 'P2025' };
      Object.assign(r, data);
      return { ...r };
    },
    updateMany: async ({ where, data }: any) => {
      const rs = mem.credentials.filter((c) => matches(c, where));
      rs.forEach((r) => Object.assign(r, data));
      return { count: rs.length };
    },
  },
  credentialSnapshot: {
    upsert: async ({ where, create }: any) => {
      const r = mem.snapshots.find((s) => s.root === where.root);
      if (r) return r;
      const row = { id: nextSnap++, publishedAt: null, publishTx: null, ...create };
      mem.snapshots.push(row);
      return row;
    },
    updateMany: async ({ where, data }: any) => {
      const rs = mem.snapshots.filter((s) => matches(s, where));
      rs.forEach((r) => Object.assign(r, data));
      return { count: rs.length };
    },
    findFirst: async ({ where, select }: any) => {
      const r = [...mem.snapshots].filter((s) => matches(s, where)).sort((a, b) => b.id - a.id)[0];
      return r ? pick(r, select) : null;
    },
    findUnique: async ({ where, select }: any) => {
      const r = mem.snapshots.find((s) => matches(s, where));
      return r ? pick(r, select) : null;
    },
  },
};

// The factory reads the fake through globalThis, so it never touches a variable before it exists.
(globalThis as any).__credentialFake = fake;
vi.mock('@/lib/prisma', () => ({ prisma: new Proxy({}, { get: (_t, k) => (globalThis as any).__credentialFake[k] }) }));

const { issueCredential, createSnapshot, markPublished, credentialPath, revokeCredential, CREDENTIAL_TTL_S, REBIND_WINDOW_S } = await import('@/lib/personhood/credential');
const { recordScreening, SCREENING_LIST_VERSION } = await import('@/lib/personhood/screening');

const W = '0x' + 'a'.repeat(40);
const W2 = '0x' + 'b'.repeat(40);
const T0 = 1_800_000_000_000; // ms
const C1 = '0x' + '1'.repeat(64);
const C2 = '0x' + '2'.repeat(64);

async function verified(wallet: string, docKey: string, at = new Date(T0)) {
  mem.bindings.push({ wallet, docKey });
  await recordScreening(docKey, 'ESP', at);
}

beforeEach(() => {
  mem.bindings = []; mem.documents = []; mem.screenings = []; mem.credentials = []; mem.snapshots = []; mem.failCreate = null;
  nextId = 1; nextSnap = 1;
});

describe('issuance (M-1, L-3, L-6)', () => {
  it('issues once, for 90 days, to a verified and screened account', async () => {
    expect(await issueCredential(W, C1, T0)).toEqual({ ok: false, code: 'NOT_VERIFIED' });
    mem.bindings.push({ wallet: W, docKey: 'd1' });
    expect(await issueCredential(W, C1, T0)).toEqual({ ok: false, code: 'NOT_SCREENED' });
    await recordScreening('d1', 'ESP', new Date(T0));
    const r = await issueCredential(W, C1, T0);
    expect(r.ok && r.terms.expiry).toBe(T0 / 1000 + CREDENTIAL_TTL_S);
    expect(CREDENTIAL_TTL_S).toBe(90 * 24 * 3600);
    expect(typeof mem.credentials[0].expiry).toBe('bigint');
    expect(await issueCredential(W, C1, T0 + 1000)).toEqual(r);
  });

  it('a scan that no longer passes, or an older list version, removes the screening', async () => {
    await verified(W, 'd1');
    await recordScreening('d1', 'IRN', new Date(T0));
    expect(await issueCredential(W, C1, T0)).toEqual({ ok: false, code: 'NOT_SCREENED' });
    await recordScreening('d1', 'ESP', new Date(T0));
    mem.screenings[0].listVersion = SCREENING_LIST_VERSION - 1;
    expect(await issueCredential(W, C1, T0)).toEqual({ ok: false, code: 'NOT_SCREENED' });
  });

  it('renews only close to expiry', async () => {
    await verified(W, 'd1');
    await issueCredential(W, C1, T0);
    const later = T0 + (CREDENTIAL_TTL_S - 20 * 24 * 3600) * 1000;
    const same = await issueCredential(W, C1, later);
    expect(same.ok && same.terms.expiry).toBe(T0 / 1000 + CREDENTIAL_TTL_S);
    const close = T0 + (CREDENTIAL_TTL_S - 10 * 24 * 3600) * 1000;
    const renewed = await issueCredential(W, C1, close);
    expect(renewed.ok && renewed.terms.expiry).toBe(Math.floor(close / 1000) + CREDENTIAL_TTL_S);
  });

  it('a new commitment moves the credential only right after a fresh scan', async () => {
    await verified(W, 'd1');
    await issueCredential(W, C1, T0);
    const later = T0 + (REBIND_WINDOW_S + 60) * 1000;
    expect(await issueCredential(W, C2, later)).toEqual({ ok: false, code: 'COMMITMENT_TAKEN' });
    await recordScreening('d1', 'ESP', new Date(later));
    const moved = await issueCredential(W, C2, later + 1000);
    expect(moved.ok && moved.terms.commitment).toBe(C2);
    expect(moved.ok && moved.terms.leafIndex).toBe(0);
    expect(mem.credentials).toHaveLength(1);
  });

  it('a credential that was in a published tree never moves to another commitment (SEC-I2)', async () => {
    await verified(W, 'd1');
    await issueCredential(W, C1, T0);
    const snap = await createSnapshot(T0);
    expect(await markPublished(snap.root, '0x' + '3'.repeat(64))).toBe(true);
    expect(mem.credentials[0].publishedAt).not.toBeNull();
    // Even right after a fresh scan: the old member may already have claimed scopes.
    await recordScreening('d1', 'ESP', new Date(T0 + 1000));
    expect(await issueCredential(W, C2, T0 + 2000)).toEqual({ ok: false, code: 'COMMITMENT_LOCKED' });
    expect(mem.credentials[0].commitment).toBe(C1);
  });

  it('a database error is UNAVAILABLE, never COMMITMENT_TAKEN; a revoked credential stays revoked', async () => {
    await verified(W, 'd1');
    mem.failCreate = { code: 'P1001' };
    expect(await issueCredential(W, C1, T0)).toEqual({ ok: false, code: 'UNAVAILABLE' });
    mem.failCreate = null;
    await issueCredential(W, C1, T0);
    expect(await revokeCredential(W)).toBe(true);
    expect(await issueCredential(W, C1, T0)).toEqual({ ok: false, code: 'REVOKED' });
  });
});

describe('snapshots and paths (L-4, R-1, M-1)', () => {
  it('serves a path only from a stored tree, and says whether its root is published', async () => {
    const { rootFromPath, credentialLeaf, aztecPoseidon2 } = await import('@/lib/aztec/credential-tree');
    await verified(W, 'd1');
    await verified(W2, 'd2');
    const a = await issueCredential(W, C1, T0);
    await issueCredential(W2, C2, T0);
    expect(await credentialPath(W)).toEqual({ ok: false, code: 'NOT_IN_TREE_YET' });

    const snap = await createSnapshot(T0);
    expect(snap.leafCount).toBe(2);
    const p1 = await credentialPath(W);
    expect(p1.ok && p1.path.published).toBe(false);
    expect(p1.ok && p1.path.root).toBe(snap.root);
    const h = await aztecPoseidon2();
    if (!a.ok || !p1.ok) throw new Error('unreachable');
    const leaf = await credentialLeaf(h, { commitment: BigInt(C1), jurisdiction: a.terms.jurisdiction, expiry: BigInt(a.terms.expiry), salt: BigInt(a.terms.salt) });
    expect('0x' + (await rootFromPath(h, leaf, { leafIndex: 0, siblings: p1.path.siblings.map(BigInt) })).toString(16).padStart(64, '0')).toBe(snap.root);

    expect(await markPublished(snap.root, '0x' + '3'.repeat(64))).toBe(true);
    const p2 = await credentialPath(W);
    expect(p2.ok && p2.path.published).toBe(true);
  });

  it('leaves out revoked, expired and no-longer-screened credentials', async () => {
    await verified(W, 'd1');
    await verified(W2, 'd2');
    await issueCredential(W, C1, T0);
    await issueCredential(W2, C2, T0);
    await revokeCredential(W2);
    expect((await createSnapshot(T0)).leafCount).toBe(1);
    mem.screenings.find((s) => s.docKey === 'd1')!.listVersion = SCREENING_LIST_VERSION - 1;
    expect((await createSnapshot(T0)).leafCount).toBe(0);
    mem.screenings.find((s) => s.docKey === 'd1')!.listVersion = SCREENING_LIST_VERSION;
    expect((await createSnapshot(T0 + (CREDENTIAL_TTL_S + 1) * 1000)).leafCount).toBe(0);
  });
});
